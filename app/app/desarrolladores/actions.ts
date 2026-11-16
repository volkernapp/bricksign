"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { audit } from "@/lib/audit";
import { requireTenantContext } from "@/lib/auth";
import { createApiKey, revokeApiKey } from "@/lib/api-keys";
import { deleteWebhook, deliverWebhook, saveWebhook } from "@/lib/webhooks";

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

/** Registers or updates the single outbound webhook of the workspace. */
export async function saveWebhookAction(formData: FormData) {
  const { tenant, plan, user, membership } = await requireTenantContext();
  if (membership.role === "agent") redirect("/app/desarrolladores?error=permiso");
  if (!plan.api_access) redirect("/app/desarrolladores?error=plan");

  const url = String(formData.get("url") ?? "").trim();
  if (!/^https?:\/\//i.test(url)) redirect("/app/desarrolladores?error=webhook_url");

  const hook = await saveWebhook(tenant.id, {
    url,
    rotateSecret: formData.get("rotate") === "on",
  });
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    action: "webhook.saved",
    entity: "webhook",
    entityId: hook.id,
    meta: { url },
  });
  revalidatePath("/app/desarrolladores");
  redirect("/app/desarrolladores?ok=webhook");
}

export async function deleteWebhookAction() {
  const { tenant, user, membership } = await requireTenantContext();
  if (membership.role === "agent") redirect("/app/desarrolladores?error=permiso");
  await deleteWebhook(tenant.id);
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    action: "webhook.deleted",
    entity: "webhook",
    entityId: tenant.id,
  });
  revalidatePath("/app/desarrolladores");
  redirect("/app/desarrolladores?ok=webhook_deleted");
}

/** Sends a signed test event so the receiver can verify its handling. */
export async function testWebhookAction() {
  const { tenant, user, membership } = await requireTenantContext();
  if (membership.role === "agent") redirect("/app/desarrolladores?error=permiso");

  const result = await deliverWebhook(tenant.id, "contract.sent", {
    test: true,
    contract_id: "test",
    title: "Prueba de webhook de BrickSign",
    doc_hash: "0".repeat(64),
    signers: [],
  });
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    action: "webhook.test_sent",
    entity: "webhook",
    entityId: tenant.id,
    meta: { ok: result.ok, status: result.status, error: result.error },
  });
  revalidatePath("/app/desarrolladores");
  redirect(`/app/desarrolladores?${result.ok ? "ok=webhook_test" : "error=webhook_send"}`);
}
