import assert from "node:assert/strict";
import test from "node:test";

import { all, ensureSchema, run } from "../lib/db";
import {
  claimIdempotency,
  completeIdempotency,
  IDEMPOTENCY_LEASE_MS,
  IDEMPOTENCY_TTL_MS,
} from "../lib/idempotency";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv();

const BODY = JSON.stringify({ id: "c_1", status: "draft" }, null, 2);

async function clear(): Promise<void> {
  await ensureSchema();
  await run(`DELETE FROM idempotency_keys`);
}

test("el reintento devuelve la respuesta guardada", async () => {
  await clear();
  const input = { scope: "tenant:key_1", key: "idem-1", requestHash: "hash-a" };

  assert.equal((await claimIdempotency(input)).kind, "new");
  await completeIdempotency({ scope: input.scope, key: input.key, status: 201, body: BODY });

  assert.deepEqual(await claimIdempotency(input), { kind: "replay", status: 201, body: BODY });
});

test("otra clave u otro espacio no comparten la respuesta", async () => {
  await clear();
  await claimIdempotency({ scope: "tenant:key_1", key: "idem-1", requestHash: "h" });
  await completeIdempotency({ scope: "tenant:key_1", key: "idem-1", status: 201, body: BODY });

  assert.equal(
    (await claimIdempotency({ scope: "tenant:key_1", key: "idem-2", requestHash: "h" })).kind,
    "new",
  );
  assert.equal(
    (await claimIdempotency({ scope: "tenant:key_2", key: "idem-1", requestHash: "h" })).kind,
    "new",
  );
});

test("la misma clave con otro contenido se rechaza", async () => {
  await clear();
  await claimIdempotency({ scope: "s", key: "k", requestHash: "h1" });
  await completeIdempotency({ scope: "s", key: "k", status: 201, body: BODY });

  assert.equal((await claimIdempotency({ scope: "s", key: "k", requestHash: "h2" })).kind, "conflict");
});

test("una clave caducada no devuelve la respuesta vieja", async () => {
  await clear();
  const t0 = Date.UTC(2026, 0, 1, 12, 0, 0);
  const input = { scope: "s", key: "k", requestHash: "h" };

  assert.equal((await claimIdempotency({ ...input, now: t0 })).kind, "new");
  await completeIdempotency({ scope: input.scope, key: input.key, status: 201, body: BODY });

  const within = await claimIdempotency({ ...input, now: t0 + IDEMPOTENCY_TTL_MS - 1000 });
  assert.equal(within.kind, "replay", "antes de 24 h sigue guardada");

  const expired = await claimIdempotency({ ...input, now: t0 + IDEMPOTENCY_TTL_MS + 1000 });
  assert.equal(expired.kind, "new", "pasadas 24 h estrena petición");
});

test("al guardar una clave nueva se borran las caducadas", async () => {
  await clear();
  const t0 = Date.UTC(2026, 0, 1, 12, 0, 0);
  await claimIdempotency({ scope: "s", key: "vieja", requestHash: "h", now: t0 });

  await claimIdempotency({
    scope: "s",
    key: "nueva",
    requestHash: "h",
    now: t0 + IDEMPOTENCY_TTL_MS + 1000,
  });

  const rows = await all<{ idem_key: string }>(`SELECT idem_key FROM idempotency_keys`);
  assert.deepEqual(rows.map((row) => row.idem_key), ["nueva"]);
});

test("una reserva huérfana se libera pasado el plazo corto", async () => {
  await clear();
  const t0 = Date.UTC(2026, 0, 1, 12, 0, 0);
  const input = { scope: "s", key: "k", requestHash: "h" };

  assert.equal((await claimIdempotency({ ...input, now: t0 })).kind, "new");
  // El proceso muere sin guardar la respuesta: la clave queda en curso.
  const during = await claimIdempotency({ ...input, now: t0 + IDEMPOTENCY_LEASE_MS - 1000 });
  assert.equal(during.kind, "in_flight");

  const after = await claimIdempotency({ ...input, now: t0 + IDEMPOTENCY_LEASE_MS + 1000 });
  assert.equal(after.kind, "new", "pasado el plazo, la clave se libera");
});

test("una petición en curso no deja entrar a la segunda", async () => {
  await clear();

  assert.equal((await claimIdempotency({ scope: "s", key: "k", requestHash: "h" })).kind, "new");
  assert.equal(
    (await claimIdempotency({ scope: "s", key: "k", requestHash: "h" })).kind,
    "in_flight",
  );

  await completeIdempotency({ scope: "s", key: "k", status: 201, body: BODY });
  assert.equal(
    (await claimIdempotency({ scope: "s", key: "k", requestHash: "h" })).kind,
    "replay",
  );
});
