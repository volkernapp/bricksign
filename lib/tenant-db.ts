import { getDb } from "./db";
import { getIntegrationSecrets } from "./integrations";
import type { IdentityCheckRow, IdentityStatus } from "./identity";

export type ContractTypeId =
  | "arrendamiento_vivienda"
  | "arrendamiento_temporal"
  | "arrendamiento_habitacion"
  | "arras"
  | "encargo_venta"
  | "documento_pdf";

/** Contracts that are an uploaded PDF instead of a generated template. */
export const UPLOADED_TYPE: ContractTypeId = "documento_pdf";

export interface UploadedSigner {
  name: string;
  email: string;
  nif?: string;
  role?: string;
}

export function isUploadedContract(contract: { source?: string | null }): boolean {
  return contract.source === "pdf";
}

/** Signers chosen when the PDF was uploaded; templates derive theirs from fields. */
export function uploadedSigners(contract: { data: string }): UploadedSigner[] {
  try {
    const parsed = JSON.parse(contract.data) as { signers?: UploadedSigner[] };
    return Array.isArray(parsed.signers) ? parsed.signers : [];
  } catch {
    return [];
  }
}

export type ContractStatus = "draft" | "pending_signature" | "signed" | "cancelled";

export interface ContractRow {
  id: string;
  type: ContractTypeId;
  status: ContractStatus;
  title: string;
  data: string;
  doc_hash: string | null;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  signed_at: string | null;
  signature_provider: string | null;
  signature_ref: string | null;
  immutable: number;
  /** "template" for generated contracts, "pdf" for uploaded documents. */
  source: "template" | "pdf";
  file_key: string | null;
  file_name: string | null;
}

export interface SignatureRow {
  id: string;
  contract_id: string;
  role: string;
  signer_name: string;
  signer_email: string;
  signer_doc: string | null;
  method: string;
  provider: string;
  provider_ref: string | null;
  doc_hash: string;
  evidence: string | null;
  status: string;
  prev_hash: string | null;
  hash: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface SignatureRequestRow {
  id: string;
  contract_id: string;
  role: string;
  signer_name: string;
  signer_email: string;
  signer_doc: string | null;
  doc_hash: string;
  token: string;
  token_hash: string;
  /** SHA-256 of `<token>:<code>`; the code itself is never stored. */
  otp_hash: string;
  attempts: number;
  status: string;
  expires_at: string;
  created_at: string;
  signed_at: string | null;
  /** "signer" (parte), "guarantor" (avalista) or "witness" (testigo). */
  party_kind: string;
  /** Turn in the signing order: lower numbers sign first. */
  signing_order: number;
}

export interface TenantRef {
  id: string;
  name: string;
  d1_mode: "shared" | "dedicated";
  d1_id: string | null;
}

interface Executor {
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  run(sql: string, params?: unknown[]): Promise<void>;
  exec(sql: string): Promise<void>;
}

class D1Executor implements Executor {
  async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const db = await getDb();
    const res = await db.prepare(sql).bind(...params).all<T>();
    return res.results ?? [];
  }
  async run(sql: string, params: unknown[] = []): Promise<void> {
    const db = await getDb();
    await db.prepare(sql).bind(...params).run();
  }
  async exec(sql: string): Promise<void> {
    const db = await getDb();
    await db.exec(sql.replace(/\n/g, " "));
  }
}

class DedicatedD1Executor implements Executor {
  constructor(
    private token: string,
    private accountId: string,
    private databaseId: string,
  ) {}

  private async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${this.accountId}/d1/database/${this.databaseId}/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ sql, params }),
      },
    );
    const json = (await res.json()) as {
      success?: boolean;
      errors?: Array<{ message?: string }>;
      result?: Array<{ results?: T[] }>;
    };
    if (!res.ok || !json.success) {
      throw new Error(json.errors?.[0]?.message ?? `Cloudflare D1 HTTP ${res.status}`);
    }
    return json.result?.[0]?.results ?? [];
  }

  all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.query<T>(sql, params);
  }
  async run(sql: string, params: unknown[] = []): Promise<void> {
    await this.query(sql, params);
  }
  async exec(sql: string): Promise<void> {
    await this.query(sql);
  }
}

