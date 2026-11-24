import { getAppEnv } from "./env";
import { getIntegrationSecrets } from "./integrations";
import { hmacSha256Hex, timingSafeEqual } from "./hash";
import { newId, nowIso, run, runResult } from "./db";
import type { Plan } from "./plans";
import type { TenantRow } from "./tenants";

export interface StripeConfig {
  /** Verdadero solo si hay clave secreta y secreto de webhook. */
  configured: boolean;
  secretConfigured: boolean;
  webhookConfigured: boolean;
  secretKey: string;
  publishableKey: string;
  webhookSecret: string;
}

export async function stripeConfig(): Promise<StripeConfig> {
  const [secrets, env] = await Promise.all([getIntegrationSecrets("stripe"), getAppEnv()]);
  // Los secretos del Worker mandan sobre lo guardado en la base de datos: así la
  // clave live no viaja por /sadmin y rotarla es cambiar un secreto y desplegar.
  const secretKey = env.STRIPE_SECRET_KEY || secrets.secret_key || "";
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET || secrets.webhook_secret || "";
  return {
    configured: Boolean(secretKey && webhookSecret),
    secretConfigured: Boolean(secretKey),
    webhookConfigured: Boolean(webhookSecret),
    secretKey,
    publishableKey: env.STRIPE_PUBLISHABLE_KEY || secrets.publishable_key || "",
    webhookSecret,
  };
}

/**
 * Una petición a Stripe por minuto y por instancia del Worker: un monitor puede
 * visitar /api/health muy a menudo y no debe gastar una llamada en cada visita.
 * Se guarda con la clave para que rotarla se refleje al instante.
 */
const STRIPE_PROBE_TTL_MS = 60_000;
let stripeProbe: { key: string; status: "ready" | "invalid"; at: number } | null = null;

/**
 * Valida la clave secreta con una llamada de solo lectura al saldo de la cuenta
 * (`GET /v1/balance`), para saber si sirve sin esperar a una compra.
 * "unset" = no hay clave; "invalid" = Stripe la rechaza o no se pudo comprobar
 * (red caída, límite de peticiones o error del proveedor).
 */
export async function stripeKeyStatus(): Promise<"ready" | "invalid" | "unset"> {
  const { secretKey } = await stripeConfig();
  if (!secretKey) return "unset";
  const now = Date.now();
  if (stripeProbe && stripeProbe.key === secretKey && now - stripeProbe.at < STRIPE_PROBE_TTL_MS) {
    return stripeProbe.status;
  }
  try {
    const result = await stripeRequest(secretKey, "/balance", {}, "GET");
    const status = result.ok ? "ready" : "invalid";
    stripeProbe = { key: secretKey, status, at: now };
    return status;
  } catch {
    // Un fallo de red no debe tumbar /api/health ni quedarse cacheado un minuto.
    return "invalid";
  }
}

type FormValue = string | number | boolean | undefined | null;
interface FormRecord {
  [key: string]: FormValue | FormRecord;
}

function encodeForm(input: FormRecord, prefix = ""): string[] {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (typeof value === "object") {
      parts.push(...encodeForm(value, name));
    } else {
      parts.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`);
    }
  }
  return parts;
}

async function stripeRequest<T>(
  secretKey: string,
  path: string,
  form: FormRecord = {},
  method: "GET" | "POST" = "POST",
): Promise<{ ok: boolean; data?: T; error?: string }> {
  const response = await fetch(`https://api.stripe.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(method === "POST" ? { body: encodeForm(form).join("&") } : {}),
  });
  const json = (await response.json().catch(() => ({}))) as {
    error?: { message?: string };
    url?: string;
    id?: string;
  };
  if (!response.ok) {
    return { ok: false, error: json.error?.message ?? `Stripe HTTP ${response.status}` };
  }
  return { ok: true, data: json as T };
}

export interface CheckoutResult {
  ok: boolean;
  url?: string;
  sessionId?: string;
  mode?: "subscription" | "setup";
  error?: string;
}

/**
 * Creates a Stripe Checkout session.
 * - Paid plans: subscription mode with the plan price.
 * - Free plan: `setup` mode, which verifies the card with a 0 € authorisation.
 *
 * Prices are sent as net amounts (`tax_behavior=exclusive`) and Stripe Tax is
 * enabled, so the invoice adds the VAT that applies to the customer.
 */
