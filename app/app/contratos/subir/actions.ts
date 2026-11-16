"use server";

import { redirect } from "next/navigation";

import { requireTenantContext } from "@/lib/auth";
import { createUploadedContract } from "@/lib/upload-service";
import type { UploadedSigner } from "@/lib/tenant-db";

const ROLES = new Set([
  "arrendador",
  "arrendatario",
  "comprador",
  "vendedor",
  "avalista",
  "testigo",
  "firmante",
]);

export async function uploadContractAction(formData: FormData) {
  const { tenant, plan, user } = await requireTenantContext();
  const back = "/app/contratos/subir";

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    redirect(`${back}?error=${encodeURIComponent("Selecciona un archivo PDF.")}`);
  }

  const signers: UploadedSigner[] = [];
  for (let index = 1; index <= 3; index += 1) {
    const name = String(formData.get(`signer_name_${index}`) ?? "").trim();
    const email = String(formData.get(`signer_email_${index}`) ?? "").trim();
    if (!name && !email) continue;
    const role = String(formData.get(`signer_role_${index}`) ?? "").trim();
    signers.push({
      name,
      email,
      nif: String(formData.get(`signer_nif_${index}`) ?? "").trim() || undefined,
      role: ROLES.has(role) ? role : "firmante",
    });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = await createUploadedContract({
    tenant,
    plan,
    userSub: user.sub,
    userName: user.name,
    title: String(formData.get("title") ?? ""),
    fileName: file.name,
    bytes,
    signers,
  });

  if (!result.ok || !result.contractId) {
    redirect(`${back}?error=${encodeURIComponent(result.error ?? "No se pudo subir el documento.")}`);
  }

  redirect(`/app/contratos/${result.contractId}?ok=subido`);
}
