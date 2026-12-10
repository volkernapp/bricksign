import * as asn1js from "asn1js";
import { Certificate, ContentInfo, SignedData, createECDSASignatureFromCMS } from "pkijs";

import { checkChainRevocation, resolveSignerCertificate, validateCertificateChain } from "./x509";

/**
 * Verificación de firmas CAdES (PKCS#7) hechas con el certificado del firmante
 * FNMT o DNIe. Se usa la firma *detached* que produce AutoFirma: el documento
 * viaja aparte y la firma cubre su contenido.
 *
 * Lo que se comprueba aquí, en servidor y sin secretos:
 *  - que el `messageDigest` firmado coincide con el hash de la carga;
 *  - que la firma criptográfica del firmante valida con su clave pública;
 *  - quién es el titular (CN y NIF del atributo serialNumber);
 *  - vigencia del certificado en el momento de la firma;
 *  - que la cadena encadena hasta una raíz FNMT/DNIe incrustada;
 *  - que ni el firmante ni las CA intermedias están revocados (OCSP o CRL).
 */

const OID_DIGEST = {
  "1.3.14.3.2.26": "SHA-1",
  "2.16.840.1.101.3.4.2.1": "SHA-256",
  "2.16.840.1.101.3.4.2.2": "SHA-384",
  "2.16.840.1.101.3.4.2.3": "SHA-512",
} as const;

const OID_RSA = "1.2.840.113549.1.1.1";
const OID_EC = "1.2.840.10045.2.1";
const OID_CURVES: Record<string, { name: string; size: number }> = {
  "1.2.840.10045.3.1.7": { name: "P-256", size: 32 },
  "1.3.132.0.34": { name: "P-384", size: 48 },
  "1.3.132.0.35": { name: "P-521", size: 66 },
};

const OID_MESSAGE_DIGEST = "1.2.840.113549.1.9.4";
const OID_SIGNING_TIME = "1.2.840.113549.1.9.5";

const OID_CN = "2.5.4.3";
const OID_SERIAL_NUMBER = "2.5.4.5";
const OID_ORG = "2.5.4.10";

export interface CadesResult {
  ok: boolean;
  error?: string;
  /** Cadena validada hasta una raíz FNMT/DNIe. */
  chain?: { valid: boolean; root?: string; length: number };
  /** Resultado de la comprobación de revocación. */
  revocation?: { method: string; checked_at: string };
  /** Nombre del titular tal y como figura en el certificado. */
  subject?: string;
  /** NIF/NIE del atributo serialNumber de los certificados españoles. */
  nif?: string;
  organization?: string;
  issuer?: string;
  serial?: string;
  notBefore?: string;
  notAfter?: string;
  signedAt?: string;
  digest?: string;
  algorithm?: string;
}

export function base64ToBytes(input: string): Uint8Array {
  const body = input.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(body.padEnd(Math.ceil(body.length / 4) * 4, "="));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function bufferOf(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copy.set(bytes);
  return copy.buffer;
}

function attrText(attr: unknown): string {
  const value = (attr as { valueBlock?: { value?: unknown } })?.valueBlock?.value;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((item) => attrText(item as asn1js.Any)).join("");
  return String(value ?? "");
}

function rdn(cert: Certificate, oid: string): string {
  const found = cert.subject.typesAndValues.find((item) => item.type === oid);
  return found ? attrText(found.value) : "";
}

async function digestBytes(alg: string, data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest(alg, bufferOf(data)));
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a[index] ^ b[index];
  return diff === 0;
}

/**
 * CAdES guarda la firma ECDSA como DER (r, s) y WebCrypto la exige en crudo
 * (r || s, con cada mitad del tamaño de la curva). Si ya viene en crudo, se
 * deja tal cual.
 */
function ecdsaRawSignature(signature: Uint8Array, pointSize: number): Uint8Array | null {
  if (signature.length === pointSize * 2) return signature;
  const parsed = asn1js.fromBER(bufferOf(signature));
  if (parsed.offset === -1) return null;
  const raw = new Uint8Array(createECDSASignatureFromCMS(parsed.result, pointSize));
  return raw.length === pointSize * 2 ? raw : null;
}

