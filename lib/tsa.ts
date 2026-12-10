import * as asn1js from "asn1js";
import {
  AlgorithmIdentifier,
  Attribute,
  Certificate,
  ContentInfo,
  ExtKeyUsage,
  MessageImprint,
  SignedAndUnsignedAttributes,
  SignedData,
  TSTInfo,
  TimeStampReq,
  TimeStampResp,
} from "pkijs";

import { getAppEnv } from "./env";
import { TSA_ROOTS_PEM } from "./fnmt-trust";
import {
  certificateFromPem,
  certificateLabel,
  ensureCryptoEngine,
  resolveSignerCertificate,
  validateCertificateChain,
} from "./x509";

/**
 * Sellado de tiempo RFC 3161 (CAdES-T).
 *
 * Se pide el sello a la TSA configurada en el servidor sobre el valor de firma
 * del firmante (no sobre el CMS completo, como exige CAdES-T) y se inserta el
 * token como atributo no firmado `id-aa-signatureTimeStampToken`. La TSA debe
 * ser cualificada: el proveedor se configura con TSA_URL y sus credenciales.
 *
 * Del token se comprueba la firma CMS, la huella del mensaje, el EKU de
 * sellado de tiempo y la vigencia del certificado de la TSA. Si la cadena de
 * la TSA encadena hasta la raíz TSA de la FNMT se deja constancia; para otras
 * TSA cualificadas la validez del proveedor descansa en el contrato y en la
 * política OID que devuelve el token.
 */

const OID_SIGNED_DATA = "1.2.840.113549.1.7.2";
const OID_TST_INFO = "1.2.840.113549.1.9.16.1.4";
const OID_TIMESTAMP_TOKEN = "1.2.840.113549.1.9.16.2.14";
const OID_SHA256 = "2.16.840.1.101.3.4.2.1";
const OID_TIME_STAMPING = "1.3.6.1.5.5.7.3.8";

const TSA_TIMEOUT_MS = 12_000;

export interface TsaConfig {
  url: string;
  username?: string;
  password?: string;
  token?: string;
}

export interface TimestampResult {
  /** Hay TSA configurada en el servidor. */
  configured: boolean;
  ok: boolean;
  error?: string;
  /** Token RFC 3161 en DER, listo para insertarse en el CMS. */
  tokenDer?: Uint8Array;
  time?: string;
  serial?: string;
  tsa?: string;
  policy?: string;
  /** La cadena de la TSA encadena hasta la raíz TSA de la FNMT. */
  tsaChainValid?: boolean;
}

function bufferOf(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copy.set(bytes);
  return copy.buffer;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a[index] ^ b[index];
  return diff === 0;
}

function basicAuth(username: string, password: string): string {
  const raw = `${username}:${password}`;
  const bytes = new TextEncoder().encode(raw);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `Basic ${btoa(binary)}`;
}

/** Credenciales de la TSA desde el entorno del Worker. */
export async function timestampConfig(): Promise<TsaConfig | null> {
  const env = await getAppEnv();
  const url = (env.TSA_URL ?? "").trim();
  if (!url) return null;
  return {
    url,
    username: env.TSA_USERNAME || undefined,
    password: env.TSA_PASSWORD || undefined,
    token: env.TSA_TOKEN || undefined,
  };
}

/**
 * Motivo por el que un fallo de la TSA impide registrar la firma, o null si
 * puede registrarse. Sin TSA configurada se firma sin sello y queda
 * constancia; con TSA configurada, un fallo nunca se degrada en silencio a
 * CAdES-BES.
 */
export function timestampFailure(result: TimestampResult): string | null {
  if (!result.configured) return null;
  if (result.ok && result.tokenDer?.length) return null;
  return `No se pudo obtener el sello de tiempo cualificado: ${result.error ?? "error de la TSA"}`;
}

