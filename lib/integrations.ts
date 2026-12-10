import { INTEGRATION_LABELS, all, ensureSchema, metaGet, metaSet, newId, one, run } from "./db";
import { getAppEnv } from "./env";

const ENC_PREFIX = "v1.";

async function keyFromSecret(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function envSecret(): Promise<string | undefined> {
  const env = await getAppEnv();
  return env.INTEGRATIONS_ENCRYPTION_KEY || process.env.INTEGRATIONS_ENCRYPTION_KEY || undefined;
}

/**
 * Clave local de respaldo: solo se crea cuando no hay secreto de entorno. Vive
 * en la misma base de datos que los datos cifrados, así que es un último
 * recurso, no el destino.
 */
async function localSecret(create: boolean): Promise<string | undefined> {
  let secret = (await metaGet("integrations_local_key")) ?? undefined;
  if (!secret && create) {
    secret = toBase64(crypto.getRandomValues(new Uint8Array(32)));
    await metaSet("integrations_local_key", secret);
  }
  return secret;
}

/** Clave con la que se escribe: el secreto de entorno manda sobre la local. */
async function primaryKey(): Promise<CryptoKey> {
  const secret = (await envSecret()) ?? (await localSecret(true));
  if (!secret) throw new Error("No hay clave de cifrado de integraciones");
  return keyFromSecret(secret);
}

function toBase64(bytes: Uint8Array | ArrayBuffer): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const byte of view) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): ArrayBuffer {
  const binary = atob(value);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return buffer;
}

export async function encryptJson(value: unknown): Promise<string> {
  const key = await primaryKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = new TextEncoder().encode(JSON.stringify(value));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, payload);
  return `${ENC_PREFIX}${toBase64(iv)}.${toBase64(new Uint8Array(cipher))}`;
}

interface Decrypted<T> {
  value: T | null;
  /** `legacy` = descifrado con la clave local antigua; hay que reescribirlo. */
  source: "primary" | "legacy" | "none";
}

async function decryptWithSource<T>(value: string | null): Promise<Decrypted<T>> {
  if (!value || !value.startsWith(ENC_PREFIX)) return { value: null, source: "none" };
  const [ivPart, dataPart] = value.slice(ENC_PREFIX.length).split(".");
  const iv = fromBase64(ivPart);
  const data = fromBase64(dataPart);
  const decode = async (key: CryptoKey): Promise<T> => {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  };
  try {
    return { value: await decode(await primaryKey()), source: "primary" };
  } catch {
    // Sin secreto de entorno la clave primaria ya es la local: no hay respaldo.
    if (!(await envSecret())) return { value: null, source: "none" };
  }
  const local = await localSecret(false);
  if (local) {
    try {
      return { value: await decode(await keyFromSecret(local)), source: "legacy" };
    } catch {
      // La clave local tampoco sirve: el ciphertext es de otra clave.
    }
  }
  return { value: null, source: "none" };
}

export async function decryptJson<T = Record<string, string>>(value: string | null): Promise<T | null> {
  return (await decryptWithSource<T>(value)).value;
}

/**
 * Descifra el cipher de una integración y, si venía cifrado con la clave local
 * antigua, lo reescribe con la clave primaria. Mismo camino para leer y para
 * la vista de superadmin, de modo que la migración no dependa de quién lea.
 */
async function readIntegration(id: string, cipher: string | null): Promise<Record<string, string>> {
  const decrypted = await decryptWithSource<Record<string, string>>(cipher);
  if (decrypted.source === "legacy") {
    const next = await encryptJson(decrypted.value ?? {});
    await run(`UPDATE integrations SET cipher = ?, updated_at = ? WHERE id = ?`, [
      next,
      new Date().toISOString(),
      id,
    ]);
  }
  return decrypted.value ?? {};
}

export type IntegrationId = "mailjet" | "stripe" | "cloudflare" | string;

export interface IntegrationRow {
  id: string;
  label: string;
  enabled: number;
  updated_at: string | null;
  updated_by: string | null;
}

export interface IntegrationState extends IntegrationRow {
  configured: boolean;
  values: Record<string, string>;
  masked: Record<string, string>;
}

export function maskSecret(value: string): string {
  if (!value) return "";
  if (value.length <= 8) return "••••••••";
  return `${"•".repeat(Math.min(12, value.length - 4))}${value.slice(-4)}`;
}

export async function listIntegrations(): Promise<IntegrationState[]> {
  await ensureSchema();
  const rows = await all<IntegrationRow & { cipher: string | null }>(
    `SELECT id, label, enabled, updated_at, updated_by, cipher FROM integrations ORDER BY id`,
  );
  return Promise.all(
    rows.map(async (row) => {
      const values = await readIntegration(row.id, row.cipher);
      const masked: Record<string, string> = {};
      for (const [k, v] of Object.entries(values)) masked[k] = maskSecret(String(v));
      return {
        id: row.id,
        label: row.label,
        enabled: row.enabled,
        updated_at: row.updated_at,
        updated_by: row.updated_by,
        configured: Object.keys(values).length > 0,
        values: {},
        masked,
      };
    }),
  );
}

export async function getIntegrationSecrets(id: IntegrationId): Promise<Record<string, string>> {
  await ensureSchema();
  const row = await one<{ cipher: string | null; enabled: number }>(
    `SELECT cipher, enabled FROM integrations WHERE id = ?`,
    [id],
  );
  if (!row || !row.enabled) return {};
  return readIntegration(id, row.cipher ?? null);
}

export async function saveIntegration(
  id: IntegrationId,
  values: Record<string, string>,
  actor: string,
  enabled: boolean,
): Promise<void> {
  await ensureSchema();
  const existing = await one<{ cipher: string | null }>(`SELECT cipher FROM integrations WHERE id = ?`, [id]);
  const decrypted = await decryptWithSource<Record<string, string>>(existing?.cipher ?? null);
  // Si hay credenciales guardadas que esta clave no puede abrir, guardar las
  // machacaría para siempre: es preferible negarse y avisar.
  if (existing?.cipher && decrypted.source === "none") {
    throw new Error(
      `No se pudieron descifrar las credenciales guardadas de ${id}. Comprueba que INTEGRATIONS_ENCRYPTION_KEY es la misma con la que se guardaron.`,
    );
  }
  const current = decrypted.value ?? {};
  // An empty submitted field keeps the stored secret (never echo secrets back).
  const merged: Record<string, string> = { ...current };
  for (const [key, value] of Object.entries(values)) {
    if (value !== "" && value !== undefined) merged[key] = value;
  }
  const cipher = await encryptJson(merged);
  await run(
    `INSERT INTO integrations (id, label, cipher, enabled, updated_at, updated_by)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET cipher = excluded.cipher, enabled = excluded.enabled,
       updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    [id, INTEGRATION_LABELS[id] ?? id, cipher, enabled ? 1 : 0, new Date().toISOString(), actor],
  );
}

export async function integrationStatus(id: IntegrationId): Promise<{ ready: boolean; values: Record<string, string> }> {
  const values = await getIntegrationSecrets(id);
  return { ready: Object.keys(values).length > 0, values };
}

export async function encryptionKeySource(): Promise<"env" | "database"> {
  const env = await getAppEnv();
  return env.INTEGRATIONS_ENCRYPTION_KEY || process.env.INTEGRATIONS_ENCRYPTION_KEY
    ? "env"
    : "database";
}

export { newId };
