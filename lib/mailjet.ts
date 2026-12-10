import { newId, nowIso, run } from "./db";
import type { DocLang } from "./doc-lang";
import { getAppEnv } from "./env";
import { getIntegrationSecrets } from "./integrations";
import { SIGN_COPY } from "./sign-ui";

export interface MailAttachment {
  name: string;
  contentBase64: string;
  contentType: string;
}

export interface MailResult {
  ok: boolean;
  providerId?: string;
  error?: string;
  configured: boolean;
}

interface MailjetSendError {
  ErrorIdentifier?: string;
  ErrorCode?: string;
  StatusCode?: number;
  ErrorMessage?: string;
  ErrorRelatedTo?: string[];
}

interface MailjetSendPayload {
  Messages?: Array<{
    Status?: string;
    To?: Array<{ MessageID?: string | number; MessageIDV2?: string }>;
    Errors?: MailjetSendError[];
  }>;
  ErrorMessage?: string;
  ErrorCode?: string;
}

/**
 * Motivo del rechazo tal cual lo devuelve Mailjet, con su código, el campo
 * afectado y el estado HTTP: es lo que permite distinguir un remitente sin
 * validar de unas credenciales erróneas sin adivinar.
 */
export function mailjetFailureDetail(input: {
  status: number;
  statusText?: string;
  payload: MailjetSendPayload | null;
}): string {
  const { status, statusText, payload } = input;
  const error = payload?.Messages?.[0]?.Errors?.[0];
  const message = error?.ErrorMessage ?? payload?.ErrorMessage ?? "";
  const code = error?.ErrorCode ?? error?.ErrorIdentifier ?? payload?.ErrorCode ?? "";
  const http = `HTTP ${status}${statusText ? ` ${statusText}` : ""}`;
  // Un 2xx sin Status "success" no trae mensaje: se dice que Mailjet no confirmó.
  const head = message || (status >= 200 && status < 300 ? "Mailjet no confirmó el envío" : http);
  const parts = [head];
  if (code) parts.push(`código ${code}`);
  if (error?.ErrorRelatedTo?.length) parts.push(`campo ${error.ErrorRelatedTo.join(", ")}`);
  if (message && !(status >= 200 && status < 300)) parts.push(http);
  return parts.join(" · ");
}

export async function mailjetConfig(): Promise<{
  configured: boolean;
  apiKey: string;
  secretKey: string;
  fromEmail: string;
  fromName: string;
}> {
  const [secrets, env] = await Promise.all([getIntegrationSecrets("mailjet"), getAppEnv()]);
  // Los secretos del Worker mandan sobre lo guardado en la base de datos: así la
  // clave live no viaja por /sadmin y rotarla es cambiar un secreto y desplegar.
  const apiKey = env.MAILJET_API_KEY || secrets.api_key || "";
  const secretKey = env.MAILJET_SECRET_KEY || secrets.secret_key || "";
  const fromEmail = env.EMAIL_SENDER || secrets.from_email || "";
  return {
    // El remitente es obligatorio: Mailjet rechaza un envío con un remitente no validado.
    configured: Boolean(apiKey && secretKey && fromEmail),
    apiKey,
    secretKey,
    fromEmail,
    fromName: env.EMAIL_SENDER_NAME || secrets.from_name || "BrickSign",
  };
}

