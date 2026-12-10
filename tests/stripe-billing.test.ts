import assert from "node:assert/strict";
import test from "node:test";

import { one, run } from "../lib/db";
import { saveIntegration } from "../lib/integrations";
import { getPlan, planAmountCents } from "../lib/plans";
import {
  cancelSubscriptionAtPeriodEnd,
  changeSubscriptionPlan,
  claimWebhookEvent,
  createSubscriptionCheckout,
  stripeConfig,
  stripeHealth,
  stripeKeyStatus,
  stripeTaxDiagnosis,
} from "../lib/stripe";
import {
  processStripeEvent,
  resolveTenantForStripeObject,
} from "../lib/stripe-webhook";
import { createTenant, getTenant, updateTenant, type TenantRow } from "../lib/tenants";
import { useTestEnv } from "./helpers/fake-env";

// One binding set for the whole file: `ensureSchema` caches its promise, so a
// fresh in-memory database per test would not be migrated again.
useTestEnv();

const originalFetch = globalThis.fetch;

interface RecordedCall {
  url: string;
  method: string;
  body: string;
}

let calls: RecordedCall[] = [];

/** Replaces the Stripe API with a recorder and a per-path fake response. */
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

function formOf(call: RecordedCall): URLSearchParams {
  return new URLSearchParams(call.body);
}

function restoreFetch(): void {
  globalThis.fetch = originalFetch;
}

/** A paid workspace with a live subscription, as the webhook leaves it. */
async function paidTenant(name: string): Promise<TenantRow> {
  const tenant = await createTenant({ name, ownerSub: `user_${name}`, allowPaidPlan: true, planId: "premium" });
  await updateTenant(tenant.id, {
    plan_id: "premium",
    subscription_status: "active",
    stripe_customer_id: `cus_${name}`,
    stripe_subscription_id: `sub_${name}`,
  });
  return (await getTenant(tenant.id))!;
}

test("el alta de autoservicio no puede crear un plan de pago", async () => {
  await assert.rejects(
    () => createTenant({ name: "Alta Premium", ownerSub: "user_alta", planId: "premium" }),
    /planes de pago/i,
  );
  await assert.rejects(
    () => createTenant({ name: "Alta Agencia", ownerSub: "user_alta2", planId: "agencia" }),
    /planes de pago/i,
  );
  const free = await createTenant({ name: "Alta Gratis", ownerSub: "user_alta3" });
  assert.equal(free.plan_id, "free");
});

test("los cobros exigen también el signing secret del webhook", async () => {
  await saveIntegration("stripe", { secret_key: "sk_test_123" }, "test", true);
  let config = await stripeConfig();
  assert.equal(config.secretConfigured, true);
  assert.equal(config.webhookConfigured, false);
  assert.equal(config.configured, false);

  await saveIntegration("stripe", { webhook_secret: "whsec_test_123" }, "test", true);
  config = await stripeConfig();
  assert.equal(config.webhookConfigured, true);
  assert.equal(config.configured, true);
});

test("la salud comprueba la clave de Stripe con una llamada de solo lectura", async () => {
  await saveIntegration("stripe", {}, "test", false);
  assert.equal(await stripeKeyStatus(), "unset");

  // Lo que /api/health publica de Stripe: la clave, el modo y el webhook. Con
  // la integración desactivada no queda ningún secreto, tampoco el webhook.
  let health = await stripeHealth();
  assert.deepEqual(health, { stripe: "unset", stripe_mode: "live", stripe_webhook: "missing" });

  await saveIntegration(
    "stripe",
    { secret_key: "sk_test_salud", webhook_secret: "whsec_salud" },
    "test",
    true,
  );
  stubStripe(() => ({ object: "balance", available: [] }));
  try {
    assert.equal(await stripeKeyStatus(), "ready");
    assert.equal(calls.length, 1, "una sola petición a Stripe");
    assert.equal(calls[0].url, "https://api.stripe.com/v1/balance");
    assert.equal(calls[0].method, "GET");
    assert.equal(calls[0].body, "", "comprobar la clave no debe escribir en Stripe");

    // Segunda visita dentro del minuto: responde el resultado guardado.
    assert.equal(await stripeKeyStatus(), "ready");
    assert.equal(calls.length, 1, "la caché evita otra petición a Stripe");

    // La salud añade el modo y el webhook sin volver a llamar a Stripe.
    health = await stripeHealth();
    assert.equal(health.stripe, "ready");
    assert.equal(health.stripe_mode, "live", "sin elección guardada se cobra con Live");
    assert.equal(health.stripe_webhook, "ready");
    assert.equal(calls.length, 1, "consultar la salud no añade otra petición");
  } finally {
    restoreFetch();
  }

  // Con otra clave la caché no se reutiliza: una rotación se ve al instante.
  await saveIntegration("stripe", { secret_key: "sk_test_salud_rotada" }, "test", true);
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: { message: "Invalid API Key provided" } }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    })) as typeof fetch;
  try {
    assert.equal(await stripeKeyStatus(), "invalid");
  } finally {
    restoreFetch();
    // Deja las claves que esperan las pruebas siguientes del cobro.
    await saveIntegration("stripe", { secret_key: "sk_test_123", webhook_secret: "whsec_test_123" }, "test", true);
  }
});

