import { INTEGRATION_LABELS, all, ensureSchema, metaGet, metaSet, newId, one, run } from "./db";
import { getAppEnv } from "./env";

const ENC_PREFIX = "v1.";

async function encryptionKey(): Promise<CryptoKey> {
  const env = await getAppEnv();
  let secret = env.INTEGRATIONS_ENCRYPTION_KEY || process.env.INTEGRATIONS_ENCRYPTION_KEY;
  if (!secret) {
    secret = (await metaGet("integrations_local_key")) ?? undefined;
    if (!secret) {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      secret = toBase64(bytes);
      await metaSet("integrations_local_key", secret);
    }
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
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
  const key = await encryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = new TextEncoder().encode(JSON.stringify(value));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, payload);
  return `${ENC_PREFIX}${toBase64(iv)}.${toBase64(new Uint8Array(cipher))}`;
}

export async function decryptJson<T = Record<string, string>>(value: string | null): Promise<T | null> {
  if (!value || !value.startsWith(ENC_PREFIX)) return null;
  try {
    const [ivPart, dataPart] = value.slice(ENC_PREFIX.length).split(".");
    const key = await encryptionKey();
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(ivPart) },
      key,
      fromBase64(dataPart),
    );
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null;
  }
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
      const values = (await decryptJson<Record<string, string>>(row.cipher)) ?? {};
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
  return (await decryptJson<Record<string, string>>(row.cipher)) ?? {};
}

export async function saveIntegration(
  id: IntegrationId,
  values: Record<string, string>,
  actor: string,
  enabled: boolean,
): Promise<void> {
  await ensureSchema();
  const existing = await one<{ cipher: string | null }>(`SELECT cipher FROM integrations WHERE id = ?`, [id]);
  const current = (await decryptJson<Record<string, string>>(existing?.cipher ?? null)) ?? {};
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
