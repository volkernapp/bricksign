import { all, ensureSchema, newId, nowIso, one, run } from "./db";
import { sha256Hex, timingSafeEqual } from "./hash";

/**
 * Credencial de plataforma para un integrador (Volkern): una sola clave atiende
 * a todas sus cuentas y salta `plan.api_access`. Se guarda hasheada, como las
 * claves de cuenta, y cada llamada deja registro de la cuenta y la fecha.
 */

export const PLATFORM_KEY_PREFIX = "bs_platform_";
/** El prefijo que se indexa: `bs_platform_` y ocho caracteres del secreto. */
const PREFIX_LENGTH = PLATFORM_KEY_PREFIX.length + 8;
/** Dos activas a la vez: se crea la nueva y después se revoca la vieja. */
export const MAX_ACTIVE_PLATFORM_KEYS = 2;

export interface PlatformKeyRow {
  id: string;
  name: string;
  prefix: string;
  hash: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export type CreatePlatformKeyResult =
  | { ok: true; key: string; row: PlatformKeyRow }
  | { ok: false; error: "nombre" | "limite" };

export async function createPlatformKey(name: string): Promise<CreatePlatformKeyResult> {
  const label = name.trim();
  if (!label) return { ok: false, error: "nombre" };
  await ensureSchema();
  const active = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM platform_keys WHERE revoked_at IS NULL`,
  );
  if (Number(active?.n ?? 0) >= MAX_ACTIVE_PLATFORM_KEYS) return { ok: false, error: "limite" };

  const raw = `${PLATFORM_KEY_PREFIX}${[...crypto.getRandomValues(new Uint8Array(24))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")}`;
  const prefix = raw.slice(0, PREFIX_LENGTH);
  const hash = await sha256Hex(raw);
  const id = newId("pkey");
  const createdAt = nowIso();
  await run(
    `INSERT INTO platform_keys (id, name, prefix, hash, created_at) VALUES (?, ?, ?, ?, ?)`,
    [id, label, prefix, hash, createdAt],
  );
  return {
    ok: true,
    key: raw,
    row: { id, name: label, prefix, hash, created_at: createdAt, last_used_at: null, revoked_at: null },
  };
}

export async function listPlatformKeys(): Promise<PlatformKeyRow[]> {
  await ensureSchema();
  return all<PlatformKeyRow>(`SELECT * FROM platform_keys ORDER BY created_at DESC`);
}

export async function revokePlatformKey(id: string): Promise<void> {
  await ensureSchema();
  await run(`UPDATE platform_keys SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`, [
    nowIso(),
    id,
  ]);
}

/** Valida `Authorization: Bearer bs_platform_…` sin registrar el uso todavía. */
export async function authenticatePlatformKey(request: Request): Promise<PlatformKeyRow | null> {
  const header = request.headers.get("authorization") ?? request.headers.get("x-api-key") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token.startsWith(PLATFORM_KEY_PREFIX)) return null;
  await ensureSchema();
  const key = await one<PlatformKeyRow>(
    `SELECT * FROM platform_keys WHERE revoked_at IS NULL AND substr(prefix, 1, ?) = ?`,
    [PREFIX_LENGTH, token.slice(0, PREFIX_LENGTH)],
  );
  if (!key) return null;
  return timingSafeEqual(key.hash, await sha256Hex(token)) ? key : null;
}

/** Apunta la llamada y actualiza la última vez que se usó la clave. */
export async function recordPlatformUse(input: {
  keyId: string;
  tenantId?: string | null;
  route: string;
  contractId?: string | null;
}): Promise<void> {
  const now = nowIso();
  await run(`UPDATE platform_keys SET last_used_at = ? WHERE id = ?`, [now, input.keyId]);
  await run(
    `INSERT INTO platform_key_usage (id, key_id, tenant_id, route, contract_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [newId("puse"), input.keyId, input.tenantId ?? null, input.route, input.contractId ?? null, now],
  );
}
