import { SubmitButton } from "@/components/submit-button";
import { Card, Notice, PageHeader } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { CONTRACT_TYPES } from "@/lib/contracts";
import { getPlans, planAllowedTypes, planFeatures } from "@/lib/plans";
import { platformStats } from "@/lib/tenants";

import { updatePlanAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Planes y costes" };

export default async function PlanesPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  await requireSuperadmin();
  const params = await searchParams;
  const plans = await getPlans(false);
  const stats = await platformStats();

  return (
    <>
      <PageHeader
        eyebrow="Plataforma"
        title="Planes y costes"
        description="Define precios, límites y funcionalidades de cada plan. Los cambios se aplican a los clientes de forma inmediata."
      />

      {params.ok ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">Plan actualizado.</Notice>
        </div>
      ) : null}
      {params.error ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">No se pudo actualizar el plan.</Notice>
        </div>
      ) : null}

      <div style={{ marginBottom: 16 }}>
        <Notice tone="info">
          MRR estimado actual: <strong>{(stats.mrr / 100).toFixed(2)} €</strong> ·{" "}
          {stats.byPlan.map((entry) => `${entry.plan}: ${entry.count}`).join(" · ") || "sin clientes"}
        </Notice>
      </div>

      <div className="grid-2" style={{ alignItems: "start" }}>
        {plans.map((plan) => {
          const allowed = planAllowedTypes(plan);
          return (
            <Card
              key={plan.id}
              title={`Plan ${plan.name}`}
              description={`${plan.price_cents / 100} € · ${plan.max_contracts_month < 0 ? "ilimitado" : `${plan.max_contracts_month}/mes`}`}
            >
              <form action={updatePlanAction} className="stack-sm">
                <input type="hidden" name="id" value={plan.id} />
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label className="label" htmlFor={`name-${plan.id}`}>Nombre</label>
                    <input id={`name-${plan.id}`} name="name" className="input" defaultValue={plan.name} />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor={`price-${plan.id}`}>Precio (€/mes + IVA)</label>
                    <input id={`price-${plan.id}`} name="price" className="input" type="number" step="0.01" min="0" defaultValue={(plan.price_cents / 100).toFixed(2)} />
                  </div>
                </div>
                <div className="field">
                  <label className="label" htmlFor={`tagline-${plan.id}`}>Descripción corta</label>
                  <input id={`tagline-${plan.id}`} name="tagline" className="input" defaultValue={plan.tagline ?? ""} />
                </div>
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label className="label" htmlFor={`contracts-${plan.id}`}>Contratos/mes (-1 ilimitado)</label>
                    <input id={`contracts-${plan.id}`} name="max_contracts_month" className="input" type="number" defaultValue={plan.max_contracts_month} />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor={`users-${plan.id}`}>Usuarios (-1 ilimitado)</label>
                    <input id={`users-${plan.id}`} name="max_users" className="input" type="number" defaultValue={plan.max_users} />
                  </div>
                </div>
                <div className="row" style={{ gap: 14 }}>
                  <label className="checkbox-row">
                    <input type="checkbox" name="qualified_signature" defaultChecked={Boolean(plan.qualified_signature)} />
                    <span className="small">Firma electrónica</span>
                  </label>
                  <label className="checkbox-row">
                    <input type="checkbox" name="branding" defaultChecked={Boolean(plan.branding)} />
                    <span className="small">Marca propia</span>
                  </label>
                  <label className="checkbox-row">
                    <input type="checkbox" name="api_access" defaultChecked={Boolean(plan.api_access)} />
                    <span className="small">API / MCP</span>
                  </label>
                  <label className="checkbox-row">
                    <input type="checkbox" name="active" defaultChecked={Boolean(plan.active)} />
                    <span className="small">Visible</span>
                  </label>
                </div>
                <div className="field">
                  <label className="label">Modelos incluidos</label>
                  <div className="stack-sm">
                    {CONTRACT_TYPES.map((type) => (
                      <label key={type.id} className="checkbox-row">
                        <input type="checkbox" name="allowed_types" value={type.id} defaultChecked={allowed.includes(type.id)} />
                        <span className="small">{type.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label className="label" htmlFor={`features-${plan.id}`}>Ventajas (una por línea)</label>
                  <textarea id={`features-${plan.id}`} name="features" className="textarea" defaultValue={planFeatures(plan).join("\n")} />
                </div>
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label className="label" htmlFor={`stripe-${plan.id}`}>Stripe Price ID (opcional)</label>
                    <input id={`stripe-${plan.id}`} name="stripe_price_id" className="input" defaultValue={plan.stripe_price_id ?? ""} placeholder="price_…" />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor={`cost-${plan.id}`}>Nota de coste</label>
                    <input id={`cost-${plan.id}`} name="cost_note" className="input" defaultValue={plan.cost_note ?? ""} />
                  </div>
                </div>
                <SubmitButton className="btn btn-accent btn-sm" pendingLabel="Guardando…">
                  Guardar plan {plan.name}
                </SubmitButton>
              </form>
            </Card>
          );
        })}
      </div>
    </>
  );
}
