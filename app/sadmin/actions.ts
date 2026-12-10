"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { audit } from "@/lib/audit";
import { claimSuperadmin, isSuperadmin, requireSession, requireSuperadmin } from "@/lib/auth";
import { newId, nowIso, run } from "@/lib/db";
import { saveIntegration } from "@/lib/integrations";
import { getPlan } from "@/lib/plans";
import {
  createPlatformKey,
  MAX_ACTIVE_PLATFORM_KEYS,
  revokePlatformKey,
} from "@/lib/platform-keys";
import { setStripeMode } from "@/lib/stripe";
import { createDedicatedDatabase } from "@/lib/tenant-db";
import { createTenant, getTenant, tenantDb, updateTenant } from "@/lib/tenants";

export async function claimAdminAction() {
  const user = await requireSession("/sadmin");
  if (await isSuperadmin(user)) redirect("/sadmin");
  const ok = await claimSuperadmin(user);
  redirect(ok ? "/sadmin" : "/sadmin/activar?error=denegado");
}

export type PlatformKeyFormState =
  | { status: "idle" }
  | { status: "created"; key: string }
  | { status: "error"; message: string };

/**
 * Crea una clave de plataforma y devuelve el secreto a la página, que lo pinta
 * una sola vez. No se redirige con el secreto en la URL: una clave de
 * plataforma atiende a todas las cuentas y no debe acabar en el historial ni
 * en los registros del servidor.
 */
export async function createPlatformKeyAction(
  _prev: PlatformKeyFormState,
  formData: FormData,
): Promise<PlatformKeyFormState> {
  const admin = await requireSuperadmin();
  const name = String(formData.get("name") ?? "").trim();
  const result = await createPlatformKey(name);
  if (!result.ok) {
    return {
      status: "error",
      message:
        result.error === "nombre"
          ? "Escribe un nombre para la clave."
          : `Ya hay ${MAX_ACTIVE_PLATFORM_KEYS} claves activas. Revoca una antes de crear otra.`,
    };
  }
  await audit({
    actorSub: admin.sub,
    actorEmail: admin.email ?? null,
    action: "platform_key.created",
    entity: "platform_key",
    entityId: result.row.id,
    meta: { name: result.row.name, prefix: result.row.prefix },
  });
  revalidatePath("/sadmin/claves");
  return { status: "created", key: result.key };
}

/** Revoca una clave: es el segundo paso de la rotación. */
export async function revokePlatformKeyAction(formData: FormData) {
  const admin = await requireSuperadmin();
  const id = String(formData.get("id") ?? "");
  if (!id) redirect("/sadmin/claves?error=clave");
  await revokePlatformKey(id);
  await audit({
    actorSub: admin.sub,
    actorEmail: admin.email ?? null,
    action: "platform_key.revoked",
    entity: "platform_key",
    entityId: id,
  });
  revalidatePath("/sadmin/claves");
  redirect("/sadmin/claves?ok=revoke");
}

export async function saveIntegrationAction(formData: FormData) {
  const admin = await requireSuperadmin();
  const id = String(formData.get("id") ?? "");
  const enabled = formData.get("enabled") === "on";
  const fieldNames = String(formData.get("fields") ?? "")
    .split(",")
    .map((field) => field.trim())
    .filter(Boolean);
  const values: Record<string, string> = {};
  for (const field of fieldNames) {
    values[field] = String(formData.get(field) ?? "");
  }
  await saveIntegration(id, values, admin.email ?? admin.sub, enabled);
  await audit({
    actorSub: admin.sub,
    actorEmail: admin.email ?? null,
    action: "integration.updated",
    entity: "integration",
    entityId: id,
    meta: { enabled, fields: Object.keys(values) },
  });
  revalidatePath("/sadmin/integraciones");
  redirect("/sadmin/integraciones?ok=1");
}

export async function saveStripeModeAction(formData: FormData) {
  const admin = await requireSuperadmin();
  const requested = String(formData.get("mode") ?? "");
  if (requested !== "test" && requested !== "live") redirect("/sadmin/integraciones?error=modo");
  const mode = requested === "live" ? "live" : "test";
  await setStripeMode(mode);
  await audit({
    actorSub: admin.sub,
    actorEmail: admin.email ?? null,
    action: "integration.stripe_mode",
    entity: "integration",
    entityId: "stripe",
    meta: { mode },
  });
  revalidatePath("/sadmin/integraciones");
  redirect("/sadmin/integraciones?ok=stripe");
}

