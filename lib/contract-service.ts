import { audit } from "./audit";
import { newId, nowIso, one } from "./db";
import { renderContractHtml } from "./contract-doc";
import {
  contractTitle,
  getContractType,
  normalizeValues,
  validateContract,
  type ContractTypeDef,
} from "./contracts";
import { sha256HexFromBytes } from "./hash";
import { readDocument } from "./documents";
import { getAppOrigin } from "./env";
import { checkContractAllowed, type Plan } from "./plans";
import { contractsThisMonth, consumeContract, tenantDb, type TenantRow } from "./tenants";
import { isUploadedContract, type ContractRow, type ContractTypeId } from "./tenant-db";

export interface RenderedContract {
  /** Empty for uploaded PDFs: those are served as their original file. */
  html: string;
  docHash: string;
  values: Record<string, string>;
  type: ContractTypeDef | null;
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

export interface CreateDraftResult {
  ok: boolean;
  contractId?: string;
  error?: string;
  errors?: Record<string, string>;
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

  const values = normalizeValues(input.data);
  const validation = validateContract(type, values);
  if (!validation.valid) {
    return { ok: false, error: "Revisa los campos marcados en rojo.", errors: validation.errors };
  }

  const used = await contractsThisMonth(input.tenant);
  const limit = checkContractAllowed(input.plan, type.id, used);
  if (!limit.ok) return { ok: false, error: limit.reason };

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
  if (input.contract.immutable || input.contract.status === "signed") {
    return { ok: false, error: "Un contrato firmado es inmutable: no se puede editar." };
  }
  const type = getContractType(input.typeId);
  if (!type || type.id !== input.contract.type) {
    return { ok: false, error: "El modelo no coincide con el contrato." };
  }
  const values = normalizeValues(input.data);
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
  const db = tenantDb(input.tenant);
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
