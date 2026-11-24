import { getSessionUser, isSuperadmin } from "@/lib/auth";
import { mailjetConfig } from "@/lib/mailjet";
import { requestTimestamp } from "@/lib/tsa";

export const dynamic = "force-dynamic";

interface SenderRow {
  Email?: string;
  Status?: string;
}

interface DnsRow {
  Domain?: string;
  DKIMStatus?: string;
  SPFStatus?: string;
  LastCheckAt?: string;
}

/** Respuesta de la API REST de Mailjet reducida a lo que usa este endpoint. */
type MailjetLookup<T> = { ok: true; rows: T[] } | { ok: false; error: string };

interface MailjetReport {
  configured: boolean;
  ok: boolean;
  credentials?: string;
  from_email?: string;
  sender_status?: string;
  domain?: string;
  dkim?: string;
  spf?: string;
  dns_last_check?: string | null;
  error: string | null;
}

async function mailjetJson<T>(path: string, auth: string): Promise<MailjetLookup<T>> {
  try {
    const response = await fetch(`https://api.mailjet.com/v3/REST/${path}`, {
      headers: { Authorization: `Basic ${auth}`, Accept: "application/json" },
      cache: "no-store",
    });
    const payload = (await response.json().catch(() => ({}))) as { Data?: T[]; ErrorMessage?: string };
    if (!response.ok) {
      return { ok: false, error: payload.ErrorMessage ?? `Mailjet HTTP ${response.status}` };
    }
    return { ok: true, rows: Array.isArray(payload.Data) ? payload.Data : [] };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "No se pudo contactar con Mailjet.",
    };
  }
}

/**
 * Comprobación activa de las dos piezas externas del envío y del sellado.
 * Nunca envía correo ni firma un contrato: pide un sello a la TSA sobre una
 * huella aleatoria y consulta en modo lectura el remitente y el dominio en
 * Mailjet. Solo para superadmin porque cada llamada consume una petición real
 * a la TSA.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user || !(await isSuperadmin(user))) {
    return Response.json(
      { status: "error", error: "Solo un superadministrador puede ejecutar la comprobación." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const tsaResult = await requestTimestamp(crypto.getRandomValues(new Uint8Array(32)));
  const tsa = {
    configured: tsaResult.configured,
    ok: tsaResult.ok,
    time: tsaResult.time ?? null,
    serial: tsaResult.serial ?? null,
    tsa: tsaResult.tsa ?? null,
    policy: tsaResult.policy ?? null,
    // Solo tiene sentido cuando la TSA encadena hasta la raíz de la FNMT.
    fnmt_chain: tsaResult.ok ? Boolean(tsaResult.tsaChainValid) : null,
    error: tsaResult.error ?? null,
  };

  const config = await mailjetConfig();
  let mailjet: MailjetReport;
  if (!config.configured) {
    mailjet = {
      configured: false,
      ok: false,
      error:
        "Faltan MAILJET_API_KEY, MAILJET_SECRET_KEY o EMAIL_SENDER en Sites → Secrets (o en Integraciones → Mailjet).",
    };
  } else {
    const auth = btoa(`${config.apiKey}:${config.secretKey}`);
    const domain = config.fromEmail.split("@")[1] ?? "";
    const [senders, dns] = await Promise.all([
      mailjetJson<SenderRow>(`sender?Limit=100`, auth),
      domain ? mailjetJson<DnsRow>(`dns?Domain=${encodeURIComponent(domain)}`, auth) : null,
    ]);
    const dnsRows: DnsRow[] = dns?.ok ? dns.rows : [];
    const sender = senders.ok
      ? senders.rows.find((row) => (row.Email ?? "").toLowerCase() === config.fromEmail.toLowerCase())
      : undefined;
    const dnsRow =
      dnsRows.find((row) => (row.Domain ?? "").toLowerCase() === domain.toLowerCase()) ?? dnsRows[0];
    // Primer fallo, si lo hay: el del remitente o, en su defecto, el del DNS.
    const failure = !senders.ok ? senders : dns && !dns.ok ? dns : null;
    mailjet = {
      configured: true,
      // Credenciales válidas y remitente en estado Active: con eso Mailjet acepta el envío.
      ok: senders.ok && sender?.Status === "Active",
      credentials: senders.ok ? "ok" : senders.error,
      from_email: config.fromEmail,
      sender_status: sender?.Status ?? "not_found",
      domain,
      dkim: dnsRow?.DKIMStatus ?? "unknown",
      spf: dnsRow?.SPFStatus ?? "unknown",
      dns_last_check: dnsRow?.LastCheckAt ?? null,
      error: failure?.error ?? null,
    };
  }

  const ok = tsa.ok && mailjet.ok;
  return Response.json(
    { status: ok ? "ok" : "error", tsa, mailjet, checked_at: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
