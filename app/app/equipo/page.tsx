import Link from "next/link";

import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Notice, PageHeader, formatDate } from "@/components/ui";
import { requireTenantContext } from "@/lib/auth";
import { all } from "@/lib/db";
import { listOffices, membershipsForTenant, tenantDb } from "@/lib/tenants";
import { getAppOrigin } from "@/lib/env";

import {
  createInviteAction,
  createOfficeAction,
  removeMemberAction,
  revokeInviteAction,
  transferPortfolioAction,
  updateAccessAction,
} from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Equipo" };

interface InviteRow {
  token: string;
  email: string | null;
  role: string;
  created_at: string;
}

const ROLE_LABEL: Record<string, string> = {
  owner: "Propietario",
  admin: "Administrador",
  agent: "Agente",
};

export default async function EquipoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const { tenant, plan, membership, user } = await requireTenantContext();
  const members = await membershipsForTenant(tenant.id);
  const offices = await listOffices(tenant.id);
  const invites = await all<InviteRow>(
    `SELECT token, email, role, created_at FROM invites WHERE tenant_id = ? AND accepted_at IS NULL ORDER BY created_at DESC`,
    [tenant.id],
  ).catch(() => []);
  const origin = await getAppOrigin();
  const seatsLeft = plan.max_users > 0 ? plan.max_users - members.length - invites.length : Infinity;
  const officeName = new Map(offices.map((office) => [office.id, office.name]));
  const canManage = membership.role !== "agent";
  const db = tenantDb(tenant);
  const portfolios = await Promise.all(
    members.map(async (member) => ({
      sub: member.user_sub,
      contracts: await db.countByOwner(member.user_sub).catch(() => 0),
    })),
  );
  const portfolioCount = new Map(portfolios.map((row) => [row.sub, row.contracts]));

  const errors: Record<string, string> = {
    limite: "Has alcanzado el número de usuarios de tu plan. Mejora el plan para añadir más.",
    email: "Introduce un email válido.",
    rol: "Rol no válido.",
    permiso: "Tu rol no permite gestionar el equipo.",
    propio: "No puedes eliminarte a ti mismo del espacio.",
    cartera: "Ese usuario aún tiene contratos. Traspasa su cartera antes de quitarlo.",
    traspaso: "Elige dos personas distintas para el traspaso.",
    oficina: "Indica un nombre de oficina de al menos dos letras.",
    miembro: "Ese usuario ya no pertenece al equipo.",
    propietario: "El propietario del espacio siempre ve toda la cartera.",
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
      {params.acceso ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">Acceso actualizado.</Notice>
        </div>
      ) : null}
      {params.oficina === "creada" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">Oficina creada. Ya puedes asignarle personas.</Notice>
        </div>
      ) : null}
      {params.traspasados ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok" title="Cartera traspasada">
            {params.traspasados} contrato(s) han pasado al nuevo responsable. Las firmas y la evidencia se
            conservan.
          </Notice>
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
        <div className="stack">
          <Card title="Miembros" description="El rol decide quién gestiona el equipo; la cartera, qué contratos ve.">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Persona</th>
                    <th>Rol</th>
                    <th>Sede</th>
                    <th>Cartera</th>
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
                          {ROLE_LABEL[member.role] ?? member.role}
                        </Badge>
                      </td>
                      <td className="small muted">
                        {member.office_id ? (officeName.get(member.office_id) ?? "—") : "—"}
                      </td>
                      <td className="small muted">
                        {member.role === "agent" && member.scope === "own"
                          ? `Solo la suya · ${portfolioCount.get(member.user_sub) ?? 0}`
                          : `Toda la cartera · ${portfolioCount.get(member.user_sub) ?? 0}`}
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

          {canManage ? (
            <Card
              title="Oficinas"
              description="Varias sedes bajo la misma agencia. Los contratos siguen en un único espacio."
            >
              <div className="stack-sm">
                {offices.length ? (
                  offices.map((office) => (
                    <div
                      key={office.id}
                      className="row-between"
                      style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "9px 11px" }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <p className="small strong">{office.name}</p>
                        <p className="tiny muted">{office.address ?? "Sin dirección"}</p>
                      </div>
                      <span className="tiny muted">
                        {members.filter((member) => member.office_id === office.id).length} persona(s)
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="small muted">Todavía no hay oficinas: crea la primera abajo.</p>
                )}
                <form action={createOfficeAction} className="stack-sm">
                  <div className="field">
                    <label className="label" htmlFor="office-name">Nombre</label>
                    <input id="office-name" name="name" className="input" required placeholder="Sede Valencia" />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="office-address">Dirección</label>
                    <input id="office-address" name="address" className="input" placeholder="Calle, número, ciudad" />
                  </div>
                  <SubmitButton className="btn btn-ghost" pendingLabel="Creando…">Añadir oficina</SubmitButton>
                </form>
              </div>
            </Card>
          ) : null}

          {canManage ? (
            <Card
              title="Acceso por persona"
              description="«Solo la suya» limita al agente a los contratos que crea; administradores y propietario ven siempre todo."
            >
              <div className="stack-sm">
                {members
                  .filter((member) => member.role !== "owner")
                  .map((member) => (
                    <form
                      key={member.id}
                      action={updateAccessAction}
                      className="stack-sm"
                      style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "9px 11px" }}
                    >
                      <input type="hidden" name="sub" value={member.user_sub} />
                      <p className="small strong">{member.name ?? member.email ?? member.user_sub.slice(0, 12)}</p>
                      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                        <select name="office" className="select" defaultValue={member.office_id ?? ""} style={{ maxWidth: 200 }}>
                          <option value="">Sin sede</option>
                          {offices.map((office) => (
                            <option key={office.id} value={office.id}>{office.name}</option>
                          ))}
                        </select>
                        <select name="scope" className="select" defaultValue={member.scope ?? "all"} style={{ maxWidth: 200 }}>
                          <option value="all">Toda la cartera</option>
                          <option value="own">Solo la suya</option>
                        </select>
                        <button type="submit" className="btn btn-quiet btn-sm">Guardar</button>
                      </div>
                    </form>
                  ))}
                {members.length <= 1 ? <p className="small muted">Solo estás tú en el espacio.</p> : null}
              </div>
            </Card>
          ) : null}
        </div>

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
              <div className="field">
                <label className="label" htmlFor="invite-office">Oficina</label>
                <select id="invite-office" name="office" className="select" defaultValue="">
                  <option value="">Sin sede</option>
                  {offices.map((office) => (
                    <option key={office.id} value={office.id}>{office.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="invite-scope">Cartera visible</label>
                <select id="invite-scope" name="scope" className="select" defaultValue="all">
                  <option value="all">Toda la cartera del espacio</option>
                  <option value="own">Solo sus propios contratos</option>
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
                      <p className="tiny muted">{ROLE_LABEL[invite.role] ?? invite.role} · {formatDate(invite.created_at)}</p>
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

          {canManage && members.length > 1 ? (
            <Card
              title="Traspaso de cartera"
              description="Cuando alguien deja la agencia, pasa sus contratos a otra persona: se conservan firmas, evidencia y sello."
            >
              <form action={transferPortfolioAction} className="stack-sm">
                <div className="field">
                  <label className="label" htmlFor="transfer-from">Desde</label>
                  <select id="transfer-from" name="from" className="select" required defaultValue="">
                    <option value="" disabled>Persona que sale</option>
                    {members.map((member) => (
                      <option key={member.id} value={member.user_sub}>
                        {member.name ?? member.email ?? member.user_sub.slice(0, 12)} ·{" "}
                        {portfolioCount.get(member.user_sub) ?? 0} contratos
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="transfer-to">Hacia</label>
                  <select id="transfer-to" name="to" className="select" required defaultValue="">
                    <option value="" disabled>Nuevo responsable</option>
                    {members.map((member) => (
                      <option key={member.id} value={member.user_sub}>
                        {member.name ?? member.email ?? member.user_sub.slice(0, 12)}
                      </option>
                    ))}
                  </select>
                </div>
                <SubmitButton className="btn btn-ghost" pendingLabel="Traspasando…">Traspasar cartera</SubmitButton>
                <p className="tiny muted">
                  El traspaso no reescribe los contratos ya firmados: solo cambia quién los tiene en cartera.
                </p>
              </form>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
