"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { newId, nowIso } from "@/lib/db";
import { saveObject } from "@/lib/documents";
import { sha256Hex } from "@/lib/hash";
import {
  detectImage,
  identityKey,
  MAX_IDENTITY_BYTES,
  type IdentitySide,
} from "@/lib/identity";
import { signAsParty, signAsPartyWithCertificate } from "@/lib/signature-engine";
import { getTenant, tenantDb } from "@/lib/tenants";

export async function signDocumentAction(formData: FormData) {
  const clienteId = String(formData.get("clienteId") ?? "");
  const token = String(formData.get("token") ?? "");
  const otp = String(formData.get("otp") ?? "");
  const consent = formData.get("consent") === "on";

  const headerList = await headers();
  const ip =
    headerList.get("cf-connecting-ip") ??
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "desconocida";
  const userAgent = headerList.get("user-agent") ?? "desconocido";

  const result = await signAsParty({ tenantId: clienteId, token, otp, consent, ip, userAgent });
  if (!result.ok) {
    redirect(`/firmar/${clienteId}/${token}?error=${encodeURIComponent(result.error ?? "No se pudo firmar")}`);
  }
  redirect(`/firmar/${clienteId}/${token}?ok=1`);
}

/**
 * Identity check: the signer uploads both sides of the ID and a selfie. Files
 * are sniffed (never trusted by name or MIME), stored in the workspace bucket
 * and left pending until the agency reviews them.
 */
export async function submitIdentityAction(formData: FormData) {
  const clienteId = String(formData.get("clienteId") ?? "");
  const token = String(formData.get("token") ?? "");
  const consent = formData.get("consent") === "on";
  const docType = ["dni", "nie", "pasaporte"].includes(String(formData.get("docType") ?? ""))
    ? String(formData.get("docType"))
    : "dni";
  const back = `/firmar/${clienteId}/${token}`;
  const fail = (message: string): never =>
    redirect(`${back}?error=${encodeURIComponent(message)}`);

  if (!consent) fail("Debes aceptar el tratamiento de tus datos para verificar tu identidad.");

  const tenant = await getTenant(clienteId);
  const db = tenant ? tenantDb(tenant) : null;
  const request = db ? await db.getSignatureRequestByToken(await sha256Hex(token)) : null;
  const contract = request && db ? await db.get(request.contract_id) : null;
  if (!tenant || !db || !request || !contract) fail("Enlace de firma no válido.");

  const existing = await db!.getIdentityCheckByRequest(request!.id);
  if (existing && existing.status !== "rejected") {
    fail("Ya has enviado tu documentación. Está pendiente de revisión.");
  }

  const checkId = newId("idc");
  const keys: Record<IdentitySide, string> = {
    front: identityKey(tenant!.id, contract!.id, checkId, "front"),
    back: identityKey(tenant!.id, contract!.id, checkId, "back"),
    selfie: identityKey(tenant!.id, contract!.id, checkId, "selfie"),
  };

  for (const side of ["front", "back", "selfie"] as IdentitySide[]) {
    const raw = formData.get(side);
    if (!(raw instanceof File) || raw.size === 0) {
      fail(side === "selfie" ? "Falta la selfie del firmante." : "Faltan las dos caras del documento.");
      return;
    }
    const upload = raw as File;
    if (upload.size > MAX_IDENTITY_BYTES) fail("Cada imagen debe pesar menos de 4 MB.");
    const bytes = new Uint8Array(await upload.arrayBuffer());
    const imageType = detectImage(bytes);
    if (!imageType) fail("Las imágenes deben ser JPG, PNG o WebP.");
    try {
      await saveObject(keys[side], bytes, imageType!);
    } catch {
      fail("El almacenamiento de archivos no está disponible. Avisa al responsable del contrato.");
    }
  }

  await db!.createIdentityCheck({
    id: checkId,
    contract_id: contract!.id,
    request_id: request!.id,
    signer_name: request!.signer_name,
    signer_email: request!.signer_email,
    signer_doc: request!.signer_doc,
    doc_type: docType,
    front_key: keys.front,
    back_key: keys.back,
    selfie_key: keys.selfie,
    status: "pending",
    notes: null,
    created_at: nowIso(),
    reviewed_by: null,
    reviewed_at: null,
  });

  redirect(`${back}?identidad=enviada`);
}

/** Upload of the CAdES signature produced with the signer's own certificate. */
export async function signWithCertificateAction(formData: FormData) {
  const clienteId = String(formData.get("clienteId") ?? "");
  const token = String(formData.get("token") ?? "");
  const payloadHash = String(formData.get("payloadHash") ?? "");
  const consent = formData.get("consent") === "on";
  const back = `/firmar/${clienteId}/${token}/certificado`;

  const file = formData.get("signature");
  if (!(file instanceof File) || file.size === 0) {
    redirect(`${back}?error=${encodeURIComponent("Adjunta el fichero de firma que ha generado AutoFirma.")}`);
  }
  if (file.size > 200_000) {
    redirect(`${back}?error=${encodeURIComponent("El fichero de firma es demasiado grande.")}`);
  }

  const headerList = await headers();
  const ip =
    headerList.get("cf-connecting-ip") ??
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "desconocida";
  const userAgent = headerList.get("user-agent") ?? "desconocido";

  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const signatureBase64 = btoa(binary);

  const result = await signAsPartyWithCertificate({
    tenantId: clienteId,
    token,
    payloadHash,
    signatureBase64,
    consent,
    ip,
    userAgent,
  });
  if (!result.ok) {
    redirect(`${back}?error=${encodeURIComponent(result.error ?? "No se pudo firmar")}`);
  }
  redirect(`/firmar/${clienteId}/${token}?ok=1`);
}
