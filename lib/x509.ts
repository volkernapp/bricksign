import * as asn1js from "asn1js";
import {
  BasicOCSPResponse,
  Certificate,
  CertificateRevocationList,
  CRLDistributionPoints,
  CryptoEngine,
  GeneralName,
  InfoAccess,
  IssuerAndSerialNumber,
  OCSPRequest,
  OCSPResponse,
  getCrypto,
  setEngine,
} from "pkijs";

import { INTERMEDIATE_CAS_PEM, TRUSTED_ROOTS_PEM } from "./fnmt-trust";

/**
 * Validación de la cadena de certificación del firmante contra las raíces de
 * la FNMT y del DNIe, con comprobación de revocación por OCSP y, si no hay
 * OCSP, por CRL.
 *
 * Las raíces están incrustadas en `lib/fnmt-trust.ts`, descargadas de las
 * sedes oficiales. Cualquier certificado que no encadene hasta una de ellas se
 * rechaza: no se aceptan anclas del almacén del sistema ni certificados
 * autofirmados. Las CA intermedias incrustadas solo se usan como candidatas y
 * se verifican criptográficamente antes de formar parte de la cadena; además,
 * si la firma no las incluye se intentan descargar por el campo AIA
 * (caIssuers) del propio certificado.
 */

const OID_BASIC_CONSTRAINTS = "2.5.29.19";
const OID_KEY_USAGE = "2.5.29.15";
const OID_AIA = "1.3.6.1.5.5.7.1.1";
const OID_CRL_DISTRIBUTION_POINTS = "2.5.29.31";
const OID_DELTA_CRL = "2.5.29.27";

const OID_OCSP = "1.3.6.1.5.5.7.48.1";
const OID_CA_ISSUERS = "1.3.6.1.5.5.7.48.2";

const FETCH_TIMEOUT_MS = 8_000;
const MAX_FETCH_BYTES = 2_000_000;
const CLOCK_SKEW_MS = 5 * 60_000;
const MAX_CHAIN_DEPTH = 6;

let engineReady = false;

/** pkijs necesita un motor WebCrypto; en Workers y Node 18+ es global. */
export function ensureCryptoEngine(): void {
  if (engineReady) return;
  engineReady = true;
  try {
    const crypto = globalThis.crypto;
    if (crypto?.subtle) {
      setEngine(
        "bricksign",
        new CryptoEngine({ name: "bricksign", crypto: crypto as never, subtle: crypto.subtle as never }),
      );
    }
  } catch {
    // pkijs ya inicializa su motor al importarse; si falla, se usa el global.
  }
}

function bufferOf(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copy.set(bytes);
  return copy.buffer;
}

