"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { audit } from "@/lib/audit";
import { requireTenantContext } from "@/lib/auth";
import { updateTenant } from "@/lib/tenants";

function clean(value: FormDataEntryValue | null): string | null {
  const text = String(value ?? "").trim();
  return text ? text : null;
}

export async function updateTenantProfileAction(formData: FormData) {
  const { tenant, user, membership } = await requireTenantContext();
  if (membership.role === "agent") redirect("/app/ajustes?error=permiso");

  const name = clean(formData.get("name"));
  if (!name) redirect("/app/ajustes?error=nombre");

  await updateTenant(tenant.id, {
    name,
    legal_name: clean(formData.get("legal_name")),
    cif: clean(formData.get("cif")),
    email: clean(formData.get("email")),
    phone: clean(formData.get("phone")),
    address: clean(formData.get("address")),
    logo_text: clean(formData.get("logo_text")),
    brand_color: clean(formData.get("brand_color")) ?? "#0d3b4f",
    brand_accent: clean(formData.get("brand_accent")) ?? "#c85a2b",
  });
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    action: "account.profile_updated",
    entity: "account",
    entityId: tenant.id,
  });
  revalidatePath("/app/ajustes");
  redirect("/app/ajustes?ok=1");
}
