import { all, ensureSchema, newId, nowIso, one, run } from "./db";
import { getAppEnv } from "./env";

/**
 * Outbound webhooks for portals and CRMs: one endpoint per workspace, signed
 * with HMAC-SHA256 over `<timestamp>.<body>` so the receiver can verify both
 * authenticity and freshness. Delivery never blocks or breaks a signature.
 *
 * Cada evento se guarda en `webhook_outbox` antes del envío. Si no llega, la
 * fila queda con su cuerpo y su `event_id` y se reintenta en la siguiente
 * petición del mismo espacio, con espera creciente. Nada se pierde si el CRM
 * está caído; la firma ya está registrada antes de emitir.
 */

export const WEBHOOK_EVENTS = [
  "contract.sent",
  "signature.signed",
  "contract.sealed",
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export interface WebhookRow {
  id: string;
  tenant_id: string;
  url: string;
  secret: string;
  events: string;
  enabled: number;
  created_at: string;
  last_at: string | null;
  last_status: number | null;
  last_error: string | null;
}

export interface WebhookDeliveryRow {
  id: string;
  event: string;
  status: number | null;
  ok: number;
  error: string | null;
  created_at: string;
}

interface OutboxRow {
  id: string;
  tenant_id: string;
  event: string;
  event_id: string;
  body: string;
  attempts: number;
  next_attempt_at: string;
  created_at: string;
}

interface Attempt {
  ok: boolean;
  status: number | null;
  error: string | null;
}

/**
 * Tope de tiempo que los webhooks pueden retener la petición, pendientes
 * incluidos. La firma ya está guardada cuando se emiten, y lo que no llega se
 * queda en la cola: no hay que esperar aquí.
 */
const DELIVERY_BUDGET_MS = 5000;
/** Espera de una entrega guardada, según los intentos ya hechos. */
const BACKOFF_MS = [30_000, 300_000, 1_800_000, 7_200_000, 86_400_000];
/** Entregas pendientes que se reintentan al vuelo en cada petición. */
const FLUSH_LIMIT = 3;
/** Filas y tiempo máximos de una pasada de la tarea programada. */
const RETRY_TASK_LIMIT = 20;
const RETRY_TASK_BUDGET_MS = 20_000;

function randomSecret(): string {
  return `whsec_${[...crypto.getRandomValues(new Uint8Array(24))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")}`;
}

export async function getWebhook(tenantId: string): Promise<WebhookRow | null> {
  await ensureSchema();
  return one<WebhookRow>(`SELECT * FROM webhooks WHERE tenant_id = ? LIMIT 1`, [tenantId]);
}

/** Creates or replaces the endpoint. A new secret is issued on request. */
export async function saveWebhook(
  tenantId: string,
  input: { url: string; rotateSecret?: boolean; events?: string[] },
): Promise<WebhookRow> {
  await ensureSchema();
  const events = (input.events ?? [...WEBHOOK_EVENTS]).filter((event) =>
    (WEBHOOK_EVENTS as readonly string[]).includes(event),
  );
  const existing = await getWebhook(tenantId);
  if (existing) {
    const secret = input.rotateSecret ? randomSecret() : existing.secret;
    await run(`UPDATE webhooks SET url = ?, secret = ?, events = ?, enabled = 1 WHERE id = ?`, [
      input.url,
      secret,
      JSON.stringify(events),
      existing.id,
    ]);
  } else {
    await run(
      `INSERT INTO webhooks (id, tenant_id, url, secret, events, enabled, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [newId("whk"), tenantId, input.url, randomSecret(), JSON.stringify(events), nowIso()],
    );
  }
  const saved = await getWebhook(tenantId);
  if (!saved) throw new Error("No se pudo guardar el webhook");
  return saved;
}

/** El endpoint desaparece con sus entregas pendientes. */
export async function deleteWebhook(tenantId: string): Promise<void> {
  await ensureSchema();
  await run(`DELETE FROM webhook_outbox WHERE tenant_id = ?`, [tenantId]);
  await run(`DELETE FROM webhooks WHERE tenant_id = ?`, [tenantId]);
}

export async function listDeliveries(tenantId: string, limit = 10): Promise<WebhookDeliveryRow[]> {
  await ensureSchema();
  return all<WebhookDeliveryRow>(
    `SELECT id, event, status, ok, error, created_at
       FROM webhook_deliveries WHERE tenant_id = ? ORDER BY created_at DESC LIMIT ?`,
    [tenantId, limit],
  );
}

async function signBody(secret: string, timestamp: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`));
  return [...new Uint8Array(mac)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function backoffFor(attempts: number): number {
  return BACKOFF_MS[Math.min(Math.max(attempts - 1, 0), BACKOFF_MS.length - 1)];
}

/** Un POST firmado del cuerpo guardado, con el tiempo que quede del presupuesto. */
async function postEvent(
  hook: WebhookRow,
  row: Pick<OutboxRow, "event" | "event_id" | "body">,
  deadline: number,
): Promise<Attempt> {
  const budgetLeft = deadline - Date.now();
  if (budgetLeft <= 0) return { ok: false, status: null, error: "sin tiempo para entregar" };
  const timestamp = String(Math.floor(Date.now() / 1000));

  try {
    const signature = await signBody(hook.secret, timestamp, row.body);
    const response = await fetch(hook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "BrickSign-Webhooks/1",
        "X-BrickSign-Event": row.event,
        "X-BrickSign-Event-Id": row.event_id,
        "X-BrickSign-Timestamp": timestamp,
        "X-BrickSign-Signature": `sha256=${signature}`,
      },
      body: row.body,
      signal: AbortSignal.timeout(Math.max(budgetLeft, 1)),
    });
    return response.ok
      ? { ok: true, status: response.status, error: null }
      : { ok: false, status: response.status, error: `HTTP ${response.status}` };
  } catch (failure) {
    return {
      ok: false,
      status: null,
      error: failure instanceof Error ? failure.message : "fallo de red",
    };
  }
}

/** Apunta el resultado en el panel. Los fallos de una entrega ya guardada no se repiten. */
async function recordDelivery(
  hook: WebhookRow,
  tenantId: string,
  event: string,
  result: Attempt,
  logFailure: boolean,
): Promise<void> {
  const at = nowIso();
  try {
    await run(`UPDATE webhooks SET last_at = ?, last_status = ?, last_error = ? WHERE id = ?`, [
      at,
      result.status,
      result.error,
      hook.id,
    ]);
    if (!result.ok && !logFailure) return;
    await run(
      `INSERT INTO webhook_deliveries (id, webhook_id, tenant_id, event, status, ok, error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId("whd"), hook.id, tenantId, event, result.status, result.ok ? 1 : 0, result.error, at],
    );
  } catch {
    // The delivery already happened; logging is best effort.
  }
}

async function enqueue(row: OutboxRow): Promise<void> {
  await run(
    `INSERT INTO webhook_outbox (id, tenant_id, event, event_id, body, attempts, next_attempt_at, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
    [row.id, row.tenant_id, row.event, row.event_id, row.body, row.next_attempt_at, row.created_at],
  );
}

/** Saca la fila de la cola si llegó; si no, la deja con su próxima fecha. */
async function release(row: OutboxRow, result: Attempt): Promise<void> {
  if (result.ok) {
    await run(`DELETE FROM webhook_outbox WHERE id = ?`, [row.id]);
    return;
  }
  await run(
    `UPDATE webhook_outbox SET attempts = attempts + 1, next_attempt_at = ?,
       last_status = ?, last_error = ? WHERE id = ?`,
    [
      new Date(Date.now() + backoffFor(row.attempts + 1)).toISOString(),
      result.status,
      result.error,
      row.id,
    ],
  );
}

/** Reintenta las entregas guardadas que ya tocan, con lo que quede de tiempo. */
async function flushDue(tenantId: string, hook: WebhookRow, deadline: number): Promise<void> {
  const due = await all<OutboxRow>(
    `SELECT * FROM webhook_outbox WHERE tenant_id = ? AND next_attempt_at <= ?
      ORDER BY next_attempt_at LIMIT ?`,
    [tenantId, nowIso(), FLUSH_LIMIT],
  );
  for (const row of due) {
    if (Date.now() >= deadline) return;
    const result = await postEvent(hook, row, deadline);
    await release(row, result);
    await recordDelivery(hook, tenantId, row.event, result, result.ok);
  }
}

/** Cuántas entregas esperan reintento y cuándo toca la siguiente. */
async function pendingSummary(
  filter: string,
  params: unknown[],
): Promise<{ count: number; nextAt: string | null }> {
  await ensureSchema();
  const row = await one<{ n: number; next: string | null }>(
    `SELECT COUNT(*) AS n, MIN(o.next_attempt_at) AS next FROM webhook_outbox o ${filter}`,
    params,
  );
  // Con la cola vacía, COUNT da 0 y MIN da NULL: no hay nada más que mirar.
  return { count: Number(row?.n ?? 0), nextAt: row?.next ?? null };
}

/** Pendientes de un espacio, también las del webhook apagado. */
export function pendingWebhooks(tenantId: string) {
  return pendingSummary("WHERE o.tenant_id = ?", [tenantId]);
}

/**
 * Pendientes que la tarea programada puede entregar. Las de un webhook
 * apagado no cuentan: esperan a que se active.
 */
export function pendingWebhooksToRetry() {
  return pendingSummary("JOIN webhooks w ON w.tenant_id = o.tenant_id AND w.enabled = 1", []);
}

/** Token con el que el planificador llama a `/api/internal/webhook-retry`. */
export async function webhookRetryToken(): Promise<string | null> {
  const value = (await getAppEnv()).WEBHOOK_RETRY_TOKEN?.trim();
  return value || null;
}

/**
 * Guarda el evento, lo entrega y, con lo que quede de la petición, reintenta
 * los pendientes del mismo espacio.
 */
export async function deliverWebhook(
  tenantId: string,
  event: WebhookEvent,
  data: Record<string, unknown>,
): Promise<Attempt> {
  const hook = await getWebhook(tenantId);
  if (!hook || !hook.enabled) return { ok: false, status: null, error: "sin webhook activo" };

  let subscribed: string[] = [];
  try {
    subscribed = JSON.parse(hook.events || "[]") as string[];
  } catch {
    subscribed = [];
  }
  if (subscribed.length && !subscribed.includes(event)) {
    return { ok: false, status: null, error: "evento no suscrito" };
  }

  const createdAt = nowIso();
  const row: OutboxRow = {
    id: newId("who"),
    tenant_id: tenantId,
    event,
    // El mismo event_id viaja en todos los intentos: el receptor descarta las
    // entregas repetidas y guarda una sola vez cada evento.
    event_id: newId("evt"),
    body: "",
    attempts: 0,
    next_attempt_at: createdAt,
    created_at: createdAt,
  };
  row.body = JSON.stringify({ event_id: row.event_id, event, created_at: createdAt, data });
  await enqueue(row);

  const deadline = Date.now() + DELIVERY_BUDGET_MS;
  const result = await postEvent(hook, row, deadline);
  await release(row, result);
  await recordDelivery(hook, tenantId, event, result, true);
  await flushDue(tenantId, hook, deadline);

  return result;
}

/**
 * Reintenta las entregas vencidas de todos los espacios, para la tarea
 * programada: así un CRM caído se recupera aunque su cliente no genere
 * eventos nuevos. Los espacios con el webhook apagado se quedan esperando.
 */
export async function retryPendingWebhooks(): Promise<{
  checked: number;
  delivered: number;
  pending: number;
}> {
  await ensureSchema();
  const deadline = Date.now() + RETRY_TASK_BUDGET_MS;
  const due = await all<OutboxRow>(
    `SELECT o.* FROM webhook_outbox o
       JOIN webhooks w ON w.tenant_id = o.tenant_id AND w.enabled = 1
      WHERE o.next_attempt_at <= ?
      ORDER BY o.next_attempt_at
      LIMIT ?`,
    [nowIso(), RETRY_TASK_LIMIT],
  );

  let delivered = 0;
  for (const row of due) {
    if (Date.now() >= deadline) break;
    const hook = await getWebhook(row.tenant_id);
    if (!hook || !hook.enabled) continue;
    const result = await postEvent(hook, row, deadline);
    await release(row, result);
    await recordDelivery(hook, row.tenant_id, row.event, result, result.ok);
    if (result.ok) delivered += 1;
  }

  const left = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM webhook_outbox`);
  return { checked: due.length, delivered, pending: Number(left?.n ?? 0) };
}

/**
 * Fire-and-forget emitter for the signing flow. Never throws: a broken CRM
 * endpoint must not roll back a signature that is already recorded.
 */
export async function emitWebhook(
  tenantId: string,
  event: WebhookEvent,
  data: Record<string, unknown>,
): Promise<void> {
  try {
    await deliverWebhook(tenantId, event, data);
  } catch {
    // Swallow: evidence integrity comes first.
  }
}
