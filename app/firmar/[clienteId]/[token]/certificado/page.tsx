import Link from "next/link";

import { PublicShell } from "@/components/public-shell";
import { SubmitButton } from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { prepareCertificateSigning } from "@/lib/signature-engine";
import { getTenant } from "@/lib/tenants";

import { signWithCertificateAction } from "../../../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Firmar con certificado" };

/**
 * Firma con el certificado del firmante (FNMT, DNIe u otro X.509) mediante
 * AutoFirma. La clave privada nunca sale del equipo del firmante: aquí solo
 * se sube la firma CAdES detached que produce AutoFirma.
 */
export default async function CertificateSignPage({
  params,
  searchParams,
}: {
  params: Promise<{ clienteId: string; token: string }>;
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const { clienteId, token } = await params;
  const query = await searchParams;
  const tenant = await getTenant(clienteId);
  const prepared = tenant ? await prepareCertificateSigning(tenant.id, token) : { ok: false as const, error: "Enlace de firma no válido." };
  const solicitudUrl = `/firmar/${clienteId}/${token}/certificado/solicitud`;

  if (!tenant || !prepared.ok) {
    return (
      <PublicShell badge={tenant?.name}>
        <Notice tone="danger" title="No se puede firmar con certificado">
          {prepared.error ?? "Enlace de firma no válido."}
        </Notice>
        <p className="tiny muted" style={{ marginTop: 12 }}>
          <Link href={`/firmar/${clienteId}/${token}`} className="link">
            Volver a la página de firma
          </Link>
        </p>
      </PublicShell>
    );
  }

  return (
    <PublicShell badge={tenant.name}>
      {query.error ? (
        <div style={{ marginBottom: 14 }}>
          <Notice tone="danger">{query.error}</Notice>
        </div>
      ) : null}

      <div className="card" style={{ marginBottom: 16 }}>
        <p className="eyebrow">Firma cualificada</p>
        <h1 style={{ fontSize: "1.4rem", margin: "6px 0 10px" }}>Firmar con tu certificado</h1>
        <p className="small muted" style={{ marginBottom: 12 }}>
          {prepared.contractTitle} · {prepared.signerName}
        </p>
        <div className="row-between">
          <span className="tiny muted">Huella del documento</span>
          <code className="integration-key" style={{ maxWidth: "60%", overflow: "hidden", textOverflow: "ellipsis" }}>
            {prepared.docHash}
          </code>
        </div>
        <div className="row-between" style={{ marginTop: 6 }}>
          <span className="tiny muted">Huella de la solicitud</span>
          <code className="integration-key" style={{ maxWidth: "60%", overflow: "hidden", textOverflow: "ellipsis" }}>
            {prepared.payloadHash}
          </code>
        </div>
      </div>

      <div className="card stack-sm" style={{ marginBottom: 16 }}>
        <p className="card-title">Cómo firmar</p>
        <ol className="small" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.7 }}>
          <li>
            Descarga la <a href={solicitudUrl} className="link" download="solicitud-bricksign.txt">solicitud de firma</a>.
          </li>
          <li>
            Abre <strong>AutoFirma</strong> en tu ordenador, elige <strong>Firmar</strong> y el formato{" "}
            <strong>CAdES</strong> (detached). Selecciona el archivo que acabas de descargar.
          </li>
          <li>Guarda el fichero de firma y súbelo aquí abajo. Debe ser el mismo documento y certificado.</li>
        </ol>
        <p className="tiny muted">
          Tu clave privada no sale de tu equipo ni pasa por BrickSign: solo subimos el archivo de firma y
          comprobamos que cubre exactamente esta solicitud. Sirven los certificados de la FNMT, el DNIe y
          cualquier certificado X.509 válido.
        </p>
        <p className="tiny muted">
          ¿Firmas desde el móvil o sin lector de tarjeta?{" "}
          <Link href={`/firmar/${clienteId}/${token}`} className="link">
            Usa el código de un solo uso
          </Link>{" "}
          en su lugar.
        </p>
      </div>

      <form action={signWithCertificateAction} className="card stack-sm">
        <input type="hidden" name="clienteId" value={tenant.id} />
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="payloadHash" value={prepared.payloadHash ?? ""} />
        <div className="field">
          <label className="label" htmlFor="signature">Fichero de firma (.sig / .p7s)</label>
          <input
            id="signature"
            name="signature"
            type="file"
            className="input"
            accept=".sig,.p7s,.p7,.p7m,application/pkcs7-signature,application/octet-stream"
            required
          />
        </div>
        <label className="checkbox-row">
          <input type="checkbox" name="consent" required />
          <span className="small">
            He leído el documento y acepto firmarlo con mi certificado. La firma quedará registrada en el
            expediente con el titular del certificado y la fecha.
          </span>
        </label>
        <SubmitButton className="btn btn-accent btn-block" pendingLabel="Verificando firma…">
          Enviar firma
        </SubmitButton>
        <p className="tiny muted">
          Se comprueba la huella, la firma criptográfica y la vigencia del certificado. La cadena de confianza
          se muestra tal cual (emisor y número de serie) para que conste en el justificante.
        </p>
      </form>
    </PublicShell>
  );
}
