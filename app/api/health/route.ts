import { all, ensureSchema, getDb, metaGet, one } from "@/lib/db";
import { filesReady } from "@/lib/documents";
import { signingKeyStatus } from "@/lib/signature-engine";

export const dynamic = "force-dynamic";

/** Minimal operational health check: confirms the D1 binding and schema are live. */
export async function GET() {
  try {
    const db = await getDb();
    const ping = await db.prepare("SELECT 1 AS ok").first<{ ok: number }>();
    await ensureSchema();
    const plans = await all<{ id: string }>(`SELECT id FROM plans`);
    const admins = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM admins`);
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
