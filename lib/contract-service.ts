import { audit } from "./audit";
import { newId, nowIso, one } from "./db";
import { renderContractHtml } from "./contract-doc";
import {
  contractTitle,
  editBlockedReason,
  getContractType,
  normalizeValues,
  validateContract,
  type ContractTypeDef,
} from "./contracts";
import { DOC_LANG_FIELD } from "./doc-lang";
import { sha256HexFromBytes } from "./hash";
import { readDocument } from "./documents";
import { getAppOrigin } from "./env";
import { checkContractAllowed, type Plan } from "./plans";
import { contractsThisMonth, consumeContract, tenantDb, type TenantRow } from "./tenants";
import { isUploadedContract, type ContractRow, type ContractTypeId } from "./tenant-db";
import { listNorms, recentChanges, type NormChangeRow, type NormRow } from "./norm-watch";

export interface RenderedContract {
  /** Empty for uploaded PDFs: those are served as their original file. */
  html: string;
  docHash: string;
  values: Record<string, string>;
  type: ContractTypeDef | null;
}

type NormChangeSummary = {
  kind: string;
  summary: string;
}

/**
 * Computa el aviso normativo para un contrato basándose en los cambios detectados
 * en norm_changes para las normas citadas por el tipo de contratoplantilla.
 * Deriva de norms.plantillas + norm_changes sin duplicar el mapeo tipo→norma.
 * Máximo dos bloques, sin hashes por artículo, sin emails, sin tabla de impactos.
 */
export async function getNormAviso(tenant: TenantRow, contract: ContractRow): Promise<string | null> {
  // Contratos PDF subidos no tienen tipo normativo citado
  if (isUploadedContract(contract)) return null;

  const type = getContractType(contract.type);
  if (!type) return null;

  // Cargar todas las normas activas del catálogo
  const allNorms = await listNorms();
  const normsByTemplate: Record<string, NormRow> = {};
  for (const norm of allNorms) {
    const plantillas = JSON.parse(norm.plantillas || "[]") as string[];
    for (const pt of plantillas) {
      if (pt === type.id) {
        normsByTemplate[norm.id] = norm;
        break;
      }
    }
  }

  // Si el tipo de contrato no cita ninguna norma conocida, sin aviso
  if (Object.keys(normsByTemplate).length === 0) return null;

  // Obtener cambios recientes para estas normas
  const allChanges = await recentChanges(100);
  const relevantChanges: NormChangeSummary[] = [];

  for (const change of allChanges) {
    const norm = normsByTemplate[change.norm_id];
    if (!norm) continue;

    const summary = (change.summary ?? "").trim();
    if (!summary) continue;

    // Solo cambios en fecha_actualizacion o vigencia
    if (change.kind === "modificacion" && summary.includes("fecha de actualización")) {
      relevantChanges.push({
        kind: change.kind,
        summary,
      });
    } else if (change.kind === "derogacion" || change.kind === "reactivacion") {
      relevantChanges.push({
        kind: change.kind,
        summary,
      });
    }
    // Limitar a máximo 2 bloques
    if (relevantChanges.length >= 2) break;
  }

  if (relevantChanges.length === 0) return null;

  // Construir el mensaje de aviso (máximo 2 bloques)
  const blocks: string[] = [];
  for (const change of relevantChanges) {
    blocks.push(change.summary);
  }

  return blocks.join(" · ");
}

/** Formatea un bloque de aviso para surenderizado en la ficha del contrato. */
export function formatNormAvisoBlocks(aviso: string | null): string | null {
  if (!aviso) return null;
  // Dividir en máximo 2 bloques por " · "
  const parts = aviso.split(" · ");
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  // Retorna solo los primeros 2 bloques
  return parts.slice(0, 2).join(" · ");
}

/**
 * Canonical document: the content that is hashed and signed. For generated
 * contracts it is the rendered text; for uploaded PDFs it is the file bytes.
 * It never includes signature evidence, so signing cannot change its hash.
 */
export async function baseDocument(
  tenant: TenantRow,
  contract: ContractRow,
): Promise<RenderedContract> {
  if (isUploadedContract(contract)) {
    const bytes = contract.file_key ? await readDocument(contract.file_key) : null;
    if (!bytes) throw new Error("No se encuentra el archivo del documento.");
    return {
      html: "",
      docHash: await sha256HexFromBytes(new Uint8Array(bytes)),
      values: {},
      type: null,
    };
  }
  const type = getContractType(contract.type);
  if (!type) throw new Error("Modelo de contrato desconocido");
  const values = JSON.parse(contract.data) as Record<string, string>;
  const html = renderContractHtml({
    type,
    values,
    tenant,
    contractId: contract.id,
    createdAt: contract.created_at,
    signatures: [],
  });
  const docHash = await sha256HexFromBytes(new TextEncoder().encode(html));
  return { html, docHash, values, type };
}

