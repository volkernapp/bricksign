import { redirect } from "next/navigation";

import { getSessionUser, getTenantContext, isSameOrigin } from "@/lib/auth";
import { getAppOrigin } from "@/lib/env";
import { createBillingPortalSession } from "@/lib/stripe";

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

  const result = await createBillingPortalSession(context.tenant, origin);
  if (!result.ok || !result.url) {
    redirect(`/app/plan?error=${encodeURIComponent((result.error ?? "No se pudo abrir el portal").slice(0, 160))}`);
  }
  redirect(result.url);
}
