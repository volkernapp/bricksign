import Link from "next/link";

import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Notice, PageHeader, formatDate } from "@/components/ui";
import { requireTenantContext } from "@/lib/auth";
import { all } from "@/lib/db";
import { membershipsForTenant } from "@/lib/tenants";
import { getAppOrigin } from "@/lib/env";

import { createInviteAction, removeMemberAction, revokeInviteAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Equipo" };

interface InviteRow {
  token: string;
  email: string | null;
  role: string;
  created_at: string;
}

export default async function EquipoPage({
  searchParams,
}: {
  searchParams: Promise<{ invitado?: string; error?: string }>;
}) {
  const params = await searchParams;
  const { tenant, plan, membership, user } = await requireTenantContext();
  const members = await membershipsForTenant(tenant.id);
  const invites = await all<InviteRow>(
    `SELECT token, email, role, created_at FROM invites WHERE tenant_id = ? AND accepted_at IS NULL ORDER BY created_at DESC`,
    [tenant.id],
  ).catch(() => []);
  const origin = await getAppOrigin();
  const seatsLeft = plan.max_users > 0 ? plan.max_users - members.length - invites.length : Infinity;
  const errors: Record<string, string> = {
    limite: "Has alcanzado el número de usuarios de tu plan. Mejora el plan para añadir más.",
    email: "Introduce un email válido.",
    rol: "Rol no válido.",
    permiso: "Tu rol no permite gestionar el equipo.",
    propio: "No puedes eliminarte a ti mismo del espacio.",
  };

  return (
    <>
      <PageHeader
        eyebrow="Cuenta"
        title="Equipo"
        description={`Usuarios con acceso a este espacio de trabajo. Plan ${plan.name}: ${
          plan.max_users > 0 ? `${members.length} de ${plan.max_users} usuarios` : "usuarios ilimitados"
        }.`}
        action={<Link href="/app/plan" className="btn btn-ghost btn-sm">Cambiar plan</Link>}
      />

      {params.error ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">{errors[params.error] ?? "No se pudo completar la acción."}</Notice>
        </div>
      ) : null}
      {params.invitado ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok" title="Invitación creada">
            Comparte este enlace con la persona invitada. Caduca cuando se acepta o se revoca:
            <br />
            <code className="integration-key" style={{ display: "inline-block", marginTop: 6, wordBreak: "break-all" }}>
              {origin}/unirse?token={params.invitado}
            </code>
          </Notice>
        </div>
      ) : null}

      <div className="grid-2" style={{ alignItems: "start" }}>
        <Card title="Miembros" description="Los roles determinan quién puede gestionar equipo, planes y contratos.">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Persona</th>
                  <th>Rol</th>
                  <th>Alta</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <strong style={{ display: "block" }}>{member.name ?? "Sin nombre"}</strong>
                      <span className="tiny muted">{member.email ?? member.user_sub.slice(0, 12)}</span>
                    </td>
                    <td>
                      <Badge tone={member.role === "owner" ? "orange" : member.role === "admin" ? "teal" : "neutral"}>
                        {member.role === "owner" ? "Propietario" : member.role === "admin" ? "Administrador" : "Agente"}
                      </Badge>
                    </td>
                    <td className="small muted">{formatDate(member.created_at)}</td>
                    <td style={{ textAlign: "right" }}>
                      {membership.role === "owner" && member.user_sub !== user.sub ? (
                        <form action={removeMemberAction}>
                          <input type="hidden" name="sub" value={member.user_sub} />
                          <button type="submit" className="btn btn-quiet btn-sm">Quitar</button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="stack">
          <Card
            title="Invitar a un usuario"
            description={
              Number.isFinite(seatsLeft)
                ? `Quedan ${Math.max(0, seatsLeft)} plazas en tu plan.`
                : "Tu plan permite usuarios ilimitados."
            }
          >
            <form action={createInviteAction} className="stack-sm">
              <div className="field">
                <label className="label" htmlFor="email">Email</label>
                <input id="email" name="email" type="email" className="input" required placeholder="compañero@agencia.es" />
              </div>
              <div className="field">
                <label className="label" htmlFor="role">Rol</label>
                <select id="role" name="role" className="select" defaultValue="agent">
                  <option value="agent">Agente · crea y gestiona contratos</option>
                  <option value="admin">Administrador · también gestiona el equipo</option>
                </select>
              </div>
              <SubmitButton className="btn btn-accent" pendingLabel="Creando invitación…">
                Crear enlace de invitación
              </SubmitButton>
              <p className="tiny muted">
                La persona invitada entra con su cuenta de Freebuff. No se crean contraseñas ni se comparten
                credenciales.
              </p>
            </form>
          </Card>

          {invites.length ? (
            <Card title="Invitaciones pendientes">
              <div className="stack-sm">
                {invites.map((invite) => (
                  <div key={invite.token} className="row-between" style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "9px 11px" }}>
                    <div style={{ minWidth: 0 }}>
                      <p className="small strong">{invite.email}</p>
                      <p className="tiny muted">{invite.role === "admin" ? "Administrador" : "Agente"} · {formatDate(invite.created_at)}</p>
                    </div>
                    <form action={revokeInviteAction}>
                      <input type="hidden" name="token" value={invite.token} />
                      <button type="submit" className="btn btn-quiet btn-sm">Revocar</button>
                    </form>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
