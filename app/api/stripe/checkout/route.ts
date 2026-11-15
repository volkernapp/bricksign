import { redirect } from "next/navigation";

import { getSessionUser, getTenantContext, isSameOrigin } from "@/lib/auth";
import { getAppOrigin } from "@/lib/env";
import { getPlan } from "@/lib/plans";
import { createSubscriptionCheckout } from "@/lib/stripe";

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

  const result = await createSubscriptionCheckout({
    tenant: context.tenant,
    plan,
    origin,
    customerEmail: user.email ?? null,
  });
  if (!result.ok || !result.url) {
    redirect(`/app/plan?error=${encodeURIComponent((result.error ?? "No se pudo iniciar el pago").slice(0, 160))}`);
  }
  redirect(result.url);
}
