"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { audit } from "@/lib/audit";
import { getTenantContext, requireSession } from "@/lib/auth";
import { newId, nowIso, run } from "@/lib/db";
import { TERMS_VERSION } from "@/lib/legal-entity";
import { createTenant } from "@/lib/tenants";

export async function createWorkspace(formData: FormData) {
  const user = await requireSession("/onboarding");
  const existing = await getTenantContext();
  if (existing) redirect("/app");

  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) {
    redirect("/onboarding?error=nombre");
  }
  // Sin aceptación expresa no se crea el espacio: la casilla es la prueba de
  // que el cliente contrató bajo esta versión de los términos.
  if (formData.get("terms") !== "on") {
    redirect("/onboarding?error=terminos");
  }
  const dedicated = formData.get("dedicated") === "on";

  // Self-service signup always starts on Gratis: paid plans are activated from
  // Plan y facturación once Stripe confirms the charge.
  const tenant = await createTenant({
    name,
    ownerSub: user.sub,
    ownerEmail: user.email ?? null,
    ownerName: user.name ?? null,
    planId: "free",
    cif: String(formData.get("cif") ?? "").trim() || null,
    email: String(formData.get("email") ?? "").trim() || user.email || null,
    phone: String(formData.get("phone") ?? "").trim() || null,
    address: String(formData.get("address") ?? "").trim() || null,
    dedicated,
  });

  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for") ?? "";
  await run(
    `INSERT INTO terms_acceptances (id, tenant_id, user_sub, email, terms_version, accepted_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      tenant.id,
      user.sub,
      user.email ?? null,
      TERMS_VERSION,
      nowIso(),
      requestHeaders.get("cf-connecting-ip") ?? forwarded.split(",")[0]?.trim() ?? null,
      requestHeaders.get("user-agent") ?? null,
    ],
  );

  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    actorEmail: user.email ?? null,
    action: "account.created",
    entity: "account",
    entityId: tenant.id,
    meta: { name: tenant.name, plan: tenant.plan_id, d1_mode: tenant.d1_mode },
  });

  redirect("/app/plan?verificar=1");
}
