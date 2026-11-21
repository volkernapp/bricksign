import { sendEmail, type MailResult } from "./mailjet";

/** Correo con el código de 6 dígitos: verificación de cuenta o nueva contraseña. */
export async function sendCodeEmail(input: {
  to: string;
  code: string;
  purpose: "verify" | "reset";
  name?: string | null;
}): Promise<MailResult> {
  const verification = input.purpose === "verify";
  const subject = verification
    ? "Tu código para confirmar la cuenta de BrickSign"
    : "Tu código para cambiar la contraseña de BrickSign";
  const intro = verification
    ? "Ya casi está: confirma que este email es tuyo con el código de abajo."
    : "Has pedido cambiar la contraseña de tu cuenta. Usa este código para hacerlo.";
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f6f2ea;font-family:Helvetica,Arial,sans-serif;color:#12232b">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e3dbcd">
        <tr><td style="background:#0d3b4f;padding:20px 24px;color:#ffffff;font-size:18px;font-weight:700">BrickSign</td></tr>
        <tr><td style="padding:28px 24px">
          <p style="margin:0 0 12px;font-size:16px">${input.name ? `Hola, ${input.name}. ` : ""}${intro}</p>
          <p style="margin:0 0 8px;font-size:32px;letter-spacing:8px;font-weight:700">${input.code}</p>
          <p style="margin:0 0 20px;font-size:13px;color:#455a64">Caduca en 10 minutos. Si no has sido tú, ignora este correo: sin el código nadie puede entrar.</p>
          <p style="margin:0;font-size:12px;color:#7a8b93">BrickSign · info@bricksign.es</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  return sendEmail({
    tenantId: "",
    to: input.to,
    toName: input.name ?? undefined,
    subject,
    html,
    text: `${intro}\n\nCódigo: ${input.code}\n\nCaduca en 10 minutos.`,
  });
}
