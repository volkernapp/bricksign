import { all, ensureSchema, newId, nowIso, one, run } from "./db";

/**
 * Outbound webhooks for portals and CRMs: one endpoint per workspace, signed
 * with HMAC-SHA256 over `<timestamp>.<body>` so the receiver can verify both
 * authenticity and freshness. Delivery never blocks or breaks a signature.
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

export async function deleteWebhook(tenantId: string): Promise<void> {
  await ensureSchema();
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

/** Posts one event to the workspace endpoint and records the attempt. */
export async function deliverWebhook(
  tenantId: string,
  event: WebhookEvent,
  data: Record<string, unknown>,
): Promise<{ ok: boolean; status: number | null; error: string | null }> {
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
  const body = JSON.stringify({ event, created_at: createdAt, data });
  const timestamp = String(Math.floor(Date.now() / 1000));
  let status: number | null = null;
  let error: string | null = null;
  let ok = false;

  try {
    const signature = await signBody(hook.secret, timestamp, body);
    const response = await fetch(hook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "BrickSign-Webhooks/1",
        "X-BrickSign-Event": event,
        "X-BrickSign-Timestamp": timestamp,
        "X-BrickSign-Signature": `sha256=${signature}`,
      },
      body,
      signal: AbortSignal.timeout(6000),
    });
    status = response.status;
    ok = response.ok;
    if (!ok) error = `HTTP ${response.status}`;
  } catch (failure) {
    error = failure instanceof Error ? failure.message : "fallo de red";
  }

  try {
    await run(`UPDATE webhooks SET last_at = ?, last_status = ?, last_error = ? WHERE id = ?`, [
      createdAt,
      status,
      error,
      hook.id,
    ]);
    await run(
      `INSERT INTO webhook_deliveries (id, webhook_id, tenant_id, event, status, ok, error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId("whd"), hook.id, tenantId, event, status, ok ? 1 : 0, error, createdAt],
    );
  } catch {
    // The delivery already happened; logging is best effort.
  }

  return { ok, status, error };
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
