"use server";

import { redirect } from "next/navigation";

import {
  clearResetCodes,
  consumeCode,
  destroyOtherSessions,
  findAccountByEmail,
  issueCode,
  markEmailVerified,
  MIN_PASSWORD,
  normalizeEmail,
  setPassword,
} from "@/lib/accounts";
import { sendCodeEmail } from "@/lib/auth-mail";
import { startSession } from "@/lib/auth";

export async function requestResetAction(formData: FormData) {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const next = `/recuperar?paso=2&email=${encodeURIComponent(email)}`;

  const account = await findAccountByEmail(email);
  if (account) {
    const issued = await issueCode(email, "reset");
    if (issued.ok) {
      // Un fallo de envío tampoco se revela: responder distinto delataría la cuenta.
      await sendCodeEmail({
        to: email,
        code: issued.code,
        purpose: "reset",
        name: account.name,
      });
    }
  }
  // No se revela si el email existe: el paso 2 se muestra siempre.
  redirect(`${next}&enviado=1`);
}

export async function resetPasswordAction(formData: FormData) {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const code = String(formData.get("code") ?? "").replace(/\D/g, "").slice(0, 6);
  const password = String(formData.get("password") ?? "");
  const repeat = String(formData.get("password2") ?? "");
  const back = `/recuperar?paso=2&email=${encodeURIComponent(email)}`;

  const valid = code.length === 6 && (await consumeCode(email, "reset", code));
  if (!valid) redirect(`${back}&error=codigo`);
  if (password !== repeat) redirect(`${back}&error=coincide`);
  if (password.length < MIN_PASSWORD || password.length > 200) redirect(`${back}&error=password`);

  const account = await findAccountByEmail(email);
  if (!account) redirect(`${back}&error=codigo`);

  await setPassword(account.id, password);
  // Un código pedido antes del cambio tampoco debe servir después.
  await clearResetCodes(account.email);
  await markEmailVerified(account.id);
  // Aquí no hay sesión que conservar (a este paso se llega sin entrar), así que
  // un dispositivo perdido o una cuenta comprometida se quedan fuera: se cierran
  // todas las sesiones antes de abrir la nueva.
  await destroyOtherSessions(account.id, null);
  await startSession(account.id);
  redirect("/app");
}