/** Pide un sello de tiempo cualificado para el valor de firma CAdES. */
export async function requestTimestamp(signatureValue: Uint8Array): Promise<TimestampResult> {
  ensureCryptoEngine();
  const config = await timestampConfig();
  if (!config) {
    return {
      configured: false,
      ok: false,
      error:
        "No hay TSA cualificada configurada. Define TSA_URL (y TSA_USERNAME/TSA_PASSWORD o TSA_TOKEN) para obtener CAdES-T.",
    };
  }

  try {
    const digest = new Uint8Array(
      await crypto.subtle.digest("SHA-256", bufferOf(signatureValue)),
    );
    const nonce = crypto.getRandomValues(new Uint32Array(1))[0];
    const request = new TimeStampReq({
      version: 1,
      messageImprint: new MessageImprint({
        hashAlgorithm: new AlgorithmIdentifier({ algorithmId: OID_SHA256 }),
        hashedMessage: new asn1js.OctetString({ valueHex: bufferOf(digest) }),
      }),
      nonce: new asn1js.Integer({ value: nonce }),
      certReq: true,
    });

    const headers: Record<string, string> = {
      "Content-Type": "application/timestamp-query",
      Accept: "application/timestamp-reply",
    };
    if (config.token) headers.Authorization = `Bearer ${config.token}`;
    else if (config.username !== undefined && config.password !== undefined) {
      headers.Authorization = basicAuth(config.username, config.password);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TSA_TIMEOUT_MS);
    let responseBytes: Uint8Array;
    try {
      const response = await fetch(config.url, {
        method: "POST",
        headers,
        body: request.toSchema().toBER(false),
        signal: controller.signal,
        redirect: "follow",
      });
      if (!response.ok) throw new Error(`La TSA respondió HTTP ${response.status}.`);
      responseBytes = new Uint8Array(await response.arrayBuffer());
    } finally {
      clearTimeout(timer);
    }

    const parsed = asn1js.fromBER(bufferOf(responseBytes));
    if (parsed.offset === -1) throw new Error("La respuesta de la TSA no es un DER válido.");
    const tspResponse = new TimeStampResp({ schema: parsed.result });
    const status = Number(tspResponse.status.status);
    if (status !== 0 && status !== 1) {
      const detail = tspResponse.status.statusStrings?.[0]?.valueBlock?.value ?? "";
      throw new Error(`La TSA rechazó el sellado (estado ${status}${detail ? `: ${detail}` : ""}).`);
    }

    const token = tspResponse.timeStampToken;
    if (!token || token.contentType !== OID_SIGNED_DATA) {
      throw new Error("La respuesta de la TSA no contiene un token de sellado.");
    }

    const signedData = new SignedData({ schema: token.content });
    const content = signedData.encapContentInfo;
    if (content.eContentType !== OID_TST_INFO) {
      throw new Error("El token de la TSA no contiene un TSTInfo.");
    }
    const eContent = content.eContent as asn1js.OctetString | undefined;
    if (!eContent?.valueBlock?.valueHexView) throw new Error("El token de la TSA está vacío.");

    const tstInfo = TSTInfo.fromBER(bufferOf(new Uint8Array(eContent.valueBlock.valueHexView)));

    // 1) El sello debe cubrir exactamente el valor de firma que hemos enviado.
    if (tstInfo.messageImprint.hashAlgorithm.algorithmId !== OID_SHA256) {
      throw new Error("La TSA usó un algoritmo de huella distinto de SHA-256.");
    }
    const imprint = new Uint8Array(tstInfo.messageImprint.hashedMessage.valueBlock.valueHexView);
    if (!sameBytes(imprint, digest)) {
      throw new Error("El sello de tiempo no corresponde a esta firma.");
    }

    // 2) Firma CMS del token. Con eContent TSTInfo, pkijs exige los datos
    // detached (el valor de firma) y comprueba contra ellos la huella del
    // TSTInfo antes de la firma CMS; la cadena se valida aparte, abajo.
    const tokenValid = await signedData.verify({
      signer: 0,
      checkChain: false,
      checkDate: tstInfo.genTime,
      data: bufferOf(signatureValue),
    });
    if (!tokenValid) throw new Error("La firma del token de tiempo no es válida.");

    const certificates = (signedData.certificates ?? []).filter(
      (item): item is Certificate => item instanceof Certificate,
    );
    const tsaSigner = signedData.signerInfos[0];
    if (!tsaSigner) throw new Error("El token de tiempo no tiene firmante.");
    const tsaCertificate = await resolveSignerCertificate(certificates, tsaSigner.sid);
    if (!tsaCertificate) {
      throw new Error("El token de tiempo no incluye el certificado de la TSA que firma.");
    }

    const notBefore = tsaCertificate.notBefore.value;
    const notAfter = tsaCertificate.notAfter.value;
    if (tstInfo.genTime < notBefore || tstInfo.genTime > notAfter) {
      throw new Error("El certificado de la TSA no estaba vigente al sellar.");
    }

    const ekuExtension = tsaCertificate.extensions?.find((extension) => extension.extnID === "2.5.29.37");
    const eku = ekuExtension?.parsedValue as ExtKeyUsage | undefined;
    if (!eku?.keyPurposes?.includes(OID_TIME_STAMPING)) {
      throw new Error("El certificado de la TSA no está habilitado para sellado de tiempo.");
    }

    // 3) Si encadena hasta la raíz TSA de la FNMT, se deja constancia.
    let tsaChainValid = false;
    try {
      const roots = TSA_ROOTS_PEM.map((item) => certificateFromPem(item.pem));
      const chain = await validateCertificateChain(tsaCertificate, certificates, tstInfo.genTime, { roots });
      tsaChainValid = chain.ok;
    } catch {
      tsaChainValid = false;
    }

    return {
      configured: true,
      ok: true,
      tokenDer: new Uint8Array(token.toSchema().toBER(false)),
      time: tstInfo.genTime.toISOString(),
      serial: tstInfo.serialNumber.valueBlock.toString(),
      tsa: certificateLabel(tsaCertificate),
      policy: tstInfo.policy,
      tsaChainValid,
    };
  } catch (error) {
    return {
      configured: true,
      ok: false,
      error: error instanceof Error ? error.message : "No se pudo obtener el sello de tiempo.",
    };
  }
}

