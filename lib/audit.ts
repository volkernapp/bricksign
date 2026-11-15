import { all, ensureSchema, newId, one, run } from "./db";

export interface AuditEntry {
  tenantId?: string | null;
  actorSub?: string | null;
  actorEmail?: string | null;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  meta?: Record<string, unknown> | null;
}

export async function audit(entry: AuditEntry): Promise<void> {
  await ensureSchema();
  const previous = await one<{ hash: string | null }>(
    `SELECT hash FROM audit_log ORDER BY created_at DESC, rowid DESC LIMIT 1`,
  );
  const prevHash = previous?.hash ?? null;
  const createdAt = new Date().toISOString();
  const payload = JSON.stringify({
    tenant: entry.tenantId ?? null,
    actor: entry.actorSub ?? null,
    action: entry.action,
    entity: entry.entity ?? null,
    entityId: entry.entityId ?? null,
    meta: entry.meta ?? null,
    at: createdAt,
  });
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${prevHash ?? "genesis"}|${payload}`),
  );
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  await run(
    `INSERT INTO audit_log (id, tenant_id, actor_sub, actor_email, action, entity, entity_id, meta, prev_hash, hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newId("aud"),
      entry.tenantId ?? null,
      entry.actorSub ?? null,
      entry.actorEmail ?? null,
      entry.action,
      entry.entity ?? null,
      entry.entityId ?? null,
      payload,
      prevHash,
      hash,
      createdAt,
    ],
  );
}

export async function listAudit(limit = 100, tenantId?: string) {
  await ensureSchema();
  return all(
    tenantId
      ? `SELECT * FROM audit_log WHERE tenant_id = ? ORDER BY created_at DESC LIMIT ?`
      : `SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ?`,
    tenantId ? [tenantId, limit] : [limit],
  );
}