function pemBodyToDer(pem: string, label: string): Uint8Array {
  const body = pem
    .replace(new RegExp(`-----BEGIN ${label}-----`, "g"), "")
    .replace(new RegExp(`-----END ${label}-----`, "g"), "")
    .replace(/\s+/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function derFromPem(pem: string): Uint8Array {
  return pemBodyToDer(pem, "CERTIFICATE");
}

/** Acepta DER o PEM (certificados y CRL) y devuelve DER. */
function derFromResponse(bytes: Uint8Array, label: string): Uint8Array {
  const text = new TextDecoder().decode(bytes);
  if (!text.includes("-----BEGIN")) return bytes;
  return pemBodyToDer(text, label);
}

export function certificateFromPem(pem: string): Certificate {
  return Certificate.fromBER(bufferOf(derFromPem(pem)));
}

export function certificateFromDer(bytes: Uint8Array): Certificate {
  return Certificate.fromBER(bufferOf(bytes));
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a[index] ^ b[index];
  return diff === 0;
}

function sameCertificate(a: Certificate, b: Certificate): boolean {
  return sameBytes(
    new Uint8Array(a.toSchema(true).toBER(false)),
    new Uint8Array(b.toSchema(true).toBER(false)),
  );
}

function attrText(value: unknown): string {
  const block = (value as { valueBlock?: { value?: unknown } })?.valueBlock;
  if (typeof block?.value === "string") return block.value;
  return String(block?.value ?? "");
}

/** Nombre visible del certificado (CN y, si falta, el subject completo). */
export function certificateLabel(cert: Certificate): string {
  const cn = cert.subject.typesAndValues.find((item) => item.type === "2.5.4.3");
  if (cn) return attrText(cn.value);
  return cert.subject.typesAndValues
    .map((item) => `${item.type}=${attrText(item.value)}`)
    .join(", ");
}

let rootsPromise: Promise<Certificate[]> | null = null;
let intermediatesPromise: Promise<Certificate[]> | null = null;

export function trustedRoots(): Promise<Certificate[]> {
  rootsPromise ??= Promise.resolve(TRUSTED_ROOTS_PEM.map((item) => certificateFromPem(item.pem)));
  return rootsPromise;
}

export function intermediateCAs(): Promise<Certificate[]> {
  intermediatesPromise ??= Promise.resolve(
    INTERMEDIATE_CAS_PEM.map((item) => certificateFromPem(item.pem)),
  );
  return intermediatesPromise;
}

function rootLabelFor(root: Certificate, roots: Certificate[]): string {
  const index = roots.findIndex((candidate) => sameCertificate(candidate, root));
  return index >= 0 ? TRUSTED_ROOTS_PEM[index]?.label ?? certificateLabel(root) : certificateLabel(root);
}

function extensionOf(cert: Certificate, oid: string) {
  return cert.extensions?.find((extension) => extension.extnID === oid);
}

function basicConstraints(cert: Certificate): { cA: boolean; pathLenConstraint?: number } | null {
  const extension = extensionOf(cert, OID_BASIC_CONSTRAINTS);
  if (!extension) return null;
  try {
    const parsed = extension.parsedValue as { cA?: boolean; pathLenConstraint?: number } | undefined;
    if (parsed && typeof parsed.cA === "boolean") return { cA: parsed.cA, pathLenConstraint: parsed.pathLenConstraint };
  } catch {
    // Se intenta leer el valor crudo.
  }
  try {
    const raw = asn1js.fromBER(extension.extnValue.valueBlock.valueHexView);
    const sequence = raw.result as asn1js.Sequence;
    const values = sequence.valueBlock.value;
    const cA = values[0] instanceof asn1js.Boolean ? values[0].valueBlock.value : false;
    const pathLen =
      values[1] instanceof asn1js.Integer ? values[1].valueBlock.valueDec : undefined;
    return { cA, pathLenConstraint: pathLen };
  } catch {
    return null;
  }
}

/**
 * Bits de KeyUsage (índice 0 = digitalSignature, 5 = keyCertSign). Devuelve
 * undefined si el certificado no trae la extensión y null si la trae pero no
 * se puede leer: pkijs no la parsea, así que se lee el BIT STRING en crudo y
 * una extensión ilegible se rechaza en `pathError`.
 */
function keyUsageBits(cert: Certificate): boolean[] | null | undefined {
  const extension = extensionOf(cert, OID_KEY_USAGE);
  if (!extension) return undefined;
  try {
    const raw = asn1js.fromBER(extension.extnValue.valueBlock.valueHexView);
    if (raw.offset === -1 || !(raw.result instanceof asn1js.BitString)) return null;
    const bytes = raw.result.valueBlock.valueHexView;
    if (!bytes?.length) return null;
    const bits: boolean[] = [];
    for (const byte of bytes) for (let bit = 7; bit >= 0; bit -= 1) bits.push(((byte >> bit) & 1) === 1);
    return bits;
  } catch {
    return null;
  }
}

function generalNameUri(name: GeneralName): string | null {
  if (name.type !== 6) return null;
  // pkijs 4 devuelve el URI como string; versiones anteriores, como IA5String.
  const value = name.value as asn1js.IA5String | string | undefined;
  if (typeof value === "string") return value;
  return value?.valueBlock?.value ?? null;
}

function infoAccess(cert: Certificate): InfoAccess | null {
  const extension = extensionOf(cert, OID_AIA);
  if (!extension) return null;
  try {
    const parsed = extension.parsedValue as InfoAccess | undefined;
    if (parsed?.accessDescriptions?.length) return parsed;
  } catch {
    // Se intenta con el DER.
  }
  try {
    const raw = asn1js.fromBER(extension.extnValue.valueBlock.valueHexView);
    return new InfoAccess({ schema: raw.result });
  } catch {
    return null;
  }
}

function urlsFor(cert: Certificate, method: string): string[] {
  const access = infoAccess(cert);
  if (!access) return [];
  return access.accessDescriptions
    .filter((description) => description.accessMethod === method)
    .map((description) => generalNameUri(description.accessLocation))
    .filter((url): url is string => Boolean(url));
}

function crlUrls(cert: Certificate): string[] {
  const extension = extensionOf(cert, OID_CRL_DISTRIBUTION_POINTS);
  if (!extension) return [];
  let points: CRLDistributionPoints | null = null;
  try {
    points = extension.parsedValue as CRLDistributionPoints | undefined ?? null;
  } catch {
    points = null;
  }
  if (!points) {
    try {
      const raw = asn1js.fromBER(extension.extnValue.valueBlock.valueHexView);
      points = new CRLDistributionPoints({ schema: raw.result });
    } catch {
      return [];
    }
  }
  const urls: string[] = [];
  for (const point of points.distributionPoints) {
    const name = point.distributionPoint;
    if (!Array.isArray(name)) continue;
    for (const generalName of name) {
      const url = generalNameUri(generalName);
      if (url) urls.push(url);
    }
  }
  return urls;
}

async function fetchBytes(url: string, init: RequestInit = {}): Promise<Uint8Array> {
  if (!/^https?:\/\//i.test(url)) throw new Error(`URL de validación no soportada: ${url}`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      redirect: "follow",
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} en ${url}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > MAX_FETCH_BYTES) throw new Error(`Respuesta demasiado grande en ${url}`);
    return bytes;
  } finally {
    clearTimeout(timer);
  }
}

