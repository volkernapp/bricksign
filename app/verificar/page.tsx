import { redirect } from "next/navigation";

import { PublicShell } from "@/components/public-shell";
import { SubmitButton } from "@/components/submit-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verificar un documento" };

export default async function VerificarPage({
  searchParams,
}: {
  searchParams: Promise<{ codigo?: string }>;
}) {
  const { codigo } = await searchParams;
  const code = codigo?.trim().toUpperCase();
  if (code) redirect(`/verificar/${encodeURIComponent(code)}`);

  return (
    <PublicShell>
      <div className="card">
        <p className="eyebrow">Comprobación pública</p>
        <h1 style={{ fontSize: "1.6rem", margin: "6px 0 8px" }}>Verificar un contrato firmado</h1>
        <p className="small muted" style={{ marginBottom: 18 }}>
          Introduce el código que aparece en el documento (formato <code>BS-XXXX-XXXX</code>) para comprobar
          que el contenido no se ha modificado y que las firmas son válidas.
        </p>
        <form action="/verificar" method="get" className="stack-sm">
          <div className="field">
            <label className="label" htmlFor="codigo">Código de verificación</label>
            <input
              id="codigo"
              name="codigo"
              className="input"
              placeholder="BS-ABCD-2345"
              required
              autoComplete="off"
              style={{ letterSpacing: "0.2em", textTransform: "uppercase" }}
            />
          </div>
          <SubmitButton className="btn btn-accent" pendingLabel="Comprobando…">
            Comprobar
          </SubmitButton>
        </form>
        <p className="tiny muted" style={{ marginTop: 14 }}>
          La comprobación recalcula la huella SHA-256 del documento y valida cada firma ECDSA con la clave
          pública registrada. No se muestran los datos personales de las partes.
        </p>
      </div>
    </PublicShell>
  );
}
