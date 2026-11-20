import { audit } from "./audit";
import { base64ToBytes as decodeBase64, bytesToBase64, verifyCadesSignature } from "./cades";
import { newId, nowIso, one, run } from "./db";
import { documentSignatureNames } from "./contract-doc";
import { getContractType } from "./contracts";
import { docLang, DOC_TITLE, type DocLang } from "./doc-lang";
import { baseDocument } from "./contract-service";
import { getAppEnv, getAppOrigin } from "./env";
import { sha256Hex } from "./hash";
import { contractEmailHtml, mailjetConfig, sendEmail } from "./mailjet";
import { SIGN_COPY } from "./sign-ui";
import { getTenant, tenantDb, type TenantRow } from "./tenants";
import { isUploadedContract, uploadedSigners, type ContractRow } from "./tenant-db";
import { attachTimestamp, requestTimestamp, timestampConfig, timestampFailure } from "./tsa";
import { emitWebhook } from "./webhooks";

/**
 * Firma electrónica de BrickSign (art. 26 eIDAS), generada por la plataforma.
 *
 * - El firmante acredita su identidad con un código de un solo uso que solo se
 *   envía a su email; en la base de datos únicamente queda su hash.
 * - La firma es ECDSA P-256 sobre una carga canónica: huella SHA-256 del
 *   documento sin firmas, identidad, marca de tiempo y hash de la firma previa.
 * - La clave privada llega como secreto de plataforma (`SIGNING_PRIVATE_KEY`).
 *   Si falta o no es válida, se falla en cerrado: no se crean enlaces, no se
 *   firma y no se sella.
 * - Cada firma guarda su clave pública, de modo que la verificación no necesita
 *   ninguna clave secreta. Al firmar la última parte se emite un sello con
 *   código público para comprobar el documento en `/verificar`.
 */

const REQUEST_TTL_DAYS = 14;
const MAX_OTP_ATTEMPTS = 5;

interface SigningKey {
  kid: string;
  publicJwk: JsonWebKey;
  cryptoKey: CryptoKey;
}

/** Raised when the platform signing key is absent or unusable. Fails closed. */
class SigningKeyError extends Error {
  constructor(public readonly code: "missing" | "invalid") {
    super(
      code === "missing"
        ? "Falta el secreto SIGNING_PRIVATE_KEY (Sites → Secrets)."
        : "El secreto SIGNING_PRIVATE_KEY no es una clave ECDSA P-256 válida.",
    );
    this.name = "SigningKeyError";
  }
}

export type SigningKeyStatus = "ready" | "missing" | "invalid";

let loadedKey: SigningKey | null = null;

function base64ToBytes(input: string): Uint8Array {
  const body = input
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const binary = atob(body.padEnd(Math.ceil(body.length / 4) * 4, "="));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const byte of view) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function loadSigningKey(): Promise<SigningKey> {
  if (loadedKey) return loadedKey;
  const raw = (await getAppEnv()).SIGNING_PRIVATE_KEY?.trim();
  if (!raw) throw new SigningKeyError("missing");
  try {
    const bytes = base64ToBytes(raw);
    const der = new Uint8Array(new ArrayBuffer(bytes.byteLength));
    der.set(bytes);
    const cryptoKey = await crypto.subtle.importKey(
      "pkcs8",
      der.buffer,
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign"],
    );
    const jwk = await crypto.subtle.exportKey("jwk", cryptoKey);
    if (!jwk.x || !jwk.y) throw new Error("clave sin coordenadas públicas");
    const kid = (await sha256Hex(`${jwk.x}${jwk.y}`)).slice(0, 16);
    loadedKey = {
      kid,
      publicJwk: { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, ext: true },
      cryptoKey,
    };
    return loadedKey;
  } catch {
    throw new SigningKeyError("invalid");
  }
}

/** Whether contracts can be signed right now, without throwing. */
export async function signingKeyStatus(): Promise<SigningKeyStatus> {
  try {
    await loadSigningKey();
    return "ready";
  } catch (error) {
    return error instanceof SigningKeyError && error.code === "missing" ? "missing" : "invalid";
  }
}

async function signPayload(payload: string): Promise<{ signature: string; key: SigningKey }> {
  const key = await loadSigningKey();
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key.cryptoKey,
    new TextEncoder().encode(payload),
  );
  return { signature: b64url(signature), key };
}

async function verifyPayload(
  payload: string,
  signature: string,
  publicJwk: JsonWebKey,
): Promise<boolean> {
  try {
    const cryptoKey = await crypto.subtle.importKey(
      "jwk",
      publicJwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const raw = atob(signature.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = new Uint8Array(raw.length);
    for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
    return await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      cryptoKey,
      bytes,
      new TextEncoder().encode(payload),
    );
  } catch {
    return false;
  }
}

/** Stable JSON so a payload can be re-verified byte for byte. */
function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalize(item)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalize(item)}`).join(",")}}`;
}