export async function createSubscriptionCheckout(input: {
  tenant: TenantRow;
  plan: Plan;
  origin: string;
  customerEmail?: string | null;
}): Promise<CheckoutResult> {
  const config = await stripeConfig();
  if (!config.configured) {
    return {
      ok: false,
      error: config.secretConfigured
        ? "Falta el secreto del webhook de Stripe: sin él los pagos no activan el plan."
        : "Los cobros no están configurados. Un administrador de la plataforma debe activarlos.",
    };
  }

  const isFree = input.plan.price_cents === 0;
  const successUrl = `${input.origin}/app/plan?checkout=ok&plan=${input.plan.id}`;
  const cancelUrl = `${input.origin}/app/plan?checkout=cancel`;

  const base: FormRecord = {
    mode: isFree ? "setup" : "subscription",
    success_url: successUrl,
    cancel_url: cancelUrl,
    locale: "es",
    client_reference_id: input.tenant.id,
    "metadata[tenant_id]": input.tenant.id,
    "metadata[plan_id]": input.plan.id,
    // Stripe rejects `customer` together with `customer_email`, so the stored
    // customer wins and its address is refreshed for Stripe Tax.
    ...(input.tenant.stripe_customer_id
      ? {
          customer: input.tenant.stripe_customer_id,
          "customer_update[address]": "auto",
          "customer_update[name]": "auto",
        }
      : input.customerEmail
        ? { customer_email: input.customerEmail }
        : {}),
  };

  if (!isFree) {
    base["line_items[0][quantity]"] = 1;
    base["line_items[0][price_data][currency]"] = input.plan.currency.toLowerCase();
    base["line_items[0][price_data][unit_amount]"] = input.plan.price_cents;
    base["line_items[0][price_data][recurring][interval]"] = input.plan.interval;
    base["line_items[0][price_data][product_data][name]"] = `BrickSign ${input.plan.name}`;
    base["line_items[0][price_data][product_data][description]"] = input.plan.tagline ?? "";
    // Prices are net: Stripe Tax adds the VAT of the customer's country.
    base["line_items[0][price_data][tax_behavior]"] = "exclusive";
    base["subscription_data[metadata][tenant_id]"] = input.tenant.id;
    base["subscription_data[metadata][plan_id]"] = input.plan.id;
    base["payment_method_collection"] = "always";
    base["automatic_tax[enabled]"] = true;
    base["billing_address_collection"] = "required";
  } else {
    base["payment_method_collection"] = "always";
    base["setup_intent_data[metadata][tenant_id]"] = input.tenant.id;
    base["setup_intent_data[metadata][purpose]"] = "free_plan_verification";
  }

  const result = await stripeRequest<{ id?: string; url?: string }>(
    config.secretKey,
    "/checkout/sessions",
    base,
  );
  if (!result.ok || !result.data?.url) {
    return { ok: false, error: result.error ?? "El proveedor de pagos no devolvió una URL de pago" };
  }
  return {
    ok: true,
    url: result.data.url,
    sessionId: result.data.id,
    mode: isFree ? "setup" : "subscription",
  };
}

export async function createBillingPortalSession(
  tenant: TenantRow,
  origin: string,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const config = await stripeConfig();
  if (!config.configured) return { ok: false, error: "Los cobros no están configurados." };
  if (!tenant.stripe_customer_id) {
    return { ok: false, error: "Todavía no hay una suscripción de pago asociada a este espacio." };
  }
  const result = await stripeRequest<{ url?: string }>(config.secretKey, "/billing_portal/sessions", {
    customer: tenant.stripe_customer_id,
    return_url: `${origin}/app/plan`,
  });
  if (!result.ok || !result.data?.url) {
    return { ok: false, error: result.error ?? "No se pudo abrir el portal de facturación." };
  }
  return { ok: true, url: result.data.url };
}

/**
 * Reuses (or creates) the Stripe Price that matches the plan's current amount,
 * currency and interval. The id is cached in `plans.stripe_price_id`; if the
 * price is edited in superadmin, a new Price is created so invoices stay right.
 */
async function ensureStripePrice(
  secretKey: string,
  plan: Plan,
): Promise<{ ok: boolean; priceId?: string; error?: string }> {
  if (plan.stripe_price_id) {
    const current = await stripeRequest<{
      id?: string;
      unit_amount?: number | null;
      currency?: string;
      active?: boolean;
      recurring?: { interval?: string };
    }>(secretKey, `/prices/${plan.stripe_price_id}`, {}, "GET");
    if (
      current.ok &&
      current.data?.id &&
      current.data.unit_amount === plan.price_cents &&
      current.data.currency?.toLowerCase() === plan.currency.toLowerCase() &&
      current.data.recurring?.interval === plan.interval &&
      current.data.active !== false
    ) {
      return { ok: true, priceId: current.data.id };
    }
  }

  const created = await stripeRequest<{ id?: string }>(secretKey, "/prices", {
    currency: plan.currency.toLowerCase(),
    unit_amount: plan.price_cents,
    "recurring[interval]": plan.interval,
    "product_data[name]": `BrickSign ${plan.name}`,
    // Net price: Stripe Tax adds VAT on the invoice.
    tax_behavior: "exclusive",
  });
  if (!created.ok || !created.data?.id) {
    return { ok: false, error: created.error ?? "No se pudo crear el precio en Stripe." };
  }
  await run(`UPDATE plans SET stripe_price_id = ? WHERE id = ?`, [created.data.id, plan.id]);
  return { ok: true, priceId: created.data.id };
}

export interface PlanChangeResult {
  ok: boolean;
  error?: string;
}

/**
 * Moves an existing subscription to another plan instead of creating a second
 * one. Prorations stay as invoice line items (`create_prorations`); an upgrade
 * must be payable right away (`error_if_incomplete`) so the plan never changes
 * without the charge succeeding.
 */