export async function updatePlanAction(formData: FormData) {
  const admin = await requireSuperadmin();
  const id = String(formData.get("id") ?? "");
  const plan = await getPlan(id);
  if (!plan) redirect("/sadmin/planes?error=plan");

  const priceEuros = Number(String(formData.get("price") ?? "0").replace(",", "."));
  const features = String(formData.get("features") ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const allowedTypes = formData.getAll("allowed_types").map(String);

  await run(
    `UPDATE plans SET name = ?, tagline = ?, price_cents = ?, max_contracts_month = ?, max_users = ?,
      qualified_signature = ?, branding = ?, api_access = ?, features = ?, allowed_types = ?,
      stripe_price_id = ?, active = ?, cost_note = ?
     WHERE id = ?`,
    [
      String(formData.get("name") ?? plan.name),
      String(formData.get("tagline") ?? ""),
      Math.round((Number.isFinite(priceEuros) ? priceEuros : 0) * 100),
      Number(formData.get("max_contracts_month") ?? plan.max_contracts_month),
      Number(formData.get("max_users") ?? plan.max_users),
      formData.get("qualified_signature") === "on" ? 1 : 0,
      formData.get("branding") === "on" ? 1 : 0,
      formData.get("api_access") === "on" ? 1 : 0,
      JSON.stringify(features),
      JSON.stringify(allowedTypes),
      String(formData.get("stripe_price_id") ?? "") || null,
      formData.get("active") === "on" ? 1 : 0,
      String(formData.get("cost_note") ?? ""),
      id,
    ],
  );
  await audit({
    actorSub: admin.sub,
    actorEmail: admin.email ?? null,
    action: "plan.updated",
    entity: "plan",
    entityId: id,
    meta: { price_cents: Math.round(priceEuros * 100) },
  });
  revalidatePath("/sadmin/planes");
  redirect("/sadmin/planes?ok=1");
}

export async function createTenantAdminAction(formData: FormData) {
  const admin = await requireSuperadmin();
  const name = String(formData.get("name") ?? "").trim();
  const planId = String(formData.get("plan_id") ?? "free");
  const ownerEmail = String(formData.get("owner_email") ?? "").trim().toLowerCase();
  if (name.length < 2) redirect("/sadmin/clientes?error=nombre");

  const tenant = await createTenant({
    name,
    ownerSub: admin.sub,
    ownerEmail: admin.email ?? null,
    ownerName: admin.name ?? admin.email ?? "Superadmin",
    planId,
    email: ownerEmail || admin.email || null,
    dedicated: formData.get("dedicated") === "on",
    allowPaidPlan: true,
  });

  let inviteToken: string | null = null;
  if (ownerEmail) {
    inviteToken = newId("inv");
    await run(
      `INSERT INTO invites (token, tenant_id, email, role, created_by, created_at) VALUES (?, ?, ?, 'owner', ?, ?)`,
      [inviteToken, tenant.id, ownerEmail, admin.sub, nowIso()],
    );
  }

  await audit({
    tenantId: tenant.id,
    actorSub: admin.sub,
    actorEmail: admin.email ?? null,
    action: "admin.client_created",
    entity: "account",
    entityId: tenant.id,
    meta: { plan: planId, owner_email: ownerEmail || null },
  });
  revalidatePath("/sadmin/clientes");
  redirect(
    inviteToken
      ? `/sadmin/clientes/${tenant.id}?invite=${inviteToken}`
      : `/sadmin/clientes/${tenant.id}`,
  );
}

export async function updateTenantAdminAction(formData: FormData) {
  const admin = await requireSuperadmin();
  const id = String(formData.get("id") ?? "");
  const tenant = await getTenant(id);
  if (!tenant) redirect("/sadmin/clientes?error=cliente");

  // El plan no se toca aquí: solo lo cambia `activatePlanAction`, que deja
  // motivo, fecha y responsable en la auditoría.
  await updateTenant(id, {
    name: String(formData.get("name") ?? tenant.name),
    status: String(formData.get("status") ?? tenant.status),
    brand_color: String(formData.get("brand_color") ?? tenant.brand_color),
    brand_accent: String(formData.get("brand_accent") ?? tenant.brand_accent),
  });
  await audit({
    tenantId: id,
    actorSub: admin.sub,
    actorEmail: admin.email ?? null,
    action: "admin.client_updated",
    entity: "account",
    entityId: id,
    meta: { status: formData.get("status") },
  });
  revalidatePath(`/sadmin/clientes/${id}`);
  redirect(`/sadmin/clientes/${id}?ok=1`);
}

/**
 * Activa o cambia el plan de un cliente sin pasar por Stripe: cortesías,
 * demos y cuentas piloto. Deja fecha, responsable y motivo en el propio
 * espacio y en la auditoría, para que la activación sea trazable.
 *
 * No toca `subscription_status` ni los datos de Stripe: el estado de cobro es
 * cosa del webhook y, al quedar en NULL para una cuenta sin suscripción, el
 * plan de cortesía no suma en el MRR. El estado del espacio (activo o
 * suspendido) se sigue gestionando con su propio selector.
 */
export async function activatePlanAction(formData: FormData) {
  const admin = await requireSuperadmin();
  const id = String(formData.get("id") ?? "");
  const planId = String(formData.get("plan_id") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 240);
  const tenant = await getTenant(id);
  if (!tenant) redirect("/sadmin/clientes?error=cliente");
  const plan = await getPlan(planId);
  if (!plan) redirect(`/sadmin/clientes/${id}?error=plan`);

  await updateTenant(id, {
    plan_id: plan.id,
    plan_granted_at: nowIso(),
    plan_granted_by: admin.email ?? admin.sub,
    plan_granted_note: note || null,
  });
  await audit({
    tenantId: id,
    actorSub: admin.sub,
    actorEmail: admin.email ?? null,
    action: "admin.plan_activated",
    entity: "account",
    entityId: id,
    meta: { plan: plan.id, previous_plan: tenant.plan_id, note: note || null },
  });
  revalidatePath(`/sadmin/clientes/${id}`);
  revalidatePath("/sadmin/clientes");
  redirect(`/sadmin/clientes/${id}?ok=plan`);
}

export async function provisionDedicatedAction(formData: FormData) {
  const admin = await requireSuperadmin();
  const id = String(formData.get("id") ?? "");
  const tenant = await getTenant(id);
  if (!tenant) redirect("/sadmin/clientes?error=cliente");

  try {
    const db = await createDedicatedDatabase(tenant.name, tenant.id);
    await run(`UPDATE tenants SET d1_mode = 'dedicated', d1_id = ?, d1_name = ?, updated_at = ? WHERE id = ?`, [
      db.id,
      db.name,
      nowIso(),
      id,
    ]);
    await audit({
      tenantId: id,
      actorSub: admin.sub,
      action: "admin.client_database_provisioned",
      entity: "account",
      entityId: id,
      meta: { database: db.name },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo crear la base de datos";
    redirect(`/sadmin/clientes/${id}?error=${encodeURIComponent(message.slice(0, 180))}`);
  }
  revalidatePath(`/sadmin/clientes/${id}`);
  redirect(`/sadmin/clientes/${id}?ok=db`);
}

export async function inviteOwnerAction(formData: FormData) {
  const admin = await requireSuperadmin();
  const id = String(formData.get("id") ?? "");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const tenant = await getTenant(id);
  if (!tenant || !email) redirect("/sadmin/clientes?error=cliente");

  const token = newId("inv");
  await run(
    `INSERT INTO invites (token, tenant_id, email, role, created_by, created_at) VALUES (?, ?, ?, 'owner', ?, ?)`,
    [token, id, email, admin.sub, nowIso()],
  );
  await audit({
    tenantId: id,
    actorSub: admin.sub,
    action: "admin.owner_invited",
    entity: "invite",
    entityId: token,
    meta: { email },
  });
  revalidatePath(`/sadmin/clientes/${id}`);
  redirect(`/sadmin/clientes/${id}?invite=${token}`);
}

export async function recalculateUsageAction(formData: FormData) {
  const admin = await requireSuperadmin();
  const id = String(formData.get("id") ?? "");
  const tenant = await getTenant(id);
  if (!tenant) redirect("/sadmin/clientes?error=cliente");
  const stats = await tenantDb(tenant).stats();
  const period = new Date().toISOString().slice(0, 7);
  await run(`UPDATE tenants SET contracts_month = ?, usage_period = ?, updated_at = ? WHERE id = ?`, [
    stats.month,
    period,
    nowIso(),
    id,
  ]);
  await audit({
    tenantId: id,
    actorSub: admin.sub,
    action: "admin.usage_recalculated",
    entity: "account",
    entityId: id,
    meta: { month: stats.month },
  });
  redirect(`/sadmin/clientes/${id}?ok=usage`);
}
