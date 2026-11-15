import { getIntegrationSecrets } from "./integrations";
import { hmacSha256Hex, timingSafeEqual } from "./hash";
import { newId, nowIso, run } from "./db";
import type { Plan } from "./plans";
import type { TenantRow } from "./tenants";

export interface StripeConfig {
  configured: boolean;
  secretKey: string;
  publishableKey: string;
  webhookSecret: string;
}

export async function stripeConfig(): Promise<StripeConfig> {
  const secrets = await getIntegrationSecrets("stripe");
  return {
    configured: Boolean(secrets.secret_key),
    secretKey: secrets.secret_key ?? "",
    publishableKey: secrets.publishable_key ?? "",
    webhookSecret: secrets.webhook_secret ?? "",
  };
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
  form: FormRecord,
): Promise<{ ok: boolean; data?: T; error?: string }> {
  const response = await fetch(`https://api.stripe.com/v1${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: encodeForm(form).join("&"),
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
      error:
        "Los cobros no están configurados. Un administrador de la plataforma debe activarlos.",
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
    ...(input.customerEmail ? { customer_email: input.customerEmail } : {}),
    ...(input.tenant.stripe_customer_id && !isFree
      ? { customer: input.tenant.stripe_customer_id }
      : {}),
  };

  if (!isFree) {
    base["line_items[0][quantity]"] = 1;
    base["line_items[0][price_data][currency]"] = input.plan.currency.toLowerCase();
    base["line_items[0][price_data][unit_amount]"] = input.plan.price_cents;
    base["line_items[0][price_data][recurring][interval]"] = input.plan.interval;
    base["line_items[0][price_data][product_data][name]"] = `BrickSign ${input.plan.name}`;
    base["line_items[0][price_data][product_data][description]"] = input.plan.tagline ?? "";
    base["subscription_data[metadata][tenant_id]"] = input.tenant.id;
    base["subscription_data[metadata][plan_id]"] = input.plan.id;
    base["payment_method_collection"] = "always";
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

export async function logWebhook(provider: string, eventType: string, payload: unknown): Promise<void> {
  await run(
    `INSERT INTO webhook_events (id, provider, event_type, payload, created_at) VALUES (?, ?, ?, ?, ?)`,
    [newId("wh"), provider, eventType, JSON.stringify(payload).slice(0, 20_000), nowIso()],
  );
}
