import Link from "next/link";

import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Notice, PageHeader, formatDateTime } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { getAppOrigin } from "@/lib/env";
import { encryptionKeySource, listIntegrations } from "@/lib/integrations";
import { mailjetConfig } from "@/lib/mailjet";
import { stripeConfig, stripeTaxDiagnosis } from "@/lib/stripe";
import { pendingWebhooksToRetry, webhookRetryToken } from "@/lib/webhooks";

import { saveIntegrationAction, saveStripeModeAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Integraciones" };

/** Única integración que aún se edita aquí; Mailjet y Stripe viven en Secrets. */
const CLOUDFLARE_FIELDS = [
  { name: "account_id", label: "Account ID", secret: true },
  { name: "api_token", label: "API token (D1:Edit)", secret: true },
];

const TAX_STATUS_LABELS: Record<string, string> = {
  active: "activo",
  pending: "pendiente",
  inactive: "inactivo",
};

export default async function IntegracionesPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  await requireSuperadmin();
  const params = await searchParams;
  const integrations = await listIntegrations();
  const cloudflare = integrations.find((integration) => integration.id === "cloudflare");
  const mailjet = await mailjetConfig();
  const stripe = await stripeConfig();
  const origin = await getAppOrigin();
  const keySource = await encryptionKeySource();
  // Nunca lanza y espera como mucho tres segundos: la página carga igual.
  const tax = await stripeTaxDiagnosis(stripe);
  const taxReady = tax.taxStatus === "active" && tax.spainRegistered;
  const retryToken = await webhookRetryToken();
  const pending = await pendingWebhooksToRetry();
  const modeLabel = stripe.mode === "test" ? "Test" : "Producción";
  const taxStatusLabel = TAX_STATUS_LABELS[tax.taxStatus ?? ""] ?? "desconocido";

  return (
    <>
      <PageHeader
        eyebrow="Operación"
        title="Integraciones"
        description="Las claves de Mailjet y Stripe viven en Sites → Secrets y no se editan aquí. Desde esta página se elige el modo de Stripe y se configura la base de datos por cliente."
      />

      {params.ok ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">
            {params.ok === "stripe" ? "Modo de Stripe actualizado." : "Integración guardada."}
          </Notice>
        </div>
      ) : null}

      {params.error === "modo" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">Elige el modo Test o Producción.</Notice>
        </div>
      ) : null}

      {keySource === "database" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="warn" title="Recomendación de seguridad">
            Las credenciales se cifran con una clave guardada en la base de datos. Para un cifrado más fuerte,
            añade <code>INTEGRATIONS_ENCRYPTION_KEY</code> (32+ caracteres aleatorios) en Sites → Secrets: la
            clave dejará de residir junto a los datos cifrados.
          </Notice>
        </div>
      ) : null}

      <div className="grid-2" style={{ alignItems: "start" }}>
        <Card
          title="Stripe · cobros"
          description="Suscripciones de los planes de pago. Las claves se leen de Sites → Secrets; aquí solo se elige en qué entorno se cobra."
          action={
            <Badge tone={stripe.configured ? "ok" : "warn"}>
              {stripe.configured ? "Configurada" : "Pendiente"}
            </Badge>
          }
        >
          <div className="stack-sm">
            <div className="row-between">
              <span className="small muted">Clave secreta</span>
              <span className="small strong" style={{ textAlign: "right" }}>
                {stripe.secretConfigured ? "Presente" : "Falta"}
                <br />
                <code className="integration-key">{stripe.secretNames.secret}</code>
              </span>
            </div>
            <div className="row-between">
              <span className="small muted">Webhook signing secret</span>
              <span className="small strong" style={{ textAlign: "right" }}>
                {stripe.webhookConfigured ? "Presente" : "Falta"}
                <br />
                <code className="integration-key">{stripe.secretNames.webhook}</code>
              </span>
            </div>
          </div>

          <form action={saveStripeModeAction} className="stack-sm" style={{ marginTop: 16 }}>
            <div>
              <p className="label">Modo de los cobros</p>
              <label className="checkbox-row">
                <input type="radio" name="mode" value="test" defaultChecked={stripe.mode === "test"} />
                <span className="small">Test: pagos simulados con el par STRIPE_TEST_…</span>
              </label>
              <label className="checkbox-row" style={{ marginTop: 8 }}>
                <input type="radio" name="mode" value="live" defaultChecked={stripe.mode === "live"} />
                <span className="small">Producción: cobros reales con el par STRIPE_…</span>
              </label>
            </div>
            <div className="row-between">
              <p className="tiny muted" style={{ wordBreak: "break-all" }}>
                Webhook: <code className="integration-key">{origin}/api/webhooks/stripe</code>
              </p>
              <SubmitButton className="btn btn-accent btn-sm" pendingLabel="Guardando…">
                Aplicar modo
              </SubmitButton>
            </div>
            <p className="tiny muted">
              Cada modo usa dos secretos: Test, STRIPE_TEST_SECRET_KEY y STRIPE_TEST_WEBHOOK_SECRET;
              Producción, STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET. La clave publicable no la necesita el
              servidor: el cobro se hace en Checkout. Revisa los Price ID en{" "}
              <Link href="/sadmin/planes" className="link">
                Planes y costes
              </Link>
              .
            </p>
          </form>

          <hr className="divider" />
          <div className="row-between">
            <span className="small muted">Stripe Tax · IVA en modo {modeLabel}</span>
            <Badge tone={tax.error ? "warn" : taxReady ? "ok" : "danger"}>
              {tax.error ? "Sin datos" : taxReady ? "Listo" : "Revisar"}
            </Badge>
          </div>

          {tax.error ? (
            <div style={{ marginTop: 8 }}>
              <Notice tone="warn" title="No se pudo consultar Stripe Tax">
                {tax.error}
              </Notice>
            </div>
          ) : (
            <>
              <div className="stack-sm" style={{ marginTop: 8 }}>
                <div className="row-between">
                  <span className="small muted">Impuestos automáticos</span>
                  <span className="small strong">{taxStatusLabel}</span>
                </div>
                <div className="row-between">
                  <span className="small muted">Registro fiscal en España</span>
                  <span className="small strong">{tax.spainRegistered ? "Presente" : "Ausente"}</span>
                </div>
              </div>
              {taxReady ? (
                <div style={{ marginTop: 8 }}>
                  <Notice tone="ok">
                    Stripe Tax está activo y hay registro en España: a un cliente con dirección española el
                    checkout le sumará el 21 % de IVA sobre el importe neto.
                  </Notice>
                </div>
              ) : tax.taxStatus !== "active" ? (
                <div style={{ marginTop: 8 }}>
                  <Notice tone="danger" title="Stripe Tax no está activo">
                    En modo {modeLabel} Stripe Tax está {taxStatusLabel}: no calcula el IVA aunque el importe sea
                    neto. Actívalo en Stripe → Tax → Settings, en el mismo modo.
                  </Notice>
                </div>
              ) : (
                <div style={{ marginTop: 8 }}>
                  <Notice tone="danger" title="Sin registro fiscal en España">
                    En modo {modeLabel} no hay registro en España, así que un cliente con dirección española
                    pagará <strong>0,00 € de IVA</strong>. Añádelo en Stripe → Tax → Registrations, en el mismo
                    modo, y vuelve a comprobar el checkout.
                  </Notice>
                </div>
              )}
            </>
          )}
        </Card>

        <Card
          title="Mailjet · correo"
          description="Envía los códigos de cuenta y los contratos a las partes, con un remitente validado en Mailjet. Se lee de Sites → Secrets: MAILJET_API_KEY, MAILJET_SECRET_KEY, EMAIL_SENDER y EMAIL_SENDER_NAME."
          action={
            <Badge tone={mailjet.configured ? "ok" : "warn"}>
              {mailjet.configured ? "Configurada" : "Pendiente"}
            </Badge>
          }
        >
          <div className="row-between">
            <span className="small muted">Remitente</span>
            <span className="small strong">{mailjet.fromEmail || "Sin configurar"}</span>
          </div>
          <p className="tiny muted" style={{ marginTop: 12, wordBreak: "break-all" }}>
            Webhook: <code className="integration-key">{origin}/api/webhooks/mailjet</code>
          </p>
          <p className="tiny muted" style={{ marginTop: 8 }}>
            <Link href="/sadmin/envios" className="link">
              Ver los últimos envíos y el motivo de cada rechazo
            </Link>
          </p>
        </Card>

        <Card
          title="Webhooks · reintentos"
          description="Una llamada periódica reintenta los webhooks que no llegan y los leads que el CRM rechazó, aunque el cliente no genere eventos nuevos."
          action={
            <Badge tone={retryToken ? "ok" : "warn"}>
              {retryToken ? "Token puesto" : "Sin token"}
            </Badge>
          }
        >
          <div className="row-between">
            <span className="small muted">Secreto</span>
            <code className="integration-key">WEBHOOK_RETRY_TOKEN</code>
          </div>
          <p className="tiny muted" style={{ marginTop: 12, wordBreak: "break-all" }}>
            Llamada: <code className="integration-key">POST {origin}/api/internal/webhook-retry</code>
          </p>
          <p className="tiny muted" style={{ marginTop: 8 }}>
            Cada pocos minutos, con la cabecera <code>Authorization: Bearer &lt;token&gt;</code>.
          </p>
          <div className="row-between" style={{ marginTop: 12 }}>
            <span className="small muted">Webhooks pendientes</span>
            <span className="small strong">{pending.count}</span>
          </div>
          <p className="tiny muted" style={{ marginTop: 4 }}>
            {pending.count ? `Próximo reintento: ${formatDateTime(pending.nextAt)}` : "Nada en cola."}
          </p>
          <div style={{ marginTop: 10 }}>
            {retryToken ? (
              <Notice tone="ok">Solo falta programar la llamada.</Notice>
            ) : (
              <Notice tone="warn" title="Falta el token">
                Añádelo en Sites → Secrets. Sin el token, la ruta responde 503.
              </Notice>
            )}
          </div>
        </Card>

        {cloudflare ? (
          <Card
            title={cloudflare.label}
            description="Opcional: permite crear una base de datos independiente para cada cliente desde el panel. Requiere un token de API con permiso de escritura de bases de datos."
            action={
              <Badge tone={cloudflare.configured ? "ok" : "warn"}>
                {cloudflare.configured ? "Configurada" : "Pendiente"}
              </Badge>
            }
          >
            <form action={saveIntegrationAction} className="stack-sm">
              <input type="hidden" name="id" value={cloudflare.id} />
              <input
                type="hidden"
                name="fields"
                value={CLOUDFLARE_FIELDS.map((field) => field.name).join(",")}
              />
              {CLOUDFLARE_FIELDS.map((field) => (
                <div className="field" key={field.name}>
                  <label className="label" htmlFor={`cloudflare-${field.name}`}>
                    {field.label}
                  </label>
                  <input
                    id={`cloudflare-${field.name}`}
                    name={field.name}
                    className="input"
                    type={field.secret ? "password" : "text"}
                    placeholder={
                      cloudflare.masked[field.name]
                        ? `Guardado: ${cloudflare.masked[field.name]}`
                        : undefined
                    }
                    autoComplete="off"
                  />
                </div>
              ))}
              <label className="checkbox-row">
                <input type="checkbox" name="enabled" defaultChecked={Boolean(cloudflare.enabled)} />
                <span className="small">Integración activa</span>
              </label>
              <div className="row-between">
                <p className="tiny muted">
                  {cloudflare.updated_at
                    ? `Actualizada ${formatDateTime(cloudflare.updated_at)}${cloudflare.updated_by ? ` por ${cloudflare.updated_by}` : ""}`
                    : "Sin configurar"}
                </p>
                <SubmitButton className="btn btn-accent btn-sm" pendingLabel="Guardando…">
                  Guardar
                </SubmitButton>
              </div>
            </form>
          </Card>
        ) : null}
      </div>
    </>
  );
}
