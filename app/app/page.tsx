import Link from "next/link";

import { Card, Kpi, Notice, PageHeader, StatusBadge, formatDate } from "@/components/ui";
import { filterPortfolio, portfolioScope } from "@/lib/access";
import { requireTenantContext } from "@/lib/auth";
import { CONTRACT_TYPES } from "@/lib/contracts";
import { planAllowedTypes } from "@/lib/plans";
import { CURATED_QUERIES } from "@/lib/boe";
import { membershipsForTenant, tenantDb } from "@/lib/tenants";
import { formatPrice } from "@/lib/plans";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel" };

export default async function DashboardPage() {
  const context = await requireTenantContext();
  const { tenant, plan, user, membership } = context;
  const db = tenantDb(tenant);
  const scopedToOwn = portfolioScope(context) === "own";
  const stats = await db
    .stats(scopedToOwn ? user.sub : undefined)
    .catch(() => ({ total: 0, signed: 0, draft: 0, month: 0 }));
  const contracts = filterPortfolio(context, await db.list(6).catch(() => []));
  const members = await membershipsForTenant(tenant.id);
  const allowed = planAllowedTypes(plan);
  const limit = plan.max_contracts_month;
  const usage = tenant.usage_period === new Date().toISOString().slice(0, 7) ? tenant.contracts_month : 0;
  const usagePct = limit > 0 ? Math.min(100, Math.round((usage / limit) * 100)) : 0;
  const needsVerification = plan.id === "free" && tenant.subscription_status !== "verified";

  return (
    <>
      <PageHeader
        eyebrow={`${membership.role === "owner" ? "Propietario" : membership.role} · ${user.name ?? user.email ?? ""}`}
        title={`Hola${user.name ? `, ${user.name.split(" ")[0]}` : ""}`}
        description="Este es el estado de tu espacio de contratación. Crea un contrato guiado, revisa las firmas o consulta la normativa aplicable."
        action={
          <Link href="/app/contratos/nuevo" className="btn btn-accent">
            Nuevo contrato
          </Link>
        }
      />

      {needsVerification ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="warn" title="Verifica tu cuenta para activar el plan Gratis">
            El plan Gratis requiere verificar un método de pago con un cargo de 0 €. No se realiza ningún cobro.{" "}
            <Link href="/app/plan?verificar=1" className="link">Verificar ahora</Link>
          </Notice>
        </div>
      ) : null}

      <div className="grid-4" style={{ marginBottom: 18 }}>
        <Kpi label="Contratos este mes" value={usage} hint={limit > 0 ? `Límite del plan: ${limit}` : "Ilimitados"} />
        <Kpi label="Firmados" value={stats.signed} hint="Con sello de integridad" />
        <Kpi label="Borradores" value={stats.draft} hint="Pendientes de completar" />
        <Kpi label="Usuarios" value={members.length} hint={plan.max_users > 0 ? `Máximo ${plan.max_users}` : "Ilimitados"} />
      </div>

      <div className="grid-2" style={{ alignItems: "start", marginBottom: 18 }}>
        <Card
          title="Crear contrato guiado"
          description="Elige el modelo: el formulario cambia según el caso y las cláusulas se redactan con la norma aplicable."
          action={<Link href="/app/contratos/nuevo" className="link small">Ver todos</Link>}
        >
          <div className="grid-2" style={{ gap: 10 }}>
            {CONTRACT_TYPES.map((type) => {
              const enabled = allowed.includes(type.id);
              return (
                <Link
                  key={type.id}
                  href={enabled ? `/app/contratos/nuevo/${type.id}` : "/app/plan"}
                  className={`type-card${enabled ? "" : " disabled"}`}
                  style={{ padding: 14 }}
                >
                  <span className="badge badge-teal" style={{ alignSelf: "flex-start" }}>{type.badge}</span>
                  <strong style={{ fontSize: ".94rem" }}>{type.label}</strong>
                  <span className="tiny muted">
                    {enabled ? "Formulario guiado" : "Disponible en Premium"}
                  </span>
                </Link>
              );
            })}
          </div>
        </Card>

        <Card title="Consumo del plan" action={<Link href="/app/plan" className="link small">Gestionar</Link>}>
          <div className="row-between" style={{ marginBottom: 6 }}>
            <span className="small strong">{plan.name}</span>
            <span className="small muted">
              {plan.price_cents === 0 ? "0 €" : `${formatPrice(plan.price_cents)}/mes`}
            </span>
          </div>
          <div style={{ height: 8, borderRadius: 999, background: "#eee6d8", overflow: "hidden", marginBottom: 8 }}>
            <div
              style={{
                height: "100%",
                width: `${limit > 0 ? Math.max(4, usagePct) : 12}%`,
                background: usagePct >= 100 ? "var(--danger)" : "var(--teal)",
              }}
            />
          </div>
          <p className="tiny muted" style={{ marginBottom: 14 }}>
            {limit > 0 ? `${usage} de ${limit} contratos este mes` : `${usage} contratos este mes · sin límite`}
            {" · "}
            {plan.qualified_signature ? "firma electrónica incluida" : "sin firma digital"}
          </p>
          <hr className="divider" />
          <p className="label" style={{ marginBottom: 8 }}>Normativa más consultada</p>
          <div className="stack-sm">
            {CURATED_QUERIES.slice(0, 3).map((item) => (
              <Link
                key={item.query}
                href={`/app/legislacion?q=${encodeURIComponent(item.query)}`}
                className="row-between"
                style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "8px 11px", textDecoration: "none" }}
              >
                <span className="small">{item.label}</span>
                <span className="tiny muted">BOE ↗</span>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <Card
        title="Últimos contratos"
        description="Los contratos firmados quedan bloqueados y no pueden modificarse ni eliminarse."
        action={<Link href="/app/contratos" className="link small">Ver todos</Link>}
      >
        {contracts.length === 0 ? (
          <div className="center" style={{ padding: "28px 0" }}>
            <p className="strong">Todavía no hay contratos</p>
            <p className="small muted" style={{ margin: "6px auto 14px", maxWidth: 380 }}>
              Crea tu primer contrato con el formulario guiado. Tardarás menos de tres minutos.
            </p>
            <Link href="/app/contratos/nuevo" className="btn btn-accent btn-sm">Crear contrato</Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Contrato</th>
                  <th>Estado</th>
                  <th>Creado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {contracts.map((contract) => (
                  <tr key={contract.id}>
                    <td>
                      <Link href={`/app/contratos/${contract.id}`} style={{ textDecoration: "none" }}>
                        <strong style={{ display: "block" }}>{contract.title}</strong>
                        <span className="tiny muted">{contract.id.slice(0, 8).toUpperCase()}</span>
                      </Link>
                    </td>
                    <td><StatusBadge status={contract.status} /></td>
                    <td className="small muted">{formatDate(contract.created_at)}</td>
                    <td style={{ textAlign: "right" }}>
                      <Link href={`/app/contratos/${contract.id}`} className="link small">Abrir</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
