import Link from "next/link";

import { ContactBusinessButton } from "@/components/contact-modal";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Notice, PageHeader, formatDateTime } from "@/components/ui";
import { requireTenantContext } from "@/lib/auth";
import { listApiKeys } from "@/lib/api-keys";
import { IDEMPOTENCY_TTL_MS } from "@/lib/idempotency";
import { CONTRACT_TYPES } from "@/lib/contracts";
import { getAppOrigin } from "@/lib/env";
import {
  PLATFORM_RATE_LIMIT_PER_MINUTE,
  TENANT_RATE_LIMIT_PER_MINUTE,
} from "@/lib/rate-limit";

import { getWebhook, listDeliveries, pendingWebhooks, WEBHOOK_EVENTS } from "@/lib/webhooks";

import {
  createKeyAction,
  deleteWebhookAction,
  revokeKeyAction,
  saveWebhookAction,
  testWebhookAction,
} from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "API y MCP" };

export default async function DesarrolladoresPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; ok?: string; error?: string }>;
}) {
  const params = await searchParams;
  const { tenant, plan } = await requireTenantContext();
  const keys = await listApiKeys(tenant.id).catch(() => []);
  const origin = await getAppOrigin();
  const hook = await getWebhook(tenant.id).catch(() => null);
  const deliveries = await listDeliveries(tenant.id, 8).catch(() => []);
  const pending = await pendingWebhooks(tenant.id).catch(() => ({ count: 0, nextAt: null }));
  const pendingLabel = pending.count
    ? `${pending.count} ${pending.count === 1 ? "entrega pendiente" : "entregas pendientes"} · próximo reintento ${formatDateTime(pending.nextAt)}`
    : "Sin entregas pendientes.";

  return (
    <>
      <PageHeader
        eyebrow="Integraciones"
        title="API y MCP"
        description="Conecta portales inmobiliarios, CRM o agentes de IA. Cada clave pertenece a este espacio de trabajo y sólo puede operar sobre sus datos."
        action={<Badge tone={plan.api_access ? "ok" : "warn"}>{plan.api_access ? "Incluido en tu plan" : "Requiere Business"}</Badge>}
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
            El acceso a la API y al servidor MCP se incluye en el plan Business (desde 99 €/mes + IVA).{" "}
            <Link href="/app/plan" className="link">Consulta los planes</Link> o cuéntanos qué necesitas.
            <span className="row" style={{ marginTop: 8 }}>
              <ContactBusinessButton className="btn btn-accent btn-sm" label="Contactar" />
            </span>
          </Notice>
        </div>
      ) : null}
      {params.error === "permiso" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">Tu rol no permite gestionar claves de API.</Notice>
        </div>
      ) : null}
      {params.ok === "webhook" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">Webhook guardado. Se firma cada envío con HMAC-SHA256.</Notice>
        </div>
      ) : null}
      {params.ok === "webhook_deleted" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">Webhook eliminado.</Notice>
        </div>
      ) : null}
      {params.ok === "webhook_test" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">Evento de prueba entregado correctamente.</Notice>
        </div>
      ) : null}
      {params.error === "webhook_url" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">La URL del webhook debe empezar por http:// o https://.</Notice>
        </div>
      ) : null}
      {params.error === "webhook_send" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">
            No se pudo entregar el evento. Revisa la URL, que responda 2xx y que no bloquee peticiones.
          </Notice>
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

      <div className="grid-2" style={{ alignItems: "start", marginBottom: 20 }}>
        <Card
          title="Webhooks"
          description="Avisamos a tu CRM o portal cuando el contrato sale a firma, cuando alguien firma y cuando queda sellado."
        >
          <form action={saveWebhookAction} className="stack-sm">
            <div className="field">
              <label className="label" htmlFor="url">URL de destino</label>
              <input
                id="url"
                name="url"
                className="input"
                type="url"
                defaultValue={hook?.url ?? ""}
                placeholder="https://crm.tuagencia.es/bricksign"
                required
              />
              <p className="hint">Recibe un POST JSON. Eventos: {WEBHOOK_EVENTS.join(", ")}.</p>
            </div>
            <label className="checkbox-row">
              <input type="checkbox" name="rotate" />
              <span className="small">Generar un secreto nuevo (invalida el anterior)</span>
            </label>
            <SubmitButton className="btn btn-accent btn-sm" pendingLabel="Guardando…">
              {hook ? "Guardar webhook" : "Activar webhook"}
            </SubmitButton>
          </form>

          <p className="tiny muted" style={{ marginTop: 10 }}>
            Cada evento lleva <code>event_id</code> en el cuerpo y la misma cabecera{" "}
            <code>X-BrickSign-Event-Id</code>. Si un envío falla se reintenta, así que el mismo id puede llegar
            más de una vez: guárdalo y descarta las entregas repetidas.
          </p>

          {hook ? (
            <>
              <hr className="divider" />
              <p className="tiny muted">
                Secreto de firma, para validar <code>X-BrickSign-Signature: sha256=…</code> sobre{" "}
                <code>timestamp.body</code>:
              </p>
              <code
                className="integration-key"
                style={{ display: "block", marginTop: 6, wordBreak: "break-all", fontSize: ".72rem" }}
              >
                {hook.secret}
              </code>
              <p className="tiny muted" style={{ marginTop: 8 }}>
                Último envío:{" "}
                {hook.last_at
                  ? `${formatDateTime(hook.last_at)} · ${hook.last_status ?? "sin respuesta"}`
                  : "todavía ninguno"}
              </p>
              <p className="tiny muted" style={{ marginTop: 4 }}>
                {pendingLabel}
              </p>
              <div className="row" style={{ gap: 8, marginTop: 10 }}>
                <form action={testWebhookAction}>
                  <button type="submit" className="btn btn-ghost btn-sm">Enviar prueba</button>
                </form>
                <form action={deleteWebhookAction}>
                  <button type="submit" className="btn btn-quiet btn-sm">Eliminar</button>
                </form>
              </div>
            </>
          ) : null}

          {deliveries.length ? (
            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Evento</th>
                    <th>Estado</th>
                    <th>Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveries.map((row) => (
                    <tr key={row.id}>
                      <td className="mono tiny">{row.event}</td>
                      <td className="tiny">
                        {row.ok ? <Badge tone="ok">2xx</Badge> : <Badge tone="danger">{row.status ?? "error"}</Badge>}
                      </td>
                      <td className="tiny muted">{formatDateTime(row.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </Card>

        <Card title="Widget embebible" description="La firma dentro de la ficha del portal, sin salir de tu web.">
          <pre
            className="mono"
            style={{ margin: 0, fontSize: ".72rem", lineHeight: 1.55, background: "#fbf8f1", border: "1px solid var(--line)", borderRadius: 10, padding: 14, overflowX: "auto" }}
          >
{`<iframe
  src="${origin}/firmar/${tenant.id}/{token}?embed=1"
  width="100%"
  height="720"
  style="border:1px solid #e6e0d4;border-radius:12px"
  title="Firmar documento"
></iframe>`}
          </pre>
          <p className="tiny muted" style={{ marginTop: 10 }}>
            Sustituye <code>{`{token}`}</code> por el enlace de cada firmante: la API lo devuelve en{" "}
            <code>signing_links</code> al consultar el contrato. Con <code>?embed=1</code> la página se muestra
            sin cabecera ni logo.
          </p>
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
        <p className="label" style={{ marginBottom: 8 }}>Límite de peticiones</p>
        <p className="small muted" style={{ marginBottom: 10 }}>
          Cada clave de cuenta admite {TENANT_RATE_LIMIT_PER_MINUTE} peticiones por minuto. La clave de
          integración que BrickSign entrega para varias cuentas admite {PLATFORM_RATE_LIMIT_PER_MINUTE}. Al
          pasarse, la respuesta es 429 y la operación no se hace.
        </p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Cabecera</th>
                <th>Qué indica</th>
              </tr>
            </thead>
            <tbody>
              <tr><td className="mono small">Retry-After</td><td className="small">Solo en el 429: segundos que hay que esperar antes de reintentar.</td></tr>
              <tr><td className="mono small">X-RateLimit-Limit</td><td className="small">Peticiones permitidas por minuto en esa clave.</td></tr>
              <tr><td className="mono small">X-RateLimit-Remaining</td><td className="small">Peticiones que quedan en el minuto en curso; 0 al bloquear.</td></tr>
              <tr><td className="mono small">X-RateLimit-Reset</td><td className="small">Fin del minuto en curso, en ISO 8601. Después vuelve a haber cupo.</td></tr>
            </tbody>
          </table>
        </div>
        <pre className="mono" style={{ margin: 0, marginTop: 10, fontSize: ".76rem", lineHeight: 1.6, background: "#fbf8f1", border: "1px solid var(--line)", borderRadius: 10, padding: 14, overflowX: "auto" }}>
{`HTTP/1.1 429 Too Many Requests
Retry-After: 12
X-RateLimit-Limit: ${TENANT_RATE_LIMIT_PER_MINUTE}
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 2026-12-10T12:01:00.000Z

{
  "error": "Demasiadas peticiones: el límite es ${TENANT_RATE_LIMIT_PER_MINUTE} por minuto.",
  "reintentar_en": 12
}`}
        </pre>
        <p className="tiny muted" style={{ marginTop: 8 }}>
          Las cabeceras llegan en cada respuesta correcta: así ves el cupo antes de llegar al 429. Al bloquear, espera lo que marque <code>Retry-After</code> y repite la llamada.
        </p>

        <hr className="divider" />
        <p className="label" style={{ marginBottom: 8 }}>Errores de plan y cuota</p>
        <p className="small muted" style={{ marginBottom: 10 }}>
          Al crear un contrato, si el modelo no está en el plan o se agotó la cuota mensual, la respuesta no es 422:
        </p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Respuesta</th><th>Qué significa</th></tr>
            </thead>
            <tbody>
              <tr><td className="mono small">402</td><td className="small">El plan actual no incluye ese modelo de contrato. Mejora el plan para usarlo.</td></tr>
              <tr><td className="mono small">429</td><td className="small">Cuota mensual agotada. Espera lo que marque <code>Retry-After</code> (hasta el próximo mes) y repite.</td></tr>
            </tbody>
          </table>
        </div>

        <hr className="divider" />
        <p className="label" style={{ marginBottom: 8 }}>Reintentos sin duplicar</p>
        <p className="small muted" style={{ marginBottom: 10 }}>
          En <code>POST /api/v1/contracts</code> puedes mandar la cabecera{" "}
          <code>Idempotency-Key</code> con un valor único por contrato. Si repites la llamada con la misma
          clave y el mismo cuerpo, recibes la misma respuesta y no se crea otro contrato. La clave sirve
          durante {IDEMPOTENCY_TTL_MS / 3_600_000} horas.
        </p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Respuesta</th>
                <th>Qué significa</th>
              </tr>
            </thead>
            <tbody>
              <tr><td className="mono small">201</td><td className="small">Contrato creado. En un reintento, el mismo contrato de la primera vez.</td></tr>
              <tr><td className="mono small">409</td><td className="small">Otra petición con esa clave sigue en curso. Espera un momento y repite.</td></tr>
              <tr><td className="mono small">422</td><td className="small">Esa clave ya se usó con otro contenido: usa una clave nueva. El alta también responde 422 si el contrato no pasa la validación.</td></tr>
            </tbody>
          </table>
        </div>
        <p className="tiny muted" style={{ marginTop: 8 }}>
          Se manda como una cabecera más: <code>Idempotency-Key: 6f1c2a9e-…</code>
        </p>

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
