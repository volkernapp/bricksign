import Link from "next/link";

import { Badge, Card, Kpi, Notice, PageHeader, formatDateTime, money } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { listAudit } from "@/lib/audit";
import { listIntegrations } from "@/lib/integrations";
import { mailjetConfig } from "@/lib/mailjet";
import { getPlans } from "@/lib/plans";
import { stripeConfig } from "@/lib/stripe";
import { listTenants, platformStats } from "@/lib/tenants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel de plataforma" };

export default async function SadminHomePage() {
  await requireSuperadmin();
  const stats = await platformStats();
  const tenants = await listTenants();
  const integrations = await listIntegrations();
  const plans = await getPlans(false);
  const recent = await listAudit(12);
  // Mailjet y Stripe ya no se configuran en /sadmin: su estado sale de Secrets.
  const mailjet = await mailjetConfig();
  const stripe = await stripeConfig();
  const readiness = [
    { label: "Mailjet", ready: mailjet.configured },
    { label: "Stripe", ready: stripe.configured },
    {
      label: "Cloudflare",
      ready: integrations.find((integration) => integration.id === "cloudflare")?.configured ?? false,
    },
  ];
  const missing = readiness.filter((item) => !item.ready);

  return (
    <>
      <PageHeader
        eyebrow="Plataforma"
        title="Panel de control"
        description="Estado global de BrickSign: clientes, planes, ingresos recurrentes e integraciones."
        action={<Link href="/sadmin/clientes" className="btn btn-accent">Gestionar clientes</Link>}
      />

      <div className="grid-4" style={{ marginBottom: 18 }}>
        <Kpi label="Clientes" value={stats.tenants} hint={`${stats.users} usuarios`} />
        <Kpi label="Contratos del mes" value={stats.contracts} hint={`${stats.signed} firmas registradas`} />
        <Kpi label="MRR estimado" value={money(stats.mrr)} hint="Suma de planes activos" />
        <Kpi
          label="Integraciones listas"
          value={`${readiness.length - missing.length}/${readiness.length}`}
          hint="Mailjet, Stripe, Cloudflare"
        />
      </div>

      {missing.length ? (
        <div style={{ marginBottom: 18 }}>
          <Notice tone="warn" title="Integraciones pendientes">
            {missing.map((item) => item.label).join(" · ")}.{" "}
            <Link href="/sadmin/integraciones" className="link">Configurar ahora</Link>
          </Notice>
        </div>
      ) : (
        <div style={{ marginBottom: 18 }}>
          <Notice tone="ok">Todas las integraciones están configuradas.</Notice>
        </div>
      )}

      <div className="grid-2" style={{ alignItems: "start", marginBottom: 18 }}>
        <Card title="Clientes recientes" action={<Link href="/sadmin/clientes" className="link small">Ver todos</Link>}>
          {tenants.length === 0 ? (
            <p className="small muted">Aún no hay clientes. Crea el primero desde la sección Clientes.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Plan</th>
                    <th>Usuarios</th>
                    <th>Contratos</th>
                  </tr>
                </thead>
                <tbody>
                  {tenants.slice(0, 6).map((tenant) => (
                    <tr key={tenant.id}>
                      <td>
                        <Link href={`/sadmin/clientes/${tenant.id}`} style={{ textDecoration: "none" }}>
                          <strong style={{ display: "block" }}>{tenant.name}</strong>
                          <span className="tiny muted">{tenant.slug}</span>
                        </Link>
                      </td>
                      <td><Badge tone={tenant.plan_id === "free" ? "neutral" : "orange"}>{tenant.plan_id}</Badge></td>
                      <td className="small">{tenant.users}</td>
                      <td className="small">{tenant.usage_period === new Date().toISOString().slice(0, 7) ? tenant.contracts_month : 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Distribución por plan">
          <div className="stack-sm">
            {plans.map((plan) => {
              const count = stats.byPlan.find((entry) => entry.plan === plan.id)?.count ?? 0;
              const pct = stats.tenants ? Math.round((count / stats.tenants) * 100) : 0;
              return (
                <div key={plan.id}>
                  <div className="row-between" style={{ marginBottom: 4 }}>
                    <span className="small">{plan.name}</span>
                    <span className="tiny muted">{count} · {pct}%</span>
                  </div>
                  <div style={{ height: 6, background: "#eee6d8", borderRadius: 999, overflow: "hidden" }}>
                    <div style={{ width: `${Math.max(2, pct)}%`, height: "100%", background: plan.id === "free" ? "#b9c6cc" : "var(--teal)" }} />
                  </div>
                </div>
              );
            })}
          </div>
          <hr className="divider" />
          <p className="tiny muted">
            Los precios y límites se editan en{" "}
            <Link href="/sadmin/planes" className="link">Planes y costes</Link>.
          </p>
        </Card>
      </div>

      <Card title="Actividad reciente" description="Registro de auditoría con hash encadenado." action={<Link href="/sadmin/auditoria" className="link small">Auditoría completa</Link>}>
        {recent.length === 0 ? (
          <p className="small muted">Sin actividad registrada todavía.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Acción</th>
                  <th>Actor</th>
                  <th>Entidad</th>
                  <th>Fecha</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((entry) => {
                  const row = entry as Record<string, string>;
                  return (
                    <tr key={row.id}>
                      <td className="small strong">{row.action}</td>
                      <td className="small muted">{row.actor_email ?? "sistema"}</td>
                      <td className="tiny muted">{row.entity ?? "—"}</td>
                      <td className="tiny muted">{formatDateTime(row.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
