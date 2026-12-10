import assert from "node:assert/strict";
import test from "node:test";

import { one } from "../lib/db";
import { getPlan } from "../lib/plans";
import {
  cancelSubscriptionAtPeriodEnd,
  changeSubscriptionPlan,
  createSubscriptionCheckout,
  setStripeMode,
  tenantStripeIds,
} from "../lib/stripe";
import { processStripeEvent } from "../lib/stripe-webhook";
import { createTenant, getTenant, updateTenant, type TenantRow } from "../lib/tenants";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv({
  STRIPE_SECRET_KEY: "sk_live_aisla",
  STRIPE_WEBHOOK_SECRET: "whsec_live_aisla",
  STRIPE_TEST_SECRET_KEY: "sk_test_aisla",
  STRIPE_TEST_WEBHOOK_SECRET: "whsec_test_aisla",
});

const originalFetch = globalThis.fetch;

interface RecordedCall {
  url: string;
  method: string;
  body: string;
}

let calls: RecordedCall[] = [];

/** Replaces the Stripe API with a recorder and a per-call fake response. */
function stubStripe(respond: (call: RecordedCall) => unknown): void {
  calls = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: RecordedCall = {
      url: String(input),
      method: init?.method ?? "GET",
      body: typeof init?.body === "string" ? init.body : "",
    };
    calls.push(call);
    return new Response(JSON.stringify(respond(call)), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
}

function restoreFetch(): void {
  globalThis.fetch = originalFetch;
}

/** Espacio que ya pagó en Live, tal y como lo deja el webhook real. */
async function livePayingTenant(name: string): Promise<TenantRow> {
  const tenant = await createTenant({ name, ownerSub: `user_${name}` });
  await updateTenant(tenant.id, {
    stripe_customer_id: `cus_live_${name}`,
    stripe_subscription_id: `sub_live_${name}`,
    subscription_status: "active",
  });
  return (await getTenant(tenant.id))!;
}

test("en Test el checkout no reutiliza el cliente de Live", async () => {
  const tenant = await livePayingTenant("aisla_checkout");

  assert.deepEqual(tenantStripeIds(tenant, "live"), {
    customerId: "cus_live_aisla_checkout",
    subscriptionId: "sub_live_aisla_checkout",
  });
  assert.deepEqual(
    tenantStripeIds(tenant, "test"),
    { customerId: null, subscriptionId: null },
    "en Test no hay cliente ni suscripción que reutilizar",
  );

  await setStripeMode("test");
  stubStripe(() => ({ id: "cs_test_aisla", url: "https://checkout.stripe.com/cs_test_aisla" }));
  try {
    const result = await createSubscriptionCheckout({
      tenant,
      plan: (await getPlan("premium"))!,
      origin: "https://www.bricksign.es",
      customerEmail: "prueba@example.test",
    });
    assert.equal(result.ok, true);

    const session = calls.find((call) => call.url.endsWith("/checkout/sessions"));
    assert.ok(session, "debe abrir una Checkout Session");
    const form = new URLSearchParams(session!.body);
    assert.equal(form.get("customer"), null, "no debe mandar el cus_ de Live");
    assert.equal(form.get("customer_email"), "prueba@example.test");
    assert.equal(form.get("client_reference_id"), tenant.id);
  } finally {
    restoreFetch();
  }

  // En Live el cliente guardado sigue mandando.
  await setStripeMode("live");
  stubStripe(() => ({ id: "cs_live_aisla", url: "https://checkout.stripe.com/cs_live_aisla" }));
  try {
    const result = await createSubscriptionCheckout({
      tenant,
      plan: (await getPlan("premium"))!,
      origin: "https://www.bricksign.es",
      customerEmail: "prueba@example.test",
    });
    assert.equal(result.ok, true);
    const session = calls.find((call) => call.url.endsWith("/checkout/sessions"));
    const form = new URLSearchParams(session!.body);
    assert.equal(form.get("customer"), "cus_live_aisla_checkout");
    assert.equal(form.get("customer_email"), null, "cliente y email no van juntos");
  } finally {
    restoreFetch();
  }
});

test("en Test, cambiar de plan o bajar no manda la suscripción de Live a Stripe", async () => {
  const tenant = await livePayingTenant("aisla_cambio");
  await setStripeMode("test");

  stubStripe((call) => {
    throw new Error(`Stripe no debería recibir ${call.method} ${call.url}`);
  });
  try {
    const cancelled = await cancelSubscriptionAtPeriodEnd(tenant);
    assert.equal(cancelled.ok, false);
    assert.match(cancelled.error ?? "", /no tiene una suscripción/i);

    const changed = await changeSubscriptionPlan({ tenant, plan: (await getPlan("agencia"))! });
    assert.equal(changed.ok, false);
    assert.match(changed.error ?? "", /no tiene una suscripción/i);

    assert.equal(calls.length, 0, "sin 404: no se llama a la API de prueba con un sub_ de Live");
  } finally {
    restoreFetch();
  }
});

test("el Price se cachea por modo y una prueba no pisa el de Live", async () => {
  const tenant = await createTenant({ name: "Aisla precio", ownerSub: "user_aisla_precio" });
  await updateTenant(tenant.id, {
    stripe_customer_id: "cus_live_precio",
    stripe_subscription_id: "sub_live_precio",
    stripe_test_subscription_id: "sub_test_precio",
  });
  const fresh = (await getTenant(tenant.id))!;
  await setStripeMode("test");

  stubStripe((call) => {
    if (call.url.endsWith("/subscriptions/sub_test_precio") && call.method === "GET") {
      return { id: "sub_test_precio", items: { data: [{ id: "si_test_precio" }] } };
    }
    if (call.url.endsWith("/prices")) return { id: "price_test_agencia" };
    if (call.url.endsWith("/subscriptions/sub_test_precio") && call.method === "POST") {
      return { id: "sub_test_precio", status: "active" };
    }
    throw new Error(`Llamada inesperada a Stripe: ${call.method} ${call.url}`);
  });

  try {
    const result = await changeSubscriptionPlan({ tenant: fresh, plan: (await getPlan("agencia"))! });
    assert.equal(result.ok, true);

    const row = await one<{ stripe_price_id: string | null; stripe_test_price_id: string | null }>(
      `SELECT stripe_price_id, stripe_test_price_id FROM plans WHERE id = ?`,
      ["agencia"],
    );
    assert.equal(row?.stripe_test_price_id, "price_test_agencia");
    assert.equal(row?.stripe_price_id, null, "no debe escribir el precio de Live");
  } finally {
    restoreFetch();
  }
});

test("un evento de prueba guarda los ids en las columnas de Test", async () => {
  const tenant = await livePayingTenant("aisla_webhook");
  await setStripeMode("test");

  await processStripeEvent(
    {
      id: "evt_test_aisla",
      type: "checkout.session.completed",
      data: {
        object: {
          mode: "subscription",
          payment_status: "paid",
          customer: "cus_test_aisla_webhook",
          subscription: "sub_test_aisla_webhook",
          metadata: { tenant_id: tenant.id, plan_id: "premium" },
        },
      },
    },
    "test",
  );

  const after = (await getTenant(tenant.id))!;
  assert.equal(after.plan_id, "premium");
  assert.equal(after.stripe_test_customer_id, "cus_test_aisla_webhook");
  assert.equal(after.stripe_test_subscription_id, "sub_test_aisla_webhook");
  assert.equal(after.stripe_customer_id, "cus_live_aisla_webhook", "los ids de Live no se tocan");
  assert.equal(after.stripe_subscription_id, "sub_live_aisla_webhook");
});