/** Document shown to people: includes signature evidence and the seal. */
export async function renderContract(
  tenant: TenantRow,
  contract: ContractRow,
): Promise<RenderedContract> {
  const base = await baseDocument(tenant, contract);
  // Uploaded PDFs are shown as the original file, not re-rendered.
  if (!base.type) return base;
  const db = tenantDb(tenant);
  const signatures = await db.listSignatures(contract.id);
  const sealRow = await one<{ code: string }>(
    `SELECT code FROM seals WHERE tenant_id = ? AND contract_id = ? ORDER BY created_at DESC LIMIT 1`,
    [tenant.id, contract.id],
  );
  const html = renderContractHtml({
    type: base.type,
    values: base.values,
    tenant,
    contractId: contract.id,
    createdAt: contract.created_at,
    signatures,
    seal: sealRow
      ? { code: sealRow.code, url: `${await getAppOrigin()}/verificar/${sealRow.code}` }
      : null,
  });
  return { html, docHash: base.docHash, values: base.values, type: base.type };
}

/**
 * Los contratos anteriores a la elección de idioma y las llamadas API que no
 * envían el campo se guardan como castellano. Añadir la clave no cambia el
 * HTML de la rama española, así que su huella permanece igual.
 */
function withDefaultLanguage(values: Record<string, string>): Record<string, string> {
  return values[DOC_LANG_FIELD]?.trim()
    ? values
    : { ...values, [DOC_LANG_FIELD]: "Castellano" };
}

export interface CreateDraftResult {
  ok: boolean;
  contractId?: string;
  error?: string;
  errors?: Record<string, string>;
  /** Código de error para la API: `plan_type` o `quota`. */
  code?: "plan_type" | "quota";
}

export async function createDraft(input: {
  tenant: TenantRow;
  plan: Plan;
  userSub: string;
  userName?: string | null;
  typeId: ContractTypeId;
  data: Record<string, unknown>;
}): Promise<CreateDraftResult> {
  const type = getContractType(input.typeId);
  if (!type) return { ok: false, error: "Modelo de contrato no válido." };

  // El plan y la cuota se comprueban antes de validar los campos: un modelo
  // que el plan no incluye o una cuenta sin cuota no llega a la validación.
  const used = await contractsThisMonth(input.tenant);
  const limit = checkContractAllowed(input.plan, type.id, used);
  if (!limit.ok) return { ok: false, error: limit.reason, code: limit.code };

  const values = withDefaultLanguage(normalizeValues(input.data));
  const validation = validateContract(type, values);
  if (!validation.valid) {
    return { ok: false, error: "Revisa los campos marcados en rojo.", errors: validation.errors };
  }

  const id = newId("c");
  const db = tenantDb(input.tenant);
  const now = nowIso();
  const title = contractTitle(type, values);
  const html = renderContractHtml({
    type,
    values,
    tenant: input.tenant,
    contractId: id,
    createdAt: now,
    signatures: [],
  });
  const docHash = await sha256HexFromBytes(new TextEncoder().encode(html));

  await db.create({
    id,
    type: type.id,
    status: "draft",
    title,
    data: JSON.stringify(values),
    doc_hash: docHash,
    created_by: input.userSub,
    created_by_name: input.userName ?? null,
    created_at: now,
    updated_at: now,
    signed_at: null,
    signature_provider: null,
    signature_ref: null,
  });
  await consumeContract(input.tenant.id);
  await audit({
    tenantId: input.tenant.id,
    actorSub: input.userSub,
    action: "contract.created",
    entity: "contract",
    entityId: id,
    meta: { type: type.id, doc_hash: docHash },
  });

  return { ok: true, contractId: id };
}

export async function updateDraft(input: {
  tenant: TenantRow;
  contract: ContractRow;
  userSub: string;
  typeId: ContractTypeId;
  data: Record<string, unknown>;
}): Promise<CreateDraftResult> {
  const db = tenantDb(input.tenant);
  const signatures = await db.listSignatures(input.contract.id);
  const blocked = editBlockedReason(input.contract, signatures.length > 0);
  if (blocked) return { ok: false, error: blocked };

  const type = getContractType(input.typeId);
  if (!type || type.id !== input.contract.type) {
    return { ok: false, error: "El modelo no coincide con el contrato." };
  }
  const values = withDefaultLanguage(normalizeValues(input.data));
  const validation = validateContract(type, values);
  if (!validation.valid) {
    return { ok: false, error: "Revisa los campos marcados en rojo.", errors: validation.errors };
  }

  const html = renderContractHtml({
    type,
    values,
    tenant: input.tenant,
    contractId: input.contract.id,
    createdAt: input.contract.created_at,
    signatures: [],
  });
  const docHash = await sha256HexFromBytes(new TextEncoder().encode(html));
  await db.updateDraft(input.contract.id, {
    title: contractTitle(type, values),
    data: JSON.stringify(values),
    doc_hash: docHash,
  });
  await audit({
    tenantId: input.tenant.id,
    actorSub: input.userSub,
    action: "contract.updated",
    entity: "contract",
    entityId: input.contract.id,
    meta: { doc_hash: docHash },
  });
  return { ok: true, contractId: input.contract.id };
}

export function primaryEmail(values: Record<string, string>): string | null {
  const keys = [
    "arrendatario_email",
    "comprador_email",
    "propietario_email",
    "vendedor_email",
    "arrendador_email",
    "agencia_email",
  ];
  for (const key of keys) {
    if (values[key]) return values[key];
  }
  return null;
}

export function counterpartyName(values: Record<string, string>): string {
  return (
    values.arrendatario_nombre ||
    values.comprador_nombre ||
    values.propietario_nombre ||
    values.vendedor_nombre ||
    "parte firmante"
  );
}
