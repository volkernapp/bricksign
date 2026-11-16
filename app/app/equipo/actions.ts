"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { audit } from "@/lib/audit";
import { requireTenantContext } from "@/lib/auth";
import { newId, nowIso, one, run } from "@/lib/db";
import {
  createOffice,
  membershipsForTenant,
  removeMember,
  tenantDb,
  updateMemberAccess,
  type PortfolioScope,
} from "@/lib/tenants";

/** Only owners and admins manage the team, the offices and the portfolios. */
function requireManager(role: string) {
  if (role === "agent") redirect("/app/equipo?error=permiso");
}

function readScope(formData: FormData): PortfolioScope {
  return String(formData.get("scope") ?? "all") === "own" ? "own" : "all";
}

/** Narrows a looked-up member, redirecting when it is gone. */
function mustFind<T>(row: T | undefined, code: string): T {
  if (!row) {
    redirect(`/app/equipo?error=${code}`);
    throw new Error(code);
  }
  return row;
}

async function readOffice(tenantId: string, formData: FormData): Promise<string | null> {
  const raw = String(formData.get("office") ?? "").trim();
  if (!raw) return null;
  const office = await one<{ id: string }>(`SELECT id FROM offices WHERE id = ? AND tenant_id = ?`, [
    raw,
    tenantId,
  ]);
  if (!office) redirect("/app/equipo?error=oficina");
  return office.id;
}

export async function createInviteAction(formData: FormData) {
  const { tenant, plan, user, membership } = await requireTenantContext();
  requireManager(membership.role);

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "agent");
  if (!email.includes("@")) redirect("/app/equipo?error=email");
  if (!["admin", "agent"].includes(role)) redirect("/app/equipo?error=rol");
  const officeId = await readOffice(tenant.id, formData);
  const scope = role === "admin" ? "all" : readScope(formData);

  const members = await membershipsForTenant(tenant.id);
  const pending = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM invites WHERE tenant_id = ? AND accepted_at IS NULL`,
    [tenant.id],
  );
  if (plan.max_users > 0 && members.length + Number(pending?.n ?? 0) >= plan.max_users) {
    redirect("/app/equipo?error=limite");
  }

  const token = newId("inv");
  await run(
    `INSERT INTO invites (token, tenant_id, email, role, office_id, scope, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [token, tenant.id, email, role, officeId, scope, user.sub, nowIso()],
  );
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    actorEmail: user.email ?? null,
    action: "team.invited",
    entity: "invite",
    entityId: token,
    meta: { email, role, office_id: officeId, scope },
  });
  revalidatePath("/app/equipo");
  redirect(`/app/equipo?invitado=${token}`);
}

export async function revokeInviteAction(formData: FormData) {
  const { tenant, user, membership } = await requireTenantContext();
  requireManager(membership.role);
  const token = String(formData.get("token") ?? "");
  await run(`DELETE FROM invites WHERE token = ? AND tenant_id = ? AND accepted_at IS NULL`, [
    token,
    tenant.id,
  ]);
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    action: "team.invite_revoked",
    entity: "invite",
    entityId: token,
  });
  revalidatePath("/app/equipo");
  redirect("/app/equipo");
}

/** Creates an office (sede) under the same agency. */
export async function createOfficeAction(formData: FormData) {
  const { tenant, user, membership } = await requireTenantContext();
  requireManager(membership.role);
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) redirect("/app/equipo?error=oficina");
  const address = String(formData.get("address") ?? "").trim();
  const office = await createOffice(tenant.id, name.slice(0, 80), address || null);
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    actorEmail: user.email ?? null,
    action: "team.office_created",
    entity: "office",
    entityId: office.id,
    meta: { name: office.name },
  });
  revalidatePath("/app/equipo");
  redirect("/app/equipo?oficina=creada");
}

