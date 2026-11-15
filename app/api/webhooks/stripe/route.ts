import { audit } from "@/lib/audit";
import { one } from "@/lib/db";
import { getPlan } from "@/lib/plans";
import { logWebhook, stripeConfig, verifyStripeSignature } from "@/lib/stripe";
import { updateTenant, type TenantRow } from "@/lib/tenants";

export const dynamic = "force-dynamic";

interface StripeEvent {
  id: string;
  type: string;
  data: {
    object: {
      id?: string;
      customer?: string;
      subscription?: string;
      mode?: string;
      client_reference_id?: string;
      metadata?: Record<string, string>;
      status?: string;
      current_period_end?: number;
      customer_email?: string;
    };
  };
}

export async function POST(request: Request) {
  const config = await stripeConfig();
  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");
  const verification = await verifyStripeSignature(payload, signature, config.webhookSecret);
  if (!verification.valid) {
    return Response.json({ error: `Firma no válida: ${verification.reason}` }, { status: 400 });
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return Response.json({ error: "JSON no válido" }, { status: 400 });
  }

  await logWebhook("stripe", event.type, event).catch(() => undefined);
  const object = event.data?.object ?? {};
  const tenantId = object.metadata?.tenant_id ?? object.client_reference_id;
  const tenant = tenantId
    ? await one<TenantRow>(`SELECT * FROM tenants WHERE id = ?`, [tenantId])
    : null;

  switch (event.type) {
    case "checkout.session.completed": {
      if (!tenant) break;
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
      } else {
        const planId = object.metadata?.plan_id;
        const plan = planId ? await getPlan(planId) : null;
        if (plan) {
          await updateTenant(tenant.id, {
            plan_id: plan.id,
            subscription_status: "active",
            ...(object.customer ? { stripe_customer_id: object.customer } : {}),
            ...(object.subscription ? { stripe_subscription_id: object.subscription } : {}),
          });
          await audit({
            tenantId: tenant.id,
            action: "billing.subscription_started",
            entity: "account",
            entityId: tenant.id,
            meta: { plan: plan.id, subscription: object.subscription ?? null },
          });
        }
      }
      break;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      if (!tenant) break;
      const status = object.status ?? (event.type.endsWith("deleted") ? "canceled" : "active");
      await updateTenant(tenant.id, {
        subscription_status: status,
        ...(object.current_period_end
          ? { current_period_end: new Date(object.current_period_end * 1000).toISOString() }
          : {}),
      });
      if (status === "canceled" || status === "unpaid") {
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
    case "invoice.payment_failed": {
      if (!tenant) break;
      await updateTenant(tenant.id, { subscription_status: "past_due" });
      await audit({
        tenantId: tenant.id,
        action: "billing.payment_failed",
        entity: "account",
        entityId: tenant.id,
      });
      break;
    }
    default:
      break;
  }

  return Response.json({ received: true });
}