function randomHex(bytes = 24): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** Six digits, uniform enough for a single-use code with five attempts. */
function generateOtp(): string {
  const values = crypto.getRandomValues(new Uint32Array(1));
  return String(values[0] % 1_000_000).padStart(6, "0");
}

const SEAL_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function sealCode(): string {
  const pick = () =>
    [...crypto.getRandomValues(new Uint8Array(4))]
      .map((byte) => SEAL_ALPHABET[byte % SEAL_ALPHABET.length])
      .join("");
  return `BS-${pick()}-${pick()}`;
}

export interface CreateRequestsResult {
  ok: boolean;
  message: string;
}

export interface PendingSignature {
  id: string;
  name: string;
  email: string;
  role: string;
  kind: PartyKind;
  order: number;
  status: string;
  signedAt: string | null;
  link: string;
}

/** A party signs the contract; a guarantor or witness signs alongside it. */
export type PartyKind = "signer" | "guarantor" | "witness";

interface SignerSlot {
  role: string;
  name: string;
  email: string;
  nif: string | null;
  kind: PartyKind;
  order: number;
}

const kindOfRole = (role: string): PartyKind =>
  role === "avalista" ? "guarantor" : role === "testigo" ? "witness" : "signer";

/**
 * Parties sign in the order they appear in the document (arrendador, then
 * arrendatario); guarantors and witnesses sign in a final parallel turn.
 */
function assignSigningOrder(slots: Array<Omit<SignerSlot, "order">>): SignerSlot[] {
  let partyOrder = 0;
  const ordered = slots.map((slot) => {
    if (slot.kind !== "signer") return { ...slot, order: 0 };
    partyOrder += 1;
    return { ...slot, order: partyOrder };
  });
  const lastPartyTurn = partyOrder || 1;
  return ordered.map((slot) => (slot.order === 0 ? { ...slot, order: lastPartyTurn + 1 } : slot));
}

export interface SignResult {
  ok: boolean;
  error?: string;
}

/**
 * Creates one signature request per party and emails each its own link and
 * single-use code. Requires both a working mail provider and the signing key:
 * without them the link would be useless or unattributable, so nothing is
 * created.
 */
