import Link from "next/link";

import { Logo } from "@/components/logo";
import { SubmitButton } from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { MIN_PASSWORD, normalizeEmail } from "@/lib/accounts";

import { requestResetAction, resetPasswordAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata = { title: "Recuperar la contraseña" };

const ERRORS: Record<string, string> = {
  codigo: "El código no es válido o ha caducado. Puedes pedir otro.",
  rate: "Espera un minuto antes de pedir otro código.",
  envio: "No se pudo enviar el correo. Inténtalo de nuevo en un minuto.",
  coincide: "Las dos contraseñas no coinciden.",
  password: `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`,
};

export default async function RecuperarPage({
  searchParams,
}: {
  searchParams: Promise<{ paso?: string; email?: string; error?: string; enviado?: string }>;
}) {
  const params = await searchParams;
  const email = normalizeEmail(params.email ?? "");
  const step = params.paso === "2" && email ? 2 : 1;

  return (
    <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ width: "100%", maxWidth: 440 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 22 }}>
          <Logo />
        </div>
        <div className="card" style={{ padding: 28 }}>
          <p className="eyebrow">Recuperar el acceso</p>
          <h1 style={{ fontSize: "1.7rem", margin: "6px 0 8px" }}>
            {step === 1 ? "¿Olvidaste la contraseña?" : "Elige una contraseña nueva"}
          </h1>
          <p className="small muted" style={{ marginBottom: 18 }}>
            {step === 1
              ? "Escribe tu email y te enviaremos un código de 6 dígitos."
              : `Si la cuenta ${email} existe, ya tienes un código en tu correo. Caduca en 10 minutos.`}
          </p>

          {params.error ? (
            <div style={{ marginBottom: 14 }}>
              <Notice tone="danger">{ERRORS[params.error] ?? "No se pudo completar el cambio."}</Notice>
            </div>
          ) : null}
          {params.enviado && !params.error ? (
            <div style={{ marginBottom: 14 }}>
              <Notice tone="info">Si ese email tiene cuenta, el código ya está de camino.</Notice>
            </div>
          ) : null}

          {step === 1 ? (
            <form action={requestResetAction} className="stack-sm">
              <div className="field">
                <label className="label" htmlFor="email">Email</label>
                <input id="email" name="email" className="input" type="email" required autoComplete="email" />
              </div>
              <SubmitButton className="btn btn-accent btn-block" pendingLabel="Enviando…">
                Enviar código
              </SubmitButton>
            </form>
          ) : (
            <form action={resetPasswordAction} className="stack-sm">
              <input type="hidden" name="email" value={email} />
              <div className="field">
                <label className="label" htmlFor="code">Código de 6 dígitos</label>
                <input
                  id="code"
                  name="code"
                  className="input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  style={{ letterSpacing: 6, fontSize: "1.2rem", textAlign: "center" }}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="password">Contraseña nueva *</label>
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
              <SubmitButton className="btn btn-accent btn-block" pendingLabel="Guardando…">
                Cambiar contraseña y entrar
              </SubmitButton>
            </form>
          )}

          <hr className="divider" />
          <p className="tiny center">
            <Link className="link" href={step === 1 ? "/entrar" : "/recuperar"}>
              {step === 1 ? "Volver al acceso" : "Usar otro email"}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
