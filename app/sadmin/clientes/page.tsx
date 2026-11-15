import Link from "next/link";

import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Notice, PageHeader, StatusBadge, formatDate } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { getPlans } from "@/lib/plans";
import { listTenants } from "@/lib/tenants";
import { integrationStatus } from "@/lib/integrations";

import { createTenantAdminAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clientes" };

export default async function TenantsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireSuperadmin();
  const params = await searchParams;
  const tenants = await listTenants();
  const plans = await getPlans(false);
  const cloudflare = await integrationStatus("cloudflare");
  const period = new Date().toISOString().slice(0, 7);

  return (
    <>
      <PageHeader
        eyebrow="Plataforma"
        title="Clientes"
        description="Cada cliente tiene su propio espacio de contratos, usuarios y plan. Los datos contractuales no se comparten entre clientes."
      />

      {params.error ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">No se pudo completar la operación. Revisa el nombre del cliente.</Notice>
        </div>
      ) : null}

      <Card title="Crear cliente" description="El propietario real puede unirse después con el enlace de invitación.">
        <form action={createTenantAdminAction} className="stack-sm">
          <div className="form-grid">
            <div className="field">
              <label className="label" htmlFor="name">Nombre *</label>
              <input id="name" name="name" className="input" required placeholder="Agencia Inmobiliaria Norte" />
            </div>
            <div className="field">
              <label className="label" htmlFor="owner_email">Email del propietario</label>
              <input id="owner_email" name="owner_email" type="email" className="input" placeholder="propietario@agencia.es" />
            </div>
            <div className="field">
              <label className="label" htmlFor="plan_id">Plan</label>
              <select id="plan_id" name="plan_id" className="select" defaultValue="free">
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>{plan.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label">Aislamiento</label>
              <label className="checkbox-row" style={{ marginTop: 6 }}>
                <input type="checkbox" name="dedicated" disabled={!cloudflare.ready} />
                <span className="small">
                  Base de datos D1 dedicada
                  {!cloudflare.ready ? <span className="hint" style={{ display: "block" }}>Configura Cloudflare en Integraciones</span> : null}
                </span>
              </label>
            </div>
          </div>
          <div className="row-between">
            <p className="tiny muted">El cliente se crea activo con el plan seleccionado.</p>
            <SubmitButton className="btn btn-accent" pendingLabel="Creando…">Crear cliente</SubmitButton>
          </div>
        </form>
      </Card>

      <div style={{ marginTop: 18 }}>
        <Card title={`Todos los clientes (${tenants.length})`}>
          {tenants.length === 0 ? (
            <p className="small muted">Todavía no hay clientes.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Plan</th>
                    <th>Estado</th>
                    <th>Usuarios</th>
                    <th>Consumo mes</th>
                    <th>Almacenamiento</th>
                    <th>Creado</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {tenants.map((tenant) => (
                    <tr key={tenant.id}>
                      <td>
                        <Link href={`/sadmin/clientes/${tenant.id}`} style={{ textDecoration: "none" }}>
                          <strong style={{ display: "block" }}>{tenant.name}</strong>
                          <span className="tiny muted">{tenant.slug}</span>
                        </Link>
                      </td>
                      <td><Badge tone={tenant.plan_id === "free" ? "neutral" : "orange"}>{tenant.plan_id}</Badge></td>
                      <td><StatusBadge status={tenant.status} /></td>
                      <td className="small">{tenant.users}</td>
                      <td className="small">
                        {tenant.usage_period === period ? tenant.contracts_month : 0}
                        {tenant.subscription_status ? <span className="tiny muted"> · {tenant.subscription_status}</span> : null}
                      </td>
                      <td className="tiny">{tenant.d1_mode === "dedicated" ? "Base de datos propia" : "Aislamiento propio"}</td>
                      <td className="tiny muted">{formatDate(tenant.created_at)}</td>
                      <td style={{ textAlign: "right" }}>
                        <Link href={`/sadmin/clientes/${tenant.id}`} className="link small">Gestionar</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
