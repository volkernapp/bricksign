import { NextResponse } from "next/server";

import { checkNorms, normWatchToken } from "@/lib/norm-watch";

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
 * Daily normative check, called by the external scheduler (Sites has no cron
 * triggers). Requires `Authorization: Bearer $NORM_WATCH_TOKEN`.
 */
export async function POST(request: Request) {
  const token = await normWatchToken();
  if (!token) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "NORM_WATCH_TOKEN no está configurado. Añádelo en Sites → Secrets para permitir la comprobación automática.",
      },
      { status: 503 },
    );
  }

  const header = request.headers.get("authorization") ?? "";
  const provided = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!provided || !sameSecret(provided, token)) {
    return NextResponse.json({ ok: false, error: "Token no válido." }, { status: 401 });
  }

  const result = await checkNorms({ trigger: "cron", actor: "scheduler" });
  const status = result.skipped === "running" ? 409 : result.status === "error" ? 500 : 200;
  return NextResponse.json(result, { status });
}
