import assert from "node:assert/strict";
import test from "node:test";

import { all, ensureSchema, run } from "../lib/db";
import {
  deliverWebhook,
  pendingWebhooks,
  retryPendingWebhooks,
  saveWebhook,
} from "../lib/webhooks";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv();

/** Sustituye fetch por una respuesta fija y cuenta las llamadas. */
function stubFetch(status: number): { calls: () => number } {
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    return new Response("{}", { status });
  }) as typeof fetch;
  return { calls: () => calls };
}

async function prepare(tenantId: string): Promise<void> {
  await ensureSchema();
  await run(`DELETE FROM webhook_deliveries WHERE tenant_id = ?`, [tenantId]);
  await run(`DELETE FROM webhook_outbox WHERE tenant_id = ?`, [tenantId]);
  await run(`DELETE FROM webhooks WHERE tenant_id = ?`, [tenantId]);
  await saveWebhook(tenantId, { url: "https://crm.test/webhook" });
}

async function pending(tenantId: string): Promise<number> {
  const rows = await all(`SELECT id FROM webhook_outbox WHERE tenant_id = ?`, [tenantId]);
  return rows.length;
}

/** Deja un evento fallido y vencido, listo para la tarea. */
async function queueFailed(tenantId: string): Promise<void> {
  await prepare(tenantId);
  stubFetch(500);
  await deliverWebhook(tenantId, "contract.sent", {});
  await run(`UPDATE webhook_outbox SET next_attempt_at = ? WHERE tenant_id = ?`, [
    "2000-01-01T00:00:00.000Z",
    tenantId,
  ]);
}

test("la tarea reintenta los pendientes de todos los espacios", async () => {
  await queueFailed("t_uno");
  await queueFailed("t_dos");
  assert.equal(await pending("t_uno"), 1);
  assert.equal(await pending("t_dos"), 1);

  const fetchStub = stubFetch(200);
  const summary = await retryPendingWebhooks();

  assert.equal(summary.checked, 2);
  assert.equal(summary.delivered, 2);
  assert.equal(summary.pending, 0);
  assert.equal(fetchStub.calls(), 2);
  assert.equal(await pending("t_uno"), 0);
  assert.equal(await pending("t_dos"), 0);
});

test("pendingWebhooks cuenta las filas del espacio y da la fecha más próxima", async () => {
  await prepare("t_pend");
  stubFetch(500);
  await deliverWebhook("t_pend", "contract.sent", {});
  await deliverWebhook("t_pend", "signature.signed", {});
  await prepare("t_otro");
  await deliverWebhook("t_otro", "contract.sent", {});

  await run(`UPDATE webhook_outbox SET next_attempt_at = ? WHERE tenant_id = ?`, [
    "2026-01-02T00:00:00.000Z",
    "t_pend",
  ]);
  await run(
    `UPDATE webhook_outbox SET next_attempt_at = ?
      WHERE id = (SELECT id FROM webhook_outbox WHERE tenant_id = ? ORDER BY id LIMIT 1)`,
    ["2026-01-01T00:00:00.000Z", "t_pend"],
  );

  assert.deepEqual(await pendingWebhooks("t_pend"), {
    count: 2,
    nextAt: "2026-01-01T00:00:00.000Z",
  });
  assert.equal((await pendingWebhooks("t_otro")).count, 1, "cada espacio cuenta lo suyo");
});

test("pendingWebhooks devuelve cero cuando la cola está vacía", async () => {
  await prepare("t_vacia");
  assert.deepEqual(await pendingWebhooks("t_vacia"), { count: 0, nextAt: null });
});

test("un espacio con el webhook apagado se queda esperando", async () => {
  // Sin filas de otros tests: la pasada recorre todos los espacios.
  await run(`DELETE FROM webhook_outbox`);
  await queueFailed("t_apagado");
  await run(`UPDATE webhooks SET enabled = 0 WHERE tenant_id = ?`, ["t_apagado"]);

  const fetchStub = stubFetch(200);
  const summary = await retryPendingWebhooks();

  assert.equal(fetchStub.calls(), 0, "no se llama a un endpoint apagado");
  assert.equal(summary.delivered, 0);
  assert.equal(summary.pending, 1);
  assert.equal(await pending("t_apagado"), 1);
});
