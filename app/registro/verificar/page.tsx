import Link from "next/link";
import { redirect } from "next/navigation";

import { Logo } from "@/components/logo";
import { SubmitButton } from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { normalizeEmail } from "@/lib/accounts";
import { LEGAL_ENTITY } from "@/lib/legal-entity";

import { resendVerificationAction, verifyEmailAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata = { title: "Confirma tu email" };

const ERRORS: Record<string, string> = {
  codigo: "El código no es válido o ha caducado. Puedes pedir otro.",
  rate: "Espera un minuto antes de pedir otro código.",
  envio: "No se pudo enviar el correo. Inténtalo de nuevo en un minuto.",
  correo: `Ahora mismo no podemos enviar correos. Escríbenos a ${LEGAL_ENTITY.email} y lo resolvemos.`,
};

export default async function VerificarPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string; enviado?: string; returnTo?: string }>;
}) {
  const params = await searchParams;
  const email = normalizeEmail(params.email ?? "");
  if (!email) redirect("/registro");
  // Afirmar "hemos enviado el código" junto al error de envío confunde.
  const sendFailed = params.error === "envio" || params.error === "correo";

  return (
    <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ width: "100%", maxWidth: 440 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 22 }}>
          <Logo />
        </div>
        <div className="card" style={{ padding: 28 }}>
          <p className="eyebrow">Confirma tu email</p>
          <h1 style={{ fontSize: "1.7rem", margin: "6px 0 8px" }}>Revisa tu correo</h1>
          <p className="small muted" style={{ marginBottom: 18 }}>
            {sendFailed ? (
              <>
                No hemos podido enviar el código a <strong>{email}</strong>.
              </>
            ) : (
              <>
                Hemos enviado un código de 6 dígitos a <strong>{email}</strong>. Caduca en 10 minutos.
              </>
            )}
          </p>

          {params.error ? (
            <div style={{ marginBottom: 14 }}>
              <Notice tone="danger">{ERRORS[params.error] ?? "No se pudo confirmar el código."}</Notice>
            </div>
          ) : null}
          {params.enviado ? (
            <div style={{ marginBottom: 14 }}>
              <Notice tone="info">Te hemos enviado un código nuevo.</Notice>
            </div>
          ) : null}

          <form action={verifyEmailAction} className="stack-sm">
            <input type="hidden" name="email" value={email} />
            <input type="hidden" name="returnTo" value={params.returnTo ?? "/onboarding"} />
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
                autoFocus
                style={{ letterSpacing: 6, fontSize: "1.2rem", textAlign: "center" }}
              />
            </div>
            <SubmitButton className="btn btn-accent btn-block" pendingLabel="Confirmando…">
              Confirmar cuenta
            </SubmitButton>
          </form>

          <hr className="divider" />
          <form action={resendVerificationAction} className="row" style={{ gap: 8, alignItems: "center" }}>
            <input type="hidden" name="email" value={email} />
            <p className="tiny muted" style={{ margin: 0 }}>¿No llega el correo?</p>
            <SubmitButton className="btn btn-ghost btn-sm" pendingLabel="Enviando…">
              Enviar otro código
            </SubmitButton>
          </form>
        </div>
        <p className="tiny center" style={{ marginTop: 16 }}>
          <Link className="link" href="/registro">Cambiar de email</Link>
        </p>
      </div>
    </div>
  );
}
