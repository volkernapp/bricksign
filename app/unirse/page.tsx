import { redirect } from "next/navigation";

import { Logo } from "@/components/logo";
import { SubmitButton } from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { getSessionUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { getTenant } from "@/lib/tenants";

import { acceptInviteAction } from "@/app/app/equipo/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Unirse a un espacio" };

export default async function UnirsePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const token = params.token ?? "";
  if (!token) redirect("/app");
  const user = await getSessionUser();
  if (!user) redirect(`/entrar?returnTo=${encodeURIComponent(`/unirse?token=${token}`)}`);

  const invite = await one<{ token: string; tenant_id: string; email: string | null; role: string; accepted_at: string | null }>(
    `SELECT * FROM invites WHERE token = ?`,
    [token],
  );
  const tenant = invite ? await getTenant(invite.tenant_id) : null;

  return (
    <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ width: "100%", maxWidth: 460 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
          <Logo />
        </div>
        <div className="card">
          {!invite || invite.accepted_at || !tenant ? (
            <Notice tone="warn" title="Invitación no válida">
              Este enlace ya se ha usado o ha sido revocado. Pide al propietario del espacio que genere uno
              nuevo desde Equipo.
            </Notice>
          ) : (
            <>
              <p className="eyebrow">Invitación</p>
              <h1 style={{ fontSize: "1.5rem", margin: "6px 0 8px" }}>Unirte a {tenant.name}</h1>
              <p className="small muted" style={{ marginBottom: 14 }}>
                {invite.email ? `Invitación para ${invite.email}. ` : ""}
                Entrarás como <strong>{invite.role === "admin" ? "administrador" : "agente"}</strong> y podrás
                crear contratos dentro de este espacio. Tus datos personales no se comparten con otros
                espacios de trabajo.
              </p>
              <form action={acceptInviteAction}>
                <input type="hidden" name="token" value={invite.token} />
                <SubmitButton className="btn btn-accent btn-block" pendingLabel="Uniéndome…">
                  Aceptar invitación
                </SubmitButton>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