async function verifyChild(child: Certificate, issuer: Certificate): Promise<boolean> {
  try {
    return await child.verify(issuer);
  } catch {
    return false;
  }
}

function sameIssuer(child: Certificate, issuer: Certificate): boolean {
  try {
    return child.issuer.isEqual(issuer.subject);
  } catch {
    return false;
  }
}

/**
 * Resuelve el certificado del firmante a partir del SID del CMS: emisor y
 * número de serie, o identificador de clave (SHA-1 de la clave pública).
 * Devuelve undefined si el certificado no está en la firma; nunca se cae al
 * primer certificado incluido, que puede ser otro.
 */
export async function resolveSignerCertificate(
  certificates: Certificate[],
  sid: IssuerAndSerialNumber | asn1js.OctetString,
): Promise<Certificate | undefined> {
  if (sid instanceof IssuerAndSerialNumber) {
    const serial = sid.serialNumber.valueBlock.toString();
    return certificates.find(
      (cert) => cert.issuer.isEqual(sid.issuer) && cert.serialNumber.valueBlock.toString() === serial,
    );
  }
  const keyId = sid.valueBlock.valueHexView;
  if (!keyId?.length) return undefined;
  for (const cert of certificates) {
    const digest = new Uint8Array(
      await crypto.subtle.digest(
        "SHA-1",
        bufferOf(cert.subjectPublicKeyInfo.subjectPublicKey.valueBlock.valueHexView),
      ),
    );
    if (sameBytes(digest, keyId)) return cert;
  }
  return undefined;
}

async function fetchIssuerViaAia(cert: Certificate): Promise<Certificate | null> {
  for (const url of urlsFor(cert, OID_CA_ISSUERS)) {
    try {
      const bytes = await fetchBytes(url);
      const candidate = certificateFromDer(derFromResponse(bytes, "CERTIFICATE"));
      if (!sameIssuer(cert, candidate)) continue;
      if (await verifyChild(cert, candidate)) return candidate;
    } catch {
      // Se prueba la siguiente URL.
    }
  }
  return null;
}

export interface ChainResult {
  ok: boolean;
  error?: string;
  chain?: Certificate[];
  root?: Certificate;
  rootLabel?: string;
}

function pathError(chain: Certificate[], checkDate: Date): string | null {
  for (let index = 0; index < chain.length; index += 1) {
    const cert = chain[index];
    const label = certificateLabel(cert);
    if (checkDate < cert.notBefore.value || checkDate > cert.notAfter.value) {
      return `El certificado «${label}» no estaba vigente en el momento de la firma.`;
    }
    if (index === 0) continue;
    const constraints = basicConstraints(cert);
    if (!constraints?.cA) {
      return `El certificado «${label}» no está marcado como autoridad de certificación.`;
    }
    const usage = keyUsageBits(cert);
    if (usage === null) {
      return `El certificado «${label}» tiene una extensión KeyUsage ilegible.`;
    }
    if (usage && !usage[5]) {
      return `El certificado «${label}» no tiene permiso para firmar certificados.`;
    }
    // pathLenConstraint cuenta las CA intermedias que siguen a este
    // certificado, sin contar la raíz ni el firmante.
    if (
      typeof constraints.pathLenConstraint === "number" &&
      chain.length - index - 2 > constraints.pathLenConstraint
    ) {
      return `La cadena supera la longitud permitida por «${label}».`;
    }
  }
  return null;
}

/**
 * Construye y valida la cadena del firmante hasta una raíz FNMT/DNIe. Solo
 * acepta las raíces incrustadas; las intermedias se verifican una a una.
 */
