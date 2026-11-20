import { audit } from "./audit";
import { one } from "./db";
import { getPlan } from "./plans";
import { updateTenant, type TenantRow } from "./tenants";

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
  items?: { data?: Array<{ current_period_end?: number }> };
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

function periodEndOf(object: StripeEventObject): string | null {
  const seconds =
    object.current_period_end ??
    object.items?.data?.[0]?.current_period_end ??
    object.lines?.data?.[0]?.period?.end;
  return typeof seconds === "number" ? new Date(seconds * 1000).toISOString() : null;
}

/**
 * Resolves the workspace from the identifiers Stripe includes in every event.
 * Invoices do not carry our metadata, so the lookup falls back to the customer
 * and the subscription stored when the checkout completed.
 */
export async function resolveTenantForStripeObject(
  object: StripeEventObject,
): Promise<TenantRow | null> {
  const tenantId = object.metadata?.tenant_id ?? object.client_reference_id;
  if (tenantId) {
    const tenant = await one<TenantRow>(`SELECT * FROM tenants WHERE id = ?`, [tenantId]);
    if (tenant) return tenant;
  }
  if (object.customer) {
    const tenant = await one<TenantRow>(
      `SELECT * FROM tenants WHERE stripe_customer_id = ?`,
      [object.customer],
    );
    if (tenant) return tenant;
  }
  const subscription = subscriptionIdOf(object);
  if (subscription) {
    const tenant = await one<TenantRow>(
      `SELECT * FROM tenants WHERE stripe_subscription_id = ?`,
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
export async function processStripeEvent(event: StripeWebhookEvent): Promise<void> {
  const object = event.data?.object ?? {};
  const tenant = await resolveTenantForStripeObject(object);
  if (!tenant) return;

  switch (event.type) {
    case "checkout.session.completed": {
      if (object.mode === "setup") {
        await updateTenant(tenant.id, {
          subscription_status: "verified",
          ...(object.customer ? { stripe_customer_id: object.customer } : {}),
        });
        await audit({
          tenantId: tenant.id,
          action: "billing.free_verified",
          entity: "account",
          entityId: tenant.id,
          meta: { customer: object.customer ?? null },
        });
        break;
      }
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
      if (plan) {
        await updateTenant(tenant.id, {
          plan_id: plan.id,
          subscription_status: "active",
          ...(object.customer ? { stripe_customer_id: object.customer } : {}),
          ...(object.subscription ? { stripe_subscription_id: object.subscription } : {}),
          ...(periodEndOf(object) ? { current_period_end: periodEndOf(object)! } : {}),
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
      await updateTenant(tenant.id, {
        subscription_status: status,
        ...(revoked ? { plan_id: "free" } : plan ? { plan_id: plan.id } : {}),
        ...(object.customer ? { stripe_customer_id: object.customer } : {}),
        ...(object.id ? { stripe_subscription_id: object.id } : {}),
        ...(periodEndOf(object) ? { current_period_end: periodEndOf(object)! } : {}),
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
        stripe_subscription_id: null,
        ...(object.customer ? { stripe_customer_id: object.customer } : {}),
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
