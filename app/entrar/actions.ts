"use server";

import { redirect } from "next/navigation";

import { findAccountByEmail, normalizeEmail, verifyPassword } from "@/lib/accounts";
import { startSession } from "@/lib/auth";

function safeReturn(value: string): string {
  return value.startsWith("/") && !value.startsWith("//") ? value : "/app";
}

export async function signInWithPassword(formData: FormData) {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");
  const returnTo = safeReturn(String(formData.get("returnTo") ?? "/app"));
  const back = `/entrar?email=${encodeURIComponent(email)}${
    returnTo !== "/app" ? `&returnTo=${encodeURIComponent(returnTo)}` : ""
  }`;

  const account = await findAccountByEmail(email);
  const valid = await verifyPassword(password, account?.password_hash ?? null);
  if (!account || !valid) redirect(`${back}&error=credenciales`);
  if (!account.email_verified_at) {
    redirect(`/registro/verificar?email=${encodeURIComponent(account.email)}`);
  }

  await startSession(account.id);
  redirect(returnTo);
}