async function dedicatedExecutor(databaseId: string): Promise<Executor> {
  const secrets = await getIntegrationSecrets("cloudflare");
  const token = secrets.api_token;
  const accountId = secrets.account_id;
  if (!token || !accountId) {
    throw new Error(
      "Esta cuenta usa una base de datos propia, pero la integración de bases de datos no está configurada en la superadministración.",
    );
  }
  return new DedicatedD1Executor(token, accountId, databaseId);
}

function safeKey(tenantId: string): string {
  return tenantId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 28);
}

/**
 * Contract storage for one tenant. Contract and signature data live outside the
 * control plane: either in per-client physical tables, or in a dedicated D1
 * database when the client has one provisioned.
 */
export class TenantDatabase {
  readonly contractsTable: string;
  readonly signaturesTable: string;
  readonly requestsTable: string;
  readonly identityTable: string;
  private executor: Executor | null = null;
  private ready: Promise<void> | null = null;

  constructor(private tenant: TenantRef) {
    const key = safeKey(tenant.id);
    this.contractsTable = `contracts_${key}`;
    this.signaturesTable = `signatures_${key}`;
    this.requestsTable = `signature_requests_${key}`;
    this.identityTable = `identity_checks_${key}`;
  }

  private async getExecutor(): Promise<Executor> {
    if (this.executor) return this.executor;
    this.executor =
      this.tenant.d1_mode === "dedicated" && this.tenant.d1_id
        ? await dedicatedExecutor(this.tenant.d1_id)
        : new D1Executor();
    return this.executor;
  }

