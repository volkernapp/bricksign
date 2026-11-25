import { audit } from "./audit";
import { one } from "./db";
import { getPlan } from "./plans";
import type { StripeMode } from "./stripe";
import { updateTenant, type TenantBillingPatch, type TenantRow } from "./tenants";

/** Subconjunto del objeto de Stripe que necesita el webhook. */
export interface StripeEventObject {
  id?: string;
  object?: string;
  customer?: string;
  subscription?: string;
  mode?: string;
  client_reference_id?: string;
  metadata?: Record<string, string>;
  status?: string;
  payment_status?: string;
  current_period_end?: number;
  items?: {
    data?: Array<{
      current_period_end?: number;
      price?: { recurring?: { interval?: string } };
    }>;
  };
  parent?: {
    subscription_details?: {
      subscription?: string;
      metadata?: Record<string, string>;
    };
  };
  /** Forma que usan las versiones antiguas de la API para las facturas. */
  subscription_details?: {
    subscription?: string;
    metadata?: Record<string, string>;
  };
  lines?: { data?: Array<{ period?: { end?: number } }> };
}

export interface StripeWebhookEvent {
  id: string;
  type: string;
  data?: { object?: StripeEventObject };
}

function subscriptionIdOf(object: StripeEventObject): string | undefined {
  return (
    object.subscription ??
    object.parent?.subscription_details?.subscription ??
    object.subscription_details?.subscription ??
    (object.object === "subscription" ? object.id : undefined)
  );
}

/**
 * Periodo realmente contratado. Manda el precio de la suscripción, que es lo
 * que se cobra; los metadatos del checkout son el respaldo para los eventos que
 * no traen líneas (checkout.session.completed).
 */
function billingIntervalOf(object: StripeEventObject): "month" | "year" | undefined {
  const fromPrice = object.items?.data?.[0]?.price?.recurring?.interval;
  if (fromPrice === "month" || fromPrice === "year") return fromPrice;
  const fromMetadata = object.metadata?.billing_interval;
  return fromMetadata === "month" || fromMetadata === "year" ? fromMetadata : undefined;
}

function periodEndOf(object: StripeEventObject): string | null {
  const seconds =
    object.current_period_end ??
    object.items?.data?.[0]?.current_period_end ??
    object.lines?.data?.[0]?.period?.end;
  return typeof seconds === "number" ? new Date(seconds * 1000).toISOString() : null;
}

/**
 * Escribe los ids en las columnas del modo del evento: Live usa las históricas
 * y Test las suyas, así un evento de prueba no sobrescribe los ids reales.
 */
function stripeIdPatch(
  mode: StripeMode,
  ids: { customer?: string; subscription?: string | null },
): TenantBillingPatch {
  const patch: TenantBillingPatch = {};
  if (ids.customer !== undefined) {
    patch[mode === "test" ? "stripe_test_customer_id" : "stripe_customer_id"] = ids.customer;
  }
  if (ids.subscription !== undefined) {
    patch[mode === "test" ? "stripe_test_subscription_id" : "stripe_subscription_id"] =
      ids.subscription;
  }
  return patch;
}

/**
 * Resolves the workspace from the identifiers Stripe includes in every event.
 * Invoices do not carry our metadata, so the lookup falls back to the customer
 * and the subscription stored when the checkout completed.
 */
export async function resolveTenantForStripeObject(
  object: StripeEventObject,
  mode: StripeMode = "live",
): Promise<TenantRow | null> {
  const tenantId = object.metadata?.tenant_id ?? object.client_reference_id;
  if (tenantId) {
    const tenant = await one<TenantRow>(`SELECT * FROM tenants WHERE id = ?`, [tenantId]);
    if (tenant) return tenant;
  }
  // Los ids solo existen en el modo que los creó: buscar en las columnas del
  // otro modo no encontraría nada (o, peor, a un espacio equivocado).
  const customerColumn = mode === "test" ? "stripe_test_customer_id" : "stripe_customer_id";
  const subscriptionColumn =
    mode === "test" ? "stripe_test_subscription_id" : "stripe_subscription_id";
  if (object.customer) {
    const tenant = await one<TenantRow>(
      `SELECT * FROM tenants WHERE ${customerColumn} = ?`,
      [object.customer],
    );
    if (tenant) return tenant;
  }
  const subscription = subscriptionIdOf(object);
  if (subscription) {
    const tenant = await one<TenantRow>(
      `SELECT * FROM tenants WHERE ${subscriptionColumn} = ?`,
      [subscription],
    );
    if (tenant) return tenant;
  }
  return null;
}

