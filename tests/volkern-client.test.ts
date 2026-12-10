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

test("un 2xx que no es JSON no se da por bueno", async () => {
  stubFetch("<html>Just a moment…</html>");
  try {
    const result = await createVolkernLead({ nombre: "Ana", email: "ana@example.test" });
    assert.equal(result.ok, false, "un desafío del CDN no crea ningún lead");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("un error del CRM se reporta con su mensaje", async () => {
  stubFetch(JSON.stringify({ error: "email inválido" }), 422);
  try {
    const result = await createVolkernLead({ nombre: "Ana", email: "ana@example.test" });
    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /email inválido/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("un error sin cuerpo trae el código de estado", async () => {
  stubFetch("", 500);
  try {
    const result = await createVolkernLead({ nombre: "Ana", email: "ana@example.test" });
    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /500/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("el alta va a POST /leads sin estado y confirma con 2xx", async () => {
  let seen: { url: string; method?: string; body?: string } | null = null;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen = { url: String(input), method: init?.method, body: String(init?.body ?? "") };
    return new Response(JSON.stringify({ id: "lead_1", nombre: "Ana" }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const result = await createVolkernLead({
      nombre: "Ana",
      email: "ana@example.test",
      telefono: "+34 600 000 000",
      empresa: "Agencia",
    });

    assert.equal(result.ok, true);
    assert.equal(seen!.url, "https://volkern.app/api/leads");
    assert.equal(seen!.method, "POST");
    assert.equal(JSON.parse(seen!.body!).nombre, "Ana");
    assert.equal("estado" in JSON.parse(seen!.body!), false, "no toca el estado del lead");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
