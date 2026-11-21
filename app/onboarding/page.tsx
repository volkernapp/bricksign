import Link from "next/link";
import { redirect } from "next/navigation";

import { Logo } from "@/components/logo";
import { SubmitButton } from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { getSessionUser, getTenantContext } from "@/lib/auth";
import { getPlans, formatPrice } from "@/lib/plans";

import { createWorkspace } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Crear espacio de trabajo" };

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; error?: string }>;
}) {
  const params = await searchParams;
  const user = await getSessionUser();
  if (!user) redirect("/entrar?returnTo=/onboarding");
  const existing = await getTenantContext();
  if (existing) redirect("/app");

  const plans = await getPlans();
  const freePlan = plans.find((plan) => plan.price_cents === 0) ?? null;
  // The landing links here with the plan the visitor picked; it is activated
  // after the workspace exists, from Plan y facturación.
  const requested = plans.find((plan) => plan.id === params.plan && plan.price_cents > 0) ?? null;

  return (
    <div style={{ paddingBlock: 40 }}>
      <div className="container-narrow">
        <Logo />
        <div style={{ marginTop: 26, marginBottom: 18 }}>
          <p className="eyebrow">Paso 1 de 2</p>
          <h1 style={{ fontSize: "clamp(1.8rem, 4vw, 2.4rem)", marginTop: 6 }}>Crea tu espacio de trabajo</h1>
          <p className="lead" style={{ marginTop: 8 }}>
            Hola{user.name ? `, ${user.name.split(" ")[0]}` : ""}. Este espacio agrupará tus contratos, tu equipo
            y tu marca. Los contratos de cada espacio de trabajo se guardan aislados del resto.
          </p>
        </div>

        {params.error ? (
          <div style={{ marginBottom: 16 }}>
            <Notice tone="danger">
              {params.error === "terminos"
                ? "Para crear el espacio de trabajo tienes que aceptar los términos de uso y la política de privacidad."
                : "El nombre del espacio debe tener al menos 2 caracteres."}
            </Notice>
          </div>
        ) : null}

        {requested ? (
          <div style={{ marginBottom: 16 }}>
            <Notice tone="info" title={`Has elegido ${requested.name}`}>
              Crea primero el espacio con el plan Gratis. Al terminar podrás activar {requested.name} por{" "}
              {formatPrice(requested.price_cents)}/mes + IVA desde Plan y facturación, con pago seguro.
            </Notice>
          </div>
        ) : null}

        <form action={createWorkspace} className="card stack">
          <div className="form-grid">
            <div className="field field-span-2">
              <label className="label" htmlFor="name">Nombre del espacio o agencia *</label>
              <input id="name" name="name" className="input" required minLength={2} placeholder="Agencia Inmobiliaria Centro" defaultValue={user.name ? `${user.name}` : ""} />
              <p className="hint">Aparecerá en la cabecera de tus contratos si no indicas otro nombre comercial.</p>
            </div>
            <div className="field">
              <label className="label" htmlFor="cif">CIF / NIF</label>
              <input id="cif" name="cif" className="input" placeholder="B12345678" />
            </div>
            <div className="field">
              <label className="label" htmlFor="phone">Teléfono</label>
              <input id="phone" name="phone" className="input" type="tel" placeholder="+34 600 000 000" />
            </div>
            <div className="field">
              <label className="label" htmlFor="email">Email de contacto</label>
              <input id="email" name="email" className="input" type="email" defaultValue={user.email ?? ""} />
            </div>
            <div className="field">
              <label className="label" htmlFor="address">Dirección fiscal</label>
              <input id="address" name="address" className="input" placeholder="Calle, número, CP, ciudad" />
            </div>
          </div>

          <hr className="divider" />

          <div>
            <p className="label" style={{ marginBottom: 8 }}>Plan inicial</p>
            <div className="card card-flat">
              <div className="row" style={{ gap: 8, alignItems: "center" }}>
                <strong>{freePlan?.name ?? "Gratis"}</strong>
                <span className="badge badge-ok">0 €</span>
              </div>
              <p className="small muted" style={{ marginTop: 6 }}>
                {freePlan && freePlan.max_contracts_month >= 0
                  ? `${freePlan.max_contracts_month} contratos al mes`
                  : "Contratos según plan"}{" "}
                · {freePlan?.max_users === 1 ? "1 usuario" : "equipo"} · sin firma electrónica
              </p>
            </div>
            <p className="tiny muted" style={{ marginTop: 8 }}>
              Los planes de pago se activan después, desde Plan y facturación: primero creas el espacio y
              luego pagas con tarjeta. Así ningún espacio queda activo sin cobro confirmado.
            </p>
          </div>

          <p className="tiny hint">
            Tu espacio se crea con almacenamiento aislado y su propio registro de auditoría desde el primer
            contrato. No hay nada que configurar.
          </p>

          <label className="row" style={{ gap: 8, alignItems: "flex-start" }}>
            <input type="checkbox" name="terms" required style={{ marginTop: 3 }} />
            <span className="small">
              He leído y acepto los{" "}
              <Link className="link" href="/legal/terminos" target="_blank" rel="noopener noreferrer">
                términos de uso
              </Link>{" "}
              y la{" "}
              <Link className="link" href="/legal/privacidad" target="_blank" rel="noopener noreferrer">
                política de privacidad
              </Link>
              .
            </span>
          </label>

          <div className="row-between">
            <p className="tiny muted">
              Podrás cambiar de plan en cualquier momento. Los límites se aplican por espacio de trabajo.
            </p>
            <SubmitButton pendingLabel="Creando espacio…">Crear espacio de trabajo</SubmitButton>
          </div>
        </form>

        <p className="tiny muted center" style={{ marginTop: 18 }}>
          <Link className="link" href="/legal/terminos" target="_blank" rel="noopener noreferrer">Términos de uso</Link>
          {" · "}
          <Link className="link" href="/legal/privacidad" target="_blank" rel="noopener noreferrer">Política de privacidad</Link>
        </p>
      </div>
    </div>
  );
}
