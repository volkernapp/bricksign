"use server";

import { redirect } from "next/navigation";

import {
  consumeCode,
  findAccountByEmail,
  issueCode,
  markEmailVerified,
  normalizeEmail,
} from "@/lib/accounts";
import { sendCodeEmail } from "@/lib/auth-mail";
import { startSession } from "@/lib/auth";

function safeReturn(value: string): string {
  return value.startsWith("/") && !value.startsWith("//") ? value : "/onboarding";
}

export async function verifyEmailAction(formData: FormData) {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const code = String(formData.get("code") ?? "").replace(/\D/g, "").slice(0, 6);
  const returnTo = safeReturn(String(formData.get("returnTo") ?? "/onboarding"));
  const back = `/registro/verificar?email=${encodeURIComponent(email)}`;

  const valid = code.length === 6 && (await consumeCode(email, "verify", code));
  if (!valid) redirect(`${back}&error=codigo`);

  const account = await findAccountByEmail(email);
  if (!account) redirect(`${back}&error=codigo`);

  await markEmailVerified(account.id);
  await startSession(account.id);
  redirect(returnTo);
}

export async function resendVerificationAction(formData: FormData) {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const back = `/registro/verificar?email=${encodeURIComponent(email)}`;

  const account = await findAccountByEmail(email);
  if (!account || account.email_verified_at) redirect(back);
  const issued = await issueCode(email, "verify");
  if (!issued.ok) redirect(`${back}&error=rate`);
  const sent = await sendCodeEmail({
    to: email,
    code: issued.code,
    purpose: "verify",
    name: account?.name ?? null,
  });
  // Sin correo configurado reintentar no sirve: se distingue del fallo temporal.
  if (!sent.ok) redirect(`${back}&error=${sent.configured ? "envio" : "correo"}`);
  redirect(`${back}&enviado=1`);
}
