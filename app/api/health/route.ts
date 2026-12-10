import { all, ensureSchema, getDb, metaGet, one } from "@/lib/db";
import { filesReady } from "@/lib/documents";
import { mailjetConfig } from "@/lib/mailjet";
import { lastRun, maybeDailyCheck, normWatchToken } from "@/lib/norm-watch";
import { maybeDailyRetention } from "@/lib/retention";
import { signingKeyStatus } from "@/lib/signature-engine";
import { stripeHealth } from "@/lib/stripe";
import { timestampConfig } from "@/lib/tsa";
import { volkernConfigured } from "@/lib/volkern";

export const dynamic = "force-dynamic";

/** Minimal operational health check: confirms the D1 binding and schema are live. */
export async function GET() {
  try {
    const db = await getDb();
    const ping = await db.prepare("SELECT 1 AS ok").first<{ ok: number }>();
    await ensureSchema();
    const plans = await all<{ id: string }>(`SELECT id FROM plans`);
    const admins = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM admins`);
    // Best-effort daily normative check (scheduled in the background when the
    // runtime exposes waitUntil; Sites has no cron triggers of its own).
    await maybeDailyCheck();
    // Scheduled conservation policy: deletes expired expedientes once a day and
    // leaves a record in retention_log for every deletion.
    await maybeDailyRetention();
    return Response.json(
      {
        status: "ok",
        database: ping?.ok === 1 ? "ok" : "unexpected",
        schema_version: await metaGet("schema_version"),
        plans: plans.length,
        superadmin_configured: Number(admins?.n ?? 0) > 0,
        // "ready" only when the platform signing secret is present and valid.
        signature: await signingKeyStatus(),
        // Object storage for uploaded PDF contracts.
        files: (await filesReady()) ? "ready" : "missing",
        // Qualified timestamp authority: only reports whether TSA_URL is set.
        // The live check against the provider lives in /api/health/probe.
        tsa: (await timestampConfig()) ? "ready" : "unset",
        // Transactional email: only reports whether the Mailjet keys are stored.
        mailjet: (await mailjetConfig()).configured ? "ready" : "unset",
        // CRM del formulario Business: solo dice si la clave está en este entorno.
        volkern: (await volkernConfigured()) ? "ready" : "unset",
        // Clave secreta, modo y signing secret del webhook. `stripe` valida la
        // clave con una llamada de solo lectura; `stripe_mode` evita confundir
        // Live con Test y `stripe_webhook` avisa si los pagos no activarían el plan.
        ...(await stripeHealth()),
        // External scheduler token for the normative watch (optional).
        norm_watch: (await normWatchToken()) ? "ready" : "unset",
        // Last normative check recorded in the control plane.
        norm_watch_last_check: (await lastRun())?.finished_at ?? null,
        // Last conservation pass over the workspaces.
        retention_last_run: await metaGet("retention_last_run"),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return Response.json(
      {
        status: "error",
        message: error instanceof Error ? error.message : "unknown error",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