test("el checkout de un plan de pago aplica Stripe Tax con precios netos", async () => {
  stubStripe(() => ({ id: "cs_test_1", url: "https://checkout.stripe.com/cs_test_1" }));
  try {
    const tenant = await createTenant({ name: "Checkout", ownerSub: "user_checkout" });
    const plan = (await getPlan("premium"))!;
    const result = await createSubscriptionCheckout({
      tenant,
      plan,
      origin: "https://www.bricksign.es",
      customerEmail: "cliente@example.test",
    });

    assert.equal(result.ok, true);
    const session = calls.find((call) => call.url.endsWith("/checkout/sessions"));
    assert.ok(session, "debe crear una Checkout Session");
    const form = formOf(session!);
    assert.equal(form.get("mode"), "subscription");
    assert.equal(form.get("automatic_tax[enabled]"), "true");
    assert.equal(form.get("billing_address_collection"), "required");
    assert.equal(form.get("line_items[0][price_data][tax_behavior]"), "exclusive");
    assert.equal(
      form.get("line_items[0][price_data][product_data][tax_code]"),
      "txcd_10103001",
      "código fiscal de SaaS explícito para Stripe Tax",
    );
    assert.equal(form.get("line_items[0][price_data][unit_amount]"), "1900");
  } finally {
    restoreFetch();
  }
});

test("el pago anual cobra diez meses y regala dos", async () => {
  stubStripe(() => ({ id: "cs_test_year", url: "https://checkout.stripe.com/cs_test_year" }));
  try {
    const tenant = await createTenant({ name: "Anual", ownerSub: "user_anual" });
    const plan = (await getPlan("premium"))!;
    assert.equal(planAmountCents(plan, "year"), 19_000, "19 € × 10 meses");

    const result = await createSubscriptionCheckout({
      tenant,
      plan,
      origin: "https://www.bricksign.es",
      interval: "year",
    });
    assert.equal(result.ok, true);

    const session = calls.find((call) => call.url.endsWith("/checkout/sessions"));
    const form = formOf(session!);
    assert.equal(form.get("line_items[0][price_data][unit_amount]"), "19000");
    assert.equal(form.get("line_items[0][price_data][recurring][interval]"), "year");
    assert.equal(form.get("line_items[0][price_data][tax_behavior]"), "exclusive");
    assert.equal(form.get("metadata[billing_interval]"), "year");
    assert.equal(form.get("subscription_data[metadata][billing_interval]"), "year");
  } finally {
    restoreFetch();
  }
});

test("el diagnóstico fiscal detecta el registro en España sin escribir nada", async () => {
  await saveIntegration(
    "stripe",
    { secret_key: "sk_live_fiscal", webhook_secret: "whsec_live_fiscal" },
    "test",
    true,
  );
  let registrations: Array<Record<string, string>> = [];
  stubStripe((call) => {
    if (call.url.endsWith("/tax/settings")) return { object: "tax.settings", status: "active" };
    if (call.url.includes("/tax/registrations")) return { object: "list", data: registrations };
    throw new Error(`Llamada inesperada a Stripe: ${call.method} ${call.url}`);
  });

  try {
    // Sin registros: hay ajustes, pero el IVA español se queda a 0,00 €.
    const empty = await stripeTaxDiagnosis();
    assert.equal(empty.taxStatus, "active");
    assert.equal(empty.spainRegistered, false);
    assert.equal(empty.error, undefined);
    assert.ok(
      calls.every((call) => call.method === "GET"),
      "el diagnóstico solo lee: no debe activar ni crear registros",
    );

    // Un registro español cuenta mientras no esté caducado.
    registrations = [{ country: "es", status: "scheduled" }];
    assert.equal((await stripeTaxDiagnosis()).spainRegistered, true);
    registrations = [{ country: "ES", status: "expired" }];
    assert.equal((await stripeTaxDiagnosis()).spainRegistered, false);
  } finally {
    restoreFetch();
  }
});

