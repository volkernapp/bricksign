/**
 * Control-plane schema (one D1 database) plus per-client contract tables.
 * Contract data never lives in the control plane: each client gets its own
 * physical tables, or a fully separate D1 database (see lib/tenant-db.ts).
 */
export const CONTROL_SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tagline TEXT,
  price_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'EUR',
  /* El periodo (mensual o anual) lo elige quien contrata y vive en
     tenants.billing_interval; aquí no hay un intervalo fijo por plan. */
  max_contracts_month INTEGER NOT NULL DEFAULT 3,
  max_users INTEGER NOT NULL DEFAULT 1,
  qualified_signature INTEGER NOT NULL DEFAULT 0,
  branding INTEGER NOT NULL DEFAULT 0,
  api_access INTEGER NOT NULL DEFAULT 0,
  allowed_types TEXT NOT NULL DEFAULT '[]',
  features TEXT NOT NULL DEFAULT '[]',
  stripe_price_id TEXT,
  stripe_test_price_id TEXT,
  stripe_yearly_price_id TEXT,
  stripe_test_yearly_price_id TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  cost_note TEXT
);

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  legal_name TEXT,
  cif TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  plan_id TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'active',
  owner_sub TEXT NOT NULL,
  brand_color TEXT NOT NULL DEFAULT '#0d3b4f',
  brand_accent TEXT NOT NULL DEFAULT '#c85a2b',
  logo_text TEXT,
  d1_mode TEXT NOT NULL DEFAULT 'shared',
  d1_id TEXT,
  d1_name TEXT,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  stripe_test_customer_id TEXT,
  stripe_test_subscription_id TEXT,
  subscription_status TEXT,
  current_period_end TEXT,
  billing_interval TEXT,
  /* Activación manual desde superadmin: cortesías y cuentas piloto sin Stripe. */
  plan_granted_at TEXT,
  plan_granted_by TEXT,
  plan_granted_note TEXT,
  contracts_month INTEGER NOT NULL DEFAULT 0,
  usage_period TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  /* Id estable de la cuenta en el sistema que integra; NULL en los espacios
     creados desde BrickSign. El índice único se crea tras la migración. */
  external_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_tenants_owner ON tenants(owner_sub);

