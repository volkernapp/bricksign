import { getAppEnv } from "./env";
import { getIntegrationSecrets } from "./integrations";
import { hmacSha256Hex, timingSafeEqual } from "./hash";
import { metaGet, metaSet, newId, nowIso, run, runResult } from "./db";
import { planAmountCents, type BillingInterval, type Plan } from "./plans";
import type { TenantRow } from "./tenants";

export type StripeMode = "test" | "live";

/** Código fiscal de servicio electrónico (SaaS) que Stripe Tax necesita. */
const SAAS_TAX_CODE = "txcd_10103001";

const STRIPE_MODE_KEY = "stripe_mode";

type StripeSecretName =
  | "STRIPE_SECRET_KEY"
  | "STRIPE_PUBLISHABLE_KEY"
  | "STRIPE_WEBHOOK_SECRET"
  | "STRIPE_TEST_SECRET_KEY"
  | "STRIPE_TEST_PUBLISHABLE_KEY"
  | "STRIPE_TEST_WEBHOOK_SECRET";

/** Cada modo usa su propio par de secretos; el switch elige cuál está activo. */
const MODE_SECRETS: Record<
  StripeMode,
  { secret: StripeSecretName; publishable: StripeSecretName; webhook: StripeSecretName }
> = {
  test: {
    secret: "STRIPE_TEST_SECRET_KEY",
    publishable: "STRIPE_TEST_PUBLISHABLE_KEY",
    webhook: "STRIPE_TEST_WEBHOOK_SECRET",
  },
  live: {
    secret: "STRIPE_SECRET_KEY",
    publishable: "STRIPE_PUBLISHABLE_KEY",
    webhook: "STRIPE_WEBHOOK_SECRET",
  },
};

/** Modo guardado en superadmin; `null` si nunca se ha elegido. */
async function storedStripeMode(): Promise<StripeMode | null> {
  const value = await metaGet(STRIPE_MODE_KEY);
  return value === "test" || value === "live" ? value : null;
}

export async function setStripeMode(mode: StripeMode): Promise<void> {
  await metaSet(STRIPE_MODE_KEY, mode);
}

export interface StripeConfig {
  /** Se puede cobrar: clave secreta y signing secret del modo activo. */
  configured: boolean;
  secretConfigured: boolean;
  webhookConfigured: boolean;
  secretKey: string;
  publishableKey: string;
  webhookSecret: string;
  /** Modo activo. Sin elección guardada se mantiene Producción. */
  mode: StripeMode;
  /** Secretos que usa el modo activo, para nombrarlos en superadmin. */
  secretNames: { secret: StripeSecretName; publishable: StripeSecretName; webhook: StripeSecretName };
}

export async function stripeConfig(): Promise<StripeConfig> {
  const [secrets, env] = await Promise.all([getIntegrationSecrets("stripe"), getAppEnv()]);
  const mode = (await storedStripeMode()) ?? "live";
  const names = MODE_SECRETS[mode];
  // Lo guardado en la base de datos es anterior a los secretos y solo vale para
  // Producción: Test exige su propio par para no acabar cobrando de verdad.
  const legacy = mode === "live" ? secrets : {};
  const secretKey = env[names.secret] || legacy.secret_key || "";
  const webhookSecret = env[names.webhook] || legacy.webhook_secret || "";
  return {
    configured: Boolean(secretKey && webhookSecret),
    secretConfigured: Boolean(secretKey),
    webhookConfigured: Boolean(webhookSecret),
    secretKey,
    publishableKey: env[names.publishable] || legacy.publishable_key || "",
    webhookSecret,
    mode,
    secretNames: names,
  };
}

/**
 * Ids de Stripe del modo activo. Live usa las columnas históricas y Test las
 * suyas: una prueba nunca reutiliza ni pisa un cliente o una suscripción real.
 */
export function tenantStripeIds(
  tenant: TenantRow,
  mode: StripeMode,
): { customerId: string | null; subscriptionId: string | null } {
  return mode === "test"
    ? {
        customerId: tenant.stripe_test_customer_id ?? null,
        subscriptionId: tenant.stripe_test_subscription_id ?? null,
      }
    : {
        customerId: tenant.stripe_customer_id ?? null,
        subscriptionId: tenant.stripe_subscription_id ?? null,
      };
}

/**
 * Motivo por el que no se puede cobrar, o `null` si todo está listo. Los cuatro
 * caminos de facturación comparten este mensaje para no repetir el diagnóstico.
 */
