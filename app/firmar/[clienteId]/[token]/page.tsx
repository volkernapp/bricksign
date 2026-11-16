import Link from "next/link";

import { PublicShell } from "@/components/public-shell";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Notice, formatDateTime } from "@/components/ui";
import { renderContract } from "@/lib/contract-service";
import { sha256Hex } from "@/lib/hash";
import { getSeal } from "@/lib/signature-engine";
import { getTenant, tenantDb } from "@/lib/tenants";
import { isUploadedContract } from "@/lib/tenant-db";

import { signDocumentAction } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Firmar documento" };

/**
 * Chrome for the signing page. With ?embed=1 it renders inside a portal's
 * iframe without logo or header, so the portal can show "firmar" in place.
 */
function Frame({
  embed,
  badge,
  children,
}: {
  embed: boolean;
  badge?: string;
  children: any;
}) {
  if (embed) return <div className="embed-shell">{children}</div>;
  return <PublicShell badge={badge}>{children}</PublicShell>;
}

export default async function FirmarPage({
  params,
  searchParams,
}: {
  params: Promise<{ clienteId: string; token: string }>;
  searchParams: Promise<{ ok?: string; error?: string; embed?: string }>;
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
    return (
      <Frame embed={embed} badge={tenant?.name}>
        <Notice tone="danger" title="Enlace no válido">
          Este enlace de firma no existe o ya se ha usado. Pide al responsable del contrato que te envíe uno
          nuevo.
        </Notice>
      </Frame>
    );
  }

  const { html, docHash } = await renderContract(tenant, contract);
  const isPdf = isUploadedContract(contract);
  const pdfUrl = `/firmar/${tenant.id}/${token}/documento`;
  const seal = contract.immutable ? await getSeal(tenant.id, contract.id) : null;
  const expired = Date.parse(request.expires_at) < Date.now();
  // Signing order: this party waits for every earlier turn still pending.
  const queue = await db.listSignatureRequests(contract.id);
  const turnTotal = queue.filter((item) => item.status !== "replaced").length;
  const pendingBefore = queue.find(
    (item) => item.status === "pending" && Number(item.signing_order ?? 1) < Number(request.signing_order ?? 1),
  );

  if (request.status === "signed" || query.ok) {
    return (
      <Frame embed={embed} badge={tenant.name}>
        <div className="card" style={{ textAlign: "center" }}>
          <p className="eyebrow">Firma completada</p>
          <h1 style={{ fontSize: "1.6rem", margin: "8px 0 10px" }}>Documento firmado</h1>
          <p className="small muted" style={{ marginBottom: 16 }}>
            {request.signer_name}, tu firma ha quedado registrada con su huella criptográfica y su marca de
            tiempo. Puedes cerrar esta ventana; el responsable del contrato ya tiene el justificante.
          </p>
          <div className="signature-status" style={{ textAlign: "left", marginBottom: 16 }}>
            <span className="pulse-dot" />
            <div>
              <strong>{request.signer_name}</strong>
              <p className="tiny muted">
                {request.signer_email} · {formatDateTime(request.signed_at)}
              </p>
            </div>
          </div>
          {seal ? (
            <div style={{ textAlign: "left" }}>
              <p className="tiny muted">Código de verificación del contrato</p>
              <p className="strong mono" style={{ marginBottom: 10 }}>{seal}</p>
              <Link href={`/verificar/${seal}`} className="btn btn-teal btn-block">
                Comprobar la firma
              </Link>
            </div>
          ) : (
            <p className="tiny muted">
              El contrato quedará cerrado cuando firmen todas las partes. Guarda este enlace para consultarlo.
            </p>
          )}
        </div>
      </Frame>
    );
  }

  return (
    <Frame embed={embed} badge={tenant.name}>
      {query.error ? (
        <div style={{ marginBottom: 14 }}>
          <Notice tone="danger">{query.error}</Notice>
        </div>
      ) : null}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div>
            <p className="eyebrow">Firma pendiente</p>
            <h1 style={{ fontSize: "1.4rem", marginTop: 4 }}>{contract.title}</h1>
          </div>
          <Badge tone={expired ? "danger" : "warn"}>{expired ? "Caducado" : "Pendiente"}</Badge>
        </div>
        <div className="stack-sm">
          <div className="row-between">
            <span className="tiny muted">Firmante</span>
            <span className="small">{request.signer_name}</span>
          </div>
          <div className="row-between">
            <span className="tiny muted">Email verificado</span>
            <span className="small">{request.signer_email}</span>
          </div>
          <div className="row-between">
            <span className="tiny muted">Turno de firma</span>
            <span className="small">
              {Number(request.signing_order ?? 1)} de {turnTotal}
              {request.party_kind === "guarantor" ? " · avalista" : request.party_kind === "witness" ? " · testigo" : ""}
            </span>
          </div>
          <div className="row-between">
            <span className="tiny muted">Huella del documento</span>
            <code className="integration-key" style={{ maxWidth: "55%", overflow: "hidden", textOverflow: "ellipsis" }}>
              {docHash}
            </code>
          </div>
        </div>
      </div>

      {expired ? (
        <Notice tone="warn" title="Enlace caducado">
          Este enlace ha caducado. Pide al responsable del contrato que te envíe uno nuevo.
        </Notice>
      ) : pendingBefore ? (
        <Notice tone="warn" title="Firma en orden">
          Este documento se firma por turnos: antes debe firmar {pendingBefore.signer_name}. Tu enlace y tu
          código siguen siendo válidos, así que podrás firmar en cuanto lo haga.
        </Notice>
      ) : (
        <form action={signDocumentAction} className="card stack-sm">
          <input type="hidden" name="clienteId" value={tenant.id} />
          <input type="hidden" name="token" value={token} />
          <div className="field">
            <label className="label" htmlFor="otp">Código de verificación</label>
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
            <p className="hint">
              Es el código de 6 dígitos que hemos enviado a {request.signer_email}. Si no lo encuentras, pide
              que te reenvíen la solicitud: el código solo se envía a tu correo, nunca a terceros.
            </p>
          </div>
          <label className="checkbox-row">
            <input type="checkbox" name="consent" required />
            <span className="small">
              He leído el documento y acepto firmarlo electrónicamente. Mi identidad queda acreditada por el
              código de un solo uso enviado a {request.signer_email}.
            </span>
          </label>
          <SubmitButton className="btn btn-accent btn-block" pendingLabel="Firmando…">
            Firmar documento
          </SubmitButton>
          <p className="tiny muted">
            La firma se calcula con la huella SHA-256 del documento, tu identidad, la fecha y la firma
            anterior, y queda registrada de forma inmutable. No se puede deshacer.
          </p>
        </form>
      )}

      {!expired && !pendingBefore ? (
        <div className="card" style={{ marginTop: 16 }}>
          <p className="card-title" style={{ marginBottom: 6 }}>¿Tienes certificado FNMT o DNIe?</p>
          <p className="small muted" style={{ marginBottom: 10 }}>
            Puedes firmar con tu certificado mediante AutoFirma, sin usar el código por email. La clave privada
            no sale de tu equipo.
          </p>
          <Link
            href={`/firmar/${tenant.id}/${token}/certificado`}
            className="btn btn-ghost btn-sm"
          >
            Firmar con mi certificado
          </Link>
        </div>
      ) : null}

      {isPdf ? (
        <div className="card" style={{ marginTop: 16 }}>
          <p className="card-title" style={{ marginBottom: 10 }}>Documento a firmar</p>
          <iframe
            src={pdfUrl}
            title={contract.title}
            style={{ width: "100%", height: 640, border: 0, borderRadius: 8, background: "#fff" }}
          />
          <p className="tiny muted" style={{ marginTop: 10 }}>
            <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="link">
              Abrir el PDF en una pestaña nueva ↗
            </a>
          </p>
        </div>
      ) : (
        <details className="card" style={{ marginTop: 16 }}>
          <summary style={{ cursor: "pointer", fontWeight: 650 }}>Leer el documento completo</summary>
          <div className="doc-wrap" style={{ marginTop: 14, maxHeight: 620, overflow: "auto" }}>
            <div dangerouslySetInnerHTML={{ __html: html }} />
          </div>
        </details>
      )}
    </Frame>
  );
}
