import Link from "next/link";

import { Card, Notice, PageHeader, formatDateTime } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { listAudit } from "@/lib/audit";
import { all, one } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Auditoría" };

interface AuditRow {
  id: string;
  tenant_id: string | null;
  actor_email: string | null;
  action: string;
  entity: string | null;
  entity_id: string | null;
  hash: string | null;
  prev_hash: string | null;
  created_at: string;
}

export default async function AuditoriaPage({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string }>;
}) {
  await requireSuperadmin();
  const params = await searchParams;
  const rows = (await all<AuditRow>(
    params.tenant
      ? `SELECT * FROM audit_log WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 200`
      : `SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 200`,
    params.tenant ? [params.tenant] : [],
  )) as AuditRow[];
  const tenantCount = await one<{ n: number }>(
    `SELECT COUNT(DISTINCT tenant_id) AS n FROM audit_log WHERE tenant_id IS NOT NULL`,
  );
  const webhookCount = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM webhook_events`);

  return (
    <>
      <PageHeader
        eyebrow="Operación"
        title="Auditoría"
        description="Cada acción relevante se encadena con la anterior mediante SHA-256: alterar o eliminar una fila rompe la cadena."
      />

      <div className="grid-3" style={{ marginBottom: 16 }}>
        <div className="card card-flat" style={{ padding: 16 }}>
          <p className="kpi-label">Eventos registrados</p>
          <p className="kpi-value">{rows.length}</p>
        </div>
        <div className="card card-flat" style={{ padding: 16 }}>
          <p className="kpi-label">Clientes con actividad</p>
          <p className="kpi-value">{Number(tenantCount?.n ?? 0)}</p>
        </div>
        <div className="card card-flat" style={{ padding: 16 }}>
          <p className="kpi-label">Webhooks recibidos</p>
          <p className="kpi-value">{Number(webhookCount?.n ?? 0)}</p>
        </div>
      </div>

      <Notice tone="info">
        Mostrando los 200 eventos más recientes. Los clientes pueden descargar su propio histórico en CSV
        desde Ajustes.
      </Notice>

      <div style={{ marginTop: 16 }}>
        <Card>
          {rows.length === 0 ? (
            <p className="small muted">Sin eventos.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Acción</th>
                    <th>Actor</th>
                    <th>Cliente</th>
                    <th>Entidad</th>
                    <th>Hash</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td className="tiny muted nowrap">{formatDateTime(row.created_at)}</td>
                      <td className="small strong">{row.action}</td>
                      <td className="tiny muted">{row.actor_email ?? "sistema"}</td>
                      <td className="tiny">
                        {row.tenant_id ? (
                          <Link href={`/sadmin/clientes/${row.tenant_id}`} className="link">
                            {row.tenant_id.slice(0, 8)}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="tiny muted">{row.entity ?? "—"}</td>
                      <td className="tiny mono muted">{row.hash?.slice(0, 12)}…</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