export async function createSignatureRequests(
  tenant: TenantRow,
  contract: ContractRow,
): Promise<CreateRequestsResult> {
  // Templates derive their signers from the form; uploaded PDFs carry the
  // signer list chosen at upload time.
  const signers = isUploadedContract(contract)
    ? assignSigningOrder(
        uploadedSigners(contract).map((signer) => ({
          role: signer.role ?? "firmante",
          name: signer.name,
          email: signer.email,
          nif: signer.nif ?? null,
          kind: kindOfRole(signer.role ?? "firmante"),
        })),
      )
    : (() => {
        const type = getContractType(contract.type);
        if (!type) throw new Error("Modelo de contrato desconocido");
        const values = JSON.parse(contract.data) as Record<string, string>;
        const slots: Array<Omit<SignerSlot, "order">> = documentSignatureNames(values, type.id).map(
          (signer) => ({ ...signer, kind: "signer" as PartyKind }),
        );
        // Optional guarantor and witness: they get their own link and code.
        if (values.avalista_nombre || values.avalista_email) {
          slots.push({
            role: "avalista",
            name: values.avalista_nombre ?? "",
            email: values.avalista_email ?? "",
            nif: values.avalista_nif || null,
            kind: "guarantor",
          });
        }
        if (values.testigo_nombre || values.testigo_email) {
          slots.push({
            role: "testigo",
            name: values.testigo_nombre ?? "",
            email: values.testigo_email ?? "",
            nif: values.testigo_nif || null,
            kind: "witness",
          });
        }
        return assignSigningOrder(slots);
      })();
  const validSigners = signers.filter((signer) => signer.name && signer.email);
  if (!validSigners.length) {
    return { ok: false, message: "Añade el nombre y el email de los firmantes antes de enviar el documento a firma." };
  }

  const keyStatus = await signingKeyStatus();
  if (keyStatus !== "ready") {
    return {
      ok: false,
      message:
        keyStatus === "missing"
          ? "No se puede enviar a firma: la plataforma no tiene configurada su clave de firma (secreto SIGNING_PRIVATE_KEY en Sites → Secrets)."
          : "No se puede enviar a firma: el secreto SIGNING_PRIVATE_KEY no es una clave ECDSA P-256 válida.",
    };
  }

  if (!(await mailjetConfig()).configured) {
    return {
      ok: false,
      message:
        "El código de un solo uso se envía únicamente al email del firmante. El envío de correo aún no está activado: pide a un administrador de la plataforma que lo active antes de enviar el contrato a firma.",
    };
  }

  const db = tenantDb(tenant);
  const origin = await getAppOrigin();
  const { docHash } = await baseDocument(tenant, contract);

  // El firmante lee la solicitud en el idioma guardado con el contrato. Los PDF
  // subidos y los contratos anteriores no traen el campo y siguen en castellano;
  // el título del modelo se traduce cuando existe en ese idioma.
  const language = ((): DocLang => {
    try {
      return docLang(JSON.parse(contract.data) as Record<string, string>);
    } catch {
      return "es";
    }
  })();
  const copy = SIGN_COPY[language];
  const emailTitle =
    language === "es" ? contract.title : (DOC_TITLE[language][contract.type] ?? contract.title);

  await db.clearPendingRequests(contract.id);

  for (const signer of validSigners) {
    const token = randomHex();
    const otp = generateOtp();
    const link = `${origin}/firmar/${tenant.id}/${token}`;

    await db.createSignatureRequest({
      id: newId("srq"),
      contract_id: contract.id,
      role: signer.role,
      signer_name: signer.name,
      signer_email: signer.email,
      signer_doc: signer.nif,
      doc_hash: docHash,
      token,
      token_hash: await sha256Hex(token),
      otp_hash: await sha256Hex(`${token}:${otp}`),
      attempts: 0,
      status: "pending",
      expires_at: new Date(Date.now() + REQUEST_TTL_DAYS * 86_400_000).toISOString(),
      created_at: nowIso(),
      signed_at: null,
      party_kind: signer.kind,
      signing_order: signer.order,
    });

    const sent = await sendEmail({
      tenantId: tenant.id,
      contractId: contract.id,
      to: signer.email,
      toName: signer.name,
      subject: `${copy.pendingEyebrow} · ${emailTitle}`,
      html: contractEmailHtml({
        tenantName: tenant.name,
        contractTitle: emailTitle,
        contractId: contract.id,
        ctaUrl: link,
        brandColor: tenant.brand_color,
        lang: language,
        message: `${copy.email.otpIntro(signer.name.split(" ")[0])} <strong style="font-size:18px;letter-spacing:3px">${otp}</strong>. ${copy.email.otpNote(REQUEST_TTL_DAYS)}`,
      }),
    });
    if (!sent.ok) {
      // No delivery, no signature: drop the requests so no unusable link lingers.
      await db.clearPendingRequests(contract.id);
      return {
        ok: false,
        message: `No se pudo enviar el código a ${signer.email}. Revisa la integración de correo y vuelve a intentarlo.`,
      };
    }
  }

  await db.markPending(contract.id, "bricksign", `sigreq_${contract.id.slice(0, 8)}`, docHash);
  await audit({
    tenantId: tenant.id,
    actorSub: contract.created_by,
    action: "signature.requests_created",
    entity: "contract",
    entityId: contract.id,
    meta: { signers: validSigners.length, doc_hash: docHash },
  });

  // Portals and CRMs learn that the contract is out for signature.
  await emitWebhook(tenant.id, "contract.sent", {
    contract_id: contract.id,
    title: contract.title,
    doc_hash: docHash,
    signers: validSigners.map((signer) => ({
      name: signer.name,
      email: signer.email,
      role: signer.role,
      order: signer.order,
    })),
  });

  return {
    ok: true,
    message: `Enviado a ${validSigners.length} firmante(s): cada uno recibe su enlace y su código por email.`,
  };
}

export async function pendingSignatures(
  tenant: TenantRow,
  contract: ContractRow,
): Promise<PendingSignature[]> {
  const origin = await getAppOrigin();
  const rows = await tenantDb(tenant).listSignatureRequests(contract.id);
  return rows.map((row) => ({
    id: row.id,
    name: row.signer_name,
    email: row.signer_email,
    role: row.role,
    kind: (row.party_kind ?? "signer") as PartyKind,
    order: Number(row.signing_order ?? 1),
    status: row.status,
    signedAt: row.signed_at,
    link: `${origin}/firmar/${tenant.id}/${row.token}`,
  }));
}

export interface SignRequestInput {
  tenantId: string;
  token: string;
  otp: string;
  consent: boolean;
  ip: string;
  userAgent: string;
}

