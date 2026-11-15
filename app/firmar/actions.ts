"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { signAsParty } from "@/lib/signature-engine";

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
