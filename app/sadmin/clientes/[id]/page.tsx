import Link from "next/link";
import { notFound } from "next/navigation";

import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Kpi, Notice, PageHeader, StatusBadge, formatDateTime } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { getAppOrigin } from "@/lib/env";
import { formatPrice, getPlans } from "@/lib/plans";
import { membershipsForTenant, getTenant, tenantDb } from "@/lib/tenants";

import {
  activatePlanAction,
  inviteOwnerAction,
  provisionDedicatedAction,
  recalculateUsageAction,
  updateTenantAdminAction,
} from "../../actions";

export const dynamic = "force-dynamic";

const OK_NOTICES: Record<string, string> = {
  db: "Base de datos propia creada y vinculada.",
  usage: "Consumo recalculado.",
  plan: "Plan activado manualmente y registrado en la auditoría.",
};

export default async function TenantDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string; invite?: string }>;
}) {
  await requireSuperadmin();
  const { id } = await params;
  const query = await searchParams;
  const tenant = await getTenant(id);
  if (!tenant) notFound();

  const plans = await getPlans(false);
  const currentPlan = plans.find((plan) => plan.id === tenant.plan_id);
  const members = await membershipsForTenant(tenant.id);
  const db = tenantDb(tenant);
  const stats = await db.stats().catch(() => ({ total: 0, signed: 0, draft: 0, month: 0 }));
  const contracts = await db.list(8).catch(() => []);
  const origin = await getAppOrigin();

  return (
    <>
      <PageHeader
        eyebrow={`Cliente · ${tenant.slug}`}
        title={tenant.name}
        description={`Creado el ${formatDateTime(tenant.created_at)} · propietario técnico ${tenant.owner_sub.slice(0, 12)}…`}
        action={
          <div className="row" style={{ gap: 8 }}>
            <StatusBadge status={tenant.status} />
            <Link href="/sadmin/clientes" className="btn btn-ghost btn-sm">Volver</Link>
          </div>
        }
      />

      {query.ok ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">{OK_NOTICES[query.ok] ?? "Cambios guardados."}</Notice>
        </div>
      ) : null}
      {query.error ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">{query.error.length > 24 ? query.error : "No se pudo completar la operación."}</Notice>
        </div>
      ) : null}
      {query.invite ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="info" title="Enlace de invitación del propietario">
            <code className="integration-key" style={{ wordBreak: "break-all" }}>
              {origin}/unirse?token={query.invite}
            </code>
          </Notice>
        </div>
      ) : null}

      <div className="grid-4" style={{ marginBottom: 18 }}>
        <Kpi label="Contratos totales" value={stats.total} />
        <Kpi label="Firmados" value={stats.signed} />
        <Kpi label="Este mes" value={stats.month} />
        <Kpi label="Usuarios" value={members.length} />
      </div>

      <div className="grid-2" style={{ alignItems: "start", marginBottom: 18 }}>
        <Card title="Configuración del cliente">
          <form action={updateTenantAdminAction} className="stack-sm">
            <input type="hidden" name="id" value={tenant.id} />
            <div className="field">
              <label className="label" htmlFor="name">Nombre</label>
              <input id="name" name="name" className="input" defaultValue={tenant.name} />
            </div>
            <div className="grid-2" style={{ gap: 10 }}>
              <div className="field">
                {/* El plan se cambia solo en «Activación manual del plan»: ahí
                    queda el motivo, la fecha y el responsable. */}
                <span className="label">Plan</span>
                <p className="small" style={{ margin: "6px 0 0" }}>
                  <strong>{currentPlan?.name ?? tenant.plan_id}</strong>
                  <span className="tiny muted" style={{ display: "block" }}>
                    Se cambia en «Activación manual del plan»
                  </span>
                </p>
              </div>
              <div className="field">
                <label className="label" htmlFor="status">Estado</label>
                <select id="status" name="status" className="select" defaultValue={tenant.status}>
                  <option value="active">Activo</option>
                  <option value="suspended">Suspendido</option>
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="brand_color">Color principal</label>
                <input id="brand_color" name="brand_color" type="color" className="input" style={{ height: 40, padding: 4 }} defaultValue={tenant.brand_color} />
              </div>
              <div className="field">
                <label className="label" htmlFor="brand_accent">Color de acento</label>
                <input id="brand_accent" name="brand_accent" type="color" className="input" style={{ height: 40, padding: 4 }} defaultValue={tenant.brand_accent} />
              </div>
            </div>
            <div className="row-between">
              <span className="tiny muted">Suscripción: {tenant.subscription_status ?? "sin Stripe"}</span>
              <SubmitButton className="btn btn-accent btn-sm" pendingLabel="Guardando…">Guardar</SubmitButton>
            </div>
          </form>

          <hr className="divider" />

          <div className="stack-sm">
            <div className="row-between">
              <span className="small muted">Almacenamiento</span>
              <Badge tone={tenant.d1_mode === "dedicated" ? "ok" : "neutral"}>
                {tenant.d1_mode === "dedicated" ? `Base propia · ${tenant.d1_name ?? tenant.d1_id}` : "Aislamiento propio"}
              </Badge>
            </div>
            {tenant.d1_mode === "shared" ? (
              <form action={provisionDedicatedAction}>
                <input type="hidden" name="id" value={tenant.id} />
                <SubmitButton className="btn btn-ghost btn-sm btn-block" pendingLabel="Aprovisionando…">
                  Crear base de datos propia
                </SubmitButton>
              </form>
            ) : null}
            <form action={recalculateUsageAction}>
              <input type="hidden" name="id" value={tenant.id} />
              <button type="submit" className="btn btn-quiet btn-sm">Recalcular consumo del mes</button>
            </form>
          </div>
        </Card>

        <div className="stack">
          <Card
            title="Activación manual del plan"
            description="Activa o cambia el plan sin cobro ni checkout: cortesías, demos y cuentas piloto. Queda registrado con fecha, responsable y motivo."
          >
            <form action={activatePlanAction} className="stack-sm">
              <input type="hidden" name="id" value={tenant.id} />
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field">
                  <label className="label" htmlFor="grant_plan_id">Plan a activar</label>
                  <select
                    id="grant_plan_id"
                    name="plan_id"
                    className="select"
                    defaultValue={tenant.plan_id}
                  >
                    {plans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name} · {formatPrice(plan.price_cents)}/mes
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="grant_note">Motivo (opcional)</label>
                  <input
                    id="grant_note"
                    name="note"
                    className="input"
                    maxLength={240}
                    placeholder="Cortesía demo · 3 meses"
                  />
                </div>
              </div>
              <div className="row-between">
                <span className="tiny muted">
                  {tenant.plan_granted_at
                    ? `Última activación manual: ${formatDateTime(tenant.plan_granted_at)} · ${tenant.plan_granted_by ?? "sin responsable"}${tenant.plan_granted_note ? ` · ${tenant.plan_granted_note}` : ""}`
                    : "Sin activaciones manuales previas."}
                </span>
                <SubmitButton className="btn btn-teal btn-sm" pendingLabel="Activando…">
                  Activar plan
                </SubmitButton>
              </div>
            </form>
          </Card>

          <Card title="Usuarios" description="Miembros con acceso al espacio.">
            {members.length === 0 ? (
              <p className="small muted">Sin usuarios.</p>
            ) : (
              <div className="stack-sm">
                {members.map((member) => (
                  <div key={member.id} className="row-between" style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "8px 11px" }}>
                    <div style={{ minWidth: 0 }}>
                      <p className="small strong">{member.name ?? "Sin nombre"}</p>
                      <p className="tiny muted">{member.email ?? member.user_sub.slice(0, 16)}</p>
                    </div>
                    <Badge tone={member.role === "owner" ? "orange" : "teal"}>{member.role}</Badge>
                  </div>
                ))}
              </div>
            )}
            <hr className="divider" />
            <form action={inviteOwnerAction} className="stack-sm">
              <input type="hidden" name="id" value={tenant.id} />
              <div className="field">
                <label className="label" htmlFor="email">Invitar propietario o gestor</label>
                <input id="email" name="email" type="email" className="input" placeholder="persona@agencia.es" required />
              </div>
              <SubmitButton className="btn btn-teal btn-sm" pendingLabel="Generando…">
                Generar enlace de invitación
              </SubmitButton>
            </form>
          </Card>

          <Card title="Últimos contratos" description="Sólo lectura; el contenido pertenece al tenant.">
            {contracts.length === 0 ? (
              <p className="small muted">Sin contratos.</p>
            ) : (
              <div className="stack-sm">
                {contracts.map((contract) => (
                  <div key={contract.id} className="row-between" style={{ borderBottom: "1px solid #f0ebe1", paddingBottom: 6 }}>
                    <div style={{ minWidth: 0 }}>
                      <p className="small">{contract.title}</p>
                      <p className="tiny muted">{formatDateTime(contract.created_at)}</p>
                    </div>
                    <StatusBadge status={contract.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