  async ensure(): Promise<void> {
    if (!this.ready) {
      this.ready = (async () => {
        const exec = await this.getExecutor();
        await exec.exec(`
          CREATE TABLE IF NOT EXISTS ${this.contractsTable} (
            id TEXT PRIMARY KEY,
            type TEXT NOT NULL,
            status TEXT NOT NULL,
            title TEXT NOT NULL,
            data TEXT NOT NULL,
            doc_hash TEXT,
            created_by TEXT NOT NULL,
            created_by_name TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            signed_at TEXT,
            signature_provider TEXT,
            signature_ref TEXT,
            immutable INTEGER NOT NULL DEFAULT 0,
            source TEXT NOT NULL DEFAULT 'template',
            file_key TEXT,
            file_name TEXT
          )`);
        // Older tables predate uploaded PDFs: add the columns once.
        const contractColumns = await exec.all<{ name: string }>(
          `PRAGMA table_info(${this.contractsTable})`,
        );
        const contractColumn = (name: string) => contractColumns.some((column) => column.name === name);
        if (!contractColumn("source")) {
          await exec.exec(
            `ALTER TABLE ${this.contractsTable} ADD COLUMN source TEXT NOT NULL DEFAULT 'template'`,
          );
        }
        if (!contractColumn("file_key")) {
          await exec.exec(`ALTER TABLE ${this.contractsTable} ADD COLUMN file_key TEXT`);
        }
        if (!contractColumn("file_name")) {
          await exec.exec(`ALTER TABLE ${this.contractsTable} ADD COLUMN file_name TEXT`);
        }
        await exec.exec(`
          CREATE TABLE IF NOT EXISTS ${this.signaturesTable} (
            id TEXT PRIMARY KEY,
            contract_id TEXT NOT NULL,
            role TEXT NOT NULL,
            signer_name TEXT NOT NULL,
            signer_email TEXT NOT NULL,
            signer_doc TEXT,
            method TEXT NOT NULL,
            provider TEXT NOT NULL,
            provider_ref TEXT,
            doc_hash TEXT NOT NULL,
            evidence TEXT,
            status TEXT NOT NULL,
            prev_hash TEXT,
            hash TEXT,
            created_at TEXT NOT NULL,
            completed_at TEXT
          )`);
        await exec.exec(`
          CREATE TABLE IF NOT EXISTS ${this.requestsTable} (
            id TEXT PRIMARY KEY,
            contract_id TEXT NOT NULL,
            role TEXT NOT NULL,
            signer_name TEXT NOT NULL,
            signer_email TEXT NOT NULL,
            signer_doc TEXT,
            doc_hash TEXT NOT NULL,
            token TEXT NOT NULL,
            token_hash TEXT NOT NULL,
            otp_hash TEXT NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'pending',
            expires_at TEXT NOT NULL,
            created_at TEXT NOT NULL,
            signed_at TEXT,
            party_kind TEXT NOT NULL DEFAULT 'signer',
            signing_order INTEGER NOT NULL DEFAULT 1
          )`);
        await exec.exec(`
          CREATE TABLE IF NOT EXISTS ${this.identityTable} (
            id TEXT PRIMARY KEY,
            contract_id TEXT NOT NULL,
            request_id TEXT,
            signer_name TEXT NOT NULL,
            signer_email TEXT NOT NULL,
            signer_doc TEXT,
            doc_type TEXT NOT NULL DEFAULT 'dni',
            front_key TEXT,
            back_key TEXT,
            selfie_key TEXT,
            status TEXT NOT NULL DEFAULT 'pending',
            notes TEXT,
            created_at TEXT NOT NULL,
            reviewed_by TEXT,
            reviewed_at TEXT
          )`);

        // Older tables predate signing order and guarantors/witnesses: add the
        // columns once, defaulting to a single parallel turn.
        const requestColumns = await exec.all<{ name: string }>(
          `PRAGMA table_info(${this.requestsTable})`,
        );
        const requestColumn = (name: string) => requestColumns.some((column) => column.name === name);
        if (!requestColumn("party_kind")) {
          await exec.exec(
            `ALTER TABLE ${this.requestsTable} ADD COLUMN party_kind TEXT NOT NULL DEFAULT 'signer'`,
          );
        }
        if (!requestColumn("signing_order")) {
          await exec.exec(
            `ALTER TABLE ${this.requestsTable} ADD COLUMN signing_order INTEGER NOT NULL DEFAULT 1`,
          );
        }
        // Tables created before one-time codes were hashed at rest may still
        // hold the code in plain text: wipe it once, then it is never written again.
        const columns = await exec.all<{ name: string }>(`PRAGMA table_info(${this.requestsTable})`);
        if (columns.some((column) => column.name === "otp_plain")) {
          await exec.exec(`UPDATE ${this.requestsTable} SET otp_plain = NULL WHERE otp_plain IS NOT NULL`);
          try {
            await exec.exec(`ALTER TABLE ${this.requestsTable} DROP COLUMN otp_plain`);
          } catch {
            // SQLite without DROP COLUMN support: the column stays, but emptied.
          }
        }
        await exec.exec(`
          CREATE TRIGGER IF NOT EXISTS ${this.contractsTable}_immutable_update
          BEFORE UPDATE ON ${this.contractsTable}
          WHEN OLD.immutable = 1 AND NEW.immutable = 1
          BEGIN SELECT RAISE(ABORT, 'Un contrato firmado es inmutable'); END`);
        await exec.exec(`
          CREATE TRIGGER IF NOT EXISTS ${this.contractsTable}_immutable_delete
          BEFORE DELETE ON ${this.contractsTable}
          WHEN OLD.immutable = 1
          BEGIN SELECT RAISE(ABORT, 'Un contrato firmado no se puede eliminar'); END`);
      })().catch((error) => {
        this.ready = null;
        throw error;
      });
    }
    return this.ready;
  }

  async list(limit = 100): Promise<ContractRow[]> {
    await this.ensure();
    const exec = await this.getExecutor();
    return exec.all<ContractRow>(
      `SELECT * FROM ${this.contractsTable} ORDER BY created_at DESC LIMIT ?`,
      [limit],
    );
  }