test("el diagnóstico fiscal no bloquea la página si Stripe falla", async () => {
  await saveIntegration(
    "stripe",
    { secret_key: "sk_live_fiscal", webhook_secret: "whsec_live_fiscal" },
    "test",
    true,
  );
  globalThis.fetch = (async () => {
    throw new Error("ECONNRESET");
  }) as typeof fetch;

  try {
    const result = await stripeTaxDiagnosis();
    assert.equal(result.taxStatus, null);
    assert.equal(result.spainRegistered, false);
    assert.match(result.error ?? "", /no respondió/);
  } finally {
    restoreFetch();
  }
});

test("el plan Gratis no abre checkout ni pide tarjeta", async () => {
  const tenant = await createTenant({ name: "Gratis sin tarjeta", ownerSub: "user_gratis_tarjeta" });
  stubStripe((call) => {
    throw new Error(`Stripe no debería recibir ${call.method} ${call.url}`);
  });
  try {
    const result = await createSubscriptionCheckout({
      tenant,
      plan: (await getPlan("free"))!,
      origin: "https://www.bricksign.es",
      customerEmail: "gratis@example.test",
    });
    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /Gratis/);
    assert.equal(calls.length, 0, "no debe abrir ninguna sesión de Stripe");
  } finally {
    restoreFetch();
  }
});

test("cambiar de plan actualiza la suscripción con prorrateo, sin abrir otra", async () => {
  const tenant = await paidTenant("cambio");
  const plan = (await getPlan("agencia"))!;

  stubStripe((call) => {
    if (call.url.endsWith("/subscriptions/sub_cambio") && call.method === "GET") {
      return { id: "sub_cambio", items: { data: [{ id: "si_cambio" }] } };
    }
    if (call.url.endsWith("/prices")) return { id: "price_agencia" };
    if (call.url.endsWith("/subscriptions/sub_cambio") && call.method === "POST") {
      return { id: "sub_cambio", status: "active" };
    }
    throw new Error(`Llamada inesperada a Stripe: ${call.method} ${call.url}`);
  });

  try {
    const result = await changeSubscriptionPlan({ tenant, plan });
    assert.equal(result.ok, true);
    assert.equal(
      calls.filter((call) => call.url.endsWith("/checkout/sessions")).length,
      0,
      "no debe crear una segunda suscripción con Checkout",
    );

    const price = calls.find((call) => call.url.endsWith("/prices"));
    assert.equal(formOf(price!).get("tax_behavior"), "exclusive");
    assert.equal(
      formOf(price!).get("product_data[tax_code]"),
      "txcd_10103001",
      "el Price creado al vuelo también lleva el código fiscal de SaaS",
    );
    assert.equal(formOf(price!).get("unit_amount"), "4900");

    const update = calls.find(
      (call) => call.url.endsWith("/subscriptions/sub_cambio") && call.method === "POST",
    );
    const form = formOf(update!);
    assert.equal(form.get("items[0][id]"), "si_cambio");
    assert.equal(form.get("items[0][price]"), "price_agencia");
    assert.equal(form.get("proration_behavior"), "create_prorations");
    assert.equal(form.get("payment_behavior"), "error_if_incomplete");
    assert.equal(form.get("automatic_tax[enabled]"), "true");
    assert.equal(form.get("metadata[plan_id]"), "agencia");

    const cached = await one<{ stripe_price_id: string }>(
      `SELECT stripe_price_id FROM plans WHERE id = ?`,
      ["agencia"],
    );
    assert.equal(cached?.stripe_price_id, "price_agencia");
  } finally {
    restoreFetch();
  }
});

