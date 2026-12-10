import Link from "next/link";
import { redirect } from "next/navigation";

import { Logo } from "@/components/logo";
import { SignInButton } from "@/components/sign-in-button";
import { SubmitButton } from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { getSessionUser, getTenantContext } from "@/lib/auth";

import { signInWithPassword } from "./actions";

export const dynamic = "force-dynamic";

export const metadata = { title: "Entrar" };

export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string; plan?: string; error?: string; email?: string }>;
}) {
  const params = await searchParams;
  const user = await getSessionUser();
  if (user) {
    const context = await getTenantContext();
    redirect(context ? "/app" : "/onboarding");
  }
  const returnTo = params.returnTo?.startsWith("/") ? params.returnTo : "/app";
  const plan = params.plan && ["free", "premium", "agencia"].includes(params.plan) ? params.plan : "free";

  return (
    <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ width: "100%", maxWidth: 440 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 22 }}>
          <Logo />
        </div>
        <div className="card" style={{ padding: 28 }}>
          <p className="eyebrow">Acceso al portal</p>
          <h1 style={{ fontSize: "1.7rem", margin: "6px 0 8px" }}>Entra en BrickSign</h1>
          <p className="small muted" style={{ marginBottom: 18 }}>
            Con tu email y contraseña. Si tu cuenta se creó con Freebuff, también puedes entrar por ahí.
          </p>

          {params.error === "credenciales" ? (
            <div style={{ marginBottom: 14 }}>
              <Notice tone="danger">Email o contraseña incorrectos. Si no recuerdas la contraseña, restablécela abajo.</Notice>
            </div>
          ) : null}

          <form action={signInWithPassword} className="stack-sm">
            <input type="hidden" name="returnTo" value={returnTo} />
            <div className="field">
              <label className="label" htmlFor="email">Email</label>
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
              <label className="label" htmlFor="password">Contraseña</label>
              <input
                id="password"
                name="password"
                className="input"
                type="password"
                required
                autoComplete="current-password"
              />
            </div>
            <SubmitButton className="btn btn-accent btn-block" pendingLabel="Entrando…">
              Entrar
            </SubmitButton>
          </form>

          <p className="tiny center" style={{ marginTop: 14 }}>
            <Link className="link" href="/recuperar">
              He olvidado mi contraseña
            </Link>
          </p>

          <hr className="divider" />

          <p className="small" style={{ marginBottom: 12 }}>
            ¿Todavía no tienes cuenta?{" "}
            <Link className="link" href="/registro">
              Crear una cuenta
            </Link>
          </p>

          <p className="tiny muted center" style={{ margin: "14px 0 10px" }}>o entra con</p>
          <SignInButton returnTo={returnTo} className="btn btn-ghost btn-block" />

          <hr className="divider" />
          <p className="tiny muted">
            Al continuar aceptas los{" "}
            <Link className="link" href="/legal/terminos" target="_blank" rel="noopener noreferrer">
              términos de uso
            </Link>{" "}
            y la{" "}
            <Link className="link" href="/legal/privacidad" target="_blank" rel="noopener noreferrer">
              política de privacidad
            </Link>
            .
          </p>
        </div>
        <p className="tiny muted center" style={{ marginTop: 16 }}>
          Plan seleccionado: <strong>{plan === "free" ? "Gratis" : plan === "premium" ? "Premium" : "Agencia"}</strong>{" "}
          · puedes cambiarlo después
        </p>
        <p className="tiny center" style={{ marginTop: 8 }}>
          <Link className="link" href="/">← Volver a la web</Link>
        </p>
      </div>
    </div>
  );
}
