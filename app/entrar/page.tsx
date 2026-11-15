import { redirect } from "next/navigation";
import Link from "next/link";

import { Logo } from "@/components/logo";
import { getSessionUser, getTenantContext } from "@/lib/auth";
import { SignInButton } from "@/components/sign-in-button";

export const dynamic = "force-dynamic";

export const metadata = { title: "Entrar" };

export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string; plan?: string }>;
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
          <p className="small muted" style={{ marginBottom: 20 }}>
            Usa tu cuenta de Freebuff (Google, GitHub o Apple). No creamos contraseñas: la identidad la
            verifica el proveedor y nosotros sólo recibimos tu identificador, nombre y email.
          </p>
          <SignInButton returnTo={returnTo} />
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
