import assert from "node:assert/strict";
import test from "node:test";

import { requestTimestamp, timestampFailure } from "../lib/tsa";

const originalFetch = globalThis.fetch;

test("un fallo de la TSA no devuelve sello e impide registrar la firma", async () => {
  process.env.TSA_URL = "https://tsa.example.test/";
  globalThis.fetch = (async () =>
    new Response("sin servicio", { status: 503 })) as typeof fetch;

  try {
    const result = await requestTimestamp(new Uint8Array([1, 2, 3]));

    assert.equal(result.configured, true);
    assert.equal(result.ok, false);
    assert.equal(result.tokenDer, undefined);
    assert.match(result.error ?? "", /503/);
    assert.match(timestampFailure(result) ?? "", /No se pudo obtener el sello de tiempo/);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.TSA_URL;
  }
});

test("sin TSA configurada la firma sigue adelante, sin sello", async () => {
  delete process.env.TSA_URL;

  const result = await requestTimestamp(new Uint8Array([1]));

  assert.equal(result.configured, false);
  assert.equal(result.ok, false);
  assert.equal(timestampFailure(result), null);
});
