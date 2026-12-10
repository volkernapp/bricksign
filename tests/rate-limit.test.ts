import assert from "node:assert/strict";
import test from "node:test";

import { ensureSchema, run } from "../lib/db";
import {
  consumeRateLimit,
  PLATFORM_RATE_LIMIT_PER_MINUTE,
  RATE_LIMIT_WINDOW_MS,
  rateLimitExceeded,
  rateLimitHeaders,
  TENANT_RATE_LIMIT_PER_MINUTE,
} from "../lib/rate-limit";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv();

/** Mediodía exacto: el inicio de una ventana, para que las cuentas cuadren. */
const T0 = Date.UTC(2026, 0, 1, 12, 0, 0);

async function clear(): Promise<void> {
  await ensureSchema();
  await run(`DELETE FROM api_rate_limits`);
}

test("cuenta las peticiones de una clave dentro del mismo minuto", async () => {
  await clear();

  assert.equal((await consumeRateLimit("tenant", "key_a", T0)).count, 1);
  assert.equal((await consumeRateLimit("tenant", "key_a", T0 + 10_000)).count, 2);
  const third = await consumeRateLimit("tenant", "key_a", T0 + 30_000);
  assert.equal(third.count, 3);
  assert.equal(third.limit, TENANT_RATE_LIMIT_PER_MINUTE);
  assert.equal(third.remaining, TENANT_RATE_LIMIT_PER_MINUTE - 3);
  assert.equal(third.allowed, true);
  assert.equal(third.resetAt, new Date(T0 + RATE_LIMIT_WINDOW_MS).toISOString());

  // Otra clave no gasta el cupo de la primera.
  assert.equal((await consumeRateLimit("tenant", "key_b", T0)).count, 1);
});

test("la clave de plataforma y la de cuenta llevan contadores y límites distintos", async () => {
  await clear();

  const platform = await consumeRateLimit("platform", "misma_clave", T0);
  const tenant = await consumeRateLimit("tenant", "misma_clave", T0);
  assert.equal(platform.limit, PLATFORM_RATE_LIMIT_PER_MINUTE);
  assert.equal(tenant.limit, TENANT_RATE_LIMIT_PER_MINUTE);
  assert.equal(platform.count, 1, "cada tipo de clave cuenta aparte");
  assert.equal(tenant.count, 1);
  assert.ok(platform.limit > tenant.limit);
});

test("al pasar el límite devuelve 429 y la clave de plataforma sigue pasando", async () => {
  await clear();

  for (let i = 0; i < TENANT_RATE_LIMIT_PER_MINUTE; i += 1) {
    assert.equal((await consumeRateLimit("tenant", "key_llena", T0)).allowed, true);
  }

  const state = await consumeRateLimit("tenant", "key_llena", T0);
  assert.equal(state.allowed, false, "la petición sobrante se corta");
  const blocked = rateLimitExceeded(state);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("X-RateLimit-Limit"), String(TENANT_RATE_LIMIT_PER_MINUTE));
  assert.equal(blocked.headers.get("X-RateLimit-Remaining"), "0");
  assert.ok(Number(blocked.headers.get("Retry-After")) > 0);
  const body = (await blocked.json()) as { error: string; reintentar_en: number };
  assert.match(body.error, /Demasiadas peticiones/);
  assert.ok(body.reintentar_en > 0);

  assert.equal((await consumeRateLimit("platform", "key_plataforma", T0)).allowed, true);
});

test("las respuestas correctas llevan el cupo que queda", async () => {
  await clear();

  const headers = rateLimitHeaders(await consumeRateLimit("tenant", "key_ok", T0));
  assert.equal(headers["X-RateLimit-Limit"], String(TENANT_RATE_LIMIT_PER_MINUTE));
  assert.equal(headers["X-RateLimit-Remaining"], String(TENANT_RATE_LIMIT_PER_MINUTE - 1));
  assert.equal(headers["X-RateLimit-Reset"], new Date(T0 + RATE_LIMIT_WINDOW_MS).toISOString());
  assert.equal(headers["Retry-After"], undefined, "solo el 429 pide espera");
});

test("la ventana siguiente empieza en cero", async () => {
  await clear();

  for (let i = 0; i < TENANT_RATE_LIMIT_PER_MINUTE; i += 1) {
    await consumeRateLimit("tenant", "key_reset", T0);
  }
  assert.equal((await consumeRateLimit("tenant", "key_reset", T0)).allowed, false);

  const next = await consumeRateLimit("tenant", "key_reset", T0 + RATE_LIMIT_WINDOW_MS);
  assert.equal(next.count, 1);
  assert.equal(next.allowed, true);
});
