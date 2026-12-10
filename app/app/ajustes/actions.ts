"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { audit } from "@/lib/audit";
import {
  clearResetCodes,
  getAccount,
  MIN_PASSWORD,
  setPassword,
  verifyPassword,
} from "@/lib/accounts";
import { endOtherSessions, requireTenantContext } from "@/lib/auth";
import { RETENTION_TYPES, runRetention, saveRetentionPolicies } from "@/lib/retention";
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

/** Saves how many years each kind of document is kept. */
export async function saveRetentionAction(formData: FormData) {
  const { tenant, user, membership } = await requireTenantContext();
  if (membership.role === "agent") redirect("/app/ajustes?error=permiso");

  const input: Record<string, unknown> = {};
  for (const type of RETENTION_TYPES) input[type.id] = formData.get(`years_${type.id}`);
  const policies = await saveRetentionPolicies(tenant.id, input);
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    action: "retention.policy_updated",
    entity: "account",
    entityId: tenant.id,
    meta: policies,
  });
  revalidatePath("/app/ajustes");
  redirect("/app/ajustes?ok=retencion");
}

/** Runs the conservation policy now, optionally as a dry run. */
export async function runRetentionAction(formData: FormData) {
  const { tenant, user, membership } = await requireTenantContext();
  if (membership.role === "agent") redirect("/app/ajustes?error=permiso");

  const dryRun = formData.get("dryRun") === "on";
  const result = await runRetention(tenant, { actorSub: user.sub, dryRun });
  revalidatePath("/app/ajustes");
  redirect(
    `/app/ajustes?ok=retencion_ejecutada&borrados=${result.deleted}&conservados=${result.kept}${dryRun ? "&simulado=1" : ""}`,
  );
}

/** Cambia (o establece) la contraseña de la cuenta del usuario actual. */
export async function changePasswordAction(formData: FormData) {
  const { tenant, user } = await requireTenantContext();

  const current = String(formData.get("current") ?? "");
  const password = String(formData.get("password") ?? "");
  const repeat = String(formData.get("password2") ?? "");
  const back = "/app/ajustes";

  if (password !== repeat) redirect(`${back}?error=coincide`);
  if (password.length < MIN_PASSWORD || password.length > 200) redirect(`${back}?error=password`);

  const account = await getAccount(user.sub);
  if (!account?.password_hash) redirect("/recuperar");
  const valid = await verifyPassword(current, account.password_hash);
  if (!valid) redirect(`${back}?error=actual`);

  await setPassword(user.sub, password);
  // Un código de recuperación pedido antes del cambio tampoco debe servir.
  await clearResetCodes(account.email);
  // Quien tuviera la contraseña anterior pierde su sesión; ésta sigue dentro.
  await endOtherSessions(user.sub);
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    action: "account.password_changed",
    entity: "account",
    entityId: user.sub,
  });
  revalidatePath("/app/ajustes");
  redirect(`${back}?ok=contrasena`);
}