/**
 * Inserta el token de la TSA como atributo no firmado del CMS y devuelve el
 * DER de la firma CAdES-T. La firma original sobre los atributos firmados no
 * se toca: solo se añade el atributo de sello de tiempo.
 */
export function attachTimestamp(cmsDer: Uint8Array, tokenDer: Uint8Array): Uint8Array {
  ensureCryptoEngine();
  const parsed = asn1js.fromBER(bufferOf(cmsDer));
  if (parsed.offset === -1) throw new Error("La firma no es un DER válido.");
  const contentInfo = new ContentInfo({ schema: parsed.result });
  if (contentInfo.contentType !== OID_SIGNED_DATA) {
    throw new Error("La firma no es un CMS SignedData.");
  }
  const signedData = new SignedData({ schema: contentInfo.content });

  const tokenParsed = asn1js.fromBER(bufferOf(tokenDer));
  if (tokenParsed.offset === -1) throw new Error("El token de tiempo no es un DER válido.");

  for (const signer of signedData.signerInfos) {
    const attribute = new Attribute({
      type: OID_TIMESTAMP_TOKEN,
      values: [tokenParsed.result],
    });
    if (signer.unsignedAttrs) {
      signer.unsignedAttrs.attributes.push(attribute);
    } else {
      signer.unsignedAttrs = new SignedAndUnsignedAttributes({
        type: 1,
        attributes: [attribute],
      });
    }
  }

  return new Uint8Array(
    new ContentInfo({ contentType: OID_SIGNED_DATA, content: signedData.toSchema() })
      .toSchema()
      .toBER(false),
  );
}
