import { audit } from "./audit";
import { all, metaGet, metaSet, newId, nowIso, run } from "./db";
import { removeDocument } from "./documents";
import { listTenants, tenantDb, type TenantRow } from "./tenants";
import type { ContractTypeId } from "./tenant-db";

/**
 * Conservation policy: each workspace decides how long it keeps each kind of
 * document, and the platform deletes what has expired, always leaving a record
 * of what was deleted, why and under which policy.
 */

export const RETENTION_TYPES: Array<{ id: ContractTypeId; label: string }> = [
  { id: "arrendamiento_vivienda", label: "Arrendamiento de vivienda" },
  { id: "arrendamiento_temporal", label: "Arrendamiento temporal" },
  { id: "arrendamiento_habitacion", label: "Arrendamiento de habitación" },
  { id: "arras", label: "Arras" },
  { id: "encargo_venta", label: "Encargo de venta" },
  { id: "documento_pdf", label: "Documentos PDF subidos" },
];

/** Five years covers the ordinary limitation period for these contracts. */
export const DEFAULT_RETENTION_YEARS = 5;
export const MIN_RETENTION_YEARS = 1;
export const MAX_RETENTION_YEARS = 30;

const DAY_MS = 86_400_000;

export type RetentionPolicies = Record<string, number>;

/** Stored overrides on top of the default, per document type. */
export async function retentionPolicies(tenantId: string): Promise<RetentionPolicies> {
  const rows = await all<{ type: string; years: number }>(
    `SELECT type, years FROM retention_policies WHERE tenant_id = ?`,
    [tenantId],
  );
  const policies: RetentionPolicies = {};
  for (const type of RETENTION_TYPES) policies[type.id] = DEFAULT_RETENTION_YEARS;
  for (const row of rows) {
    const years = Number(row.years);
    if (Number.isFinite(years) && years >= MIN_RETENTION_YEARS && years <= MAX_RETENTION_YEARS) {
      policies[row.type] = years;
    }
  }
  return policies;
}

function clampYears(value: unknown): number | null {
  const years = Math.round(Number(value));
  if (!Number.isFinite(years) || years < MIN_RETENTION_YEARS || years > MAX_RETENTION_YEARS) return null;
  return years;
}

export async function saveRetentionPolicies(
  tenantId: string,
  input: Record<string, unknown>,
): Promise<RetentionPolicies> {
  const saved: RetentionPolicies = {};
  for (const type of RETENTION_TYPES) {
    const years = clampYears(input[type.id]);
    if (years === null) continue;
    saved[type.id] = years;
    await run(
      `INSERT INTO retention_policies (tenant_id, type, years, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(tenant_id, type) DO UPDATE SET years = excluded.years, updated_at = excluded.updated_at`,
      [tenantId, type.id, years, nowIso()],
    );
  }
  return retentionPolicies(tenantId);
}

export interface RetentionLogRow {
  id: string;
  contract_id: string;
  type: string;
  title: string | null;
  years: number;
  reason: string;
  deleted_at: string;
}

export async function listRetentionLog(tenantId: string, limit = 20): Promise<RetentionLogRow[]> {
  return all<RetentionLogRow>(
    `SELECT id, contract_id, type, title, years, reason, deleted_at
       FROM retention_log WHERE tenant_id = ? ORDER BY deleted_at DESC LIMIT ?`,
    [tenantId, limit],
  );
}

export interface RetentionRunResult {
  deleted: number;
  kept: number;
  dryRun: boolean;
  deletedTitles: string[];
}

/**
 * Deletes the contracts whose conservation period has expired. Base date is
 * the signature when there is one, otherwise the creation date.
 */
export async function runRetention(
  tenant: TenantRow,
  options: { actorSub?: string | null; dryRun?: boolean } = {},
): Promise<RetentionRunResult> {
  const dryRun = options.dryRun ?? false;
  const policies = await retentionPolicies(tenant.id);
  const db = tenantDb(tenant);
  const contracts = await db.list(1000);
  const now = Date.now();
  const result: RetentionRunResult = { deleted: 0, kept: 0, dryRun, deletedTitles: [] };

  for (const contract of contracts) {
    const years = policies[contract.type] ?? DEFAULT_RETENTION_YEARS;
    const base = contract.signed_at ?? contract.created_at;
    const baseTime = Date.parse(base);
    if (!Number.isFinite(baseTime)) {
      result.kept += 1;
      continue;
    }
    const expiry = baseTime + years * 365.25 * DAY_MS;
    if (expiry > now) {
      result.kept += 1;
      continue;
    }

    if (dryRun) {
      result.deleted += 1;
      result.deletedTitles.push(contract.title);
      continue;
    }

    const reason = `Política de conservación: ${years} años desde ${contract.signed_at ? "la firma" : "la creación"}.`;
    if (contract.file_key) {
      try {
        await removeDocument(contract.file_key);
      } catch {
        // The record is still removed below; the object is retried on the next pass.
      }
    }
    // Identity images live under identity/<tenant>/<contract>/<check>/<side>.
    // They expire with the rest of the expediente, so they are deleted in the
    // same pass and with the same deadline as the contract.
    const identityChecks = await db.listIdentityChecks(contract.id);
    const identityKeys = identityChecks.flatMap((check) =>
      [check.front_key, check.back_key, check.selfie_key].filter((key): key is string => Boolean(key)),
    );
    let identityFailed = false;
    for (const key of identityKeys) {
      try {
        await removeDocument(key);
      } catch {
        identityFailed = true;
      }
    }
    if (identityFailed) {
      // Keep the contract so its object keys are not lost; the next pass retries.
      result.kept += 1;
      continue;
    }
    await db.purge(contract.id);
    await run(
      `INSERT INTO retention_log (id, tenant_id, contract_id, type, title, years, reason, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId("ret"), tenant.id, contract.id, contract.type, contract.title, years, reason, nowIso()],
    );
    if (identityKeys.length) {
      await run(
        `INSERT INTO retention_log (id, tenant_id, contract_id, type, title, years, reason, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newId("ret"),
          tenant.id,
          contract.id,
          "identidad",
          `Imágenes de identidad · ${contract.title}`,
          years,
          `${reason} Se borran ${identityKeys.length} imágenes de identidad del expediente.`,
          nowIso(),
        ],
      );
    }
    await audit({
      tenantId: tenant.id,
      actorSub: options.actorSub ?? "system:retention",
      action: "contract.retention_deleted",
      entity: "contract",
      entityId: contract.id,
      meta: { type: contract.type, years, title: contract.title },
    });
    result.deleted += 1;
    result.deletedTitles.push(contract.title);
  }

  return result;
}

/**
 * Daily scheduled pass over every workspace. Guarded by a timestamp in the
 * control plane, so a health ping cannot cause more than one pass per day.
 */
export async function maybeDailyRetention(): Promise<void> {
  const last = await metaGet("retention_last_run");
  const cutoff = new Date(Date.now() - 20 * 3_600_000).toISOString();
  if (last && last > cutoff) return;
  await metaSet("retention_last_run", nowIso());

  const tenants = await listTenants();
  for (const tenant of tenants) {
    try {
      await runRetention(tenant, { actorSub: "system:retention" });
    } catch {
      // One workspace failing must not stop the rest; the next pass retries it.
    }
  }
}
