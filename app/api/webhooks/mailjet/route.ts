import { newId, nowIso, run } from "@/lib/db";
import { logWebhook } from "@/lib/stripe";
import { getIntegrationSecrets } from "@/lib/integrations";

export const dynamic = "force-dynamic";

interface MailjetEvent {
  event?: string;
  time?: number;
  MessageID?: string | number;
  Message_GUID?: string;
  email?: string;
  error?: string;
  [key: string]: unknown;
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const secrets = await getIntegrationSecrets("mailjet");
  const expected = secrets.webhook_token;
  if (expected && url.searchParams.get("token") !== expected) {
    return Response.json({ error: "Token no válido" }, { status: 401 });
  }

  const payload = (await request.json().catch(() => null)) as MailjetEvent | MailjetEvent[] | null;
  if (!payload) return Response.json({ error: "JSON no válido" }, { status: 400 });

  const events = Array.isArray(payload) ? payload : [payload];
  await logWebhook("mailjet", events[0]?.event ?? "unknown", events).catch(() => undefined);

  for (const event of events) {
    const providerId = event.Message_GUID ?? (event.MessageID ? String(event.MessageID) : null);
    if (!providerId) continue;
    const status =
      event.event === "sent" || event.event === "open" || event.event === "click"
        ? "sent"
        : event.event === "bounce" || event.event === "blocked" || event.event === "spam"
          ? "bounced"
          : event.event ?? "event";
    await run(`UPDATE email_log SET status = ? WHERE provider_id = ?`, [status, providerId]).catch(() => undefined);
  }

  await run(
    `INSERT INTO webhook_events (id, provider, event_type, payload, created_at) VALUES (?, 'mailjet', 'received', ?, ?)`,
    [newId("wh"), JSON.stringify(events).slice(0, 10_000), nowIso()],
  ).catch(() => undefined);

  return Response.json({ ok: true, processed: events.length });
}
