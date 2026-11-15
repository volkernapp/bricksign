import Link from "next/link";
import { redirect } from "next/navigation";

import { Logo } from "@/components/logo";
import { SubmitButton } from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { adminCount, getSessionUser, isSuperadmin } from "@/lib/auth";

import { claimAdminAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Superadministración" };

export default async function ActivarSuperadminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const user = await getSessionUser();
  if (!user) redirect("/entrar?returnTo=/sadmin");
  if (await isSuperadmin(user)) redirect("/sadmin");
  const count = await adminCount();

  return (
    <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ width: "100%", maxWidth: 480 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
          <Logo />
        </div>
        <div className="card">
          <p className="eyebrow">Plataforma</p>
          <h1 style={{ fontSize: "1.5rem", margin: "6px 0 8px" }}>Acceso de superadministración</h1>
          {params.error === "denegado" ? (
            <div style={{ marginBottom: 12 }}>
              <Notice tone="danger">
                No puedes reclamar el acceso: ya existe un superadministrador o tu email no está en la lista
                autorizada.
              </Notice>
            </div>
          ) : null}
          {count === 0 ? (
            <>
              <p className="small muted" style={{ marginBottom: 14 }}>
                Todavía no hay ningún superadministrador. Si eres el responsable de la plataforma, puedes
                reclamar el acceso ahora. Queda registrado en la auditoría y sólo es posible mientras no exista
                ninguno.
              </p>
              <p className="tiny muted" style={{ marginBottom: 14 }}>
                Para restringirlo, define la variable <code>SUPERADMIN_EMAILS</code> con los emails autorizados
                en Sites → Secrets.
              </p>
              <form action={claimAdminAction}>
                <SubmitButton className="btn btn-accent btn-block" pendingLabel="Activando…">
                  Reclamar acceso de superadministrador
                </SubmitButton>
              </form>
            </>
          ) : (
            <Notice tone="warn" title="Acceso restringido">
              Ya existe un superadministrador. Pídele que te añada o configura <code>SUPERADMIN_EMAILS</code> en
              Sites → Secrets con tu email.
            </Notice>
          )}
          <p className="tiny muted center" style={{ marginTop: 16 }}>
            <Link href="/app" className="link">← Volver al portal</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
