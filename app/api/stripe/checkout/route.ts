import { redirect } from "next/navigation";

import { getSessionUser, getTenantContext, isSameOrigin } from "@/lib/auth";
import { getAppOrigin } from "@/lib/env";
import { getPlan } from "@/lib/plans";
import {
  cancelSubscriptionAtPeriodEnd,
  changeSubscriptionPlan,
  createSubscriptionCheckout,
  stripeConfig,
  tenantStripeIds,
} from "@/lib/stripe";
import { updateTenant } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = await getAppOrigin();
  if (!isSameOrigin(request, origin)) {
    return Response.json({ error: "Origen no permitido" }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) redirect("/entrar?returnTo=/app/plan");
  const context = await getTenantContext();
  if (!context) redirect("/onboarding");

  const form = await request.formData();
  const planId = String(form.get("plan") ?? "");
  const plan = await getPlan(planId);
  if (!plan) redirect("/app/plan?error=plan");

  const fail = (message: string) =>
    redirect(`/app/plan?error=${encodeURIComponent(message.slice(0, 160))}`);

  // Los ids se eligen por modo. En Test el espacio puede tener una suscripción
  // de Live: la API de prueba no la conoce, así que se trata como si no hubiera
  // y se abre un checkout nuevo en lugar de responder un 404 de Stripe.
  const stripe = await stripeConfig();
  const ids = tenantStripeIds(context.tenant, stripe.mode);

  // Gratis: a verified workspace only needs the 0 € card check; a workspace
  // with a paid subscription cancels at the end of the period it already paid.
  if (plan.price_cents === 0) {
    if (ids.subscriptionId) {
      const cancellation = await cancelSubscriptionAtPeriodEnd(context.tenant);
      if (!cancellation.ok) fail(cancellation.error ?? "No se pudo cancelar la suscripción");
      redirect("/app/plan?checkout=period_end");
    }
    const result = await createSubscriptionCheckout({
      tenant: context.tenant,
      plan,
      origin,
      customerEmail: user.email ?? null,
    });
    if (!result.ok || !result.url) fail(result.error ?? "No se pudo iniciar la verificación");
    redirect(result.url!);
  }

  // Paid plan on an existing subscription: update it with proration instead of
  // opening a second subscription.
  if (ids.subscriptionId) {
    const change = await changeSubscriptionPlan({ tenant: context.tenant, plan });
    if (!change.ok) fail(change.error ?? "No se pudo cambiar el plan");
    await updateTenant(context.tenant.id, {
      plan_id: plan.id,
      subscription_status: "active",
    });
    redirect("/app/plan?checkout=changed");
  }

  const result = await createSubscriptionCheckout({
    tenant: context.tenant,
    plan,
    origin,
    customerEmail: user.email ?? null,
  });
  if (!result.ok || !result.url) fail(result.error ?? "No se pudo iniciar el pago");
  redirect(result.url!);
}