export async function validateCertificateChain(
  leaf: Certificate,
  extraCerts: Certificate[],
  checkDate: Date,
  options: { roots?: Certificate[]; intermediates?: Certificate[] } = {},
): Promise<ChainResult> {
  ensureCryptoEngine();
  const roots = options.roots ?? (await trustedRoots());
  const pool = [
    ...extraCerts.filter((cert) => !sameCertificate(cert, leaf)),
    ...(options.intermediates ?? (await intermediateCAs())),
  ];

  let current = leaf;
  const chain: Certificate[] = [leaf];

  for (let depth = 0; depth < MAX_CHAIN_DEPTH; depth += 1) {
    // ¿La firma actual la emitió directamente una de las raíces aceptadas?
    for (const root of roots) {
      if (!sameIssuer(current, root)) continue;
      if (!(await verifyChild(current, root))) continue;
      chain.push(root);
      const error = pathError(chain, checkDate);
      if (error) return { ok: false, error, chain };
      return {
        ok: true,
        chain,
        root,
        rootLabel: options.roots ? certificateLabel(root) : rootLabelFor(root, roots),
      };
    }

    // Si no, busca una intermedia ya disponible.
    let issuer = pool.find(
      (candidate) => !sameCertificate(candidate, current) && sameIssuer(current, candidate),
    );
    if (issuer && !(await verifyChild(current, issuer))) issuer = undefined;

    // Y, si no está, intenta descargarla por AIA (caIssuers).
    if (!issuer) {
      const fetched = await fetchIssuerViaAia(current);
      if (fetched) {
        pool.push(fetched);
        issuer = fetched;
      }
    }

    if (!issuer) {
      return {
        ok: false,
        error:
          "No se pudo construir la cadena del certificado hasta una raíz de la FNMT o del DNIe. " +
          "Asegúrate de firmar con un certificado FNMT o DNIe válido.",
        chain,
      };
    }

    if (chain.some((cert) => sameCertificate(cert, issuer))) {
      return { ok: false, error: "La cadena de certificados contiene un ciclo.", chain };
    }

    chain.push(issuer);
    current = issuer;
  }

  return { ok: false, error: "La cadena de certificados es demasiado larga.", chain };
}

export interface RevocationDetail {
  certificate: string;
  method: "OCSP" | "CRL";
  responder?: string;
}

export interface RevocationResult {
  ok: boolean;
  error?: string;
  method?: "OCSP" | "CRL" | "OCSP+CRL";
  checkedAt?: string;
  details?: RevocationDetail[];
}

async function ocspStatus(cert: Certificate, issuer: Certificate): Promise<
  { ok: true; responder?: string } | { ok: false; revoked?: boolean; error: string }
> {
  const urls = urlsFor(cert, OID_OCSP);
  if (!urls.length) return { ok: false, error: "El certificado no publica OCSP." };

  let lastError = "";
  for (const url of urls) {
    try {
      const request = new OCSPRequest();
      await request.createForCertificate(cert, {
        issuerCertificate: issuer,
        hashAlgorithm: "SHA-1",
      });
      const bytes = await fetchBytes(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/ocsp-request",
          Accept: "application/ocsp-response",
        },
        body: request.toSchema().toBER(false),
      });

      const response = OCSPResponse.fromBER(bufferOf(bytes));
      const statusCode = Number(response.responseStatus?.valueBlock?.valueDec ?? -1);
      if (statusCode !== 0) throw new Error(`El OCSP respondió con estado ${statusCode}.`);
      const responseBytes = response.responseBytes;
      if (!responseBytes) throw new Error("Respuesta OCSP vacía.");
      const basic = BasicOCSPResponse.fromBER(
        bufferOf(new Uint8Array(responseBytes.response.valueBlock.valueHexView)),
      );

      const roots = await trustedRoots();
      const intermediates = await intermediateCAs();
      let verified = false;
      if (basic.certs?.length) {
        try {
          verified = await basic.verify({
            issuerCerts: [issuer, ...intermediates],
            trustedCerts: roots,
          });
        } catch {
          verified = false;
        }
      } else {
        // Respondedor que firma con el propio certificado del emisor.
        const crypto = getCrypto(true);
        if (crypto && basic.tbsResponseData && basic.signature && basic.signatureAlgorithm) {
          try {
            verified = Boolean(
              await crypto.verifyWithPublicKey(
                bufferOf(basic.tbsResponseData.tbsView),
                basic.signature,
                issuer.subjectPublicKeyInfo,
                basic.signatureAlgorithm,
              ),
            );
          } catch {
            verified = false;
          }
        }
      }
      if (!verified) throw new Error("La firma de la respuesta OCSP no es válida.");

      // Se comprueba la frescura de todas las respuestas: la que se acabe
      // leyendo para este certificado puede no ser la primera del lote.
      const singles = basic.tbsResponseData.responses;
      if (!singles.length) throw new Error("La respuesta OCSP no contiene estado.");
      const now = Date.now();
      for (const single of singles) {
        if (single.thisUpdate.getTime() > now + CLOCK_SKEW_MS) {
          throw new Error("La respuesta OCSP tiene fecha futura.");
        }
        if (!single.nextUpdate) throw new Error("La respuesta OCSP no indica caducidad.");
        if (single.nextUpdate.getTime() < now - CLOCK_SKEW_MS) {
          throw new Error("La respuesta OCSP está caducada.");
        }
      }

      const status = await basic.getCertificateStatus(cert, issuer);
      const value = Number((status as { status?: number }).status ?? 2);
      if (value === 1) return { ok: false, revoked: true, error: "El certificado está revocado (OCSP)." };
      if (value !== 0) throw new Error("El OCSP no conoce el estado del certificado.");

      const responder = basic.certs?.[0] ? certificateLabel(basic.certs[0]) : certificateLabel(issuer);
      return { ok: true, responder };
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Error OCSP desconocido.";
    }
  }
  return { ok: false, error: lastError || "No se pudo consultar el OCSP." };
}