/** Validates the one-time code and signs the document as the invited party. */
export async function signAsParty(input: SignRequestInput): Promise<SignResult> {
  if (!input.consent) return { ok: false, error: "Debes aceptar la firma del documento." };

  const tenant = await getTenant(input.tenantId);
  if (!tenant) return { ok: false, error: "Enlace de firma no válido." };

  const db = tenantDb(tenant);
  const request = await db.getSignatureRequestByToken(await sha256Hex(input.token));
  if (!request) return { ok: false, error: "Enlace de firma no válido o ya utilizado." };
  if (request.status === "signed") return { ok: false, error: "Este documento ya está firmado por ti." };
  if (request.status !== "pending") {
    return { ok: false, error: "Esta solicitud de firma ya no está activa. Pide un enlace nuevo." };
  }
  if (Date.parse(request.expires_at) < Date.now()) {
    return { ok: false, error: "El enlace ha caducado. Pide uno nuevo." };
  }
  if (request.attempts >= MAX_OTP_ATTEMPTS) {
    return { ok: false, error: "Demasiados intentos con código incorrecto. Solicita un código nuevo." };
  }

  if ((await sha256Hex(`${input.token}:${input.otp.trim()}`)) !== request.otp_hash) {
    await db.incrementAttempts(request.id);
    return { ok: false, error: "El código de verificación no es correcto." };
  }

  const contract = await db.get(request.contract_id);
  if (!contract) return { ok: false, error: "Contrato no encontrado." };
  if (contract.immutable) return { ok: false, error: "Este contrato ya está cerrado." };

  // Signing order: nobody signs before the parties of an earlier turn.
  const queue = await db.listSignatureRequests(contract.id);
  const blocking = queue.find(
    (item) => item.status === "pending" && Number(item.signing_order ?? 1) < Number(request.signing_order ?? 1),
  );
  if (blocking) {
    return {
      ok: false,
      error: `Firma en orden: antes debe firmar ${blocking.signer_name}. Tu enlace y tu código siguen siendo válidos: podrás firmar en cuanto lo haga.`,
    };
  }

  const { docHash } = await baseDocument(tenant, contract);
  if (contract.doc_hash && contract.doc_hash !== docHash) {
    return {
      ok: false,
      error:
        "El documento ha cambiado desde que se envió a firma. Pide al responsable que lo reenvíe antes de firmar.",
    };
  }

  const existing = await db.listSignatures(contract.id);
  const signedAt = nowIso();
  const payload = canonicalize({
    alg: "ES256",
    contract_id: contract.id,
    doc_hash: docHash,
    signer_name: request.signer_name,
    signer_email: request.signer_email,
    signer_doc: request.signer_doc ?? "",
    role: request.role,
    otp_verified: true,
    consented_at: signedAt,
    prev_chain: existing.at(-1)?.hash ?? "genesis",
    workspace: tenant.id,
  });

  let signed: Awaited<ReturnType<typeof signPayload>>;
  try {
    signed = await signPayload(payload);
  } catch (error) {
    // Fail closed: no signature, no ledger entry, no seal.
    const missing = error instanceof SigningKeyError && error.code === "missing";
    return {
      ok: false,
      error: missing
        ? "La firma electrónica no está disponible: la plataforma no tiene configurada su clave de firma. Avisa al administrador; podrás firmar cuando se restablezca."
        : "La firma electrónica no está disponible: la clave de firma de la plataforma no es válida. Avisa al administrador.",
    };
  }

  // Sello de tiempo cualificado (RFC 3161) sobre el valor de firma ES256, igual
  // que en el flujo con certificado. Con TSA configurada, un fallo impide
  // registrar la firma: no se degrada en silencio a una firma sin sello.
  const timestamp = await requestTimestamp(decodeBase64(signed.signature));
  const timestampsBlocked = timestampFailure(timestamp);
  if (timestampsBlocked) return { ok: false, error: timestampsBlocked };

  const timestampMeta =
    timestamp.ok && timestamp.tokenDer
      ? {
          tsa: timestamp.tsa ?? "TSA cualificada",
          time: timestamp.time ?? nowIso(),
          serial: timestamp.serial ?? "",
          policy: timestamp.policy ?? "",
          chain_valid: timestamp.tsaChainValid ?? false,
          token_base64: bytesToBase64(timestamp.tokenDer),
        }
      : null;
  const timestampError = timestampMeta ? null : timestamp.error ?? "TSA cualificada no configurada.";

  await db.addSignature({
    id: newId("sig"),
    contract_id: contract.id,
    role: request.role,
    signer_name: request.signer_name,
    signer_email: request.signer_email,
    signer_doc: request.signer_doc,
    method: "bricksign_advanced",
    provider: "BrickSign",
    provider_ref: request.id,
    doc_hash: docHash,
    evidence: JSON.stringify({
      scheme: "bricksign-advanced-v1",
      alg: "ES256",
      kid: signed.key.kid,
      public_jwk: signed.key.publicJwk,
      payload,
      signature: signed.signature,
      timestamped: Boolean(timestampMeta),
      timestamp: timestampMeta,
      timestamp_error: timestampError,
      ip: input.ip,
      user_agent: input.userAgent,
      consented_at: signedAt,
    }),
    status: "signed",
    created_at: signedAt,
    completed_at: signedAt,
  });
  await db.markRequestSigned(request.id, signedAt);

  await emitWebhook(tenant.id, "signature.signed", {
    contract_id: contract.id,
    signer: request.signer_name,
    email: request.signer_email,
    role: request.role,
    signed_at: signedAt,
    doc_hash: docHash,
  });

  const allRequests = await db.listSignatureRequests(contract.id);
  const allSigned = allRequests.length > 0 && allRequests.every((item) => item.status === "signed");
  if (allSigned) {
    await db.markSigned(contract.id, "bricksign", `seal_${contract.id.slice(0, 8)}`, docHash);
    const seal = await createSeal(tenant.id, contract.id, docHash);
    await emitWebhook(tenant.id, "contract.sealed", {
      contract_id: contract.id,
      seal,
      doc_hash: docHash,
    });
  }

  await audit({
    tenantId: tenant.id,
    actorSub: `signer:${request.signer_email}`,
    actorEmail: request.signer_email,
    action: allSigned ? "signature.sealed" : "signature.signed",
    entity: "contract",
    entityId: contract.id,
    meta: {
      signer: request.signer_name,
      doc_hash: docHash,
      kid: signed.key.kid,
      timestamped: Boolean(timestampMeta),
      tsa: timestampMeta?.tsa ?? null,
    },
  });

  return { ok: true };
}