export async function changeSubscriptionPlan(input: {
  tenant: TenantRow;
  plan: Plan;
}): Promise<PlanChangeResult> {
  const config = await stripeConfig();
  if (!config.configured) {
    return { ok: false, error: "Los cobros no están configurados." };
  }
  if (!input.tenant.stripe_subscription_id) {
    return { ok: false, error: "Este espacio no tiene una suscripción de pago activa." };
  }
  if (input.plan.price_cents === 0) {
    return cancelSubscriptionAtPeriodEnd(input.tenant);
  }

  const price = await ensureStripePrice(config.secretKey, input.plan);
  if (!price.ok || !price.priceId) {
    return { ok: false, error: price.error ?? "No se pudo preparar el precio del plan." };
  }

  const current = await stripeRequest<{
    id?: string;
    items?: { data?: Array<{ id?: string }> };
  }>(config.secretKey, `/subscriptions/${input.tenant.stripe_subscription_id}`, {}, "GET");
  const itemId = current.data?.items?.data?.[0]?.id;
  if (!current.ok || !itemId) {
    return { ok: false, error: current.error ?? "No se pudo leer la suscripción actual." };
  }

  const updated = await stripeRequest<{ id?: string }>(
    config.secretKey,
    `/subscriptions/${input.tenant.stripe_subscription_id}`,
    {
      "items[0][id]": itemId,
      "items[0][price]": price.priceId,
      proration_behavior: "create_prorations",
      payment_behavior: "error_if_incomplete",
      "automatic_tax[enabled]": true,
      "metadata[plan_id]": input.plan.id,
      cancel_at_period_end: false,
    },
  );
  if (!updated.ok) {
    return { ok: false, error: updated.error ?? "Stripe no pudo cambiar la suscripción." };
  }
  return { ok: true };
}

/**
 * Cancels at the end of the paid period, so the customer keeps what was paid.
 * The webhook `customer.subscription.deleted` moves the workspace to Gratis.
 */
export async function cancelSubscriptionAtPeriodEnd(tenant: TenantRow): Promise<PlanChangeResult> {
  const config = await stripeConfig();
  if (!config.configured) {
    return { ok: false, error: "Los cobros no están configurados." };
  }
  if (!tenant.stripe_subscription_id) {
    return { ok: false, error: "Este espacio no tiene una suscripción de pago activa." };
  }
  const result = await stripeRequest<{ id?: string }>(
    config.secretKey,
    `/subscriptions/${tenant.stripe_subscription_id}`,
    { cancel_at_period_end: true },
  );
  if (!result.ok) {
    return { ok: false, error: result.error ?? "Stripe no pudo cancelar la suscripción." };
  }
  return { ok: true };
}

/** Stripe webhook signature check: `t=<ts>,v1=<hex>` over `<ts>.<payload>`. */
export async function verifyStripeSignature(
  payload: string,
  header: string | null,
  webhookSecret: string,
): Promise<{ valid: boolean; reason?: string }> {
  if (!header) return { valid: false, reason: "missing signature" };
  if (!webhookSecret) return { valid: false, reason: "webhook secret not configured" };
  const parts = header.split(",").reduce<Record<string, string>>((acc, chunk) => {
    const [key, value] = chunk.split("=");
    if (key && value) acc[key.trim()] = value.trim();
    return acc;
  }, {});
  const timestamp = parts.t;
  const provided = parts.v1;
  if (!timestamp || !provided) return { valid: false, reason: "malformed signature header" };
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return { valid: false, reason: "timestamp outside tolerance" };
  const expected = await hmacSha256Hex(webhookSecret, `${timestamp}.${payload}`);
  if (!timingSafeEqual(expected, provided)) return { valid: false, reason: "signature mismatch" };
  return { valid: true };
}

/**
 * Claims an event id before processing it. Stripe retries deliveries: the id
 * is the primary key of `webhook_events`, so the second delivery finds the row
 * and is answered as a duplicate. If processing fails the claim is released so
 * the retry can run it again.
 */
export async function claimWebhookEvent(
  provider: string,
  event: { id: string; type: string },
  payload: unknown,
): Promise<boolean> {
  const result = await runResult(
    `INSERT INTO webhook_events (id, provider, event_type, payload, created_at)
     VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
    [event.id, provider, event.type, JSON.stringify(payload).slice(0, 20_000), nowIso()],
  );
  return Number(result.meta?.changes ?? 0) > 0;
}

export async function releaseWebhookEvent(eventId: string): Promise<void> {
  await run(`DELETE FROM webhook_events WHERE id = ?`, [eventId]);
}

/** Simple delivery log for providers whose events are not de-duplicated. */
export async function logWebhook(
  provider: string,
  eventType: string,
  payload: unknown,
): Promise<void> {
  await run(
    `INSERT INTO webhook_events (id, provider, event_type, payload, created_at) VALUES (?, ?, ?, ?, ?)`,
    [newId("wh"), provider, eventType, JSON.stringify(payload).slice(0, 20_000), nowIso()],
  );
}