CREATE TABLE IF NOT EXISTS offices (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  address TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_offices_tenant ON offices(tenant_id);

CREATE TABLE IF NOT EXISTS memberships (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'agent',
  name TEXT,
  email TEXT,
  office_id TEXT,
  scope TEXT NOT NULL DEFAULT 'all',
  created_at TEXT NOT NULL,
  UNIQUE(tenant_id, user_sub)
);
CREATE INDEX IF NOT EXISTS idx_memberships_sub ON memberships(user_sub);
CREATE INDEX IF NOT EXISTS idx_memberships_tenant ON memberships(tenant_id);

CREATE TABLE IF NOT EXISTS admins (
  user_sub TEXT PRIMARY KEY,
  email TEXT,
  granted_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invites (
  token TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  email TEXT,
  role TEXT NOT NULL DEFAULT 'agent',
  office_id TEXT,
  scope TEXT NOT NULL DEFAULT 'all',
  created_by TEXT,
  created_at TEXT NOT NULL,
  accepted_at TEXT,
  accepted_by TEXT
);

CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  prefix TEXT NOT NULL,
  hash TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'contracts:write',
  created_by TEXT,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_api_keys_tenant ON api_keys(tenant_id);

/* Credencial de plataforma (un integrador, muchas cuentas). Se guarda hasheada
   y admite dos activas a la vez para rotar sin cortar el servicio. */
CREATE TABLE IF NOT EXISTS platform_keys (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  prefix TEXT NOT NULL,
  hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_platform_keys_prefix ON platform_keys(prefix);

/* Una fila por llamada autenticada con la clave de plataforma: qué cuenta tocó
   y cuándo. La columna contract_id queda para las llamadas que emiten contratos. */
CREATE TABLE IF NOT EXISTS platform_key_usage (
  id TEXT PRIMARY KEY,
  key_id TEXT NOT NULL,
  tenant_id TEXT,
  route TEXT NOT NULL,
  contract_id TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_platform_key_usage_key ON platform_key_usage(key_id, created_at DESC);

/* Contador de peticiones por clave y por minuto: una fila por clave, con la
   ventana en curso. Hay dos clases de clave, la de plataforma y la de cuenta,
   y cada una lleva su propio contador y su límite. */
CREATE TABLE IF NOT EXISTS api_rate_limits (
  kind TEXT NOT NULL,
  key_id TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (kind, key_id)
);

/* Respuesta guardada de una petición con Idempotency-Key: el reintento con la
   misma clave y el mismo cuerpo devuelve esa respuesta, sin repetir la
   operación. Un status 0 marca una petición que todavía está en curso. */
CREATE TABLE IF NOT EXISTS idempotency_keys (
  scope TEXT NOT NULL,
  idem_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (scope, idem_key)
);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_created ON idempotency_keys(created_at);

CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  cipher TEXT,
  enabled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT,
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS email_log (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  contract_id TEXT,
  to_email TEXT NOT NULL,
  subject TEXT,
  status TEXT NOT NULL,
  provider_id TEXT,
  error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_email_log_tenant ON email_log(tenant_id);

CREATE TABLE IF NOT EXISTS signature_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  contract_id TEXT NOT NULL,
  actor_sub TEXT,
  actor_email TEXT,
  provider TEXT NOT NULL,
  mode TEXT NOT NULL,
  status TEXT NOT NULL,
  doc_hash TEXT,
  evidence TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sig_tenant ON signature_events(tenant_id);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  actor_sub TEXT,
  actor_email TEXT,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  meta TEXT,
  prev_hash TEXT,
  hash TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_tenant ON audit_log(tenant_id);

CREATE TABLE IF NOT EXISTS seals (
  code TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  contract_id TEXT NOT NULL,
  doc_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_seals_contract ON seals(tenant_id, contract_id);

CREATE TABLE IF NOT EXISTS legislation_cache (
  cache_key TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT,
  payload TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS norms (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  titulo TEXT NOT NULL,
  rango TEXT,
  departamento TEXT,
  ambito TEXT,
  url_html TEXT,
  url_eli TEXT,
  estado TEXT,
  vigente INTEGER NOT NULL DEFAULT 1,
  fecha_publicacion TEXT,
  fecha_vigencia TEXT,
  fecha_actualizacion TEXT,
  estatus_derogacion TEXT,
  estatus_anulacion TEXT,
  articulos TEXT NOT NULL DEFAULT '[]',
  plantillas TEXT NOT NULL DEFAULT '[]',
  activa INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  ultima_comprobacion TEXT,
  ultimo_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS norm_runs (
  id TEXT PRIMARY KEY,
  trigger TEXT NOT NULL,
  actor TEXT,
  status TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  checked INTEGER NOT NULL DEFAULT 0,
  changed INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS idx_norm_runs_started ON norm_runs(started_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_norm_runs_one_running ON norm_runs(status) WHERE status = 'running';

CREATE TABLE IF NOT EXISTS webhooks (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  url TEXT NOT NULL,
  secret TEXT NOT NULL,
  events TEXT NOT NULL DEFAULT '[]',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_at TEXT,
  last_status INTEGER,
  last_error TEXT
);
CREATE INDEX IF NOT EXISTS idx_webhooks_tenant ON webhooks(tenant_id);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY,
  webhook_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  event TEXT NOT NULL,
  status INTEGER,
  ok INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_tenant ON webhook_deliveries(tenant_id, created_at DESC);

/* Entregas pendientes de webhook: el cuerpo se guarda tal cual, con su event_id,
   y se reintenta en la siguiente petición del mismo espacio. */
CREATE TABLE IF NOT EXISTS webhook_outbox (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  event TEXT NOT NULL,
  event_id TEXT NOT NULL,
  body TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT NOT NULL,
  last_status INTEGER,
  last_error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_webhook_outbox_due ON webhook_outbox(tenant_id, next_attempt_at);

/* Leads del formulario Business que el CRM no aceptó: se guardan antes de
   responder y se reintentan con espera creciente. */
CREATE TABLE IF NOT EXISTS lead_outbox (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT NOT NULL,
  last_error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lead_outbox_due ON lead_outbox(next_attempt_at);

CREATE TABLE IF NOT EXISTS retention_policies (
  tenant_id TEXT NOT NULL,
  type TEXT NOT NULL,
  years INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (tenant_id, type)
);

CREATE TABLE IF NOT EXISTS retention_log (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  contract_id TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT,
  years INTEGER NOT NULL,
  reason TEXT NOT NULL,
  deleted_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_retention_log_tenant ON retention_log(tenant_id, deleted_at DESC);

CREATE TABLE IF NOT EXISTS norm_changes (
  id TEXT PRIMARY KEY,
  norm_id TEXT NOT NULL,
  run_id TEXT,
  kind TEXT NOT NULL,
  summary TEXT,
  before_value TEXT,
  after_value TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_norm_changes_created ON norm_changes(created_at DESC);

CREATE TABLE IF NOT EXISTS terms_acceptances (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  user_sub TEXT NOT NULL,
  email TEXT,
  terms_version TEXT NOT NULL,
  accepted_at TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_terms_acceptances_tenant ON terms_acceptances(tenant_id, accepted_at DESC);

/* Identidad propia. El id es el mismo sub que usan memberships y admins: los
   espacios creados con Freebuff conservan su dueño al enlazar la cuenta. */
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  password_hash TEXT,
  email_verified_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);

CREATE TABLE IF NOT EXISTS auth_codes (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  purpose TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_codes_email ON auth_codes(email, purpose, created_at DESC);
`;

export const PLAN_SEEDS: Array<Record<string, unknown>> = [
  {
    id: "free",
    name: "Gratis",
    tagline: "Para probar BrickSign y empezar a trabajar con contratos.",
    price_cents: 0,
    max_contracts_month: 2,
    max_users: 1,
    qualified_signature: 0,
    branding: 0,
    api_access: 0,
    allowed_types: JSON.stringify(["arrendamiento_vivienda", "arrendamiento_temporal"]),
    features: JSON.stringify([
      "1 usuario",
      "2 contratos al mes",
      "2 modelos básicos: vivienda y uso temporal",
      "Generación del contrato en PDF",
      "Marca BrickSign",
      "Acceso a la legislación del BOE",
      "Sin personalización de marca",
    ]),
    position: 1,
    cost_note: "0 € · sin tarjeta",
  },
  {
    id: "premium",
    name: "Premium",
    tagline: "Para profesionales inmobiliarios que firman cada semana.",
    price_cents: 1900,
    max_contracts_month: 20,
    max_users: 1,
    qualified_signature: 1,
    branding: 0,
    api_access: 0,
    allowed_types: JSON.stringify([
      "arrendamiento_vivienda",
      "arrendamiento_temporal",
      "arrendamiento_habitacion",
      "arras",
      "encargo_venta",
    ]),
    features: JSON.stringify([
      "1 usuario",
      "20 contratos al mes",
      "Todos los modelos",
      "Firma electrónica",
      "Historial documental",
      "Actualizaciones legislativas",
      "Marca BrickSign",
    ]),
    position: 2,
    cost_note: "19 € / mes + IVA · firma electrónica incluida",
  },
  {
    id: "agencia",
    name: "Agencia",
    tagline: "Para inmobiliarias con varios profesionales.",
    price_cents: 4900,
    max_contracts_month: 100,
    max_users: 5,
    qualified_signature: 1,
    branding: 1,
    api_access: 0,
    allowed_types: JSON.stringify([
      "arrendamiento_vivienda",
      "arrendamiento_temporal",
      "arrendamiento_habitacion",
      "arras",
      "encargo_venta",
    ]),
    features: JSON.stringify([
      "Hasta 5 usuarios",
      "100 contratos al mes",
      "Todos los modelos",
      "Firma electrónica",
      "Gestión centralizada",
      "Historial y trazabilidad",
      "Soporte prioritario",
      "Logo y colores corporativos en documentos y emails",
    ]),
    position: 3,
    cost_note: "49 € / mes + IVA · personalización incluida",
  },
];