/* ------------------------------------------------------------------------ *
 * Firma con el certificado del firmante (FNMT, DNIe u otro X.509)           *
 *                                                                          *
 * El firmante firma la carga canónica con AutoFirma (CAdES detached) y      *
 * sube el .sig. El servidor verifica la huella, la firma, la cadena hasta    *
 * una raíz FNMT/DNIe y la revocación (OCSP/CRL), pide un sello de tiempo a   *
 * la TSA cualificada configurada y guarda el CMS resultante como CAdES-T.   *
 * ------------------------------------------------------------------------ */

export interface CertificatePreparation {
  ok: boolean;
  error?: string;
  contractId?: string;
  contractType?: string;
  contractTitle?: string;
  signerName?: string;
  signerDoc?: string | null;
  payload?: string;
  payloadHash?: string;
  docHash?: string;
  /** Idioma elegido por las partes, para la interfaz de firma. */
  language?: DocLang;
  /** Hay TSA cualificada configurada para emitir CAdES-T. */
  timestampReady?: boolean;
}

function certificatePayloadFields(input: {
  tenantId: string;
  contractId: string;
  docHash: string;
  signerName: string;
  signerEmail: string;
  signerDoc: string | null;
  role: string;
  prevChain: string;
  partyKind: string;
}): string {
  return canonicalize({
    alg: "CAdES",
    contract_id: input.contractId,
    doc_hash: input.docHash,
    signer_name: input.signerName,
    signer_email: input.signerEmail,
    signer_doc: input.signerDoc ?? "",
    role: input.role,
    party_kind: input.partyKind,
    method: "certificate",
    prev_chain: input.prevChain,
    workspace: input.tenantId,
  });
}

