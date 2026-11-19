import Link from "next/link";

import { PublicShell } from "@/components/public-shell";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Notice } from "@/components/ui";
import { renderContract } from "@/lib/contract-service";
import { getContractType } from "@/lib/contracts";
import { docLang, docTitle } from "@/lib/doc-lang";
import { sha256Hex } from "@/lib/hash";
import { SIGN_COPY, localizeSignError } from "@/lib/sign-ui";
import { getSeal, signatureRequestLanguage } from "@/lib/signature-engine";
import { getTenant, tenantDb } from "@/lib/tenants";
import { isUploadedContract } from "@/lib/tenant-db";

import { signDocumentAction, submitIdentityAction } from "../../actions";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ clienteId: string; token: string }>;
}) {
  const { clienteId, token } = await params;
  const lang = await signatureRequestLanguage(clienteId, token);
  return { title: SIGN_COPY[lang].signButton };
}

function formatWhen(locale: string, value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Chrome for the signing page. With ?embed=1 it renders inside a portal's
 * iframe without logo or header, so the portal can show "firmar" in place.
 */
function Frame({
  embed,
  badge,
  tagline,
  children,
}: {
  embed: boolean;
  badge?: string;
  tagline?: string;
  children: any;
}) {
  if (embed) return <div className="embed-shell">{children}</div>;
  return (
    <PublicShell badge={badge} tagline={tagline}>
      {children}
    </PublicShell>
  );
}

export default async function FirmarPage({
  params,
  searchParams,
}: {
  params: Promise<{ clienteId: string; token: string }>;
  searchParams: Promise<{ ok?: string; error?: string; embed?: string; identidad?: string }>;
}) {
  const { clienteId, token } = await params;
  const query = await searchParams;
  const embed = query.embed === "1";
  const tenant = await getTenant(clienteId);
  const db = tenant ? tenantDb(tenant) : null;
  const request = db ? await db.getSignatureRequestByToken(await sha256Hex(token)) : null;
  const contract = request && db ? await db.get(request.contract_id) : null;

  // Unknown workspace, unknown token and a deleted contract are one single
  // state: the link cannot be used.
  if (!tenant || !db || !request || !contract) {
    const t = SIGN_COPY.es;
    return (
      <Frame embed={embed} badge={tenant?.name} tagline={t.portalTagline}>
        <Notice tone="danger" title={t.invalidTitle}>
          {t.invalidText}
        </Notice>
      </Frame>
    );
  }

  const isPdf = isUploadedContract(contract);
  const values = (() => {
    if (isPdf) return {} as Record<string, string>;
    try {
      return JSON.parse(contract.data) as Record<string, string>;
    } catch {
      return {} as Record<string, string>;
    }
  })();
  const lang = docLang(values);
  const t = SIGN_COPY[lang];
  const type = getContractType(contract.type);
  const displayTitle =
    isPdf || lang === "es" || !type
      ? contract.title
      : `${docTitle(type.id, lang)} · ${values.inmueble_municipio || values.inmueble_direccion || ""}`;

  const { html, docHash } = await renderContract(tenant, contract);
  const pdfUrl = `/firmar/${tenant.id}/${token}/documento`;
  const seal = contract.immutable ? await getSeal(tenant.id, contract.id) : null;
  const identity = await db.getIdentityCheckByRequest(request.id);
  const expired = Date.parse(request.expires_at) < Date.now();
  // Signing order: this party waits for every earlier turn still pending.
  const queue = await db.listSignatureRequests(contract.id);
  const turnTotal = queue.filter((item) => item.status !== "replaced").length;
  const pendingBefore = queue.find(
    (item) => item.status === "pending" && Number(item.signing_order ?? 1) < Number(request.signing_order ?? 1),
  );
  const localizedError = localizeSignError(lang, query.error);
  const partyKindLabel =
    request.party_kind === "guarantor" ? t.guarantor : request.party_kind === "witness" ? t.witness : "";

  if (request.status === "signed" || query.ok) {
    return (
      <Frame embed={embed} badge={tenant.name} tagline={t.portalTagline}>
        <div className="card" style={{ textAlign: "center" }}>
          <p className="eyebrow">{t.signedEyebrow}</p>
          <h1 style={{ fontSize: "1.6rem", margin: "8px 0 10px" }}>{t.signedTitle}</h1>
          <p className="small muted" style={{ marginBottom: 16 }}>
            {t.signedText(request.signer_name)}
          </p>
          <div className="signature-status" style={{ textAlign: "left", marginBottom: 16 }}>
            <span className="pulse-dot" />
            <div>
              <strong>{request.signer_name}</strong>
              <p className="tiny muted">
                {request.signer_email} · {formatWhen(t.locale, request.signed_at)}
              </p>
            </div>
          </div>
          {seal ? (
            <div style={{ textAlign: "left" }}>
              <p className="tiny muted">{t.sealLabel}</p>
              <p className="strong mono" style={{ marginBottom: 10 }}>{seal}</p>
              <Link href={`/verificar/${seal}`} className="btn btn-teal btn-block">
                {t.verifyButton}
              </Link>
            </div>
          ) : (
            <p className="tiny muted">{t.closeText}</p>
          )}
        </div>
      </Frame>
    );
  }

  return (
    <Frame embed={embed} badge={tenant.name} tagline={t.portalTagline}>
      {localizedError ? (
        <div style={{ marginBottom: 14 }}>
          <Notice tone="danger">{localizedError}</Notice>
        </div>
      ) : null}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div>
            <p className="eyebrow">{t.pendingEyebrow}</p>
            <h1 style={{ fontSize: "1.4rem", marginTop: 4 }}>{displayTitle}</h1>
          </div>
          <Badge tone={expired ? "danger" : "warn"}>{expired ? t.expiredBadge : t.pendingBadge}</Badge>
        </div>
        <div className="stack-sm">
          <div className="row-between">
            <span className="tiny muted">{t.signer}</span>
            <span className="small">{request.signer_name}</span>
          </div>
          <div className="row-between">
            <span className="tiny muted">{t.verifiedEmail}</span>
            <span className="small">{request.signer_email}</span>
          </div>
          <div className="row-between">
            <span className="tiny muted">{t.turn}</span>
            <span className="small">
              {t.turnValue(Number(request.signing_order ?? 1), turnTotal)}
              {partyKindLabel ? ` · ${partyKindLabel}` : ""}
            </span>
          </div>
          <div className="row-between">
            <span className="tiny muted">{t.documentFingerprint}</span>
            <code className="integration-key" style={{ maxWidth: "55%", overflow: "hidden", textOverflow: "ellipsis" }}>
              {docHash}
            </code>
          </div>
        </div>
      </div>

      {expired ? (
        <Notice tone="warn" title={t.expiredTitle}>
          {t.expiredText}
        </Notice>
      ) : pendingBefore ? (
        <Notice tone="warn" title={t.orderTitle}>
          {t.orderText(pendingBefore.signer_name)}
        </Notice>
      ) : (
        <form action={signDocumentAction} className="card stack-sm">
          <input type="hidden" name="clienteId" value={tenant.id} />
          <input type="hidden" name="token" value={token} />
          <div className="field">
            <label className="label" htmlFor="otp">{t.otpLabel}</label>
            <input
              id="otp"
              name="otp"
              className="input"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              placeholder="123456"
              autoComplete="one-time-code"
              style={{ letterSpacing: "0.4em", fontSize: "1.2rem", textAlign: "center" }}
            />
            <p className="hint">{t.otpHint(request.signer_email)}</p>
          </div>
          <label className="checkbox-row">
            <input type="checkbox" name="consent" required />
            <span className="small">{t.consent(request.signer_email)}</span>
          </label>
          <SubmitButton className="btn btn-accent btn-block" pendingLabel={t.signing ?? "…"}>
            {t.signButton}
          </SubmitButton>
          <p className="tiny muted">{t.signatureNote}</p>
        </form>
      )}

      {!expired && !pendingBefore ? (
        <div className="card" style={{ marginTop: 16 }}>
          <p className="card-title" style={{ marginBottom: 6 }}>{t.certTitle}</p>
          <p className="small muted" style={{ marginBottom: 10 }}>{t.certText}</p>
          <Link
            href={`/firmar/${tenant.id}/${token}/certificado`}
            className="btn btn-ghost btn-sm"
          >
            {t.certButton}
          </Link>
        </div>
      ) : null}

      {query.identidad === "enviada" ? (
        <div style={{ marginTop: 16 }}>
          <Notice tone="ok" title={t.identitySentTitle}>
            {t.identitySentText}
          </Notice>
        </div>
      ) : null}

      <div className="card" style={{ marginTop: 16 }}>
        <div className="row-between" style={{ marginBottom: 8 }}>
          <p className="card-title" style={{ margin: 0 }}>{t.identityTitle}</p>
          <Badge
            tone={identity?.status === "verified" ? "ok" : identity?.status === "rejected" ? "danger" : "neutral"}
          >
            {identity
              ? identity.status === "verified"
                ? t.statusVerified
                : identity.status === "rejected"
                  ? t.statusRejected
                  : t.statusPending
              : t.statusNone}
          </Badge>
        </div>
        <p className="small muted" style={{ marginBottom: 10 }}>{t.identityDesc}</p>
        {identity && identity.status !== "rejected" ? (
          <p className="tiny muted">{t.identitySentOn(formatWhen(t.locale, identity.created_at))}</p>
        ) : (
          <form action={submitIdentityAction} className="stack-sm" encType="multipart/form-data">
            <input type="hidden" name="clienteId" value={tenant.id} />
            <input type="hidden" name="token" value={token} />
            {identity?.status === "rejected" ? (
              <Notice tone="warn" title={t.rejectedTitle}>
                {identity.notes || t.rejectedDefault}
              </Notice>
            ) : null}
            <div className="field">
              <label className="label" htmlFor="docType">{t.docType}</label>
              <select id="docType" name="docType" className="select" defaultValue="dni">
                <option value="dni">{t.dni}</option>
                <option value="nie">{t.nie}</option>
                <option value="pasaporte">{t.passport}</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="front">{t.front}</label>
              <input id="front" name="front" type="file" accept="image/*" capture="environment" className="input" required />
            </div>
            <div className="field">
              <label className="label" htmlFor="back">{t.back}</label>
              <input id="back" name="back" type="file" accept="image/*" capture="environment" className="input" required />
            </div>
            <div className="field">
              <label className="label" htmlFor="selfie">{t.selfie}</label>
              <input id="selfie" name="selfie" type="file" accept="image/*" capture="user" className="input" required />
              <p className="hint">{t.selfieHint}</p>
            </div>
            <label className="checkbox-row">
              <input type="checkbox" name="consent" required />
              <span className="small">{t.identityConsent}</span>
            </label>
            <SubmitButton className="btn btn-ghost" pendingLabel={t.sending}>{t.sendIdentity}</SubmitButton>
          </form>
        )}
      </div>

      {isPdf ? (
        <div className="card" style={{ marginTop: 16 }}>
          <p className="card-title" style={{ marginBottom: 10 }}>{t.pdfTitle}</p>
          <iframe
            src={pdfUrl}
            title={contract.title}
            style={{ width: "100%", height: 640, border: 0, borderRadius: 8, background: "#fff" }}
          />
          <p className="tiny muted" style={{ marginTop: 10 }}>
            <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="link">
              {t.openPdf}
            </a>
          </p>
        </div>
      ) : (
        <details className="card" style={{ marginTop: 16 }}>
          <summary style={{ cursor: "pointer", fontWeight: 650 }}>{t.readDoc}</summary>
          <div className="doc-wrap" style={{ marginTop: 14, maxHeight: 620, overflow: "auto" }}>
            <div dangerouslySetInnerHTML={{ __html: html }} />
          </div>
        </details>
      )}
    </Frame>
  );
}