async function crlStatus(cert: Certificate, issuer: Certificate): Promise<
  { ok: true; responder?: string } | { ok: false; revoked?: boolean; error: string }
> {
  const urls = crlUrls(cert);
  if (!urls.length) return { ok: false, error: "El certificado no publica CRL." };

  let lastError = "";
  for (const url of urls) {
    try {
      const bytes = await fetchBytes(url);
      const crl = CertificateRevocationList.fromBER(
        bufferOf(derFromResponse(bytes, "X509 CRL")),
      );
      if (!crl.issuer.isEqual(issuer.subject)) throw new Error("La CRL no la emitió el emisor del certificado.");
      const verified = await crl.verify({ issuerCertificate: issuer });
      if (!verified) throw new Error("La firma de la CRL no es válida.");
      // Una CRL incremental solo cubre los cambios de la base: aceptarla como
      // CRL completa dejaría pasar un certificado revocado.
      if (crl.crlExtensions?.extensions.some((extension) => extension.extnID === OID_DELTA_CRL)) {
        throw new Error("La CRL es incremental (delta CRL): no acredita el estado completo.");
      }
      if (crl.thisUpdate.value.getTime() > Date.now() + CLOCK_SKEW_MS) {
        throw new Error("La CRL tiene fecha de emisión futura.");
      }
      const next = crl.nextUpdate?.value;
      if (!next) throw new Error("La CRL no indica caducidad.");
      if (next.getTime() < Date.now() - CLOCK_SKEW_MS) throw new Error("La CRL está caducada.");
      if (crl.isCertificateRevoked(cert)) {
        return { ok: false, revoked: true, error: "El certificado está revocado (CRL)." };
      }
      return { ok: true, responder: certificateLabel(issuer) };
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Error CRL desconocido.";
    }
  }
  return { ok: false, error: lastError || "No se pudo consultar la CRL." };
}

/**
 * Comprueba la revocación de todos los certificados de la cadena salvo la
 * raíz. OCSP primero y CRL como respaldo; si ninguno responde, la validación
 * falla (no se acepta un certificado sin comprobar).
 */
export async function checkChainRevocation(chain: Certificate[]): Promise<RevocationResult> {
  ensureCryptoEngine();
  const details: RevocationDetail[] = [];
  for (let index = 0; index < chain.length - 1; index += 1) {
    const cert = chain[index];
    const issuer = chain[index + 1];
    const label = certificateLabel(cert);

    const ocsp = await ocspStatus(cert, issuer);
    if (ocsp.ok) {
      details.push({ certificate: label, method: "OCSP", responder: ocsp.responder });
      continue;
    }
    if (ocsp.revoked) return { ok: false, error: ocsp.error, details };

    const crl = await crlStatus(cert, issuer);
    if (crl.ok) {
      details.push({ certificate: label, method: "CRL", responder: crl.responder });
      continue;
    }
    if (crl.revoked) return { ok: false, error: crl.error, details };

    return {
      ok: false,
      error: `No se pudo comprobar la revocación de «${label}»: ${ocsp.error} ${crl.error}`.trim(),
      details,
    };
  }

  const methods = new Set(details.map((detail) => detail.method));
  const method = methods.size > 1 ? "OCSP+CRL" : methods.has("CRL") ? "CRL" : "OCSP";
  return { ok: true, method, checkedAt: new Date().toISOString(), details };
}