/** Normaliza NIF/NIE para compararlo con el `serialNumber` del certificado. */
function normalizeDoc(value: string | null | undefined): string {
  return (value ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
}

/**
 * Idioma guardado en el contrato de una solicitud, para títulos y metadatos.
 * Cae en castellano si el enlace no existe o el documento es un PDF.
 */
export async function signatureRequestLanguage(
  tenantId: string,
  token: string,
): Promise<DocLang> {
  try {
    const tenant = await getTenant(tenantId);
    if (!tenant) return "es";
    const db = tenantDb(tenant);
    const request = await db.getSignatureRequestByToken(await sha256Hex(token));
    if (!request) return "es";
    const contract = await db.get(request.contract_id);
    if (!contract || isUploadedContract(contract)) return "es";
    return docLang(JSON.parse(contract.data) as Record<string, string>);
  } catch {
    return "es";
  }
}

/**
 * Carga una solicitud pendiente y devuelve la carga exacta que el firmante debe
 * firmar con su certificado. Read-only: no marca nada como firmado.
 */
export async function prepareCertificateSigning(
  tenantId: string,
  token: string,
): Promise<CertificatePreparation> {
  const tenant = await getTenant(tenantId);
  if (!tenant) return { ok: false, error: "Enlace de firma no válido." };
  const db = tenantDb(tenant);
  const request = await db.getSignatureRequestByToken(await sha256Hex(token));
  if (!request) return { ok: false, error: "Enlace de firma no válido o ya utilizado." };

  const contract = await db.get(request.contract_id);
  let language: DocLang = "es";
  if (contract) {
    try {
      language = docLang(JSON.parse(contract.data) as Record<string, string>);
    } catch {
      language = "es";
    }
  }
  if (!contract) return { ok: false, error: "Contrato no encontrado.", language };
  if (request.status === "signed") {
    return { ok: false, error: "Este documento ya está firmado por ti.", language };
  }
  if (request.status !== "pending") {
    return { ok: false, error: "Esta solicitud de firma ya no está activa. Pide un enlace nuevo.", language };
  }
  if (Date.parse(request.expires_at) < Date.now()) {
    return { ok: false, error: "El enlace ha caducado. Pide uno nuevo.", language };
  }
  if (contract.immutable) return { ok: false, error: "Este contrato ya está cerrado.", language };

  const queue = await db.listSignatureRequests(contract.id);
  const blocking = queue.find(
    (item) => item.status === "pending" && Number(item.signing_order ?? 1) < Number(request.signing_order ?? 1),
  );
  if (blocking) {
    return {
      ok: false,
      error: `Firma en orden: antes debe firmar ${blocking.signer_name}. Tu enlace sigue siendo válido.`,
      language,
    };
  }

  const { docHash } = await baseDocument(tenant, contract);
  if (contract.doc_hash && contract.doc_hash !== docHash) {
    return {
      ok: false,
      error: "El documento ha cambiado desde que se envió a firma. Pide al responsable que lo reenvíe.",
      language,
    };
  }

  const existing = await db.listSignatures(contract.id);
  const payload = certificatePayloadFields({
    tenantId: tenant.id,
    contractId: contract.id,
    docHash,
    signerName: request.signer_name,
    signerEmail: request.signer_email,
    signerDoc: request.signer_doc,
    role: request.role,
    prevChain: existing.at(-1)?.hash ?? "genesis",
    partyKind: request.party_kind ?? "signer",
  });

  return {
    ok: true,
    contractId: contract.id,
    contractType: contract.type,
    contractTitle: contract.title,
    signerName: request.signer_name,
    signerDoc: request.signer_doc,
    payload,
    payloadHash: await sha256Hex(payload),
    docHash,
    language,
    timestampReady: Boolean(await timestampConfig()),
  };
}

export interface CertificateSignInput {
  tenantId: string;
  token: string;
  payloadHash: string;
  signatureBase64: string;
  consent: boolean;
  ip: string;
  userAgent: string;
}

/** Valida la firma CAdES del firmante y la registra en el expediente. */
export async function signAsPartyWithCertificate(
  input: CertificateSignInput,
): Promise<SignResult> {
  if (!input.consent) return { ok: false, error: "Debes aceptar la firma del documento." };

  const prepared = await prepareCertificateSigning(input.tenantId, input.token);
  if (!prepared.ok || !prepared.payload || !prepared.payloadHash) {
    return { ok: false, error: prepared.error ?? "Enlace de firma no válido." };
  }
  if (prepared.payloadHash !== input.payloadHash) {
    return {
      ok: false,
      error: "El documento cambió mientras firmabas. Recarga la página y vuelve a firmar.",
    };
  }

  const verification = await verifyCadesSignature({
    signatureBase64: input.signatureBase64,
    payload: prepared.payload,
  });
  if (!verification.ok) {
    return { ok: false, error: verification.error ?? "La firma no es válida." };
  }

  // El certificado debe ser de quien dice ser: si hay DNI del firmante, debe coincidir.
  const declared = normalizeDoc(prepared.signerDoc);
  const certified = normalizeDoc(verification.nif);
  if (declared && certified && declared !== certified) {
    return {
      ok: false,
      error: "El certificado no corresponde al firmante: el NIF del titular no coincide con el de la solicitud.",
    };
  }

  const tenant = await getTenant(input.tenantId);
  if (!tenant) return { ok: false, error: "Enlace de firma no válido." };
  const db = tenantDb(tenant);
  const request = await db.getSignatureRequestByToken(await sha256Hex(input.token));
  if (!request || request.status !== "pending") {
    return { ok: false, error: "Esta solicitud de firma ya no está activa. Pide un enlace nuevo." };
  }
  const contract = await db.get(request.contract_id);
  if (!contract) return { ok: false, error: "Contrato no encontrado." };

  // Sello de tiempo cualificado (CAdES-T). Si hay TSA configurada, un fallo
  // impide firmar: no se degrada en silencio a CAdES-BES.
  let storedSignatureBase64 = input.signatureBase64;
  let timestampMeta: {
    tsa: string;
    time: string;
    serial: string;
    policy: string;
    chain_valid: boolean;
  } | null = null;
  let timestampError: string | null = null;

  const timestamp = await requestTimestamp(decodeBase64(input.signatureBase64));
  const timestampsBlocked = timestampFailure(timestamp);
  if (timestampsBlocked) return { ok: false, error: timestampsBlocked };
  if (timestamp.ok && timestamp.tokenDer) {
    try {
      const stamped = attachTimestamp(decodeBase64(input.signatureBase64), timestamp.tokenDer);
      const recheck = await verifyCadesSignature({
        signatureBase64: bytesToBase64(stamped),
        payload: prepared.payload,
        checkTrust: false,
      });
      if (!recheck.ok) throw new Error(recheck.error ?? "La firma con sello no revalida.");
      storedSignatureBase64 = bytesToBase64(stamped);
      timestampMeta = {
        tsa: timestamp.tsa ?? "TSA cualificada",
        time: timestamp.time ?? nowIso(),
        serial: timestamp.serial ?? "",
        policy: timestamp.policy ?? "",
        chain_valid: timestamp.tsaChainValid ?? false,
      };
    } catch (error) {
      return {
        ok: false,
        error: `No se pudo incorporar el sello de tiempo a la firma: ${
          error instanceof Error ? error.message : "error desconocido"
        }`,
      };
    }
  } else {
    timestampError = timestamp.error ?? "TSA cualificada no configurada.";
  }

  const signedAt = verification.signedAt ?? nowIso();
  await db.addSignature({
    id: newId("sig"),
    contract_id: contract.id,
    role: request.role,
    signer_name: request.signer_name,
    signer_email: request.signer_email,
    signer_doc: request.signer_doc,
    method: "certificate_cades",
    provider: verification.issuer || "Certificado X.509",
    provider_ref: request.id,
    doc_hash: prepared.docHash ?? request.doc_hash,
    evidence: JSON.stringify({
      scheme: "cades-certificate-v1",
      format: "CAdES",
      digest: verification.digest,
      algorithm: verification.algorithm,
      payload: prepared.payload,
      signature_base64: storedSignatureBase64,
      certificate: {
        subject: verification.subject,
        nif: verification.nif,
        organization: verification.organization,
        issuer: verification.issuer,
        serial: verification.serial,
        not_before: verification.notBefore,
        not_after: verification.notAfter,
      },
      timestamped: Boolean(timestampMeta),
      timestamp: timestampMeta,
      timestamp_error: timestampError,
      chain: verification.chain ?? null,
      revocation: verification.revocation ?? null,
      signing_time: verification.signedAt,
      ip: input.ip,
      user_agent: input.userAgent,
      consented_at: nowIso(),
    }),
    status: "signed",
    created_at: signedAt,
    completed_at: signedAt,
  });
  await db.markRequestSigned(request.id, signedAt);

  await emitWebhook(tenant.id, "signature.signed", {
    contract_id: contract.id,
    signer: request.signer_name,
    email: request.signer_email,
    role: request.role,
    signed_at: signedAt,
    doc_hash: prepared.docHash ?? request.doc_hash,
    method: "certificate_cades",
  });

  const allRequests = await db.listSignatureRequests(contract.id);
  const allSigned = allRequests.length > 0 && allRequests.every((item) => item.status === "signed");
  if (allSigned) {
    const docHash = prepared.docHash ?? request.doc_hash;
    await db.markSigned(contract.id, "bricksign", `seal_${contract.id.slice(0, 8)}`, docHash);
    const seal = await createSeal(tenant.id, contract.id, docHash);
    await emitWebhook(tenant.id, "contract.sealed", {
      contract_id: contract.id,
      seal,
      doc_hash: docHash,
    });
  }

  await audit({
    tenantId: tenant.id,
    actorSub: `signer:${request.signer_email}`,
    actorEmail: request.signer_email,
    action: allSigned ? "signature.sealed" : "signature.signed",
    entity: "contract",
    entityId: contract.id,
    meta: {
      signer: request.signer_name,
      method: "certificate_cades",
      nif: verification.nif ?? null,
      timestamped: Boolean(timestampMeta),
      tsa: timestampMeta?.tsa ?? null,
    },
  });

  return { ok: true };
}

async function createSeal(tenantId: string, contractId: string, docHash: string): Promise<string> {
  const existing = await getSeal(tenantId, contractId);
  if (existing) return existing;
  const code = sealCode();
  await run(
    `INSERT INTO seals (code, tenant_id, contract_id, doc_hash, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(tenant_id, contract_id) DO NOTHING`,
    [code, tenantId, contractId, docHash, nowIso()],
  );
  return (await getSeal(tenantId, contractId)) ?? code;
}

export async function getSeal(tenantId: string, contractId: string): Promise<string | null> {
  const row = await one<{ code: string }>(
    `SELECT code FROM seals WHERE tenant_id = ? AND contract_id = ?`,
    [tenantId, contractId],
  );
  return row?.code ?? null;
}

export interface SealRecord {
  tenantId: string;
  contractId: string;
  createdAt: string;
}

export async function sealByCode(code: string): Promise<SealRecord | null> {
  const row = await one<{ tenant_id: string; contract_id: string; created_at: string }>(
    `SELECT tenant_id, contract_id, created_at FROM seals WHERE code = ?`,
    [code.trim().toUpperCase()],
  );
  if (!row) return null;
  return { tenantId: row.tenant_id, contractId: row.contract_id, createdAt: row.created_at };
}

export interface EvidenceCheck {
  label: string;
  ok: boolean;
  detail?: string;
}

export interface EvidenceReport {
  ok: boolean;
  docHash: string;
  checks: EvidenceCheck[];
  signatures: Array<{
    name: string;
    email: string;
    role: string;
    doc: string | null;
    signedAt: string | null;
    kid: string | null;
    publicJwk: JsonWebKey | null;
    ledgerHash: string | null;
    valid: boolean;
    /** Sello RFC 3161 de esa firma, listo para mostrar. */
    timestamp: EvidenceTimestamp;
  }>;
}

interface StoredTimestamp {
  tsa?: string;
  time?: string;
  serial?: string;
  policy?: string;
  chain_valid?: boolean;
}

interface StoredEvidence {
  payload?: string;
  signature?: string;
  public_jwk?: JsonWebKey;
  kid?: string;
  timestamped?: boolean;
  timestamp?: StoredTimestamp | null;
  timestamp_error?: string | null;
}

/** Sello de tiempo de una firma tal como se guardó en su evidencia. */
export interface EvidenceTimestamp {
  /** El sello se obtuvo y se verificó al firmar. */
  valid: boolean;
  tsa: string | null;
  time: string | null;
  policy: string | null;
  /** La cadena del certificado de la TSA llega a la raíz de la FNMT. */
  chainValid: boolean;
  /** Motivo por el que la firma quedó sin sello. */
  error: string | null;
}

function parseEvidence(raw: string | null): StoredEvidence {
  try {
    return JSON.parse(raw ?? "{}") as StoredEvidence;
  } catch {
    return {};
  }
}

export function evidenceTimestamp(raw: string | null): EvidenceTimestamp {
  const evidence = parseEvidence(raw);
  const stamp = evidence.timestamp ?? null;
  return {
    valid: Boolean(evidence.timestamped && stamp),
    tsa: stamp?.tsa ?? null,
    time: stamp?.time ?? null,
    policy: stamp?.policy ?? null,
    chainValid: stamp?.chain_valid === true,
    error: evidence.timestamp_error ?? null,
  };
}

function prevChainOf(payload: string | undefined): string {
  if (!payload) return "";
  try {
    const parsed = JSON.parse(payload) as { prev_chain?: string };
    return parsed.prev_chain ?? "genesis";
  } catch {
    return "";
  }
}

/** Recomputes the document hash and verifies every signature and chain link. */
export async function verifyEvidence(
  tenant: TenantRow,
  contract: ContractRow,
): Promise<EvidenceReport> {
  const rows = await tenantDb(tenant).listSignatures(contract.id);
  const { docHash } = await baseDocument(tenant, contract);
  const checks: EvidenceCheck[] = [
    {
      label: "Huella del documento",
      ok: !contract.doc_hash || contract.doc_hash === docHash,
      detail: `SHA-256 ${docHash.slice(0, 24)}…`,
    },
  ];
  const signatures: EvidenceReport["signatures"] = [];
  let previous: string | null = null;

  for (const row of rows) {
    const evidence = parseEvidence(row.evidence);
    const valid =
      Boolean(evidence.payload && evidence.signature && evidence.public_jwk) &&
      (await verifyPayload(
        evidence.payload as string,
        evidence.signature as string,
        evidence.public_jwk as JsonWebKey,
      ));
    const chainOk = valid && prevChainOf(evidence.payload) === (previous ?? "genesis");

    checks.push({
      label: `Firma de ${row.signer_name}`,
      ok: valid,
      detail: valid ? `ES256 · clave ${evidence.kid ?? "—"}` : "Firma no verificable",
    });
    checks.push({
      label: `Cadena de ${row.signer_name}`,
      ok: chainOk,
      detail: chainOk ? "Enlazada con la firma anterior" : "La cadena no coincide",
    });

    signatures.push({
      name: row.signer_name,
      email: row.signer_email,
      role: row.role,
      doc: row.signer_doc,
      signedAt: row.completed_at,
      kid: evidence.kid ?? null,
      publicJwk: evidence.public_jwk ?? null,
      ledgerHash: row.hash,
      valid,
      timestamp: evidenceTimestamp(row.evidence),
    });
    previous = row.hash;
  }

  return {
    ok: signatures.length > 0 && checks.every((check) => check.ok),
    docHash,
    checks,
    signatures,
  };
}
