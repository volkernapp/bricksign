import assert from "node:assert/strict";
import test from "node:test";

import { setAppEnv } from "../lib/env";
import { createVolkernLead } from "../lib/volkern";

// Cada archivo de prueba corre en su propio proceso: este entorno falso no
// afecta al resto de la suite.
setAppEnv({ DB: {} as never, VOLKERN_API_KEY: "vk_test" });

const originalFetch = globalThis.fetch;

function stubFetch(body: string, status = 200): void {
  globalThis.fetch = (async () =>
    new Response(body, { status, headers: { "Content-Type": "application/json" } })) as typeof fetch;
}

test("un 200 que no es JSON-RPC no se da por bueno", async () => {
  stubFetch("<html>Just a moment…</html>");
  try {
    const result = await createVolkernLead({ nombre: "Ana", email: "ana@example.test" });
    assert.equal(result.ok, false, "un desafío del CDN no crea ningún lead");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("un 200 sin result tampoco confirma la creación", async () => {
  stubFetch(JSON.stringify({ jsonrpc: "2.0", id: "1" }));
  try {
    const result = await createVolkernLead({ nombre: "Ana", email: "ana@example.test" });
    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /no confirmó/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("un error de la herramienta se reporta con su mensaje", async () => {
  stubFetch(
    JSON.stringify({
      jsonrpc: "2.0",
      id: "1",
      result: { isError: true, content: [{ type: "text", text: "email inválido" }] },
    }),
  );
  try {
    const result = await createVolkernLead({ nombre: "Ana", email: "ana@example.test" });
    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /email inválido/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("un result correcto confirma la creación", async () => {
  stubFetch(
    JSON.stringify({
      jsonrpc: "2.0",
      id: "1",
      result: { content: [{ type: "text", text: "Lead creado" }] },
    }),
  );
  try {
    const result = await createVolkernLead({ nombre: "Ana", email: "ana@example.test" });
    assert.equal(result.ok, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