/** Verifica una firma CAdES detached contra la carga que dice firmar. */
export async function verifyCadesSignature(input: {
  signatureBase64: string;
  payload: string;
  /** Permite omitir cadena y revocación al revalidar una firma ya comprobada. */
  checkTrust?: boolean;
}): Promise<CadesResult> {
  let signedData: SignedData;
  try {
    const der = base64ToBytes(input.signatureBase64);
    const parsed = asn1js.fromBER(bufferOf(der));
    if (parsed.offset === -1) return { ok: false, error: "La firma no es un DER válido." };
    const contentInfo = new ContentInfo({ schema: parsed.result });
    if (contentInfo.contentType !== "1.2.840.113549.1.7.2") {
      return { ok: false, error: "El fichero no es una firma PKCS#7/CAdES." };
    }
    signedData = new SignedData({ schema: contentInfo.content });
  } catch {
    return { ok: false, error: "No se pudo leer la firma CAdES." };
  }

  if (!signedData.signerInfos.length) return { ok: false, error: "La firma no contiene firmantes." };
  if (signedData.encapContentInfo.eContent) {
    return {
      ok: false,
      error: "La firma incluye el documento dentro: sube una firma detached (la que genera AutoFirma).",
    };
  }

  const signer = signedData.signerInfos[0];
  const certificates = (signedData.certificates ?? []).filter(
    (item): item is Certificate => item instanceof Certificate,
  );
  if (!certificates.length) return { ok: false, error: "La firma no incluye el certificado del firmante." };

  // El certificado del firmante se resuelve por el SID; si no viene en la
  // firma no se adivina con otro de los certificados incluidos.
  const certificate = await resolveSignerCertificate(certificates, signer.sid);
  if (!certificate) {
    return { ok: false, error: "La firma no incluye el certificado del firmante que indica el SID." };
  }

  const digestOid = signer.digestAlgorithm.algorithmId;
  const digestAlg = OID_DIGEST[digestOid as keyof typeof OID_DIGEST];
  if (!digestAlg) return { ok: false, error: `Algoritmo de huella no soportado (${digestOid}).` };

  // 1) El messageDigest firmado debe ser el hash de la carga.
  const attributes = signer.signedAttrs?.attributes ?? [];
  const messageDigestAttr = attributes.find((item) => item.type === OID_MESSAGE_DIGEST);
  if (!messageDigestAttr) {
    return { ok: false, error: "La firma no cubre el documento (falta messageDigest)." };
  }
  const declared = new Uint8Array(
    (messageDigestAttr.values[0] as asn1js.OctetString).valueBlock.valueHexView,
  );
  const payloadBytes = new TextEncoder().encode(input.payload);
  const actual = await digestBytes(digestAlg, payloadBytes);
  if (!sameBytes(declared, actual)) {
    return { ok: false, error: "La firma no corresponde a este documento: la huella no coincide." };
  }

  // 2) Firma criptográfica sobre los atributos firmados (SET OF, etiqueta 0x31).
  // Los atributos firmados se firman como SET OF (0x31); pkijs suele guardarlos
  // ya así, pero si vienen con la etiqueta implícita [0] se reetiquetan.
  if (!signer.signedAttrs) {
    return { ok: false, error: "La firma no cubre el documento (sin atributos firmados)." };
  }
  const signedAttrsDer = new Uint8Array(signer.signedAttrs.encodedValue);
  if (signedAttrsDer[0] === 0xa0) signedAttrsDer[0] = 0x31;
  const signatureKeyOid = certificate.subjectPublicKeyInfo.algorithm.algorithmId;
  const curveOid = certificate.subjectPublicKeyInfo.algorithm.algorithmParams
    ? certificate.subjectPublicKeyInfo.algorithm.algorithmParams.toString()
    : "";
  let keyAlgorithm: RsaHashedImportParams | EcKeyImportParams;
  let ecdsaCurve: { name: string; size: number } | undefined;
  if (signatureKeyOid === OID_RSA) {
    keyAlgorithm = { name: "RSASSA-PKCS1-v1_5", hash: digestAlg };
  } else if (signatureKeyOid === OID_EC) {
    ecdsaCurve = OID_CURVES[curveOid];
    if (!ecdsaCurve) {
      return { ok: false, error: `Curva EC no soportada (${curveOid || "sin parámetros"}).` };
    }
    keyAlgorithm = { name: "ECDSA", namedCurve: ecdsaCurve.name };
  } else {
    return { ok: false, error: `Tipo de clave del certificado no soportado (${signatureKeyOid}).` };
  }

  const signatureBytes = new Uint8Array(signer.signature.valueBlock.valueHexView);
  const rawSignature = ecdsaCurve
    ? ecdsaRawSignature(signatureBytes, ecdsaCurve.size)
    : signatureBytes;
  if (!rawSignature) {
    return { ok: false, error: "La firma ECDSA no tiene un formato válido." };
  }

  let valid = false;
  try {
    const spki = new Uint8Array(certificate.subjectPublicKeyInfo.toSchema().toBER(false));
    const key = await crypto.subtle.importKey("spki", bufferOf(spki), keyAlgorithm, false, ["verify"]);
    valid = await crypto.subtle.verify(
      ecdsaCurve ? { name: "ECDSA", hash: digestAlg } : { name: "RSASSA-PKCS1-v1_5" },
      key,
      bufferOf(rawSignature),
      bufferOf(signedAttrsDer),
    );
  } catch {
    return { ok: false, error: "No se pudo verificar la firma con el certificado." };
  }
  if (!valid) return { ok: false, error: "La firma no valida con el certificado presentado." };

  // 3) Identidad y vigencia.
  const signingTimeAttr = attributes.find((item) => item.type === OID_SIGNING_TIME);
  const signedAt = signingTimeAttr
    ? (signingTimeAttr.values[0] as asn1js.UTCTime).toDate()
    : new Date();
  const notBefore = certificate.notBefore.value;
  const notAfter = certificate.notAfter.value;
  if (signedAt < notBefore || signedAt > notAfter) {
    return { ok: false, error: "El certificado no estaba vigente en el momento de la firma." };
  }
  if (Date.now() > notAfter.getTime()) {
    return { ok: false, error: "El certificado del firmante ha caducado." };
  }

  // 4) Cadena de confianza y revocación contra las raíces FNMT/DNIe.
  const trust =
    input.checkTrust === false
      ? null
      : await validateCertificateChain(certificate, certificates, signedAt);
  if (trust && !trust.ok) {
    return { ok: false, error: trust.error ?? "La cadena del certificado no es de confianza." };
  }
  const revocation = trust?.chain ? await checkChainRevocation(trust.chain) : null;
  if (revocation && !revocation.ok) {
    return { ok: false, error: revocation.error ?? "No se pudo comprobar la revocación del certificado." };
  }

  return {
    ok: true,
    subject: rdn(certificate, OID_CN) || rdn(certificate, OID_ORG) || "Titular sin nombre",
    nif: rdn(certificate, OID_SERIAL_NUMBER),
    organization: rdn(certificate, OID_ORG),
    issuer: (() => {
      const cn = certificate.issuer.typesAndValues.find((item) => item.type === OID_CN);
      return cn ? attrText(cn.value) : "";
    })(),
    serial: certificate.serialNumber.valueBlock.toString(),
    notBefore: notBefore.toISOString(),
    notAfter: notAfter.toISOString(),
    signedAt: signedAt.toISOString(),
    digest: digestAlg,
    algorithm: signatureKeyOid === OID_RSA ? "RSA" : "ECDSA",
    chain: trust
      ? { valid: true, root: trust.rootLabel, length: trust.chain?.length ?? 1 }
      : undefined,
    revocation: revocation
      ? { method: revocation.method ?? "OCSP", checked_at: revocation.checkedAt ?? new Date().toISOString() }
      : undefined,
  };
}
