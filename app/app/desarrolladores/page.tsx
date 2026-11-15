import Link from "next/link";

import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Notice, PageHeader, formatDateTime } from "@/components/ui";
import { requireTenantContext } from "@/lib/auth";
import { listApiKeys } from "@/lib/api-keys";
import { CONTRACT_TYPES } from "@/lib/contracts";
import { getAppOrigin } from "@/lib/env";

import { createKeyAction, revokeKeyAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "API y MCP" };

export default async function DesarrolladoresPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; error?: string }>;
}) {
  const params = await searchParams;
  const { tenant, plan } = await requireTenantContext();
  const keys = await listApiKeys(tenant.id).catch(() => []);
  const origin = await getAppOrigin();

  return (
    <>
      <PageHeader
        eyebrow="Integraciones"
        title="API y MCP"
        description="Conecta portales inmobiliarios, CRM o agentes de IA. Cada clave pertenece a este espacio de trabajo y sólo puede operar sobre sus datos."
        action={<Badge tone={plan.api_access ? "ok" : "warn"}>{plan.api_access ? "Incluido en tu plan" : "Requiere Premium"}</Badge>}
      />

      {params.created ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok" title="Clave creada · cópiala ahora">
            Por seguridad no volveremos a mostrarla.
            <br />
            <code className="integration-key" style={{ display: "inline-block", marginTop: 6, wordBreak: "break-all" }}>
              {params.created}
            </code>
          </Notice>
        </div>
      ) : null}
      {params.error === "plan" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="warn">
            El acceso a la API y al servidor MCP está incluido en Premium y Agencia.{" "}
            <Link href="/app/plan" className="link">Ver planes</Link>
          </Notice>
        </div>
      ) : null}
      {params.error === "permiso" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">Tu rol no permite gestionar claves de API.</Notice>
        </div>
      ) : null}

      <div className="grid-2" style={{ alignItems: "start", marginBottom: 20 }}>
        <Card title="Claves de API" description="Usa el encabezado Authorization: Bearer <clave>.">
          <form action={createKeyAction} className="row" style={{ gap: 8, marginBottom: 14 }}>
            <input name="name" className="input" placeholder="Nombre de la integración (portal, CRM…)" style={{ flex: 1 }} />
            <SubmitButton className="btn btn-accent btn-sm" pendingLabel="Creando…">Crear clave</SubmitButton>
          </form>
          {keys.length === 0 ? (
            <p className="small muted">Todavía no hay claves. Crea una para conectar tu portal.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Prefijo</th>
                    <th>Último uso</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {keys.map((key) => (
                    <tr key={key.id}>
                      <td>
                        <strong style={{ display: "block" }}>{key.name}</strong>
                        <span className="tiny muted">{formatDateTime(key.created_at)}</span>
                      </td>
                      <td className="mono tiny">{key.prefix}…</td>
                      <td className="tiny muted">{key.last_used_at ? formatDateTime(key.last_used_at) : "nunca"}</td>
                      <td style={{ textAlign: "right" }}>
                        {key.revoked_at ? (
                          <Badge tone="danger">Revocada</Badge>
                        ) : (
                          <form action={revokeKeyAction}>
                            <input type="hidden" name="id" value={key.id} />
                            <button type="submit" className="btn btn-quiet btn-sm">Revocar</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Conexión MCP" description="Servidor MCP por HTTP (JSON-RPC 2.0) para agentes de IA.">
          <pre className="mono" style={{ margin: 0, fontSize: ".78rem", lineHeight: 1.6, background: "#fbf8f1", border: "1px solid var(--line)", borderRadius: 10, padding: 14, overflowX: "auto" }}>
{`Endpoint: ${origin}/api/mcp
Transporte: HTTP POST (JSON-RPC 2.0)
Auth: Authorization: Bearer bs_live_…

Herramientas:
• create_contract_draft
• list_contracts
• get_contract
• search_legislation
• list_contract_types`}
          </pre>
          <p className="tiny muted" style={{ marginTop: 10 }}>
            Ejemplo de llamada con <code>curl</code>:
          </p>
          <pre className="mono" style={{ margin: 0, fontSize: ".72rem", lineHeight: 1.55, background: "#fbf8f1", border: "1px solid var(--line)", borderRadius: 10, padding: 14, overflowX: "auto" }}>
{`curl -X POST ${origin}/api/mcp \\
  -H "Authorization: Bearer bs_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`}
          </pre>
        </Card>
      </div>

      <Card title="Referencia de la API REST" description="Base: /api/v1 · Todas las respuestas son JSON.">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Método</th>
                <th>Ruta</th>
                <th>Descripción</th>
              </tr>
            </thead>
            <tbody>
              <tr><td className="mono small">GET</td><td className="mono small">/api/v1/contracts</td><td className="small">Lista los contratos del espacio (con estado y fechas).</td></tr>
              <tr><td className="mono small">POST</td><td className="mono small">/api/v1/contracts</td><td className="small">Crea un contrato en borrador a partir de los datos del formulario.</td></tr>
              <tr><td className="mono small">GET</td><td className="mono small">/api/v1/contracts/&#123;id&#125;</td><td className="small">Devuelve un contrato, su hash y sus firmas.</td></tr>
              <tr><td className="mono small">GET</td><td className="mono small">/api/v1/contract-types</td><td className="small">Modelos disponibles y campos del formulario guiado.</td></tr>
              <tr><td className="mono small">GET</td><td className="mono small">/api/v1/legislation?q=</td><td className="small">Busca normativa consolidada en la API del BOE.</td></tr>
              <tr><td className="mono small">POST</td><td className="mono small">/api/v1/contracts/&#123;id&#125;/email</td><td className="small">Envía el contrato por email a una parte.</td></tr>
            </tbody>
          </table>
        </div>

        <hr className="divider" />
        <p className="label" style={{ marginBottom: 8 }}>Ejemplo: crear un arrendamiento</p>
        <pre className="mono" style={{ margin: 0, fontSize: ".76rem", lineHeight: 1.6, background: "#fbf8f1", border: "1px solid var(--line)", borderRadius: 10, padding: 14, overflowX: "auto" }}>
{`curl -X POST ${origin}/api/v1/contracts \\
  -H "Authorization: Bearer bs_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "arrendamiento_vivienda",
    "data": {
      "arrendador_nombre": "María López",
      "arrendador_nif": "12345678Z",
      "arrendador_domicilio": "Calle Mayor 1, Madrid",
      "arrendador_email": "maria@correo.es",
      "arrendatario_nombre": "Juan Pérez",
      "arrendatario_nif": "87654321X",
      "arrendatario_domicilio": "Calle Sol 2, Madrid",
      "arrendatario_email": "juan@correo.es",
      "inmueble_direccion": "Calle Luna 8, 2º A",
      "inmueble_cp": "28004",
      "inmueble_municipio": "Madrid",
      "inmueble_provincia": "Madrid",
      "inmueble_tipo": "Piso",
      "renta_mensual": "950",
      "renta_dia_pago": "1",
      "renta_iban": "ES9121000418450200051332",
      "fianza_meses": "1",
      "actualizacion": "Índice de referencia (IRA) publicado por el INE",
      "suministros": "A cargo del arrendatario con contadores individuales",
      "gastos_comunidad": "A cargo del arrendador",
      "ibi": "A cargo del arrendador",
      "fecha_inicio": "2026-12-01",
      "duracion_meses": "12",
      "prorroga_obligatoria": "Sí, hasta cinco años (7 si el arrendador es persona jurídica)",
      "preaviso": "30 días",
      "destino": "Vivienda habitual y permanente",
      "subarriendo": "Prohibidos (art. 8 LAU)"
    }
  }'`}
        </pre>
        <p className="tiny muted" style={{ marginTop: 10 }}>
          Modelos: {CONTRACT_TYPES.map((type) => type.id).join(", ")}. Los campos obligatorios son los mismos
          que exige el formulario guiado; si falta alguno, la API responde 422 con el detalle por campo.
        </p>
      </Card>
    </>
  );
}
