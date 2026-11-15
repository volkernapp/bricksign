"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { audit } from "@/lib/audit";
import { requireTenantContext } from "@/lib/auth";
import { newId, nowIso, one, run } from "@/lib/db";
import { membershipsForTenant, removeMember } from "@/lib/tenants";

export async function createInviteAction(formData: FormData) {
  const { tenant, plan, user, membership } = await requireTenantContext();
  if (membership.role === "agent") redirect("/app/equipo?error=permiso");

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "agent");
  if (!email.includes("@")) redirect("/app/equipo?error=email");
  if (!["admin", "agent"].includes(role)) redirect("/app/equipo?error=rol");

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
    `INSERT INTO invites (token, tenant_id, email, role, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [token, tenant.id, email, role, user.sub, nowIso()],
  );
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    actorEmail: user.email ?? null,
    action: "team.invited",
    entity: "invite",
    entityId: token,
    meta: { email, role },
  });
  revalidatePath("/app/equipo");
  redirect(`/app/equipo?invitado=${token}`);
}

export async function revokeInviteAction(formData: FormData) {
  const { tenant, user } = await requireTenantContext();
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

export async function removeMemberAction(formData: FormData) {
  const { tenant, user, membership } = await requireTenantContext();
  if (membership.role !== "owner") redirect("/app/equipo?error=permiso");
  const sub = String(formData.get("sub") ?? "");
  if (sub === user.sub) redirect("/app/equipo?error=propio");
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

  const invite = await one<{ token: string; tenant_id: string; email: string | null; role: string; accepted_at: string | null }>(
    `SELECT * FROM invites WHERE token = ?`,
    [token],
  );
  if (!invite || invite.accepted_at) redirect("/app?error=invitacion");

  const tenant = await getTenant(invite.tenant_id);
  if (!tenant) redirect("/app?error=invitacion");

  const role = ["owner", "admin", "agent"].includes(invite.role)
    ? (invite.role as "owner" | "admin" | "agent")
    : "agent";
  await addMember(tenant.id, user.sub, role, user.name ?? null, user.email ?? null);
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