test("cambiar solo el periodo pasa la misma suscripción a anual", async () => {
  const tenant = await paidTenant("periodo");
  const plan = (await getPlan("premium"))!;

  stubStripe((call) => {
    if (call.url.endsWith("/subscriptions/sub_periodo") && call.method === "GET") {
      return {
        id: "sub_periodo",
        items: { data: [{ id: "si_periodo", price: { recurring: { interval: "month" } } }] },
      };
    }
    if (call.url.endsWith("/prices")) return { id: "price_premium_anual" };
    if (call.url.endsWith("/subscriptions/sub_periodo") && call.method === "POST") {
      return { id: "sub_periodo", status: "active" };
    }
    throw new Error(`Llamada inesperada a Stripe: ${call.method} ${call.url}`);
  });

  try {
    const result = await changeSubscriptionPlan({ tenant, plan, interval: "year" });
    assert.equal(result.ok, true);

    const price = calls.find((call) => call.url.endsWith("/prices"));
    assert.equal(formOf(price!).get("unit_amount"), "19000");
    assert.equal(formOf(price!).get("recurring[interval]"), "year");
    assert.equal(formOf(price!).get("product_data[tax_code]"), "txcd_10103001");

    const update = calls.find(
      (call) => call.url.endsWith("/subscriptions/sub_periodo") && call.method === "POST",
    );
    assert.equal(formOf(update!).get("metadata[billing_interval]"), "year");

    const cached = await one<{ stripe_yearly_price_id: string | null }>(
      `SELECT stripe_yearly_price_id FROM plans WHERE id = ?`,
      ["premium"],
    );
    assert.equal(cached?.stripe_yearly_price_id, "price_premium_anual");
  } finally {
    restoreFetch();
  }
});

test("un Price cacheado sin código fiscal se recrea en vez de cobrarse sin IVA", async () => {
  const tenant = await paidTenant("precio_fiscal");
  await run(`UPDATE plans SET stripe_price_id = ? WHERE id = ?`, ["price_premium_viejo", "premium"]);
  const plan = (await getPlan("premium"))!;

  // El Price viejo coincide en importe, moneda y periodo, pero su producto no
  // lleva el código de SaaS: sin él Stripe Tax depende del preset del dashboard.
  let productTaxCode: string | null = null;
  stubStripe((call) => {
    for (const id of ["price_premium_viejo", "price_premium_fiscal"]) {
      if (call.url.includes(`/prices/${id}`) && call.method === "GET") {
        return {
          id,
          unit_amount: 1900,
          currency: "eur",
          recurring: { interval: "month" },
          tax_behavior: "exclusive",
          active: true,
          product: { id: `prod_${id}`, tax_code: productTaxCode },
        };
      }
    }
    if (call.url.endsWith("/prices")) return { id: "price_premium_fiscal" };
    if (call.url.endsWith("/subscriptions/sub_precio_fiscal") && call.method === "GET") {
      return { id: "sub_precio_fiscal", items: { data: [{ id: "si_precio_fiscal" }] } };
    }
    if (call.url.endsWith("/subscriptions/sub_precio_fiscal") && call.method === "POST") {
      return { id: "sub_precio_fiscal", status: "active" };
    }
    throw new Error(`Llamada inesperada a Stripe: ${call.method} ${call.url}`);
  });

  try {
    const changed = await changeSubscriptionPlan({ tenant, plan });
    assert.equal(changed.ok, true);
    assert.ok(
      calls.some(
        (call) => call.method === "GET" && call.url.includes("/prices/price_premium_viejo?expand[]=product"),
      ),
      "comprueba el código fiscal del producto antes de reutilizar el Price",
    );

    const created = calls.filter((call) => call.url.endsWith("/prices"));
    assert.equal(created.length, 1, "un Price nuevo con el código fiscal");
    assert.equal(formOf(created[0]).get("product_data[tax_code]"), "txcd_10103001");
    assert.equal(
      formOf(created[0]).get("unit_amount"),
      "1900",
      "mismo importe: recrear el Price no cambia lo que paga el cliente",
    );

    const update = calls.find(
      (call) => call.url.endsWith("/subscriptions/sub_precio_fiscal") && call.method === "POST",
    );
    assert.equal(formOf(update!).get("items[0][price]"), "price_premium_fiscal");

    const cached = await one<{ stripe_price_id: string | null }>(
      `SELECT stripe_price_id FROM plans WHERE id = ?`,
      ["premium"],
    );
    assert.equal(cached?.stripe_price_id, "price_premium_fiscal", "el Price nuevo queda cacheado");

    // Con el código ya en el producto no se crea otro Price: se reutiliza.
    productTaxCode = "txcd_10103001";
    const again = await changeSubscriptionPlan({ tenant, plan: (await getPlan("premium"))! });
    assert.equal(again.ok, true);
    assert.equal(
      calls.filter((call) => call.url.endsWith("/prices"))
        .length,
      1,
      "el Price ya corregido se reutiliza en vez de crear otro en cada cambio",
    );
    assert.equal(
      calls.filter((call) => call.method === "DELETE").length,
      0,
      "el Price viejo no se archiva: las suscripciones que lo usan renuevan igual",
    );
  } finally {
    restoreFetch();
  }
});

