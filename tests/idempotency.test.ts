import assert from "node:assert/strict";
import test from "node:test";

import { ensureSchema, run } from "../lib/db";
import { claimIdempotency, completeIdempotency } from "../lib/idempotency";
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