/** Assigns a member to an office and chooses how much portfolio they see. */
export async function updateAccessAction(formData: FormData) {
  const { tenant, user, membership } = await requireTenantContext();
  requireManager(membership.role);
  const sub = String(formData.get("sub") ?? "");
  const members = await membershipsForTenant(tenant.id);
  const target = mustFind(
    members.find((member) => member.user_sub === sub),
    "miembro",
  );
  if (target.role === "owner") redirect("/app/equipo?error=propietario");
  const officeId = await readOffice(tenant.id, formData);
  const scope = readScope(formData);
  await updateMemberAccess(tenant.id, sub, { officeId, scope });
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    action: "team.access_updated",
    entity: "membership",
    entityId: sub,
    meta: { office_id: officeId, scope },
  });
  revalidatePath("/app/equipo");
  redirect("/app/equipo?acceso=guardado");
}

/** Moves every contract from one member to another before someone leaves. */
export async function transferPortfolioAction(formData: FormData) {
  const { tenant, user, membership } = await requireTenantContext();
  requireManager(membership.role);
  const from = String(formData.get("from") ?? "");
  const to = String(formData.get("to") ?? "");
  if (!from || !to || from === to) redirect("/app/equipo?error=traspaso");
  const members = await membershipsForTenant(tenant.id);
  mustFind(members.find((member) => member.user_sub === from), "traspaso");
  const target = mustFind(
    members.find((member) => member.user_sub === to),
    "traspaso",
  );
  const moved = await tenantDb(tenant).reassignOwner(from, to, target.name);
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    actorEmail: user.email ?? null,
    action: "team.portfolio_transferred",
    entity: "membership",
    entityId: to,
    meta: { from, to, contracts: moved },
  });
  revalidatePath("/app/equipo");
  revalidatePath("/app/contratos");
  redirect(`/app/equipo?traspasados=${moved}`);
}

export async function removeMemberAction(formData: FormData) {
  const { tenant, user, membership } = await requireTenantContext();
  if (membership.role !== "owner") redirect("/app/equipo?error=permiso");
  const sub = String(formData.get("sub") ?? "");
  if (sub === user.sub) redirect("/app/equipo?error=propio");
  // Do not orphan a portfolio: hand it over first.
  if ((await tenantDb(tenant).countByOwner(sub)) > 0) redirect("/app/equipo?error=cartera");
  await removeMember(tenant.id, sub);
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    action: "team.member_removed",
    entity: "membership",
    entityId: sub,
  });
  revalidatePath("/app/equipo");
  redirect("/app/equipo");
}

export async function acceptInviteAction(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const { getSessionUser } = await import("@/lib/auth");
  const { addMember, getTenant } = await import("@/lib/tenants");
  const user = await getSessionUser();
  if (!user) redirect(`/entrar?returnTo=${encodeURIComponent(`/unirse?token=${token}`)}`);

  const invite = await one<{
    token: string;
    tenant_id: string;
    email: string | null;
    role: string;
    office_id: string | null;
    scope: string | null;
    accepted_at: string | null;
  }>(`SELECT * FROM invites WHERE token = ?`, [token]);
  if (!invite || invite.accepted_at) redirect("/app?error=invitacion");

  const tenant = await getTenant(invite.tenant_id);
  if (!tenant) redirect("/app?error=invitacion");

  const role = ["owner", "admin", "agent"].includes(invite.role)
    ? (invite.role as "owner" | "admin" | "agent")
    : "agent";
  await addMember(
    tenant.id,
    user.sub,
    role,
    user.name ?? null,
    user.email ?? null,
    invite.office_id ?? null,
    role === "admin" || invite.scope !== "own" ? "all" : "own",
  );
  await run(`UPDATE invites SET accepted_at = ?, accepted_by = ? WHERE token = ?`, [
    nowIso(),
    user.sub,
    token,
  ]);
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    actorEmail: user.email ?? null,
    action: "team.invite_accepted",
    entity: "membership",
    entityId: user.sub,
  });
  redirect("/app");
}
