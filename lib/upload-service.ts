import { audit } from "./audit";
import { newId, nowIso } from "./db";
import { MAX_UPLOAD_BYTES, documentKey, isPdf, removeDocument, saveDocument } from "./documents";
import { sha256HexFromBytes } from "./hash";
import type { Plan } from "./plans";
import { consumeContract, contractsThisMonth, tenantDb, type TenantRow } from "./tenants";
import type { UploadedSigner } from "./tenant-db";
import { UPLOADED_TYPE } from "./tenant-db";

export interface UploadContractInput {
  tenant: TenantRow;
  plan: Plan;
  userSub: string;
  userName?: string | null;
  title: string;
  fileName: string;
  bytes: Uint8Array;
  signers: UploadedSigner[];
}

export interface UploadContractResult {
  ok: boolean;
  contractId?: string;
  error?: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Stores an existing PDF as a contract: the bytes go to object storage and the
 * row keeps the file's own SHA-256, so the signature seals exactly that file.
 */
export async function createUploadedContract(
  input: UploadContractInput,
): Promise<UploadContractResult> {
  if (!input.bytes.length) return { ok: false, error: "Selecciona un archivo PDF." };
  if (input.bytes.length > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "El PDF no puede superar 10 MB." };
  }
  if (!isPdf(input.bytes)) {
    return { ok: false, error: "El archivo no parece un PDF válido." };
  }

  const signers = dedupeSigners(input.signers);
  if (!signers.length) {
    return { ok: false, error: "Añade al menos un firmante con nombre y email." };
  }
  const invalid = signers.find((signer) => !EMAIL.test(signer.email));
  if (invalid) {
    return { ok: false, error: `El email de ${invalid.name || "un firmante"} no es válido.` };
  }
  if (signers.length > 8) {
    return { ok: false, error: "Un documento admite como máximo 8 firmantes." };
  }

  const used = await contractsThisMonth(input.tenant);
  if (input.plan.max_contracts_month >= 0 && used >= input.plan.max_contracts_month) {
    return {
      ok: false,
      error: `Has alcanzado el límite de ${input.plan.max_contracts_month} contratos al mes del plan ${input.plan.name}.`,
    };
  }

  const id = newId("c");
  const now = nowIso();
  const docHash = await sha256HexFromBytes(input.bytes);
  const key = documentKey(input.tenant.id, id);
  const fileName = input.fileName.replace(/\.pdf$/i, "").trim() || "documento";
  const title = input.title.trim() || fileName;

  try {
    await saveDocument(key, input.bytes);
  } catch {
    return { ok: false, error: "El almacenamiento de archivos no está disponible ahora mismo." };
  }

  try {
    await tenantDb(input.tenant).create({
      id,
      type: UPLOADED_TYPE,
      status: "draft",
      title,
      data: JSON.stringify({ signers }),
      doc_hash: docHash,
      created_by: input.userSub,
      created_by_name: input.userName ?? null,
      created_at: now,
      updated_at: now,
      signed_at: null,
      signature_provider: null,
      signature_ref: null,
      source: "pdf",
      file_key: key,
      file_name: `${fileName}.pdf`,
    });
  } catch (error) {
    await removeDocument(key).catch(() => undefined);
    throw error;
  }

  await consumeContract(input.tenant.id);
  await audit({
    tenantId: input.tenant.id,
    actorSub: input.userSub,
    action: "contract.uploaded",
    entity: "contract",
    entityId: id,
    meta: { doc_hash: docHash, signers: signers.length, bytes: input.bytes.length },
  });

  return { ok: true, contractId: id };
}

function dedupeSigners(signers: UploadedSigner[]): UploadedSigner[] {
  const seen = new Set<string>();
  const result: UploadedSigner[] = [];
  for (const signer of signers) {
    const name = signer.name?.trim() ?? "";
    const email = signer.email?.trim().toLowerCase() ?? "";
    if (!name || !email || seen.has(email)) continue;
    seen.add(email);
    result.push({
      name,
      email,
      nif: signer.nif?.trim() || undefined,
      role: signer.role?.trim() || "firmante",
    });
  }
  return result;
}
