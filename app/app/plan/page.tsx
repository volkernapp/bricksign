import Link from "next/link";

import { ContactBusinessButton } from "@/components/contact-modal";
import { Card, Notice, PageHeader, PlanBadge, formatDate } from "@/components/ui";
import { requireTenantContext } from "@/lib/auth";
import {
  getPlans,
  formatPrice,
  planAmountCents,
  planFeatures,
  planAllowedTypes,
  type BillingInterval,
} from "@/lib/plans";
import { stripeConfig, tenantStripeIds } from "@/lib/stripe";
import { CONTRACT_TYPES } from "@/lib/contracts";
import { membershipsForTenant } from "@/lib/tenants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Plan y facturación" };

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{
    checkout?: string;
    limit?: string;
    error?: string;
    billing?: string;
  }>;
}) {
  const params = await searchParams;
  const { tenant, plan } = await requireTenantContext();
  // Periodo que se muestra y con el que se contrata: el elegido en la URL o,
  // por defecto, el que ya tiene la suscripción.
  const currentInterval: BillingInterval = tenant.billing_interval === "year" ? "year" : "month";
  const billing: BillingInterval =
    params.billing === "year" || params.billing === "month" ? params.billing : currentInterval;
  const plans = await getPlans();
  const stripe = await stripeConfig();
  // El portal solo tiene sentido con el cliente del modo activo.
  const stripeIds = tenantStripeIds(tenant, stripe.mode);
  const members = await membershipsForTenant(tenant.id);
  const allowed = planAllowedTypes(plan);
  const period = new Date().toISOString().slice(0, 7);
  const usage = tenant.usage_period === period ? tenant.contracts_month : 0;

  return (
    <>
      <PageHeader
        eyebrow="Cuenta"
        title="Plan y facturación"
        description="Gestiona tu suscripción y revisa el consumo del mes."
        action={<PlanBadge plan={plan.id} />}
      />

      {params.checkout === "ok" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok" title="Suscripción actualizada">
            El pago se ha confirmado. El plan se activa en cuanto se registra la operación; si acabas de pagar,
            recarga en unos segundos.
          </Notice>
        </div>
      ) : null}
      {params.checkout === "cancel" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="warn">Has cancelado el proceso de pago. No se ha realizado ningún cargo.</Notice>
        </div>
      ) : null}
      {params.checkout === "changed" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok" title="Plan actualizado">
            El cambio se ha aplicado a la misma suscripción. Stripe prorratea lo que ya habías pagado en
            la próxima factura; no se ha creado una segunda suscripción.
          </Notice>
        </div>
      ) : null}
      {params.checkout === "period_end" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="info" title="Baja programada">
            La suscripción se cancelará al final del periodo que ya has pagado. Hasta entonces mantienes el
            plan actual; después, el espacio pasa al plan Gratis y los contratos firmados siguen disponibles.
          </Notice>
        </div>
      ) : null}
      {params.error ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger" title="No se pudo completar el cambio">
            {params.error}
          </Notice>
        </div>
      ) : null}
      {params.limit ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="warn">
            Ese modelo de contrato está incluido en Premium y Agencia. Puedes cambiar de plan aquí abajo.
          </Notice>
        </div>
      ) : null}
      {stripe.mode === "test" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="info" title="Modo de prueba">
            Esta instalación cobra en modo de prueba de Stripe: los pagos se simulan y no se cobra dinero real.
          </Notice>
        </div>
      ) : null}
      {!stripe.configured ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="warn" title="Cobros no activados">
            El cobro aún no está activado en la plataforma: faltan la clave secreta o el signing secret del
            webhook. Escríbenos y lo activamos; mientras tanto, los cambios de plan no pueden procesarse.
          </Notice>
        </div>
      ) : null}

      <div className="grid-2" style={{ alignItems: "start", marginBottom: 20 }}>
        <Card title="Tu plan actual">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <div>
              <p className="strong" style={{ fontSize: "1.1rem" }}>{plan.name}</p>
              <p className="small muted">
                {plan.price_cents === 0
                  ? "0 € / mes"
                  : tenant.billing_interval === "year"
                    ? `${formatPrice(planAmountCents(plan, "year"))} / año + IVA`
                    : `${formatPrice(plan.price_cents)} / mes + IVA`}
              </p>
            </div>
            <div className="center">
              <p className="kpi-value">{usage}</p>
              <p className="kpi-label">contratos este mes</p>
            </div>
          </div>
          <hr className="divider" />
          <div className="stack-sm">
            <div className="row-between">
              <span className="small muted">Límite mensual</span>
              <span className="small strong">{plan.max_contracts_month < 0 ? "Ilimitado" : `${plan.max_contracts_month} contratos`}</span>
            </div>
            <div className="row-between">
              <span className="small muted">Usuarios</span>
              <span className="small strong">{members.length} / {plan.max_users < 0 ? "∞" : plan.max_users}</span>
            </div>
            <div className="row-between">
              <span className="small muted">Firma electrónica</span>
              <span className="small strong">{plan.qualified_signature ? "Incluida" : "No incluida"}</span>
            </div>
            <div className="row-between">
              <span className="small muted">Facturación</span>
              <span className="small strong">
                {plan.price_cents === 0
                  ? "—"
                  : tenant.billing_interval === "year"
                    ? "Anual · 2 meses gratis"
                    : "Mensual"}
              </span>
            </div>
            <div className="row-between">
              <span className="small muted">Renovación</span>
              <span className="small strong">{tenant.current_period_end ? formatDate(tenant.current_period_end) : "—"}</span>
            </div>
          </div>
          {stripeIds.customerId ? (
            <div className="row" style={{ marginTop: 16, gap: 8 }}>
              <form action="/api/stripe/portal" method="post">
                <button type="submit" className="btn btn-ghost" disabled={!stripe.configured}>
                  Gestionar facturación
                </button>
              </form>
            </div>
          ) : null}
        </Card>

        <Card title="Qué incluye cada plan">
          <div className="row" style={{ gap: 8, marginBottom: 12 }} role="group" aria-label="Periodo de facturación">
            <Link
              href="/app/plan?billing=month"
              className={`btn btn-sm ${billing === "month" ? "btn-teal" : "btn-ghost"}`}
              aria-current={billing === "month" ? "true" : undefined}
            >
              Mensual
            </Link>
            <Link
              href="/app/plan?billing=year"
              className={`btn btn-sm ${billing === "year" ? "btn-teal" : "btn-ghost"}`}
              aria-current={billing === "year" ? "true" : undefined}
            >
              Anual · 2 meses gratis
            </Link>
          </div>
          <div className="stack-sm">
            {plans.map((option) => (
              <div
                key={option.id}
                style={{
                  border: `1px solid ${option.id === plan.id ? "var(--teal)" : "var(--line)"}`,
                  borderRadius: 12,
                  padding: 14,
                }}
              >
                <div className="row-between">
                  <strong>{option.name}</strong>
                  <span className="small muted">
                    {option.price_cents === 0
                      ? "0 €"
                      : billing === "year"
                        ? `${formatPrice(planAmountCents(option, "year"))}/año + IVA`
                        : `${formatPrice(option.price_cents)}/mes + IVA`}
                  </span>
                </div>
                <ul className="price-list" style={{ marginTop: 8 }}>
                  {planFeatures(option).slice(0, 4).map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
                {option.id !== plan.id ? (
                  <form action="/api/stripe/checkout" method="post" style={{ marginTop: 10 }}>
                    <input type="hidden" name="plan" value={option.id} />
                    <input type="hidden" name="interval" value={billing} />
                    <button type="submit" className={`btn btn-sm ${option.id === "premium" ? "btn-accent" : "btn-ghost"}`} disabled={!stripe.configured}>
                      {plan.price_cents === 0 && option.price_cents > 0 ? "Activar" : "Cambiar"} a {option.name}
                      {billing === "year" ? " (anual)" : ""}
                    </button>
                  </form>
                ) : (
                  <div style={{ marginTop: 10 }}>
                    <p className="tiny muted">Plan activo</p>
                    {stripeIds.subscriptionId && option.price_cents > 0 && billing !== currentInterval ? (
                      <form action="/api/stripe/checkout" method="post" style={{ marginTop: 8 }}>
                        <input type="hidden" name="plan" value={option.id} />
                        <input type="hidden" name="interval" value={billing} />
                        <button type="submit" className="btn btn-ghost btn-sm" disabled={!stripe.configured}>
                          Pasar a {billing === "year" ? "facturación anual (2 meses gratis)" : "facturación mensual"}
                        </button>
                      </form>
                    ) : null}
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="tiny muted" style={{ marginTop: 12 }}>
            El pago anual cobra doce meses al precio de diez: dos meses gratis. El IVA se añade en la factura.
          </p>
          <div className="row-between" style={{ marginTop: 10, gap: 10 }}>
            <p className="tiny muted" style={{ margin: 0, maxWidth: 360 }}>
              ¿Más volumen, API o MCP? El plan Business arranca en {formatPrice(9900)}/mes + IVA, con volumen y
              condiciones a medida.
            </p>
            <ContactBusinessButton className="btn btn-ghost btn-sm" label="Contactar" />
          </div>
        </Card>
      </div>

      <Card title="Modelos incluidos en tu plan" description="Los contratos no incluidos se desbloquean al cambiar de plan.">
        <div className="grid-4">
          {CONTRACT_TYPES.map((type) => (
            <div key={type.id} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 12 }}>
              <p className="small strong">{type.short}</p>
              <p className="tiny muted" style={{ marginTop: 4 }}>
                {allowed.includes(type.id) ? "Incluido" : "Requiere Premium"}
              </p>
            </div>
          ))}
        </div>
        <p className="tiny muted" style={{ marginTop: 12 }}>
          Los contratos ya creados siguen accesibles aunque cambies a un plan inferior. La firma electrónica se
          incluye en Premium, Agencia y Business. <Link href="/legal/terminos" target="_blank" rel="noopener noreferrer" className="link">Condiciones</Link>
        </p>
      </Card>
    </>
  );
}
