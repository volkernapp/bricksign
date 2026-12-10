import assert from "node:assert/strict";
import test from "node:test";

import { all, ensureSchema, run } from "../lib/db";
import { enqueueLead, flushLeadQueue, retryPendingLeads } from "../lib/lead-queue";
import { useTestEnv } from "./helpers/fake-env";

// Cada archivo de prueba corre en su propio proceso.
useTestEnv({ VOLKERN_API_KEY: "vk_test" });

const LEAD = { nombre: "Ana", email: "ana@example.test", empresa: "Agencia" };

const OK_BODY = JSON.stringify({
  jsonrpc: "2.0",
  id: "1",
  result: { content: [{ type: "text", text: "Lead creado" }] },
});

const originalFetch = globalThis.fetch;

function stubFetch(status: number): void {
  globalThis.fetch = (async () =>
    new Response(status === 200 ? OK_BODY : "{}", { status })) as typeof fetch;
}

async function clear(): Promise<void> {
  await ensureSchema();
  await run(`DELETE FROM lead_outbox`);
}

async function queued() {
  return all<{ id: string; attempts: number; next_attempt_at: string; last_error: string | null }>(
    `SELECT id, attempts, next_attempt_at, last_error FROM lead_outbox`,
  );
}

/** Adelanta la fecha para que el lead ya toque. */
async function makeDue(): Promise<void> {
  await run(`UPDATE lead_outbox SET next_attempt_at = ?`, ["2000-01-01T00:00:00.000Z"]);
}

test("guarda el lead cuando el CRM falla y lo entrega en el reintento", async () => {
  await clear();
  try {
    await enqueueLead(LEAD);

    const before = await queued();
    assert.equal(before.length, 1, "el lead no se pierde");
    assert.equal(before[0].attempts, 0);
    assert.ok(Date.parse(before[0].next_attempt_at) > Date.now(), "espera antes del primer reintento");

    await makeDue();
    stubFetch(200);
    const summary = await retryPendingLeads();

    assert.equal(summary.delivered, 1);
    assert.equal(summary.pending, 0);
    assert.equal((await queued()).length, 0, "entregado, sale de la cola");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("un reintento fallido suma un intento y espera más", async () => {
  await clear();
  try {
    stubFetch(500);
    await enqueueLead(LEAD);
    await makeDue();

    const summary = await retryPendingLeads();

    assert.equal(summary.delivered, 0);
    assert.equal(summary.pending, 1);
    const rows = await queued();
    assert.equal(rows[0].attempts, 1);
    assert.ok(Date.parse(rows[0].next_attempt_at) > Date.now());
    assert.match(rows[0].last_error ?? "", /500|CRM/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("un lead recién guardado no se reintenta al vuelo", async () => {
  await clear();
  try {
    stubFetch(200);
    await enqueueLead(LEAD);

    const delivered = await flushLeadQueue(Date.now() + 5_000);

    assert.equal(delivered, 0, "respeta la espera para no martillear un CRM caído");
    assert.equal((await queued()).length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
