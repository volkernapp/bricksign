import Link from "next/link";

import { PublicShell } from "@/components/public-shell";
import { SubmitButton } from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { docTitle } from "@/lib/doc-lang";
import { SIGN_COPY, localizeSignError } from "@/lib/sign-ui";
import { prepareCertificateSigning, signatureRequestLanguage } from "@/lib/signature-engine";
import { getTenant } from "@/lib/tenants";

import { signWithCertificateAction } from "../../../actions";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ clienteId: string; token: string }>;
}) {
  const { clienteId, token } = await params;
  const lang = await signatureRequestLanguage(clienteId, token);
  return { title: SIGN_COPY[lang].certHeading };
}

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
  const prepared = tenant
    ? await prepareCertificateSigning(tenant.id, token)
    : { ok: false as const, error: "Enlace de firma no válido." };
  const lang = "language" in prepared && prepared.language ? prepared.language : "es";
  const t = SIGN_COPY[lang];
  const solicitudUrl = `/firmar/${clienteId}/${token}/certificado/solicitud`;
  const localizedError = localizeSignError(lang, query.error);
  const headingTitle =
    lang !== "es" && prepared.ok && prepared.contractType
      ? docTitle(prepared.contractType, lang)
      : prepared.ok
        ? prepared.contractTitle
        : undefined;

  if (!tenant || !prepared.ok) {
    return (
      <PublicShell badge={tenant?.name} tagline={t.portalTagline}>
        <Notice tone="danger" title={t.cannotTitle}>
          {localizeSignError(lang, prepared.error) ?? t.errorGeneric}
        </Notice>
        <p className="tiny muted" style={{ marginTop: 12 }}>
          <Link href={`/firmar/${clienteId}/${token}`} className="link">
            {t.backToSign}
          </Link>
        </p>
      </PublicShell>
    );
  }

  return (
    <PublicShell badge={tenant.name} tagline={t.portalTagline}>
      {localizedError ? (
        <div style={{ marginBottom: 14 }}>
          <Notice tone="danger">{localizedError}</Notice>
        </div>
      ) : null}

      {prepared.timestampReady === false ? (
        <div style={{ marginBottom: 14 }}>
          <Notice tone="warn" title={t.tsaTitle}>
            {t.tsaText}
          </Notice>
        </div>
      ) : null}

      <div className="card" style={{ marginBottom: 16 }}>
        <p className="eyebrow">{t.certEyebrow}</p>
        <h1 style={{ fontSize: "1.4rem", margin: "6px 0 10px" }}>{t.certHeading}</h1>
        <p className="small muted" style={{ marginBottom: 12 }}>
          {headingTitle} · {prepared.signerName}
        </p>
        <div className="row-between">
          <span className="tiny muted">{t.documentFingerprint}</span>
          <code className="integration-key" style={{ maxWidth: "60%", overflow: "hidden", textOverflow: "ellipsis" }}>
            {prepared.docHash}
          </code>
        </div>
        <div className="row-between" style={{ marginTop: 6 }}>
          <span className="tiny muted">{t.requestHashLabel}</span>
          <code className="integration-key" style={{ maxWidth: "60%", overflow: "hidden", textOverflow: "ellipsis" }}>
            {prepared.payloadHash}
          </code>
        </div>
      </div>

      <div className="card stack-sm" style={{ marginBottom: 16 }}>
        <p className="card-title">{t.howTitle}</p>
        <ol className="small" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.7 }}>
          <li>
            {t.stepDownloadBefore}
            <a href={solicitudUrl} className="link" download="solicitud-bricksign.txt">
              {t.downloadLink}
            </a>
            .
          </li>
          <li>{t.step2("AutoFirma", "CAdES")}</li>
          <li>{t.step3}</li>
        </ol>
        <p className="tiny muted">{t.certNote}</p>
        <p className="tiny muted">
          {t.mobileText}{" "}
          <Link href={`/firmar/${clienteId}/${token}`} className="link">
            {t.mobileLink}
          </Link>{" "}
          {t.useCode}
        </p>
      </div>

      <form action={signWithCertificateAction} className="card stack-sm">
        <input type="hidden" name="clienteId" value={tenant.id} />
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="payloadHash" value={prepared.payloadHash ?? ""} />
        <div className="field">
          <label className="label" htmlFor="signature">{t.fileLabel}</label>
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
          <span className="small">{t.certConsent}</span>
        </label>
        <SubmitButton className="btn btn-accent btn-block" pendingLabel={t.verifying}>
          {t.sendSignature}
        </SubmitButton>
        <p className="tiny muted">{t.certNote2}</p>
      </form>
    </PublicShell>
  );
}
