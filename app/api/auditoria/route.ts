import { getSessionUser, getTenantContext } from "@/lib/auth";
import { all } from "@/lib/db";

export const dynamic = "force-dynamic";

interface AuditRow {
  created_at: string;
  actor_email: string | null;
  action: string;
  entity: string | null;
  entity_id: string | null;
  hash: string | null;
}

function csvCell(value: string | null): string {
  const text = value ?? "";
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  const context = await getTenantContext();
  if (!context) return Response.json({ error: "Sin espacio de trabajo" }, { status: 403 });

  const rows = await all<AuditRow>(
    `SELECT created_at, actor_email, action, entity, entity_id, hash FROM audit_log
     WHERE tenant_id = ? ORDER BY created_at ASC`,
    [context.tenant.id],
  );

  const header = ["fecha", "actor", "accion", "entidad", "id_entidad", "hash"].join(",");
  const body = rows
    .map((row) =>
      [row.created_at, row.actor_email, row.action, row.entity, row.entity_id, row.hash]
        .map(csvCell)
        .join(","),
    )
    .join("\n");

  return new Response(`${header}\n${body}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bricksign-auditoria-${context.tenant.slug}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
