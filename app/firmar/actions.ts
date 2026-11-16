"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { signAsParty, signAsPartyWithCertificate } from "@/lib/signature-engine";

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
