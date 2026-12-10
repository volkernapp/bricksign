import { all, ensureSchema, newId, nowIso, one, run } from "./db";
import { sha256Hex, timingSafeEqual } from "./hash";
import { authenticatePlatformKey, type PlatformKeyRow } from "./platform-keys";
import type { TenantRow } from "./tenants";

export interface ApiKeyRow {
  id: string;
  tenant_id: string;
  name: string;
  prefix: string;
  hash: string;
  scope: string;
  created_by: string | null;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export async function createApiKey(
  tenantId: string,
  name: string,
  createdBy: string,
  scope = "contracts:write",
): Promise<{ key: string; row: ApiKeyRow }> {
  await ensureSchema();
  const raw = `bs_live_${[...crypto.getRandomValues(new Uint8Array(24))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")}`;
  const prefix = raw.slice(0, 16);
  const hash = await sha256Hex(raw);
  const id = newId("key");
  await run(
    `INSERT INTO api_keys (id, tenant_id, name, prefix, hash, scope, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, tenantId, name, prefix, hash, scope, createdBy, nowIso()],
  );
  return {
    key: raw,
    row: {
      id,
      tenant_id: tenantId,
      name,
      prefix,
      hash,
      scope,
      created_by: createdBy,
      created_at: nowIso(),
      last_used_at: null,
      revoked_at: null,
    },
  };
}

export async function listApiKeys(tenantId: string): Promise<ApiKeyRow[]> {
  await ensureSchema();
  return all<ApiKeyRow>(`SELECT * FROM api_keys WHERE tenant_id = ? ORDER BY created_at DESC`, [
    tenantId,
  ]);
}

export async function revokeApiKey(tenantId: string, id: string): Promise<void> {
  await run(`UPDATE api_keys SET revoked_at = ? WHERE id = ? AND tenant_id = ?`, [
    nowIso(),
    id,
    tenantId,
  ]);
}

export interface ApiAuth {
  tenant: TenantRow;
  key: ApiKeyRow;
}

/** Resolves a `Authorization: Bearer bs_live_…` header to a tenant. */
export async function authenticateApiKey(request: Request): Promise<ApiAuth | null> {
  await ensureSchema();
  const header = request.headers.get("authorization") ?? request.headers.get("x-api-key") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token.startsWith("bs_live_")) return null;
  const hash = await sha256Hex(token);
  const key = await one<ApiKeyRow>(
    `SELECT * FROM api_keys WHERE revoked_at IS NULL AND substr(prefix, 1, 16) = ?`,
    [token.slice(0, 16)],
  );
  if (!key || !timingSafeEqual(key.hash, hash)) return null;
  const tenant = await one<TenantRow>(`SELECT * FROM tenants WHERE id = ?`, [key.tenant_id]);
  if (!tenant || tenant.status === "suspended") return null;
  await run(`UPDATE api_keys SET last_used_at = ? WHERE id = ?`, [nowIso(), key.id]);
  return { tenant, key };
}

export type ApiCaller =
  | { kind: "platform"; key: PlatformKeyRow }
  | { kind: "tenant"; tenant: TenantRow; key: ApiKeyRow };

/**
 * Acepta las dos credenciales de `/v1`: la clave de plataforma, que atiende a
 * cualquier cuenta, y la clave de una sola cuenta.
 */
export async function authenticateApiRequest(request: Request): Promise<ApiCaller | null> {
  const platform = await authenticatePlatformKey(request);
  if (platform) return { kind: "platform", key: platform };
  const auth = await authenticateApiKey(request);
  return auth ? { kind: "tenant", tenant: auth.tenant, key: auth.key } : null;
}

/**
 * Clave de una sola cuenta, la que además necesita `plan.api_access`. La de
 * plataforma no pasa por aquí: atiende a cualquier cuenta y lo salta.
 */
export function isTenantCaller(
  caller: ApiCaller,
): caller is Extract<ApiCaller, { kind: "tenant" }> {
  return caller.kind === "tenant";
}

/** Respuesta JSON ya serializada: sirve para repetir un cuerpo guardado. */
export function jsonText(body: string, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
      ...extraHeaders,
    },
  });
}

export function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return jsonText(JSON.stringify(data, null, 2), status, extraHeaders);
}
