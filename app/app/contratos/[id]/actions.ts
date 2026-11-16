"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { audit } from "@/lib/audit";
import { canAccessContract } from "@/lib/access";
import { requireTenantContext } from "@/lib/auth";
import { counterpartyName, primaryEmail, renderContract } from "@/lib/contract-service";
import { getAppOrigin } from "@/lib/env";
import { contractEmailHtml, sendEmail } from "@/lib/mailjet";
import { checkSignatureAllowed } from "@/lib/plans";
import { createSignatureRequests, type CreateRequestsResult } from "@/lib/signature-engine";
import { tenantDb } from "@/lib/tenants";

export async function sendContractAction(formData: FormData) {
  const contractId = String(formData.get("contractId") ?? "");
  const context = await requireTenantContext();
  const { tenant, user } = context;
  const db = tenantDb(tenant);
  const contract = await db.get(contractId);
  if (!contract) redirect("/app/contratos?error=notfound");
  if (!canAccessContract(context, contract)) redirect("/app/contratos?error=notfound");

  const { values } = await renderContract(tenant, contract);
  const to = String(formData.get("to") ?? "").trim() || primaryEmail(values) || "";
  const message = String(formData.get("message") ?? "").trim();
  if (!to) redirect(`/app/contratos/${contractId}?error=sin_email`);

  const origin = await getAppOrigin();
  const result = await sendEmail({
    tenantId: tenant.id,
    contractId,
    to,
    toName: counterpartyName(values),
    subject: `${tenant.name} · ${contract.title}`,
    html: contractEmailHtml({
      tenantName: tenant.name,
      contractTitle: contract.title,
      contractId,
      ctaUrl: `${origin}/app/contratos/${contractId}`,
      brandColor: tenant.brand_color,
      message: message || undefined,
    }),
    replyTo: user.email,
  });

  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    actorEmail: user.email ?? null,
    action: "contract.email_sent",
    entity: "contract",
    entityId: contractId,
    meta: { to, ok: result.ok, provider_id: result.providerId ?? null },
  });
  revalidatePath(`/app/contratos/${contractId}`);
  redirect(
    `/app/contratos/${contractId}?${result.ok ? "ok=email" : `error=${result.configured ? "email" : "correo"}`}`,
  );
}

/** Sends the contract to every party with its own link and one-time code. */
export async function sendToSignatureAction(formData: FormData) {
  const contractId = String(formData.get("contractId") ?? "");
  const context = await requireTenantContext();
  const { tenant, plan } = context;
  const back = `/app/contratos/${contractId}`;
  if (!checkSignatureAllowed(plan).ok) redirect(`${back}?error=plan_firma`);

  const contract = await tenantDb(tenant).get(contractId);
  if (!contract) redirect("/app/contratos?error=notfound");
  if (!canAccessContract(context, contract)) redirect("/app/contratos?error=notfound");
  if (contract.immutable || contract.status === "signed") redirect(`${back}?error=inmutable`);

  // The engine explains every refusal (missing mail provider, missing signing
  // key, delivery failure); surface it as-is instead of inventing codes.
  let result: CreateRequestsResult;
  try {
    result = await createSignatureRequests(tenant, contract);
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo iniciar la firma.";
    redirect(`${back}?aviso=${encodeURIComponent(message)}`);
  }
  if (!result.ok) redirect(`${back}?aviso=${encodeURIComponent(result.message)}`);

  revalidatePath(back);
  redirect(`${back}?ok=firma`);
}

export async function cancelContractAction(formData: FormData) {
  const contractId = String(formData.get("contractId") ?? "");
  const context = await requireTenantContext();
  const { tenant, user } = context;
  const db = tenantDb(tenant);
  const contract = await db.get(contractId);
  if (!contract) redirect("/app/contratos?error=notfound");
  if (!canAccessContract(context, contract)) redirect("/app/contratos?error=notfound");
  if (contract.immutable) redirect(`/app/contratos/${contractId}?error=inmutable`);
  await db.cancel(contractId);
  await db.clearPendingRequests(contractId);
  await audit({
    tenantId: tenant.id,
    actorSub: user.sub,
    action: "contract.cancelled",
    entity: "contract",
    entityId: contractId,
  });
  revalidatePath(`/app/contratos/${contractId}`);
  redirect(`/app/contratos/${contractId}?ok=cancelled`);
}
