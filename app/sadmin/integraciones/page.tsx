import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Notice, PageHeader, formatDateTime } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { getAppOrigin } from "@/lib/env";
import { encryptionKeySource, listIntegrations } from "@/lib/integrations";
import { mailjetConfig } from "@/lib/mailjet";

import { saveIntegrationAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Integraciones" };

interface FieldDef {
  name: string;
  label: string;
  placeholder?: string;
  secret?: boolean;
  help?: string;
}

const SPECS: Record<string, { description: string; fields: FieldDef[]; webhook?: string }> = {
  mailjet: {
    description:
      "Envío de contratos por email a las partes. Usa la API v3.1 con autenticación Basic (API key + secret key). El remitente debe estar validado en Mailjet. Los secretos del Worker (MAILJET_API_KEY, MAILJET_SECRET_KEY, EMAIL_SENDER, EMAIL_SENDER_NAME) mandan sobre lo que guardes aquí.",
    fields: [
      { name: "api_key", label: "API key", secret: true, placeholder: "Mailjet API Key" },
      { name: "secret_key", label: "Secret key", secret: true, placeholder: "Mailjet Secret Key" },
      { name: "from_email", label: "Email remitente", placeholder: "contratos@tuagencia.es", help: "Debe estar verificado en Mailjet (Sender)." },
      { name: "from_name", label: "Nombre remitente", placeholder: "BrickSign" },
      { name: "webhook_token", label: "Token del webhook (opcional)", secret: true, help: "Si lo defines, Mailjet debe llamar al webhook con ?token=…" },
    ],
    webhook: "/api/webhooks/mailjet",
  },
  stripe: {
    description:
      "Cobro de suscripciones y verificación del plan Gratis con una autorización de 0 €. Necesita la clave secreta (sk_live_… o sk_test_…) y el secreto del webhook.",
    fields: [
      { name: "secret_key", label: "Clave secreta", secret: true, placeholder: "sk_live_…" },
      { name: "publishable_key", label: "Clave publicable", placeholder: "pk_live_…" },
      { name: "webhook_secret", label: "Webhook signing secret", secret: true, placeholder: "whsec_…" },
    ],
    webhook: "/api/webhooks/stripe",
  },
  cloudflare: {
    description:
      "Opcional: permite crear una base de datos independiente para cada cliente desde el panel. Requiere un token de API con permiso de escritura de bases de datos.",
    fields: [
      { name: "account_id", label: "Account ID", secret: true },
      { name: "api_token", label: "API token (D1:Edit)", secret: true },
    ],
  },
};

export default async function IntegracionesPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  await requireSuperadmin();
  const params = await searchParams;
  const integrations = await listIntegrations();
  const mailjet = await mailjetConfig();
  const origin = await getAppOrigin();
  const keySource = await encryptionKeySource();

  return (
    <>
      <PageHeader
        eyebrow="Operación"
        title="Integraciones"
        description="Todas las claves se gestionan aquí y se guardan cifradas con AES-GCM. Nunca se muestran de nuevo completas."
      />

      {params.ok ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">Integración guardada.</Notice>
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
        {integrations.map((integration) => {
          const spec = SPECS[integration.id];
          if (!spec) return null;
          const configured = integration.id === "mailjet" ? mailjet.configured : integration.configured;
          return (
            <Card
              key={integration.id}
              title={integration.label}
              description={spec.description}
              action={<Badge tone={configured ? "ok" : "warn"}>{configured ? "Configurada" : "Pendiente"}</Badge>}
            >
              <form action={saveIntegrationAction} className="stack-sm">
                <input type="hidden" name="id" value={integration.id} />
                <input type="hidden" name="fields" value={spec.fields.map((field) => field.name).join(",")} />
                {spec.fields.map((field) => (
                  <div className="field" key={field.name}>
                    <label className="label" htmlFor={`${integration.id}-${field.name}`}>{field.label}</label>
                    <input
                      id={`${integration.id}-${field.name}`}
                      name={field.name}
                      className="input"
                      type={field.secret ? "password" : "text"}
                      placeholder={integration.masked[field.name] ? `Guardado: ${integration.masked[field.name]}` : field.placeholder}
                      autoComplete="off"
                    />
                    {field.help ? <p className="hint">{field.help}</p> : null}
                  </div>
                ))}
                <label className="checkbox-row">
                  <input type="checkbox" name="enabled" defaultChecked={Boolean(integration.enabled)} />
                  <span className="small">Integración activa</span>
                </label>
                {spec.webhook ? (
                  <div>
                    <p className="label">URL del webhook</p>
                    <code className="integration-key" style={{ display: "inline-block", wordBreak: "break-all" }}>
                      {origin}
                      {spec.webhook}
                    </code>
                  </div>
                ) : null}
                <div className="row-between">
                  <p className="tiny muted">
                    {integration.updated_at
                      ? `Actualizada ${formatDateTime(integration.updated_at)}${integration.updated_by ? ` por ${integration.updated_by}` : ""}`
                      : "Sin configurar"}
                  </p>
                  <SubmitButton className="btn btn-accent btn-sm" pendingLabel="Guardando…">Guardar</SubmitButton>
                </div>
              </form>
            </Card>
          );
        })}
      </div>
    </>
  );
}
