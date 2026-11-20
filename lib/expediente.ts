import { all } from "./db";
import { getAppOrigin } from "./env";
import { readDocument, readObject, safeFileName } from "./documents";
import { renderContract } from "./contract-service";
import { getSeal, verifyEvidence } from "./signature-engine";
import { evidenceTimestamp } from "./signature-evidence";
import { isUploadedContract, type ContractRow } from "./tenant-db";
import { getContractType } from "./contracts";
import { tenantDb, type TenantRow } from "./tenants";
import { buildZip, textEntry, type ZipEntry } from "./zip";

/**
 * One ZIP per contract with everything a court, an insurer or the client may
 * ask for: the signed document, the signature evidence, a human receipt, the
 * audit trail and the email acknowledgements. Built on demand, never stored.
 */
export async function buildExpediente(
  tenant: TenantRow,
  contract: ContractRow,
): Promise<{ fileName: string; bytes: Uint8Array }> {
  const db = tenantDb(tenant);
  const signatures = await db.listSignatures(contract.id);
  const requests = await db.listSignatureRequests(contract.id);
  const identityChecks = await db.listIdentityChecks(contract.id);
  const seal = await getSeal(tenant.id, contract.id);
  const origin = await getAppOrigin();
  const verification = await verifyEvidence(tenant, contract);
  const rendered = await renderContract(tenant, contract);

  const entries: ZipEntry[] = [];

  if (isUploadedContract(contract) && contract.file_key) {
    const pdf = await readDocument(contract.file_key);
    if (pdf) entries.push({ name: `documento-${safeFileName(contract.file_name)}`, data: new Uint8Array(pdf) });
  } else if (rendered.html) {
    entries.push(textEntry("documento.html", rendered.html));
  }

  const signatureRows = signatures.map((row) => {
    let evidence: unknown = null;
    try {
      evidence = row.evidence ? JSON.parse(row.evidence) : null;
    } catch {
      evidence = row.evidence;
    }
    return {
      id: row.id,
      role: row.role,
      name: row.signer_name,
      email: row.signer_email,
      nif: row.signer_doc,
      method: row.method,
      provider: row.provider,
      status: row.status,
      doc_hash: row.doc_hash,
      prev_hash: row.prev_hash,
      hash: row.hash,
      signed_at: row.completed_at,
      // Resumen del sello fuera del JSON de evidencia, para leerlo de un vistazo.
      timestamp: evidenceTimestamp(row.evidence),
      evidence,
    };
  });

  // Tokens and one-time-code hashes stay out: the archive is evidence, not keys.
  const requestRows = requests.map((row) => ({
    id: row.id,
    role: row.role,
    party_kind: row.party_kind,
    signing_order: row.signing_order,
    name: row.signer_name,
    email: row.signer_email,
    status: row.status,
    created_at: row.created_at,
    expires_at: row.expires_at,
    signed_at: row.signed_at,
  }));

  entries.push(
    textEntry(
      "firmas.json",
      JSON.stringify(
        {
          contract: {
            id: contract.id,
            title: contract.title,
            type: contract.type,
            source: contract.source,
            status: contract.status,
            doc_hash: rendered.docHash,
            created_at: contract.created_at,
            signed_at: contract.signed_at,
            seal,
          },
          verification,
          signatures: signatureRows,
          requests: requestRows,
          // Identidad (prevención de blanqueo): revisión humana, no biométrica.
          identity_checks: identityChecks.map((check) => ({
            id: check.id,
            name: check.signer_name,
            email: check.signer_email,
            nif: check.signer_doc,
            doc_type: check.doc_type,
            status: check.status,
            notes: check.notes,
            created_at: check.created_at,
            reviewed_by: check.reviewed_by,
            reviewed_at: check.reviewed_at,
            files: ["front", "back", "selfie"].map((side) => `identidad/${check.id}-${side}.jpg`),
          })),
        },
        null,
        2,
      ),
    ),
  );

  // Identity images travel with the archive: they are the AML evidence.
  for (const check of identityChecks) {
    const sides: Array<[string, string | null]> = [
      ["front", check.front_key],
      ["back", check.back_key],
      ["selfie", check.selfie_key],
    ];
    for (const [side, key] of sides) {
      if (!key) continue;
      const bytes = await readObject(key).catch(() => null);
      if (bytes) entries.push({ name: `identidad/${check.id}-${side}.jpg`, data: bytes });
    }
  }

  const auditRows = await all<{
    id: string;
    actor_sub: string | null;
    actor_email: string | null;
    action: string;
    meta: string | null;
    prev_hash: string | null;
    hash: string | null;
    created_at: string;
  }>(
    `SELECT id, actor_sub, actor_email, action, meta, prev_hash, hash, created_at
       FROM audit_log
      WHERE tenant_id = ? AND entity_id = ?
      ORDER BY created_at ASC`,
    [tenant.id, contract.id],
  );
  entries.push(
    textEntry("auditoria.jsonl", auditRows.map((row) => JSON.stringify(row)).join("\n") + (auditRows.length ? "\n" : "")),
  );

  const emailRows = await all<{
    to_email: string;
    subject: string | null;
    status: string;
    provider_id: string | null;
    created_at: string;
  }>(
    `SELECT to_email, subject, status, provider_id, created_at
       FROM email_log
      WHERE tenant_id = ? AND contract_id = ?
      ORDER BY created_at ASC`,
    [tenant.id, contract.id],
  );
  const csv = [
    "fecha;destinatario;asunto;estado;referencia",
    ...emailRows.map((row) =>
      [row.created_at, row.to_email, row.subject ?? "", row.status, row.provider_id ?? ""]
        .map((value) => `"${String(value).replace(/"/g, '""')}"`)
        .join(";"),
    ),
  ].join("\n");
  entries.push(textEntry("acuses.csv", csv));

  const typeLabel = isUploadedContract(contract) ? "Documento PDF" : getContractType(contract.type)?.label ?? contract.type;
  const signerLines = signatureRows.length
    ? signatureRows
        .map(
          (row, index) =>
            `  ${index + 1}. ${row.name} (${row.role}${row.nif ? `, ${row.nif}` : ""}) · ${row.email} · ${
              row.signed_at ?? "pendiente"
            }`,
        )
        .join("\n")
    : "  Sin firmas registradas.";
  const timestampLines = signatureRows
    .map((row, index) => {
      const stamp = row.timestamp;
      if (!stamp.valid) {
        return `  ${index + 1}. ${row.name} · sin sello de tiempo${stamp.error ? ` (${stamp.error})` : ""}`;
      }
      return `  ${index + 1}. ${row.name} · TSA: ${stamp.tsa ?? "—"} · ${stamp.time ?? "—"} · política ${
        stamp.policy || "—"
      } · válido${stamp.chainValid ? " (cadena FNMT)" : ""}`;
    })
    .join("\n");
  const checkLines = verification.checks
    .map((check) => `  - ${check.ok ? "OK" : "FALLO"} · ${check.label}${check.detail ? ` (${check.detail})` : ""}`)
    .join("\n");

  entries.push(
    textEntry(
      "justificante.txt",
      [
        "BrickSign · expediente del contrato",
        "",
        `Espacio:            ${tenant.name}`,
        `Contrato:           ${contract.title}`,
        `Referencia:         ${contract.id}`,
        `Modelo:             ${typeLabel}`,
        `Estado:             ${contract.status}`,
        `Creado:             ${contract.created_at}`,
        `Firmado:            ${contract.signed_at ?? "no consta"}`,
        "",
        `Huella SHA-256:     ${rendered.docHash}`,
        `Sello:              ${seal ?? "sin sello (firma incompleta)"}`,
        seal ? `Verificación:       ${origin}/verificar/${seal}` : "Verificación:       disponible al completar las firmas",
        "",
        "Firmantes:",
        signerLines,
        "",
        "Sellos de tiempo:",
        timestampLines || "  Sin firmas registradas.",
        "",
        "Comprobaciones:",
        checkLines || "  Sin comprobaciones.",
        "",
        `Generado:           ${new Date().toISOString()}`,
      ].join("\n"),
    ),
  );

  const safeTitle = contract.title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);

  return {
    fileName: `expediente-${safeTitle || "contrato"}-${contract.id.slice(0, 8)}.zip`,
    bytes: buildZip(entries),
  };
}
