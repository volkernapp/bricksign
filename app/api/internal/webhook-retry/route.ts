import { NextResponse } from "next/server";

import { retryPendingLeads } from "@/lib/lead-queue";
import { retryPendingWebhooks, webhookRetryToken } from "@/lib/webhooks";

export const dynamic = "force-dynamic";

function sameSecret(provided: string, expected: string): boolean {
  const a = new TextEncoder().encode(provided);
  const b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * Reintenta los webhooks pendientes de todos los espacios y los leads que el
 * CRM no aceptó. Lo llama el planificador externo (Sites no tiene disparadores
 * propios), cada pocos minutos. Requiere `Authorization: Bearer
 * $WEBHOOK_RETRY_TOKEN`.
 */
export async function POST(request: Request) {
  const token = await webhookRetryToken();
  if (!token) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "WEBHOOK_RETRY_TOKEN no está configurado. Añádelo en Sites → Secrets para reintentar los webhooks y los leads pendientes.",
      },
      { status: 503 },
    );
  }

  const header = request.headers.get("authorization") ?? "";
  const provided = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!provided || !sameSecret(provided, token)) {
    return NextResponse.json({ ok: false, error: "Token no válido." }, { status: 401 });
  }

  const webhooks = await retryPendingWebhooks();
  const leads = await retryPendingLeads();
  return NextResponse.json({ ok: true, ...webhooks, leads });
}
