"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { audit } from "@/lib/audit";
import { requireTenantContext } from "@/lib/auth";
import { createApiKey, revokeApiKey } from "@/lib/api-keys";

export async function createKeyAction(formData: FormData) {
  const { tenant, plan, user, membership } = await requireTenantContext();
  if (membership.role === "agent") redirect("/app/desarrolladores?error=permiso");
  if (!plan.api_access) redirect("/app/desarrolladores?error=plan");

  const name = String(formData.get("name") ?? "").trim() || "Clave de integración";
  const { key } = await createApiKey(tenant.id, name, user.sub);
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    action: "api_key.created",
    entity: "api_key",
    entityId: name,
  });
  revalidatePath("/app/desarrolladores");
  redirect(`/app/desarrolladores?created=${encodeURIComponent(key)}`);
}

export async function revokeKeyAction(formData: FormData) {
  const { tenant, user, membership } = await requireTenantContext();
  if (membership.role === "agent") redirect("/app/desarrolladores?error=permiso");
  const id = String(formData.get("id") ?? "");
  await revokeApiKey(tenant.id, id);
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    action: "api_key.revoked",
    entity: "api_key",
    entityId: id,
  });
  revalidatePath("/app/desarrolladores");
  redirect("/app/desarrolladores");
}
