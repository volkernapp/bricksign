import assert from "node:assert/strict";
import test from "node:test";

import { all, ensureSchema, run } from "../lib/db";
import { deliverWebhook, listDeliveries, saveWebhook } from "../lib/webhooks";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv();

interface Sent {
  body: string;
  eventId: string | undefined;
}

/** Sustituye fetch por una lista de respuestas, una por intento. */
function stubFetch(statuses: number[]): { sent: Sent[] } {
  const sent: Sent[] = [];
  let index = 0;
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    sent.push({ body: String(init?.body ?? ""), eventId: headers["X-BrickSign-Event-Id"] });
    const status = statuses[index] ?? 500;
    index += 1;
    return new Response("{}", { status });
  }) as typeof fetch;
  return { sent };
}

async function prepare(tenantId: string): Promise<void> {
  await ensureSchema();
  await run(`DELETE FROM webhook_deliveries WHERE tenant_id = ?`, [tenantId]);
  await run(`DELETE FROM webhook_outbox WHERE tenant_id = ?`, [tenantId]);
  await run(`DELETE FROM webhooks WHERE tenant_id = ?`, [tenantId]);
  await saveWebhook(tenantId, { url: "https://crm.test/webhook" });
}

async function pending(tenantId: string) {
  return all<{ attempts: number; next_attempt_at: string }>(
    `SELECT attempts, next_attempt_at FROM webhook_outbox WHERE tenant_id = ?`,
    [tenantId],
  );
}

test("entrega el evento, lo saca de la cola y manda el event_id en cuerpo y cabecera", async () => {
  await prepare("t_ok");
  const { sent } = stubFetch([200]);

  const result = await deliverWebhook("t_ok", "contract.sent", { contract_id: "c_1" });

  assert.equal(result.ok, true);
  assert.equal(result.status, 200);
  assert.equal(sent.length, 1);
  const eventId = (JSON.parse(sent[0].body) as { event_id: string }).event_id;
  assert.ok(eventId, "el cuerpo lleva event_id");
  assert.equal(sent[0].eventId, eventId, "la cabecera lleva el mismo id");
  assert.equal((await pending("t_ok")).length, 0, "entregado, sale de la cola");
});

test("un 500 deja el evento guardado con su próxima fecha", async () => {
  await prepare("t_500");
  const { sent } = stubFetch([500]);

  const result = await deliverWebhook("t_500", "contract.sent", {});

  assert.equal(result.ok, false);
  assert.equal(result.status, 500);
  assert.equal(sent.length, 1, "un intento por petición");
  const rows = await pending("t_500");
  assert.equal(rows.length, 1, "el evento no se pierde");
  assert.equal(rows[0].attempts, 1);
  assert.ok(Date.parse(rows[0].next_attempt_at) > Date.now(), "espera antes de reintentar");
});

test("reintenta el pendiente en la siguiente petición con el mismo event_id", async () => {
  await prepare("t_down");
  const first = stubFetch([500]);
  await deliverWebhook("t_down", "contract.sent", {});
  const firstEventId = (JSON.parse(first.sent[0].body) as { event_id: string }).event_id;
  assert.equal((await pending("t_down")).length, 1);

  // Ya toca reintentarlo y el endpoint responde.
  await run(`UPDATE webhook_outbox SET next_attempt_at = ? WHERE tenant_id = ?`, [
    "2000-01-01T00:00:00.000Z",
    "t_down",
  ]);
  const second = stubFetch([200, 200]);
  const result = await deliverWebhook("t_down", "signature.signed", {});
  assert.equal(result.ok, true);

  assert.equal((await pending("t_down")).length, 0, "la cola queda vacía");
  const retried = second.sent.find(
    (item) => (JSON.parse(item.body) as { event: string }).event === "contract.sent",
  );
  assert.ok(retried, "el evento guardado se reenvía");
  assert.equal(
    (JSON.parse(retried.body) as { event_id: string }).event_id,
    firstEventId,
    "el reintento conserva el event_id",
  );
  const delivered = (await listDeliveries("t_down", 10)).filter(
    (row) => row.event === "contract.sent" && row.ok === 1,
  );
  assert.equal(delivered.length, 1, "el evento guardado acabó llegando");
});