  async get(id: string): Promise<ContractRow | null> {
    await this.ensure();
    const exec = await this.getExecutor();
    const rows = await exec.all<ContractRow>(
      `SELECT * FROM ${this.contractsTable} WHERE id = ? LIMIT 1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async create(
    row: Omit<ContractRow, "immutable" | "source" | "file_key" | "file_name"> &
      Partial<Pick<ContractRow, "source" | "file_key" | "file_name">>,
  ): Promise<void> {
    await this.ensure();
    const exec = await this.getExecutor();
    await exec.run(
      `INSERT INTO ${this.contractsTable}
        (id, type, status, title, data, doc_hash, created_by, created_by_name, created_at, updated_at, signed_at, signature_provider, signature_ref, immutable, source, file_key, file_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, 0, ?, ?, ?)`,
      [
        row.id,
        row.type,
        row.status,
        row.title,
        row.data,
        row.doc_hash,
        row.created_by,
        row.created_by_name,
        row.created_at,
        row.updated_at,
        row.source ?? "template",
        row.file_key ?? null,
        row.file_name ?? null,
      ],
    );
  }

  async updateDraft(
    id: string,
    patch: { title?: string; data?: string; doc_hash?: string | null },
  ): Promise<void> {
    await this.ensure();
    const exec = await this.getExecutor();
    const current = await this.get(id);
    if (!current) throw new Error("Contrato no encontrado");
    if (current.immutable) throw new Error("Un contrato firmado es inmutable");
    if (current.status === "pending_signature") {
      throw new Error("Un contrato con solicitud de firma enviada no se puede editar");
    }
    await exec.run(
      `UPDATE ${this.contractsTable} SET title = ?, data = ?, doc_hash = ?, updated_at = ?
       WHERE id = ? AND immutable = 0 AND status <> 'pending_signature'`,
      [
        patch.title ?? current.title,
        patch.data ?? current.data,
        patch.doc_hash === undefined ? current.doc_hash : patch.doc_hash,
        new Date().toISOString(),
        id,
      ],
    );
  }

  async markPending(id: string, provider: string, ref: string, docHash: string): Promise<void> {
    await this.ensure();
    const exec = await this.getExecutor();
    await exec.run(
      `UPDATE ${this.contractsTable}
       SET status = 'pending_signature', signature_provider = ?, signature_ref = ?, doc_hash = ?, updated_at = ?
       WHERE id = ? AND immutable = 0`,
      [provider, ref, docHash, new Date().toISOString(), id],
    );
  }

  async markSigned(id: string, provider: string, ref: string, docHash: string): Promise<void> {
    await this.ensure();
    const exec = await this.getExecutor();
    const signedAt = new Date().toISOString();
    await exec.run(
      `UPDATE ${this.contractsTable}
       SET status = 'signed', immutable = 1, signed_at = ?, signature_provider = ?, signature_ref = ?, doc_hash = ?, updated_at = ?
       WHERE id = ? AND immutable = 0`,
      [signedAt, provider, ref, docHash, signedAt, id],
    );
  }

  async cancel(id: string): Promise<void> {
    await this.ensure();
    const exec = await this.getExecutor();
    await exec.run(
      `UPDATE ${this.contractsTable} SET status = 'cancelled', updated_at = ? WHERE id = ? AND immutable = 0`,
      [new Date().toISOString(), id],
    );
  }

  /**
   * Retention purge: drops every trace of one contract. The immutability
   * trigger only blocks signed rows while they stay signed, so the flag is
   * cleared first; the deletion is always recorded by lib/retention.
   */
  async purge(id: string): Promise<void> {
    await this.ensure();
    const exec = await this.getExecutor();
    await exec.run(`DELETE FROM ${this.signaturesTable} WHERE contract_id = ?`, [id]);
    await exec.run(`DELETE FROM ${this.requestsTable} WHERE contract_id = ?`, [id]);
    await exec.run(`DELETE FROM ${this.identityTable} WHERE contract_id = ?`, [id]);
    await exec.run(`UPDATE ${this.contractsTable} SET immutable = 0 WHERE id = ?`, [id]);
    await exec.run(`DELETE FROM ${this.contractsTable} WHERE id = ?`, [id]);
  }

  /* --- Identity checks (prevención de blanqueo) -------------------------- */

  async createIdentityCheck(row: IdentityCheckRow): Promise<void> {
    await this.ensure();
    const exec = await this.getExecutor();
    await exec.run(
      `INSERT INTO ${this.identityTable}
        (id, contract_id, request_id, signer_name, signer_email, signer_doc, doc_type, front_key, back_key, selfie_key, status, notes, created_at, reviewed_by, reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
      [
        row.id,
        row.contract_id,
        row.request_id,
        row.signer_name,
        row.signer_email,
        row.signer_doc,
        row.doc_type,
        row.front_key,
        row.back_key,
        row.selfie_key,
        row.status,
        row.notes,
        row.created_at,
      ],
    );
  }

  async listIdentityChecks(contractId: string): Promise<IdentityCheckRow[]> {
    await this.ensure();
    const exec = await this.getExecutor();
    return exec.all<IdentityCheckRow>(
      `SELECT * FROM ${this.identityTable} WHERE contract_id = ? ORDER BY created_at DESC`,
      [contractId],
    );
  }

  async getIdentityCheck(id: string): Promise<IdentityCheckRow | null> {
    await this.ensure();
    const exec = await this.getExecutor();
    const rows = await exec.all<IdentityCheckRow>(`SELECT * FROM ${this.identityTable} WHERE id = ?`, [id]);
    return rows[0] ?? null;
  }

  async getIdentityCheckByRequest(requestId: string): Promise<IdentityCheckRow | null> {
    await this.ensure();
    const exec = await this.getExecutor();
    const rows = await exec.all<IdentityCheckRow>(
      `SELECT * FROM ${this.identityTable} WHERE request_id = ? ORDER BY created_at DESC LIMIT 1`,
      [requestId],
    );
    return rows[0] ?? null;
  }

  async reviewIdentityCheck(
    id: string,
    status: IdentityStatus,
    reviewerSub: string,
    notes: string | null,
  ): Promise<void> {
    await this.ensure();
    const exec = await this.getExecutor();
    await exec.run(
      `UPDATE ${this.identityTable} SET status = ?, notes = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`,
      [status, notes, reviewerSub, new Date().toISOString(), id],
    );
  }

  /** Number of contracts still assigned to one member. */
  async countByOwner(userSub: string): Promise<number> {
    await this.ensure();
    const exec = await this.getExecutor();
    const rows = await exec.all<{ n: number }>(
      `SELECT COUNT(*) AS n FROM ${this.contractsTable} WHERE created_by = ?`,
      [userSub],
    );
    return Number(rows[0]?.n ?? 0);
  }

  /**
   * Portfolio handover: every contract created by one member passes to
   * another. Used when someone leaves the agency.
   */
  async reassignOwner(
    fromSub: string,
    toSub: string,
    toName: string | null,
  ): Promise<number> {
    await this.ensure();
    const exec = await this.getExecutor();
    const rows = await exec.all<{ n: number }>(
      `SELECT COUNT(*) AS n FROM ${this.contractsTable} WHERE created_by = ?`,
      [fromSub],
    );
    await exec.run(
      `UPDATE ${this.contractsTable} SET created_by = ?, created_by_name = ?, updated_at = ? WHERE created_by = ?`,
      [toSub, toName, new Date().toISOString(), fromSub],
    );
    return Number(rows[0]?.n ?? 0);
  }

  async addSignature(row: Omit<SignatureRow, "prev_hash" | "hash">): Promise<{ prev_hash: string | null; hash: string }> {
    await this.ensure();
    const exec = await this.getExecutor();
    const previous = await exec.all<{ hash: string | null }>(
      `SELECT hash FROM ${this.signaturesTable} WHERE contract_id = ? ORDER BY created_at DESC LIMIT 1`,
      [row.contract_id],
    );
    const prevHash = previous[0]?.hash ?? null;
    const hash = await sha256Hex(
      [prevHash ?? "genesis", row.id, row.contract_id, row.doc_hash, row.signer_email, row.created_at].join("|"),
    );
    await exec.run(
      `INSERT INTO ${this.signaturesTable}
        (id, contract_id, role, signer_name, signer_email, signer_doc, method, provider, provider_ref, doc_hash, evidence, status, prev_hash, hash, created_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.id,
        row.contract_id,
        row.role,
        row.signer_name,
        row.signer_email,
        row.signer_doc,
        row.method,
        row.provider,
        row.provider_ref,
        row.doc_hash,
        row.evidence,
        row.status,
        prevHash,
        hash,
        row.created_at,
        row.completed_at,
      ],
    );
    return { prev_hash: prevHash, hash };
  }

  async createSignatureRequest(row: SignatureRequestRow): Promise<void> {
    await this.ensure();
    const exec = await this.getExecutor();
    await exec.run(
      `INSERT INTO ${this.requestsTable}
        (id, contract_id, role, signer_name, signer_email, signer_doc, doc_hash, token, token_hash, otp_hash, attempts, status, expires_at, created_at, signed_at, party_kind, signing_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'pending', ?, ?, NULL, ?, ?)`,
      [
        row.id,
        row.contract_id,
        row.role,
        row.signer_name,
        row.signer_email,
        row.signer_doc,
        row.doc_hash,
        row.token,
        row.token_hash,
        row.otp_hash,
        row.expires_at,
        row.created_at,
        row.party_kind ?? "signer",
        row.signing_order ?? 1,
      ],
    );
  }

  async listSignatureRequests(contractId: string): Promise<SignatureRequestRow[]> {
    await this.ensure();
    const exec = await this.getExecutor();
    return exec.all<SignatureRequestRow>(
      `SELECT * FROM ${this.requestsTable} WHERE contract_id = ? ORDER BY signing_order ASC, created_at ASC`,
      [contractId],
    );
  }

  async getSignatureRequestByToken(tokenHash: string): Promise<SignatureRequestRow | null> {
    await this.ensure();
    const exec = await this.getExecutor();
    const rows = await exec.all<SignatureRequestRow>(
      `SELECT * FROM ${this.requestsTable} WHERE token_hash = ? ORDER BY created_at DESC LIMIT 1`,
      [tokenHash],
    );
    return rows[0] ?? null;
  }

  async markRequestSigned(id: string, signedAt: string): Promise<void> {
    await this.ensure();
    const exec = await this.getExecutor();
    await exec.run(
      `UPDATE ${this.requestsTable} SET status = 'signed', signed_at = ? WHERE id = ?`,
      [signedAt, id],
    );
  }

  async incrementAttempts(id: string): Promise<void> {
    await this.ensure();
    const exec = await this.getExecutor();
    await exec.run(`UPDATE ${this.requestsTable} SET attempts = attempts + 1 WHERE id = ?`, [id]);
  }

  async clearPendingRequests(contractId: string): Promise<void> {
    await this.ensure();
    const exec = await this.getExecutor();
    await exec.run(
      `UPDATE ${this.requestsTable} SET status = 'replaced' WHERE contract_id = ? AND status = 'pending'`,
      [contractId],
    );
  }

  async listSignatures(contractId: string): Promise<SignatureRow[]> {
    await this.ensure();
    const exec = await this.getExecutor();
    return exec.all<SignatureRow>(
      `SELECT * FROM ${this.signaturesTable} WHERE contract_id = ? ORDER BY created_at ASC`,
      [contractId],
    );
  }

  async stats(ownerSub?: string): Promise<{ total: number; signed: number; draft: number; month: number }> {
    await this.ensure();
    const exec = await this.getExecutor();
    const rows = await exec.all<{ total: number; signed: number; draft: number; month: number }>(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'signed' THEN 1 ELSE 0 END) AS signed,
         SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft,
         SUM(CASE WHEN substr(created_at, 1, 7) = ? THEN 1 ELSE 0 END) AS month
       FROM ${this.contractsTable}${ownerSub ? " WHERE created_by = ?" : ""}`,
      ownerSub ? [new Date().toISOString().slice(0, 7), ownerSub] : [new Date().toISOString().slice(0, 7)],
    );
    const row = rows[0];
    return {
      total: Number(row?.total ?? 0),
      signed: Number(row?.signed ?? 0),
      draft: Number(row?.draft ?? 0),
      month: Number(row?.month ?? 0),
    };
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function createDedicatedDatabase(
  tenantName: string,
  tenantId: string,
): Promise<{ id: string; name: string }> {
  const secrets = await getIntegrationSecrets("cloudflare");
  const token = secrets.api_token;
  const accountId = secrets.account_id;
  if (!token || !accountId) {
    throw new Error(
      "Configura la integración de bases de datos en superadmin → Integraciones.",
    );
  }
  const name = `bricksign-${tenantName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)}-${safeKey(tenantId).slice(0, 6)}`;
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  const json = (await res.json()) as {
    success?: boolean;
    errors?: Array<{ message?: string }>;
    result?: { uuid?: string; name?: string };
  };
  if (!res.ok || !json.success || !json.result?.uuid) {
    throw new Error(json.errors?.[0]?.message ?? `Cloudflare D1 HTTP ${res.status}`);
  }
  return { id: json.result.uuid, name: json.result.name ?? name };
}