export function stripeBlockReason(config: StripeConfig): string | null {
  if (config.configured) return null;
  return config.secretConfigured
    ? "Los cobros están a medias: falta el signing secret del webhook y sin él los pagos no activan el plan."
    : "Los cobros no están configurados. Un administrador de la plataforma debe activarlos.";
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
export async function stripeKeyStatus(
  config?: StripeConfig,
): Promise<"ready" | "invalid" | "unset"> {
  const { secretKey } = config ?? (await stripeConfig());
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

/**
 * Lo que publica /api/health de Stripe. `stripe` valida la clave secreta del
 * modo activo; `stripe_mode` dice con cuál se cobra y `stripe_webhook` separa
 * "todo listo" de "la clave sirve, pero los pagos no activarían el plan".
 */
export async function stripeHealth(): Promise<{
  stripe: "ready" | "invalid" | "unset";
  stripe_mode: StripeMode;
  stripe_webhook: "ready" | "missing";
}> {
  const config = await stripeConfig();
  return {
    stripe: await stripeKeyStatus(config),
    stripe_mode: config.mode,
    stripe_webhook: config.webhookConfigured ? "ready" : "missing",
  };
}

export interface StripeTaxDiagnosis {
  /** `null` cuando Stripe no respondió o rechazó la consulta. */
  taxStatus: "active" | "pending" | "inactive" | null;
  /** Registro fiscal español vigente o programado (uno caducado no cuenta). */
  spainRegistered: boolean;
  error?: string;
}

/** Tope de espera: /sadmin/integraciones no puede colgarse por Stripe. */
const TAX_DIAGNOSIS_TIMEOUT_MS = 3000;

/**
 * Diagnóstico de Stripe Tax para superadmin: lee los ajustes y el registro
 * fiscal español del modo activo. Sin ese registro Stripe Tax no calcula el IVA
 * de un cliente español y el checkout lo deja a 0,00 €. Es solo lectura y nunca
 * lanza: si Stripe falla o tarda, la página sigue cargando sin esos datos.
 */
export async function stripeTaxDiagnosis(config?: StripeConfig): Promise<StripeTaxDiagnosis> {
  const current = config ?? (await stripeConfig());
  const unavailable: StripeTaxDiagnosis = { taxStatus: null, spainRegistered: false };
  if (!current.secretKey) {
    return { ...unavailable, error: "Falta la clave secreta del modo activo." };
  }
  const signal = AbortSignal.timeout(TAX_DIAGNOSIS_TIMEOUT_MS);
  try {
    const [settings, registrations] = await Promise.all([
      stripeRequest<{ status?: string }>(current.secretKey, "/tax/settings", {}, "GET", signal),
      // Sin `limit` Stripe pagina de diez en diez: se pide la lista entera para
      // no confundir una página corta con la ausencia del registro español.
      stripeRequest<{ data?: Array<{ country?: string; status?: string }> }>(
        current.secretKey,
        "/tax/registrations?limit=100",
        {},
        "GET",
        signal,
      ),
    ]);
    if (!settings.ok || !registrations.ok) {
      return {
        ...unavailable,
        error:
          settings.error ?? registrations.error ?? "Stripe no devolvió la configuración fiscal.",
      };
    }
    const rawStatus = settings.data?.status;
    return {
      taxStatus:
        rawStatus === "active" || rawStatus === "pending" || rawStatus === "inactive"
          ? rawStatus
          : null,
      spainRegistered: (registrations.data?.data ?? []).some(
        (row) => row.country?.toUpperCase() === "ES" && row.status !== "expired",
      ),
    };
  } catch {
    // Red caída o tiempo agotado: el diagnóstico es informativo, no bloqueante.
    return {
      ...unavailable,
      error: `Stripe no respondió en ${TAX_DIAGNOSIS_TIMEOUT_MS / 1000} s.`,
    };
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
  signal?: AbortSignal,
): Promise<{ ok: boolean; data?: T; error?: string }> {
  const response = await fetch(`https://api.stripe.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(method === "POST" ? { body: encodeForm(form).join("&") } : {}),
    ...(signal ? { signal } : {}),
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
  error?: string;
}

/**
 * Creates a Stripe Checkout session for a paid plan (subscription mode with the
 * plan price). El plan Gratis no abre checkout: no pide tarjeta ni verificación.
 *
 * Prices are sent as net amounts (`tax_behavior=exclusive`) and Stripe Tax is
 * enabled, so the invoice adds the VAT that applies to the customer.
 */
export async function createSubscriptionCheckout(input: {
  tenant: TenantRow;
  plan: Plan;
  origin: string;
  customerEmail?: string | null;
  /** Mensual por defecto; `year` cobra diez meses y regala dos. */
  interval?: BillingInterval;
}): Promise<CheckoutResult> {
  // El plan Gratis no pide tarjeta ni verificación: no se abre ningún checkout.
  if (input.plan.price_cents === 0) {
    return { ok: false, error: "El plan Gratis no necesita pago ni verificación." };
  }

  const config = await stripeConfig();
  const blocked = stripeBlockReason(config);
  if (blocked) return { ok: false, error: blocked };

  const interval: BillingInterval = input.interval === "year" ? "year" : "month";
  const amount = planAmountCents(input.plan, interval);
  const ids = tenantStripeIds(input.tenant, config.mode);
  const successUrl = `${input.origin}/app/plan?checkout=ok&plan=${input.plan.id}`;
  const cancelUrl = `${input.origin}/app/plan?checkout=cancel`;

  const base: FormRecord = {
    mode: "subscription",
    success_url: successUrl,
    cancel_url: cancelUrl,
    locale: "es",
    client_reference_id: input.tenant.id,
    "metadata[tenant_id]": input.tenant.id,
    "metadata[plan_id]": input.plan.id,
    // Stripe rejects `customer` together with `customer_email`, so the stored
    // customer wins and its address is refreshed for Stripe Tax. Solo el del
    // modo activo: un cus_ de Live no existe en la API de prueba.
    ...(ids.customerId
      ? {
          customer: ids.customerId,
          "customer_update[address]": "auto",
          "customer_update[name]": "auto",
        }
      : input.customerEmail
        ? { customer_email: input.customerEmail }
        : {}),
  };

  base["line_items[0][quantity]"] = 1;
  base["line_items[0][price_data][currency]"] = input.plan.currency.toLowerCase();
  base["line_items[0][price_data][unit_amount]"] = amount;
  base["line_items[0][price_data][recurring][interval]"] = interval;
  base["line_items[0][price_data][product_data][name]"] = `BrickSign ${input.plan.name}`;
  base["line_items[0][price_data][product_data][description]"] = input.plan.tagline ?? "";
  // Código fiscal explícito de servicio electrónico (SaaS): así el IVA no
  // depende del código preset del dashboard de Stripe.
  base["line_items[0][price_data][product_data][tax_code]"] = SAAS_TAX_CODE;
  // Prices are net: Stripe Tax adds the VAT of the customer's country.
  base["line_items[0][price_data][tax_behavior]"] = "exclusive";
  base["metadata[billing_interval]"] = interval;
  base["subscription_data[metadata][tenant_id]"] = input.tenant.id;
  base["subscription_data[metadata][plan_id]"] = input.plan.id;
  base["subscription_data[metadata][billing_interval]"] = interval;
  base["payment_method_collection"] = "always";
  base["automatic_tax[enabled]"] = true;
  base["billing_address_collection"] = "required";

  const result = await stripeRequest<{ id?: string; url?: string }>(
    config.secretKey,
    "/checkout/sessions",
    base,
  );
  if (!result.ok || !result.data?.url) {
    return { ok: false, error: result.error ?? "El proveedor de pagos no devolvió una URL de pago" };
  }
  return { ok: true, url: result.data.url };
}

export async function createBillingPortalSession(
  tenant: TenantRow,
  origin: string,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const config = await stripeConfig();
  const blocked = stripeBlockReason(config);
  if (blocked) return { ok: false, error: blocked };
  const ids = tenantStripeIds(tenant, config.mode);
  if (!ids.customerId) {
    return { ok: false, error: "Todavía no hay una suscripción de pago asociada a este espacio." };
  }
  const result = await stripeRequest<{ url?: string }>(config.secretKey, "/billing_portal/sessions", {
    customer: ids.customerId,
    return_url: `${origin}/app/plan`,
  });
  if (!result.ok || !result.data?.url) {
    return { ok: false, error: result.error ?? "No se pudo abrir el portal de facturación." };
  }
  return { ok: true, url: result.data.url };
}

/**
 * Reuses (or creates) the Stripe Price that matches the plan's current amount,
 * currency and interval. El id se cachea por modo (`stripe_price_id` en Live,
 * `stripe_test_price_id` en Test) para que una prueba no pise el precio real;
 * si el importe cambia en superadmin se crea otro Price y la factura cuadra.
 */
async function ensureStripePrice(
  secretKey: string,
  plan: Plan,
  mode: StripeMode,
  interval: BillingInterval,
): Promise<{ ok: boolean; priceId?: string; error?: string }> {
  // Cada modo y cada periodo tienen su columna: una prueba anual no pisa el
  // Price mensual real, y el mensual no pisa el anual.
  const priceColumn =
    mode === "test"
      ? interval === "year"
        ? "stripe_test_yearly_price_id"
        : "stripe_test_price_id"
      : interval === "year"
        ? "stripe_yearly_price_id"
        : "stripe_price_id";
  const cachedPriceId =
    mode === "test"
      ? interval === "year"
        ? plan.stripe_test_yearly_price_id
        : plan.stripe_test_price_id
      : interval === "year"
        ? plan.stripe_yearly_price_id
        : plan.stripe_price_id;
  const amount = planAmountCents(plan, interval);
  if (cachedPriceId) {
    // El código fiscal vive en el producto, no en el Price: se expande para
    // poder comprobarlo sin una segunda petición.
    const current = await stripeRequest<{
      id?: string;
      unit_amount?: number | null;
      currency?: string;
      active?: boolean;
      tax_behavior?: string;
      recurring?: { interval?: string };
      product?: string | { id?: string; tax_code?: string | null };
    }>(secretKey, `/prices/${cachedPriceId}?expand[]=product`, {}, "GET");
    const product = typeof current.data?.product === "object" ? current.data.product : undefined;
    if (
      current.ok &&
      current.data?.id &&
      current.data.unit_amount === amount &&
      current.data.currency?.toLowerCase() === plan.currency.toLowerCase() &&
      current.data.recurring?.interval === interval &&
      // Un Price sin IVA exclusivo cobraría sin IVA: se recrea en vez de reusarlo.
      current.data.tax_behavior === "exclusive" &&
      // Sin el código de SaaS, Stripe Tax vuelve a depender del preset fiscal
      // del dashboard: se recrea el Price (mismo importe) en vez de arriesgar
      // una factura sin IVA. El Price viejo no se archiva: las suscripciones
      // que ya lo usan siguen renovando con él sin cambios.
      product?.tax_code === SAAS_TAX_CODE &&
      current.data.active !== false
    ) {
      return { ok: true, priceId: current.data.id };
    }
  }

  const created = await stripeRequest<{ id?: string }>(secretKey, "/prices", {
    currency: plan.currency.toLowerCase(),
    unit_amount: amount,
    "recurring[interval]": interval,
    "product_data[name]": `BrickSign ${plan.name}`,
    // Código fiscal explícito de servicio electrónico (SaaS): el Price también
    // lo lleva, para no depender del preset del dashboard si se crea al vuelo.
    "product_data[tax_code]": SAAS_TAX_CODE,
    // Net price: Stripe Tax adds VAT on the invoice.
    tax_behavior: "exclusive",
  });
  if (!created.ok || !created.data?.id) {
    return { ok: false, error: created.error ?? "No se pudo crear el precio en Stripe." };
  }
  await run(`UPDATE plans SET ${priceColumn} = ? WHERE id = ?`, [created.data.id, plan.id]);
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
  /** Sin valor se conserva el periodo que ya tiene la suscripción. */
  interval?: BillingInterval;
}): Promise<PlanChangeResult> {
  const config = await stripeConfig();
  const blocked = stripeBlockReason(config);
  if (blocked) return { ok: false, error: blocked };
  // Solo la suscripción del modo activo: la de Live no existe en la API de prueba.
  const ids = tenantStripeIds(input.tenant, config.mode);
  if (!ids.subscriptionId) {
    return { ok: false, error: "Este espacio no tiene una suscripción de pago activa." };
  }
  if (input.plan.price_cents === 0) {
    return cancelSubscriptionAtPeriodEnd(input.tenant);
  }

  const current = await stripeRequest<{
    id?: string;
    items?: {
      data?: Array<{ id?: string; price?: { recurring?: { interval?: string } } }>;
    };
  }>(config.secretKey, `/subscriptions/${ids.subscriptionId}`, {}, "GET");
  const item = current.data?.items?.data?.[0];
  const itemId = item?.id;
  if (!current.ok || !itemId) {
    return { ok: false, error: current.error ?? "No se pudo leer la suscripción actual." };
  }

  // Sin periodo explícito se mantiene el de la suscripción: cambiar de plan no
  // debe pasar a anual (ni al revés) sin que el cliente lo pida.
  const interval: BillingInterval =
    input.interval ?? (item?.price?.recurring?.interval === "year" ? "year" : "month");

  const price = await ensureStripePrice(config.secretKey, input.plan, config.mode, interval);
  if (!price.ok || !price.priceId) {
    return { ok: false, error: price.error ?? "No se pudo preparar el precio del plan." };
  }

  const updated = await stripeRequest<{ id?: string }>(
    config.secretKey,
    `/subscriptions/${ids.subscriptionId}`,
    {
      "items[0][id]": itemId,
      "items[0][price]": price.priceId,
      proration_behavior: "create_prorations",
      payment_behavior: "error_if_incomplete",
      "automatic_tax[enabled]": true,
      "metadata[plan_id]": input.plan.id,
      "metadata[billing_interval]": interval,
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
  const blocked = stripeBlockReason(config);
  if (blocked) return { ok: false, error: blocked };
  const ids = tenantStripeIds(tenant, config.mode);
  if (!ids.subscriptionId) {
    return { ok: false, error: "Este espacio no tiene una suscripción de pago activa." };
  }
  const result = await stripeRequest<{ id?: string }>(
    config.secretKey,
    `/subscriptions/${ids.subscriptionId}`,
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