/**
 * Applies one Stripe event to the workspace. Idempotent by nature: every case
 * writes the final state that Stripe reports, so a replay converges to the same
 * values (the route also de-duplicates by event id).
 */
export async function processStripeEvent(
  event: StripeWebhookEvent,
  mode: StripeMode = "live",
): Promise<void> {
  const object = event.data?.object ?? {};
  const tenant = await resolveTenantForStripeObject(object, mode);
  if (!tenant) return;

  switch (event.type) {
    case "checkout.session.completed": {
      // Asynchronous payment methods finish checkout before the money arrives;
      // the subscription events are the authority in that case.
      if (
        object.payment_status &&
        !["paid", "no_payment_required"].includes(object.payment_status)
      ) {
        break;
      }
      const planId = object.metadata?.plan_id;
      const plan = planId ? await getPlan(planId) : null;
      const interval = billingIntervalOf(object);
      if (plan) {
        await updateTenant(tenant.id, {
          plan_id: plan.id,
          subscription_status: "active",
          ...stripeIdPatch(mode, { customer: object.customer, subscription: object.subscription }),
          ...(periodEndOf(object) ? { current_period_end: periodEndOf(object)! } : {}),
          ...(interval ? { billing_interval: interval } : {}),
        });
        await audit({
          tenantId: tenant.id,
          action: "billing.subscription_started",
          entity: "account",
          entityId: tenant.id,
          meta: { plan: plan.id, subscription: object.subscription ?? null },
        });
      }
      break;
    }

    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const status = object.status ?? "active";
      const revoked = ["canceled", "unpaid", "incomplete_expired"].includes(status);
      const planId = object.metadata?.plan_id;
      const plan = !revoked && planId ? await getPlan(planId) : null;
      const interval = billingIntervalOf(object);
      await updateTenant(tenant.id, {
        subscription_status: status,
        ...(revoked ? { plan_id: "free" } : plan ? { plan_id: plan.id } : {}),
        ...stripeIdPatch(mode, { customer: object.customer, subscription: object.id }),
        ...(periodEndOf(object) ? { current_period_end: periodEndOf(object)! } : {}),
        ...(interval && !revoked ? { billing_interval: interval } : {}),
      });
      if (revoked) {
        await audit({
          tenantId: tenant.id,
          action: "billing.subscription_cancelled",
          entity: "account",
          entityId: tenant.id,
          meta: { status },
        });
      }
      break;
    }

    case "customer.subscription.deleted": {
      await updateTenant(tenant.id, {
        plan_id: "free",
        subscription_status: "canceled",
        billing_interval: null,
        ...stripeIdPatch(mode, { customer: object.customer, subscription: null }),
      });
      await audit({
        tenantId: tenant.id,
        action: "billing.subscription_cancelled",
        entity: "account",
        entityId: tenant.id,
        meta: { status: object.status ?? "canceled" },
      });
      break;
    }

    case "invoice.payment_failed": {
      await updateTenant(tenant.id, { subscription_status: "past_due" });
      await audit({
        tenantId: tenant.id,
        action: "billing.payment_failed",
        entity: "account",
        entityId: tenant.id,
      });
      break;
    }

    case "invoice.paid": {
      const planId =
        object.parent?.subscription_details?.metadata?.plan_id ??
        object.subscription_details?.metadata?.plan_id;
      const plan = planId ? await getPlan(planId) : null;
      await updateTenant(tenant.id, {
        subscription_status: "active",
        ...(plan ? { plan_id: plan.id } : {}),
        ...(periodEndOf(object) ? { current_period_end: periodEndOf(object)! } : {}),
      });
      break;
    }

    default:
      break;
  }
}
