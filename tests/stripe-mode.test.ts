import assert from "node:assert/strict";
import test from "node:test";

import { getAppEnv } from "../lib/env";
import {
  createSubscriptionCheckout,
  setStripeMode,
  stripeBlockReason,
  stripeConfig,
  stripeHealth,
} from "../lib/stripe";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv({
  STRIPE_SECRET_KEY: "sk_live_mode",
  STRIPE_WEBHOOK_SECRET: "whsec_live_mode",
  STRIPE_TEST_SECRET_KEY: "sk_test_mode",
  STRIPE_TEST_WEBHOOK_SECRET: "whsec_test_mode",
});

test("sin elección se cobra con el par de producción; el switch pasa al de pruebas", async () => {
  let config = await stripeConfig();
  assert.equal(config.mode, "live");
  assert.equal(config.secretKey, "sk_live_mode");
  assert.equal(config.webhookSecret, "whsec_live_mode");
  assert.equal(config.configured, true);

  await setStripeMode("test");
  config = await stripeConfig();
  assert.equal(config.mode, "test");
  assert.equal(config.secretKey, "sk_test_mode");
  assert.equal(config.webhookSecret, "whsec_test_mode");
  assert.equal(config.configured, true);
  assert.equal(stripeBlockReason(config), null);
});

test("sin el signing secret del modo activo no se cobra", async () => {
  const env = await getAppEnv();
  delete env.STRIPE_TEST_WEBHOOK_SECRET; // el modo guardado es Test

  const config = await stripeConfig();
  assert.equal(config.secretConfigured, true);
  assert.equal(config.webhookConfigured, false);
  assert.equal(config.configured, false);
  assert.match(stripeBlockReason(config) ?? "", /signing secret/);

  const result = await createSubscriptionCheckout({
    tenant: { id: "tenant_modo", stripe_customer_id: null } as never,
    plan: {
      id: "premium",
      name: "Premium",
      price_cents: 1500,
      currency: "EUR",
      interval: "month",
      tagline: null,
    } as never,
    origin: "https://www.bricksign.es",
  });

  assert.equal(result.ok, false);
});

test("la salud dice el modo activo y si falta el signing secret del webhook", async () => {
  const env = await getAppEnv();
  await setStripeMode("test");

  const originalFetch = globalThis.fetch;
  // La comprobación de la clave es de solo lectura: basta con un saldo falso.
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ object: "balance", available: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })) as typeof fetch;

  try {
    env.STRIPE_TEST_WEBHOOK_SECRET = "whsec_test_mode";
    let health = await stripeHealth();
    assert.deepEqual(health, {
      stripe: "ready",
      stripe_mode: "test",
      stripe_webhook: "ready",
    });

    // Con la clave válida pero sin signing secret, "ready" no basta: el pago
    // se cobraría y el plan no se activaría.
    delete env.STRIPE_TEST_WEBHOOK_SECRET;
    health = await stripeHealth();
    assert.equal(health.stripe, "ready");
    assert.equal(health.stripe_mode, "test", "no debe confundirse con Live");
    assert.equal(health.stripe_webhook, "missing");
  } finally {
    globalThis.fetch = originalFetch;
    env.STRIPE_TEST_WEBHOOK_SECRET = "whsec_test_mode";
  }
});
