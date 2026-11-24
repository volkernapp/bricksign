import Link from "next/link";

import { Badge, Card, Kpi, Notice, PageHeader, formatDateTime } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { all } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Envíos de correo" };

interface EmailRow {
  id: string;
  to_email: string;
  subject: string | null;
  status: string;
  provider_id: string | null;
  error: string | null;
  created_at: string;
}

const LABELS: Record<string, { label: string; tone: "ok" | "warn" | "danger" | "neutral" }> = {
  sent: { label: "Enviado", tone: "ok" },
  failed: { label: "Rechazado", tone: "danger" },
  bounced: { label: "Rebotado", tone: "danger" },
  not_configured: { label: "Sin configurar", tone: "warn" },
};

export default async function EnviosPage() {
  await requireSuperadmin();
  const rows = await all<EmailRow>(
    `SELECT id, to_email, subject, status, provider_id, error, created_at
       FROM email_log
      ORDER BY created_at DESC
      LIMIT 100`,
  );
  const rejected = rows.filter((row) => row.status === "failed" || row.status === "bounced").length;
  const unconfigured = rows.filter((row) => row.status === "not_configured").length;

  return (
    <>
      <PageHeader
        eyebrow="Operación"
        title="Envíos de correo"
        description="Los 100 envíos más recientes y, cuando Mailjet rechaza uno, el motivo literal de su respuesta: mensaje, código y campo afectado."
      />

      <div className="grid-3" style={{ marginBottom: 16 }}>
        <Kpi label="Envíos listados" value={rows.length} hint="Últimos 100" />
        <Kpi label="Rechazados o rebotados" value={rejected} />
        <Kpi label="Sin configurar" value={unconfigured} />
      </div>

      <Notice tone="info">
        El motivo es la respuesta de Mailjet, sin traducir: «sender not validated» apunta a un remitente sin
        validar en Mailjet, «invalid api key» a las credenciales, y «HTTP 401/403» a claves rechazadas. La
        comprobación activa de remitente y DNS está en{" "}
        <Link href="/sadmin/integraciones" className="link">Integraciones</Link>.
      </Notice>

      <div style={{ marginTop: 16 }}>
        <Card title="Bandeja de salida" description="Cada fila es un intento de envío registrado en la base de datos.">
          {rows.length === 0 ? (
            <p className="small muted">Todavía no se ha intentado enviar ningún correo.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Destinatario</th>
                    <th>Asunto</th>
                    <th>Estado</th>
                    <th>Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const state = LABELS[row.status] ?? { label: row.status, tone: "neutral" as const };
                    return (
                      <tr key={row.id}>
                        <td className="tiny muted nowrap">{formatDateTime(row.created_at)}</td>
                        <td className="small">{row.to_email}</td>
                        <td className="tiny muted">{row.subject ?? "—"}</td>
                        <td><Badge tone={state.tone}>{state.label}</Badge></td>
                        <td className="tiny mono" style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                          {row.error ?? "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
