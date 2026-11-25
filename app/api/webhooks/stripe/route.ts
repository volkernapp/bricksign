import {
  claimWebhookEvent,
  releaseWebhookEvent,
  stripeConfig,
  verifyStripeSignature,
} from "@/lib/stripe";
import { processStripeEvent, type StripeWebhookEvent } from "@/lib/stripe-webhook";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const config = await stripeConfig();
  if (!config.webhookConfigured) {
    return Response.json(
      { error: "El webhook de Stripe no está configurado (falta el signing secret)." },
      { status: 503 },
    );
  }

  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");
  const verification = await verifyStripeSignature(payload, signature, config.webhookSecret);
  if (!verification.valid) {
    return Response.json({ error: `Firma no válida: ${verification.reason}` }, { status: 400 });
  }

  let event: StripeWebhookEvent;
  try {
    event = JSON.parse(payload) as StripeWebhookEvent;
  } catch {
    return Response.json({ error: "JSON no válido" }, { status: 400 });
  }
  if (!event || typeof event.id !== "string" || typeof event.type !== "string") {
    return Response.json({ error: "Evento de Stripe incompleto" }, { status: 400 });
  }

  // Stripe retries deliveries; the event id is claimed before processing so a
  // second delivery is answered without touching the workspace twice.
  const claimed = await claimWebhookEvent("stripe", event, event);
  if (!claimed) {
    return Response.json({ received: true, duplicate: true });
  }

  try {
    await processStripeEvent(event, config.mode);
  } catch (error) {
    // Give the event back so Stripe's retry can process it.
    await releaseWebhookEvent(event.id).catch(() => undefined);
    const message = error instanceof Error ? error.message : "unknown error";
    return Response.json({ error: message }, { status: 500 });
  }

  return Response.json({ received: true });
}
