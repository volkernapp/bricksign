import Link from "next/link";
import { notFound } from "next/navigation";

import { CancelContractForm, SendContractForm, SendToSignatureForm } from "@/components/contract-forms";
import { IDENTITY_STATUS_LABEL } from "@/lib/identity";

import { reviewIdentityAction } from "./actions";
import {
  Badge,
  Card,
  Notice,
  PageHeader,
  StatusBadge,
  formatDateTime,
} from "@/components/ui";
import { canAccessContract } from "@/lib/access";
import { requireTenantContext } from "@/lib/auth";
import { primaryEmail, renderContract, getNormAviso, formatNormAvisoBlocks } from "@/lib/contract-service";
import { editBlockedReason } from "@/lib/contracts";
import { mailjetConfig } from "@/lib/mailjet";
import { getSeal, pendingSignatures } from "@/lib/signature-engine";
import { evidenceTimestamp } from "@/lib/signature-evidence";
import { tenantDb } from "@/lib/tenants";
import { isUploadedContract } from "@/lib/tenant-db";
import { getVariante } from "@/lib/variantes";

export const dynamic = "force-dynamic";

export default async function ContractDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const context = await requireTenantContext();
  const { tenant, plan } = context;
  const db = tenantDb(tenant);
  const contract = await db.get(id);
  if (!contract) notFound();
  // An agent with their own portfolio cannot open someone else's contract.
  if (!canAccessContract(context, contract)) notFound();

  const { html, docHash, values, type } = await renderContract(tenant, contract);
  const isPdf = isUploadedContract(contract);
  const variante = isPdf ? null : getVariante(values.comunidad_autonoma);
  const signatures = await db.listSignatures(contract.id);
  const signatureEntries = signatures.map((signature) => ({
    signature,
    stamp: evidenceTimestamp(signature.evidence),
  }));
  const editBlocked = editBlockedReason(contract, signatures.length > 0);
  const identityChecks = await db.listIdentityChecks(contract.id);
  const signers = await pendingSignatures(tenant, contract);
  const seal = contract.immutable ? await getSeal(tenant.id, contract.id) : null;
  const mailjet = await mailjetConfig();
  const suggestedEmail = primaryEmail(values) ?? "";

  const okMessage: Record<string, string> = {
    email: "Contrato enviado por email y registrado en el historial.",
    firma: "Contrato enviado a firma. Cada parte recibe su enlace y su código de un solo uso.",
    cancelled: "Contrato cancelado.",
    subido: "PDF añadido. Revisa el documento y envíalo a firma cuando esté todo correcto.",
  };
  const errorMessage: Record<string, string> = {
    correo: "El envío de correo aún no está activado. Pide a un administrador de la plataforma que lo active.",
    email: "No se pudo enviar el email. Revisa la dirección de destino y vuelve a intentarlo.",
    plan_firma: "La firma digital está incluida en Premium y Agencia. Mejora el plan para firmar desde aquí.",
    inmutable: "Un contrato firmado no se puede modificar ni cancelar.",
    sin_email: "Añade una dirección de email antes de enviar el contrato.",
    sin_firma: "El justificante de firma está disponible cuando todas las partes han firmado el contrato.",
    notfound: "Contrato no encontrado.",
    identidad: "No se pudo registrar la revisión de identidad.",
  };
  const errorText = query.error ? (errorMessage[query.error] ?? "No se pudo completar la acción.") : null;
  const noticeText = query.aviso ?? null;
  const normAviso = await getNormAviso(tenant, contract);
  const formattedAviso = formatNormAvisoBlocks(normAviso);
  const signBlocked = !plan.qualified_signature
    ? "La firma electrónica está incluida en Premium y Agencia."
    : !mailjet.configured
      ? "Falta activar el envío de correo en la plataforma: el código de verificación solo se entrega al email del firmante, nunca al responsable del contrato."
      : undefined;

  return (
    <>
      <PageHeader
        eyebrow={`${isPdf ? "PDF" : type?.short ?? "Documento"} · ${contract.id.slice(0, 8).toUpperCase()}`}
        title={contract.title}
        description={`Creado el ${formatDateTime(contract.created_at)}${
          contract.signed_at ? ` · firmado el ${formatDateTime(contract.signed_at)}` : ""
        }`}
        action={
          <div className="row" style={{ gap: 8 }}>
            <StatusBadge status={contract.status} />
            <Link href="/app/contratos" className="btn btn-ghost btn-sm">Volver</Link>
          </div>
        }
      />

      {query.ok && okMessage[query.ok] ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">{okMessage[query.ok]}</Notice>
        </div>
      ) : null}
      {noticeText ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">{noticeText}</Notice>
        </div>
      ) : null}
      {formattedAviso ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="warn">{formattedAviso}</Notice>
        </div>
      ) : null}
      {errorText ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">{errorText}</Notice>
        </div>
      ) : null}

      <div className="wizard-grid">
        <div className="stack">
          {isPdf ? (
            <Card
              title="Documento PDF"
              description={`${contract.file_name ?? "documento.pdf"} · se firma el fichero tal cual, sin modificarlo.`}
              action={
                <Link
                  href={`/app/contratos/${contract.id}/archivo`}
                  target="_blank"
                  className="btn btn-ghost btn-sm"
                >
                  Abrir PDF ↗
                </Link>
              }
            >
              <iframe
                src={`/app/contratos/${contract.id}/archivo`}
                title={contract.title}
                style={{ width: "100%", height: 620, border: 0, borderRadius: 8, background: "#fff" }}
              />
            </Card>
          ) : (
            <Card
              title="Documento"
              description="El texto se genera con tus datos, tu marca y la normativa citada. Ábrelo en una pestaña para imprimir o guardar en PDF."
              action={
                <Link href={`/app/contratos/${contract.id}/documento`} target="_blank" className="btn btn-ghost btn-sm">
                  Abrir documento ↗
                </Link>
              }
            >
              <div
                className="doc-wrap"
                style={{ maxHeight: 620, overflow: "auto" }}
                /* The HTML is generated server-side from escaped form values. */
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </Card>
          )}

          <Card title="Evidencia e integridad">
            <div className="stack-sm">
              <div className="row-between">
                <span className="small muted">Huella SHA-256 del documento</span>
                <code className="integration-key" style={{ maxWidth: "60%", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {docHash}
                </code>
              </div>
              <div className="row-between">
                <span className="small muted">Estado del registro</span>
                <Badge tone={contract.immutable ? "ok" : "warn"}>
                  {contract.immutable ? "Inmutable" : "Editable (borrador)"}
                </Badge>
              </div>
              <div className="row-between">
                <span className="small muted">Proveedor de firma</span>
                <span className="small">{contract.signature_provider ?? "Sin iniciar"}</span>
              </div>
            </div>

            {signatures.length ? (
              <>
                <hr className="divider" />
                <div className="timeline">
                  {signatureEntries.map(({ signature, stamp }) => (
                    <div key={signature.id} className="timeline-item done">
                      <span className="timeline-dot" />
                      <div style={{ minWidth: 0 }}>
                        <p className="small strong">{signature.signer_name}</p>
                        <p className="tiny muted">
                          {signature.signer_email} ·{" "}
                          {signature.method === "bricksign_advanced"
                            ? "firma BrickSign ES256"
                            : signature.method === "certificate_cades"
                              ? `certificado CAdES · ${signature.provider ?? "X.509"}`
                              : "evidencia SHA-256"}{" "}
                          · {formatDateTime(signature.completed_at ?? signature.created_at)}
                        </p>
                        <p className="tiny mono" style={{ wordBreak: "break-all", color: "#7b8b93" }}>
                          hash {signature.hash?.slice(0, 24)}…
                        </p>
                        <div style={{ marginTop: 6 }}>
                          <div className="row" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                            <Badge tone={stamp.valid ? "ok" : "warn"}>
                              {stamp.valid ? "Sello de tiempo válido" : "Sin sello de tiempo"}
                            </Badge>
                            {stamp.valid ? <span className="tiny muted">{stamp.tsa}</span> : null}
                          </div>
                          {stamp.valid ? (
                            <p className="tiny muted" style={{ marginTop: 2 }}>
                              {formatDateTime(stamp.time)} · política{" "}
                              <span className="mono">{stamp.policy || "—"}</span>
                              {stamp.chainValid ? " · cadena FNMT" : ""}
                            </p>
                          ) : stamp.error ? (
                            <p className="tiny muted" style={{ marginTop: 2 }}>
                              {stamp.error}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="tiny muted" style={{ marginTop: 12 }}>
                Todavía no hay firmas registradas. Al firmar, se guarda el hash del documento y el hash
                encadenado de cada firma.
              </p>
            )}
          </Card>
        </div>

        <aside className="stack" style={{ position: "sticky", top: 86 }}>
          {contract.status === "signed" ? (
            <Card title="Contrato firmado">
              <div className="signature-status" style={{ marginBottom: 12 }}>
                <span className="pulse-dot" />
                <div>
                  <strong>Firmado y bloqueado</strong>
                  <p className="tiny muted">{formatDateTime(contract.signed_at)}</p>
                </div>
              </div>
              {seal ? (
                <div style={{ marginBottom: 12 }}>
                  <p className="tiny muted">Código de verificación</p>
                  <p className="strong mono" style={{ marginBottom: 6 }}>{seal}</p>
                  <Link href={`/verificar/${seal}`} target="_blank" className="link small">
                    Abrir página de verificación ↗
                  </Link>
                </div>
              ) : null}
              <p className="tiny muted">
                El documento no puede modificarse ni eliminarse. Cualquiera puede comprobar la integridad y las
                firmas con el código de verificación.
              </p>
              <div className="stack-sm" style={{ marginTop: 12 }}>
                <Link href={`/app/contratos/${contract.id}/documento`} target="_blank" className="btn btn-teal btn-block">
                  Descargar / imprimir contrato
                </Link>
                <Link href={`/app/contratos/${contract.id}/justificante`} className="btn btn-ghost btn-block">
                  Justificante de firma
                </Link>
              </div>
            </Card>
          ) : (
            <>
              <Card
                title="Firma electrónica BrickSign"
                description={
                  plan.qualified_signature
                    ? "Firma avanzada con evidencia criptográfica, sin depender de terceros."
                    : "Incluida en Premium y Agencia."
                }
              >
                <SendToSignatureForm
                  contractId={contract.id}
                  blockedReason={signBlocked}
                  alreadySent={signers.some((signer) => signer.status === "pending")}
                />
              </Card>

              {signers.length ? (
                <Card title="Firmantes" description="El código de un solo uso se envía únicamente al email de cada firmante; aquí solo se muestra su enlace.">
                  <div className="stack-sm">
                    {signers.map((signer) => (
                      <div key={signer.id} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "9px 11px" }}>
                        <div className="row-between">
                          <span className="small strong">{signer.name}</span>
                          <Badge tone={signer.status === "signed" ? "ok" : signer.status === "pending" ? "warn" : "neutral"}>
                            {signer.status === "signed" ? "Firmado" : signer.status === "pending" ? "Pendiente" : "Reemplazado"}
                          </Badge>
                        </div>
                        <p className="tiny muted">
                          {signer.email} ·{" "}
                          {signer.kind === "guarantor" ? "Avalista" : signer.kind === "witness" ? "Testigo" : "Parte"}{" "}
                          · turno {signer.order}
                        </p>
                        {signer.status === "pending" ? (
                          <code
                            className="integration-key"
                            style={{ display: "block", marginTop: 6, wordBreak: "break-all", fontSize: ".68rem" }}
                          >
                            {signer.link}
                          </code>
                        ) : null}
                        {signer.signedAt ? (
                          <p className="tiny muted">Firmado el {formatDateTime(signer.signedAt)}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </Card>
              ) : null}

              <Card title="Enviar copia" description="Email informativo con el enlace de revisión del contrato.">
                <SendContractForm contractId={contract.id} defaultEmail={suggestedEmail} />
              </Card>

              {query.identidad === "verified" || query.identidad === "rejected" ? (
                <div style={{ marginBottom: 16 }}>
                  <Notice tone={query.identidad === "verified" ? "ok" : "warn"}>
                    {query.identidad === "verified"
                      ? "Identidad verificada. La decisión queda registrada en el expediente."
                      : "Identidad rechazada. El firmante puede volver a enviar la documentación desde su enlace."}
                  </Notice>
                </div>
              ) : null}

              {identityChecks.length ? (
                <Card
                  title="Verificación de identidad"
                  description="DNI y selfie del firmante para prevención de blanqueo. La revisión es manual."
                >
                  <div className="stack-sm">
                    {identityChecks.map((check) => (
                      <div
                        key={check.id}
                        style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "10px 12px" }}
                      >
                        <div className="row-between">
                          <div style={{ minWidth: 0 }}>
                            <p className="small strong">{check.signer_name}</p>
                            <p className="tiny muted">
                              {check.doc_type.toUpperCase()}
                              {check.signer_doc ? ` · ${check.signer_doc}` : ""} ·{" "}
                              {formatDateTime(check.created_at)}
                            </p>
                          </div>
                          <Badge
                            tone={
                              check.status === "verified"
                                ? "ok"
                                : check.status === "rejected"
                                  ? "danger"
                                  : "warn"
                            }
                          >
                            {IDENTITY_STATUS_LABEL[check.status]}
                          </Badge>
                        </div>
                        <div className="row" style={{ gap: 12, marginTop: 8, flexWrap: "wrap" }}>
                          {(["front", "back", "selfie"] as const).map((side) => (
                            <a
                              key={side}
                              href={`/app/contratos/${contract.id}/identidad/${check.id}/${side}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="link tiny"
                            >
                              {side === "front" ? "Anverso" : side === "back" ? "Reverso" : "Selfie"} ↗
                            </a>
                          ))}
                        </div>
                        {check.status === "pending" || check.status === "rejected" ? (
                          <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                            <form action={reviewIdentityAction}>
                              <input type="hidden" name="contractId" value={contract.id} />
                              <input type="hidden" name="checkId" value={check.id} />
                              <input type="hidden" name="decision" value="verified" />
                              <button type="submit" className="btn btn-teal btn-sm">
                                Aprobar identidad
                              </button>
                            </form>
                            <form action={reviewIdentityAction} className="row" style={{ gap: 6 }}>
                              <input type="hidden" name="contractId" value={contract.id} />
                              <input type="hidden" name="checkId" value={check.id} />
                              <input type="hidden" name="decision" value="rejected" />
                              <input
                                name="notes"
                                className="input"
                                placeholder="Motivo (borrosa, no coincide…)"
                                style={{ maxWidth: 220 }}
                              />
                              <button type="submit" className="btn btn-quiet btn-sm">Rechazar</button>
                            </form>
                          </div>
                        ) : (
                          <p className="tiny muted" style={{ marginTop: 8 }}>
                            Revisada {check.reviewed_at ? formatDateTime(check.reviewed_at) : ""}
                            {check.notes ? ` · ${check.notes}` : ""}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              ) : null}

              {variante ? (
                <Card
                  title={`Variante autonómica · ${variante.nombre}`}
                  description="Lo que el contrato aplica de la normativa de esa comunidad."
                >
                  <div className="stack-sm">
                    <div className="row-between">
                      <span className="tiny muted">Fianza</span>
                      <span className="small">
                        {variante.fianza.mesesVivienda} mensualidad(es) · {variante.fianza.mesesUsoDistinto} en uso
                        distinto
                      </span>
                    </div>
                    <div className="row-between">
                      <span className="tiny muted">Depósito</span>
                      <span className="small" style={{ textAlign: "right" }}>
                        {variante.deposito.obligatorio
                          ? `${variante.deposito.organismo} · ${variante.deposito.plazo}`
                          : "Sin depósito autonómico"}
                      </span>
                    </div>
                    <div className="row-between">
                      <span className="tiny muted">Cédula</span>
                      <span className="small" style={{ textAlign: "right" }}>
                        {variante.cedula.exigible ? "Exigible" : variante.cedula.documento}
                      </span>
                    </div>
                    <div className="row-between">
                      <span className="tiny muted">Preaviso</span>
                      <span className="small">
                        {variante.preaviso.arrendadorMeses} meses arrendador · {variante.preaviso.arrendatarioMeses}{" "}
                        meses arrendatario
                      </span>
                    </div>
                    {variante.idioma.cooficiales.length ? (
                      <div className="row-between">
                        <span className="tiny muted">Lenguas</span>
                        <span className="small">
                          castellano · {variante.idioma.cooficiales.join(" · ")}
                        </span>
                      </div>
                    ) : null}
                    {variante.zonasTensionadas.declaradas ? (
                      <div className="row-between">
                        <span className="tiny muted">Zona tensionada</span>
                        <span className="small" style={{ textAlign: "right" }}>
                          Sí · {variante.zonasTensionadas.detalle}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </Card>
              ) : null}

              <Card
                title="Expediente"
                description="Documento, firmas, justificante, auditoría y acuses de correo en un único ZIP."
              >
                <a href={`/app/contratos/${contract.id}/expediente`} className="btn btn-ghost btn-block">
                  Descargar expediente (ZIP)
                </a>
              </Card>

              <Card title="Edición">
                <div className="stack-sm">
                  {isPdf ? (
                    <p className="tiny muted">
                      Los PDF subidos no se editan aquí. Si necesitas cambiarlo, cancela este expediente y sube
                      la versión corregida.
                    </p>
                  ) : editBlocked ? (
                    <p className="tiny muted">{editBlocked}</p>
                  ) : (
                    <Link href={`/app/contratos/${contract.id}/editar`} className="btn btn-ghost btn-block">
                      Editar borrador
                    </Link>
                  )}
                  <CancelContractForm contractId={contract.id} />
                </div>
              </Card>
            </>
          )}

          <Card title="Datos del contrato">
            <div className="stack-sm">
              <div className="row-between">
                <span className="tiny muted">Modelo</span>
                <span className="small">{isPdf ? "Documento PDF" : type?.label ?? contract.type}</span>
              </div>
              {isPdf ? (
                <div className="row-between">
                  <span className="tiny muted">Fichero</span>
                  <span className="small" style={{ overflowWrap: "anywhere", textAlign: "right" }}>
                    {contract.file_name ?? "documento.pdf"}
                  </span>
                </div>
              ) : null}
              <div className="row-between">
                <span className="tiny muted">Referencia</span>
                <span className="small mono">{contract.id.slice(0, 8).toUpperCase()}</span>
              </div>
              <div className="row-between">
                <span className="tiny muted">Creado por</span>
                <span className="small">{contract.created_by_name ?? "—"}</span>
              </div>
              <div className="row-between">
                <span className="tiny muted">Espacio</span>
                <span className="small">{tenant.name}</span>
              </div>
              <div className="row-between">
                <span className="tiny muted">Almacenamiento</span>
                <span className="small">Aislamiento propio</span>
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </>
  );
}
