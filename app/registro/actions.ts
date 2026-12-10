"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { issueCode, normalizeEmail, registerAccount } from "@/lib/accounts";
import { sendCodeEmail } from "@/lib/auth-mail";
import { newId, nowIso, run } from "@/lib/db";
import { TERMS_VERSION } from "@/lib/legal-entity";

function safeReturn(value: string): string {
  return value.startsWith("/") && !value.startsWith("//") ? value : "/onboarding";
}

export async function registerAccountAction(formData: FormData) {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const name = String(formData.get("name") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const repeat = String(formData.get("password2") ?? "");
  const returnTo = safeReturn(String(formData.get("returnTo") ?? "/onboarding"));
  const back = `/registro?email=${encodeURIComponent(email)}`;

  if (formData.get("terms") !== "on") redirect(`${back}&error=terminos`);
  if (password !== repeat) redirect(`${back}&error=coincide`);

  const result = await registerAccount({ email, name, password });
  if (!result.ok) redirect(`${back}&error=${result.error}`);

  // La aceptación queda a nombre de la cuenta, antes de crear el espacio.
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for") ?? "";
  await run(
    `INSERT INTO terms_acceptances (id, tenant_id, user_sub, email, terms_version, accepted_at, ip, user_agent)
     VALUES (?, NULL, ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      result.account.id,
      result.account.email,
      TERMS_VERSION,
      nowIso(),
      requestHeaders.get("cf-connecting-ip") ?? forwarded.split(",")[0]?.trim() ?? null,
      requestHeaders.get("user-agent") ?? null,
    ],
  );

  const verifyUrl = `/registro/verificar?email=${encodeURIComponent(result.account.email)}`;
  const issued = await issueCode(result.account.email, "verify");
  if (!issued.ok) redirect(`${verifyUrl}&error=rate`);

  const sent = await sendCodeEmail({
    to: result.account.email,
    code: issued.code,
    purpose: "verify",
    name: result.account.name,
  });
  // Sin correo configurado reintentar no sirve: se distingue del fallo temporal.
  if (!sent.ok) redirect(`${verifyUrl}&error=${sent.configured ? "envio" : "correo"}`);

  redirect(verifyUrl);
}
