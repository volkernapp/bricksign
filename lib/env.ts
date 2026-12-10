export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta?: Record<string, unknown>;
}

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

export interface D1Database {
  prepare(sql: string): D1Statement;
  batch<T = Record<string, unknown>>(statements: D1Statement[]): Promise<D1Result<T>[]>;
  exec(sql: string): Promise<{ count: number }>;
}

export interface R2ObjectBody {
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2Bucket {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
  get(key: string): Promise<R2ObjectBody | null>;
  delete(key: string): Promise<void>;
}

export type AppEnv = {
  DB: D1Database;
  /** Object storage for uploaded PDF contracts. */
  FILES?: R2Bucket;
  FREEBUFF_CLIENT_ID?: string;
  FREEBUFF_ISSUER?: string;
  APP_ORIGIN?: string;
  /** Optional strong secret for integration credential encryption. */
  INTEGRATIONS_ENCRYPTION_KEY?: string;
  /** Claves de Mailjet como secretos del Worker; mandan sobre las guardadas en la base de datos. */
  MAILJET_API_KEY?: string;
  MAILJET_SECRET_KEY?: string;
  /** Remitente de los correos transaccionales (email y nombre visible). */
  EMAIL_SENDER?: string;
  EMAIL_SENDER_NAME?: string;
  /** Clave del CRM (Volkern) para los leads del formulario Business. */
  VOLKERN_API_KEY?: string;
  /** Claves de Stripe en producción (modo Live) como secretos del Worker. */
  STRIPE_SECRET_KEY?: string;
  STRIPE_PUBLISHABLE_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** Claves del modo Test: el switch de superadmin elige cuál de los dos pares se usa. */
  STRIPE_TEST_SECRET_KEY?: string;
  STRIPE_TEST_PUBLISHABLE_KEY?: string;
  STRIPE_TEST_WEBHOOK_SECRET?: string;
  /**
   * ECDSA P-256 private key used to sign contracts, as base64 of the PKCS#8 DER
   * (a PEM body is also accepted). Must come from Sites → Secrets.
   */
  SIGNING_PRIVATE_KEY?: string;
  /** Comma separated emails allowed into /sadmin. */
  SUPERADMIN_EMAILS?: string;
  /** TSA cualificada RFC 3161 (p. ej. https://api.mensatek.com/tsaFNMT). */
  TSA_URL?: string;
  TSA_USERNAME?: string;
  TSA_PASSWORD?: string;
  /** Alternativa a usuario/contraseña: token Bearer de la TSA. */
  TSA_TOKEN?: string;
  /** Bearer token the external scheduler sends to /api/internal/norm-watch. */
  NORM_WATCH_TOKEN?: string;
  /** Bearer token the external scheduler sends to /api/internal/webhook-retry. */
  WEBHOOK_RETRY_TOKEN?: string;
};

const FALLBACK_KEYS = [
  "FREEBUFF_CLIENT_ID",
  "FREEBUFF_ISSUER",
  "APP_ORIGIN",
  "INTEGRATIONS_ENCRYPTION_KEY",
  "MAILJET_API_KEY",
  "MAILJET_SECRET_KEY",
  "EMAIL_SENDER",
  "EMAIL_SENDER_NAME",
  "VOLKERN_API_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_PUBLISHABLE_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_TEST_SECRET_KEY",
  "STRIPE_TEST_PUBLISHABLE_KEY",
  "STRIPE_TEST_WEBHOOK_SECRET",
  "SIGNING_PRIVATE_KEY",
  "SUPERADMIN_EMAILS",
  "NORM_WATCH_TOKEN",
  "WEBHOOK_RETRY_TOKEN",
  "TSA_URL",
  "TSA_USERNAME",
  "TSA_PASSWORD",
  "TSA_TOKEN",
] as const;

let cachedEnv: AppEnv | null = null;

/**
 * Resolves the Cloudflare bindings for the current request. Falls back to
 * `process.env` (used by the Worker runtime and by `next dev`) so the same code
 * works in both environments.
 */
export async function getAppEnv(): Promise<AppEnv> {
  if (cachedEnv?.DB) return cachedEnv;

  let env: Record<string, unknown> = {};
  try {
    const mod = await import("@opennextjs/cloudflare");
    const ctx = await mod.getCloudflareContext({ async: true });
    env = (ctx?.env ?? {}) as Record<string, unknown>;
  } catch {
    env = {};
  }

  for (const key of FALLBACK_KEYS) {
    if (!env[key] && process.env[key]) env[key] = process.env[key];
  }

  cachedEnv = env as unknown as AppEnv;
  return cachedEnv;
}

/**
 * Sustituye los bindings ya resueltos. Solo lo usan las pruebas con D1 y R2 en
 * memoria; en producción y en `next dev` los bindings llegan de Cloudflare.
 */
export function setAppEnv(env: AppEnv): void {
  cachedEnv = env;
}

export async function getAppOrigin(): Promise<string> {
  const env = await getAppEnv();
  return (env.APP_ORIGIN || process.env.APP_ORIGIN || "http://localhost:3000").replace(/\/$/, "");
}
