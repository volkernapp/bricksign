import Link from "next/link";
import { redirect } from "next/navigation";

import { Logo } from "@/components/logo";
import { SubmitButton } from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { MIN_PASSWORD } from "@/lib/accounts";
import { getSessionUser, getTenantContext } from "@/lib/auth";

import { registerAccountAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata = { title: "Crear cuenta" };

const ERRORS: Record<string, string> = {
  terminos: "Para crear la cuenta tienes que aceptar los términos de uso y la política de privacidad.",
  coincide: "Las dos contraseñas no coinciden.",
  email: "Escribe un email válido.",
  password: `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`,
  existe: "Ya existe una cuenta con ese email. Entra con tu contraseña o restablécela.",
};

export default async function RegistroPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string; returnTo?: string }>;
}) {
  const params = await searchParams;
  const user = await getSessionUser();
  if (user) {
    const context = await getTenantContext();
    redirect(context ? "/app" : "/onboarding");
  }

  return (
    <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ width: "100%", maxWidth: 460 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 22 }}>
          <Logo />
        </div>
        <div className="card" style={{ padding: 28 }}>
          <p className="eyebrow">Crear cuenta</p>
          <h1 style={{ fontSize: "1.7rem", margin: "6px 0 8px" }}>Tu cuenta de BrickSign</h1>
          <p className="small muted" style={{ marginBottom: 18 }}>
            Te enviaremos un código de 6 dígitos para confirmar que el email es tuyo.
          </p>

          {params.error ? (
            <div style={{ marginBottom: 14 }}>
              <Notice tone="danger">{ERRORS[params.error] ?? "No se pudo crear la cuenta. Revisa los datos."}</Notice>
            </div>
          ) : null}

          <form action={registerAccountAction} className="stack-sm">
            <input type="hidden" name="returnTo" value={params.returnTo ?? "/onboarding"} />
            <div className="field">
              <label className="label" htmlFor="name">Nombre y apellidos</label>
              <input id="name" name="name" className="input" autoComplete="name" />
            </div>
            <div className="field">
              <label className="label" htmlFor="email">Email *</label>
              <input
                id="email"
                name="email"
                className="input"
                type="email"
                required
                autoComplete="email"
                defaultValue={params.email ?? ""}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="password">Contraseña *</label>
              <input
                id="password"
                name="password"
                className="input"
                type="password"
                required
                minLength={MIN_PASSWORD}
                autoComplete="new-password"
              />
              <p className="hint">Al menos {MIN_PASSWORD} caracteres.</p>
            </div>
            <div className="field">
              <label className="label" htmlFor="password2">Repite la contraseña *</label>
              <input
                id="password2"
                name="password2"
                className="input"
                type="password"
                required
                minLength={MIN_PASSWORD}
                autoComplete="new-password"
              />
            </div>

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

            <SubmitButton className="btn btn-accent btn-block" pendingLabel="Creando cuenta…">
              Crear cuenta
            </SubmitButton>
          </form>

          <p className="tiny center" style={{ marginTop: 14 }}>
            ¿Ya tienes cuenta?{" "}
            <Link className="link" href="/entrar">
              Entrar
            </Link>
          </p>
        </div>
        <p className="tiny muted center" style={{ marginTop: 16 }}>
          <Link className="link" href="/">← Volver a la web</Link>
        </p>
      </div>
    </div>
  );
}