export async function sendEmail(input: {
  tenantId: string;
  contractId?: string | null;
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  attachments?: MailAttachment[];
}): Promise<MailResult> {
  const config = await mailjetConfig();
  if (!config.configured) {
    await run(
      `INSERT INTO email_log (id, tenant_id, contract_id, to_email, subject, status, error, created_at)
       VALUES (?, ?, ?, ?, ?, 'not_configured', ?, ?)`,
      [
        newId("mail"),
        input.tenantId,
        input.contractId ?? null,
        input.to,
        input.subject,
        "El envío de correo no está configurado",
        nowIso(),
      ],
    );
    return {
      ok: false,
      configured: false,
      error:
        "El envío de correo no está configurado. Un administrador de la plataforma debe activarlo.",
    };
  }

  const auth = btoa(`${config.apiKey}:${config.secretKey}`);
  const message: Record<string, unknown> = {
    From: { Email: config.fromEmail, Name: config.fromName },
    To: [{ Email: input.to, ...(input.toName ? { Name: input.toName } : {}) }],
    Subject: input.subject,
    HTMLPart: input.html,
    ...(input.text ? { TextPart: input.text } : {}),
    ...(input.replyTo ? { ReplyTo: { Email: input.replyTo } } : {}),
    ...(input.attachments?.length
      ? {
          Attachments: input.attachments.map((file) => ({
            ContentType: file.contentType,
            Filename: file.name,
            Base64Content: file.contentBase64,
          })),
        }
      : {}),
  };

  try {
    const response = await fetch("https://api.mailjet.com/v3.1/send", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ Messages: [message] }),
    });
    const payload = (await response.json().catch(() => null)) as MailjetSendPayload | null;
    const first = payload?.Messages?.[0];
    const ok = response.ok && first?.Status === "success";
    const providerId = first?.To?.[0]?.MessageIDV2 ?? String(first?.To?.[0]?.MessageID ?? "");
    const failure = ok
      ? null
      : mailjetFailureDetail({ status: response.status, statusText: response.statusText, payload });
    await run(
      `INSERT INTO email_log (id, tenant_id, contract_id, to_email, subject, status, provider_id, error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId("mail"),
        input.tenantId,
        input.contractId ?? null,
        input.to,
        input.subject,
        ok ? "sent" : "failed",
        providerId || null,
        failure,
        nowIso(),
      ],
    );
    if (!ok) return { ok: false, configured: true, error: failure ?? undefined };
    return { ok: true, configured: true, providerId };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "error desconocido";
    const message = `No se pudo contactar con Mailjet: ${detail}`;
    await run(
      `INSERT INTO email_log (id, tenant_id, contract_id, to_email, subject, status, error, created_at)
       VALUES (?, ?, ?, ?, ?, 'failed', ?, ?)`,
      [newId("mail"), input.tenantId, input.contractId ?? null, input.to, input.subject, message, nowIso()],
    );
    return { ok: false, configured: true, error: message };
  }
}

export function contractEmailHtml(input: {
  tenantName: string;
  contractTitle: string;
  contractId: string;
  ctaUrl: string;
  brandColor: string;
  message?: string;
  /** Idioma del contrato; el correo se escribe en el mismo. */
  lang?: DocLang;
}): string {
  const lang = input.lang ?? "es";
  const copy = SIGN_COPY[lang].email;
  return `<!doctype html><html lang="${lang}"><body style="margin:0;background:#f6f2ea;font-family:Helvetica,Arial,sans-serif;color:#12232b">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e3dbcd">
        <tr><td style="background:${input.brandColor};padding:20px 24px;color:#ffffff;font-size:18px;font-weight:700">${input.tenantName}</td></tr>
        <tr><td style="padding:28px 24px">
          <p style="margin:0 0 12px;font-size:16px">${copy.intro}</p>
          <p style="margin:0 0 20px;font-size:15px;color:#455a64"><strong>${input.contractTitle}</strong><br/>${copy.reference} ${input.contractId.slice(0, 8).toUpperCase()}</p>
          ${input.message ? `<p style="margin:0 0 20px;font-size:14px;color:#455a64">${input.message}</p>` : ""}
          <p style="margin:0 0 24px"><a href="${input.ctaUrl}" style="background:${input.brandColor};color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:15px;display:inline-block">${copy.cta}</a></p>
          <p style="margin:0;font-size:12px;color:#7a8b93">${copy.fallback} ${input.ctaUrl}</p>
        </td></tr>
        <tr><td style="padding:16px 24px;background:#f6f2ea;font-size:11px;color:#7a8b93">${copy.footer}</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}
