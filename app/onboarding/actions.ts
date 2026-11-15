"use server";

import { redirect } from "next/navigation";

import { audit } from "@/lib/audit";
import { getTenantContext, requireSession } from "@/lib/auth";
import { createTenant } from "@/lib/tenants";
import { getPlan } from "@/lib/plans";

export async function createWorkspace(formData: FormData) {
  const user = await requireSession("/onboarding");
  const existing = await getTenantContext();
  if (existing) redirect("/app");

  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) {
    redirect("/onboarding?error=nombre");
  }
  const planId = String(formData.get("plan_id") ?? "free");
  const plan = await getPlan(planId);
  const dedicated = formData.get("dedicated") === "on";

  const tenant = await createTenant({
    name,
    ownerSub: user.sub,
    ownerEmail: user.email ?? null,
    ownerName: user.name ?? null,
    planId: plan ? planId : "free",
    cif: String(formData.get("cif") ?? "").trim() || null,
    email: String(formData.get("email") ?? "").trim() || user.email || null,
    phone: String(formData.get("phone") ?? "").trim() || null,
    address: String(formData.get("address") ?? "").trim() || null,
    dedicated,
  });

  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    actorEmail: user.email ?? null,
    action: "account.created",
    entity: "account",
    entityId: tenant.id,
    meta: { name: tenant.name, plan: tenant.plan_id, d1_mode: tenant.d1_mode },
  });

  redirect(planId === "free" ? "/app/plan?verificar=1" : "/app");
}