test("bajar a Gratis cancela al final del periodo en vez de cobrar otro plan", async () => {
  const tenant = await paidTenant("baja");

  stubStripe(() => ({ id: "sub_baja", cancel_at_period_end: true }));
  try {
    const result = await cancelSubscriptionAtPeriodEnd(tenant);
    assert.equal(result.ok, true);
    const update = calls.find((call) => call.url.endsWith("/subscriptions/sub_baja"));
    assert.equal(formOf(update!).get("cancel_at_period_end"), "true");
  } finally {
    restoreFetch();
  }
});

test("el webhook resuelve el espacio por cliente y por suscripción", async () => {
  const tenant = await paidTenant("resolver");

  const byCustomer = await resolveTenantForStripeObject({ customer: `cus_resolver` });
  assert.equal(byCustomer?.id, tenant.id);

  const bySubscription = await resolveTenantForStripeObject({ subscription: `sub_resolver` });
  assert.equal(bySubscription?.id, tenant.id);

  const byMetadata = await resolveTenantForStripeObject({
    metadata: { tenant_id: tenant.id },
    customer: "cus_otro",
  });
  assert.equal(byMetadata?.id, tenant.id);
});

test("un evento repetido no se procesa dos veces", async () => {
  const event = { id: "evt_repetido_1", type: "invoice.paid" };
  assert.equal(await claimWebhookEvent("stripe", event, event), true);
  assert.equal(await claimWebhookEvent("stripe", event, event), false);
});

test("la baja revierte el espacio al plan Gratis", async () => {
  const tenant = await paidTenant("revierte");

  await processStripeEvent({
    id: "evt_baja_1",
    type: "customer.subscription.deleted",
    data: {
      object: {
        id: "sub_revierte",
        object: "subscription",
        customer: "cus_revierte",
        status: "canceled",
      },
    },
  });

  const after = (await getTenant(tenant.id))!;
  assert.equal(after.plan_id, "free");
  assert.equal(after.subscription_status, "canceled");
  assert.equal(after.stripe_subscription_id, null);
  assert.equal(after.stripe_customer_id, "cus_revierte");
});

test("el impago se registra aunque la factura no lleve metadatos", async () => {
  const tenant = await paidTenant("impago");

  await processStripeEvent({
    id: "evt_impago_1",
    type: "invoice.payment_failed",
    data: {
      object: {
        id: "in_impago",
        object: "invoice",
        customer: "cus_impago",
      },
    },
  });

  const after = (await getTenant(tenant.id))!;
  assert.equal(after.subscription_status, "past_due");
});

test("la suscripción actualizada fija el plan y el final del periodo", async () => {
  const tenant = await createTenant({ name: "Actualiza", ownerSub: "user_actualiza" });
  await updateTenant(tenant.id, { stripe_customer_id: "cus_actualiza" });

  await processStripeEvent({
    id: "evt_actualiza_1",
    type: "customer.subscription.updated",
    data: {
      object: {
        id: "sub_actualiza",
        object: "subscription",
        customer: "cus_actualiza",
        status: "active",
        current_period_end: 1_800_000_000,
        metadata: { plan_id: "premium" },
      },
    },
  });

  const after = (await getTenant(tenant.id))!;
  assert.equal(after.plan_id, "premium");
  assert.equal(after.subscription_status, "active");
  assert.equal(after.stripe_subscription_id, "sub_actualiza");
  assert.equal(after.current_period_end, new Date(1_800_000_000 * 1000).toISOString());
});
