import { getAppEnv, type D1Database, type D1Result } from "./env";
import { CONTROL_SCHEMA, PLAN_SEEDS } from "./schema";

let schemaPromise: Promise<void> | null = null;

export async function getDb(): Promise<D1Database> {
  const env = await getAppEnv();
  if (!env.DB) {
    throw new Error("D1 binding `DB` is not available in this environment.");
  }
  return env.DB;
}

export async function all<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const db = await getDb();
  const result = await db
    .prepare(sql)
    .bind(...params)
    .all<T>();
  return result.results ?? [];
}

export async function one<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T | null> {
  const db = await getDb();
  const row = await db
    .prepare(sql)
    .bind(...params)
    .first<T>();
  return row ?? null;
}

export async function run(sql: string, params: unknown[] = []): Promise<void> {
  await runResult(sql, params);
}

/** Same as `run`, but returns the D1 result (meta.changes tells if a row was written). */
export async function runResult(sql: string, params: unknown[] = []): Promise<D1Result> {
  const db = await getDb();
  return db
    .prepare(sql)
    .bind(...params)
    .run();
}

export async function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const db = await getDb();
      await db.exec(CONTROL_SCHEMA.replace(/\n/g, " "));
      for (const plan of PLAN_SEEDS) {
        await db
          .prepare(
            // Sin `interval`: el periodo se elige al contratar. Las bases
            // antiguas conservan esa columna con su valor por defecto y no se
            // toca: simplemente deja de leerse y escribirse.
            `INSERT INTO plans (id, name, tagline, price_cents, currency, max_contracts_month, max_users, qualified_signature, branding, api_access, allowed_types, features, position, cost_note, active)
             VALUES (?, ?, ?, ?, 'EUR', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
             ON CONFLICT(id) DO NOTHING`,
          )
          .bind(
            plan.id,
            plan.name,
            plan.tagline,
            plan.price_cents,
            plan.max_contracts_month,
            plan.max_users,
            plan.qualified_signature,
            plan.branding,
            plan.api_access,
            plan.allowed_types,
            plan.features,
            plan.position,
            plan.cost_note,
          )
          .run();
      }
      for (const id of ["mailjet", "stripe", "cloudflare"]) {
        await db
          .prepare(
            `INSERT INTO integrations (id, label, enabled) VALUES (?, ?, 0) ON CONFLICT(id) DO NOTHING`,
          )
          .bind(id, INTEGRATION_LABELS[id] ?? id)
          .run();
      }
      await db
        .prepare(`INSERT INTO meta (key, value) VALUES ('schema_version', '1') ON CONFLICT(key) DO NOTHING`)
        .run();

      // One-time refresh of the plan feature copy for workspaces created before
      // the wording change (firma propia + verificación pública).
      const copyVersion = await db
        .prepare(`SELECT value FROM meta WHERE key = 'plans_copy_v2'`)
        .first<{ value: string }>();
      if (!copyVersion) {
        for (const plan of PLAN_SEEDS) {
          await db
            .prepare(`UPDATE plans SET features = ?, cost_note = COALESCE(?, cost_note) WHERE id = ?`)
            .bind(plan.features, plan.cost_note ?? null, plan.id)
            .run();
        }
        await db
          .prepare(`INSERT INTO meta (key, value) VALUES ('plans_copy_v2', '1') ON CONFLICT(key) DO NOTHING`)
          .run();
      }

      // Fifth model (arrendamiento de habitación): refresh the plan copy and
      // enable it wherever the other generated models already are.
      const roomVersion = await db
        .prepare(`SELECT value FROM meta WHERE key = 'plans_room_v3'`)
        .first<{ value: string }>();
      if (!roomVersion) {
        for (const plan of PLAN_SEEDS) {
          await db
            .prepare(`UPDATE plans SET features = ?, allowed_types = ? WHERE id = ?`)
            .bind(plan.features, plan.allowed_types, plan.id)
            .run();
        }
        await db
          .prepare(`INSERT INTO meta (key, value) VALUES ('plans_room_v3', '1') ON CONFLICT(key) DO NOTHING`)
          .run();
      }

      // El plan Gratis ya no pide tarjeta: refresca su copy una sola vez en las
      // bases existentes, donde solo se actualiza lo que se sembró al crearlas.
      const noCardCopy = await db
        .prepare(`SELECT value FROM meta WHERE key = 'plans_no_card_v4'`)
        .first<{ value: string }>();
      if (!noCardCopy) {
        const freePlan = PLAN_SEEDS.find((plan) => plan.id === "free");
        if (freePlan) {
          await db
            .prepare(`UPDATE plans SET features = ?, cost_note = ? WHERE id = 'free'`)
            .bind(freePlan.features, freePlan.cost_note ?? null)
            .run();
        }
        await db
          .prepare(`INSERT INTO meta (key, value) VALUES ('plans_no_card_v4', '1') ON CONFLICT(key) DO NOTHING`)
          .run();
      }

      // Nueva lista de precios y límites (19 € y 49 € + IVA, 20 y 100 contratos):
      // una sola pasada sobre las bases que aún tienen los importes antiguos.
      const pricingVersion = await db
        .prepare(`SELECT value FROM meta WHERE key = 'plans_pricing_v5'`)
        .first<{ value: string }>();
      if (!pricingVersion) {
        for (const plan of PLAN_SEEDS) {
          await db
            .prepare(
              `UPDATE plans SET tagline = ?, price_cents = ?, max_contracts_month = ?, max_users = ?,
                 qualified_signature = ?, branding = ?, api_access = ?, features = ?, cost_note = ?
               WHERE id = ?`,
            )
            .bind(
              plan.tagline,
              plan.price_cents,
              plan.max_contracts_month,
              plan.max_users,
              plan.qualified_signature,
              plan.branding,
              plan.api_access,
              plan.features,
              plan.cost_note ?? null,
              plan.id,
            )
            .run();
        }
        await db
          .prepare(`INSERT INTO meta (key, value) VALUES ('plans_pricing_v5', '1') ON CONFLICT(key) DO NOTHING`)
          .run();
      }

      // El plan Gratis baja de 3 a 2 contratos al mes: una pasada sobre las
      // bases que todavía arrastran el límite antiguo.
      const freeLimitVersion = await db
        .prepare(`SELECT value FROM meta WHERE key = 'plans_free_two_v6'`)
        .first<{ value: string }>();
      if (!freeLimitVersion) {
        const freePlan = PLAN_SEEDS.find((plan) => plan.id === "free");
        if (freePlan) {
          await db
            .prepare(`UPDATE plans SET max_contracts_month = ?, features = ? WHERE id = 'free'`)
            .bind(freePlan.max_contracts_month, freePlan.features)
            .run();
        }
        await db
          .prepare(`INSERT INTO meta (key, value) VALUES ('plans_free_two_v6', '1') ON CONFLICT(key) DO NOTHING`)
          .run();
      }

      // Offices and portfolio scope arrived after the first workspaces: add the
      // columns once, defaulting every member to the whole portfolio.
      const membershipColumns = await db
        .prepare(`PRAGMA table_info(memberships)`)
        .all<{ name: string }>();
      const hasMemberColumn = (name: string) =>
        membershipColumns.results.some((column) => column.name === name);
      if (!hasMemberColumn("office_id")) {
        await db.prepare(`ALTER TABLE memberships ADD COLUMN office_id TEXT`).run();
      }
      if (!hasMemberColumn("scope")) {
        await db
          .prepare(`ALTER TABLE memberships ADD COLUMN scope TEXT NOT NULL DEFAULT 'all'`)
          .run();
      }
      const inviteColumns = await db.prepare(`PRAGMA table_info(invites)`).all<{ name: string }>();
      const hasInviteColumn = (name: string) =>
        inviteColumns.results.some((column) => column.name === name);
      if (!hasInviteColumn("office_id")) {
        await db.prepare(`ALTER TABLE invites ADD COLUMN office_id TEXT`).run();
      }
      if (!hasInviteColumn("scope")) {
        await db.prepare(`ALTER TABLE invites ADD COLUMN scope TEXT NOT NULL DEFAULT 'all'`).run();
      }

      // Stripe por modo: los ids y el Price de Live siguen en las columnas
      // históricas y Test estrena las suyas, para que una prueba no los pise.
      // Dos isolates pueden migrar a la vez, así que un "duplicate column" no
      // debe tumbar la petición: la columna ya está puesta.
      const addColumn = async (table: string, column: string, definition: string) => {
        try {
          await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (!/duplicate column/i.test(message)) throw error;
        }
      };
      const planColumns = await db.prepare(`PRAGMA table_info(plans)`).all<{ name: string }>();
      if (!planColumns.results.some((column) => column.name === "stripe_test_price_id")) {
        await addColumn("plans", "stripe_test_price_id", "TEXT");
      }
      // Pago anual (doce meses al precio de diez): su Price va aparte para no
      // pisar el mensual, igual que Test va aparte de Live.
      if (!planColumns.results.some((column) => column.name === "stripe_yearly_price_id")) {
        await addColumn("plans", "stripe_yearly_price_id", "TEXT");
      }
      if (!planColumns.results.some((column) => column.name === "stripe_test_yearly_price_id")) {
        await addColumn("plans", "stripe_test_yearly_price_id", "TEXT");
      }
      const tenantColumns = await db.prepare(`PRAGMA table_info(tenants)`).all<{ name: string }>();
      const hasTenantColumn = (name: string) =>
        tenantColumns.results.some((column) => column.name === name);
      if (!hasTenantColumn("stripe_test_customer_id")) {
        await addColumn("tenants", "stripe_test_customer_id", "TEXT");
      }
      if (!hasTenantColumn("stripe_test_subscription_id")) {
        await addColumn("tenants", "stripe_test_subscription_id", "TEXT");
      }
      // Periodo contratado ("month" o "year"); los espacios antiguos quedan a
      // NULL y se leen como mensuales.
      if (!hasTenantColumn("billing_interval")) {
        await addColumn("tenants", "billing_interval", "TEXT");
      }
      // Activación manual del plan desde superadmin (cortesías, demos y
      // cuentas piloto): quién la hizo, cuándo y por qué, para poder auditarla.
      for (const column of ["plan_granted_at", "plan_granted_by", "plan_granted_note"]) {
        if (!hasTenantColumn(column)) await addColumn("tenants", column, "TEXT");
      }
      // Cuenta de un integrador (Volkern): se busca por su id externo. Los
      // espacios creados desde BrickSign lo dejan en NULL y un índice único de
      // SQLite no considera que dos NULL choquen.
      if (!hasTenantColumn("external_id")) {
        await addColumn("tenants", "external_id", "TEXT");
      }
      await db
        .prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_tenants_external_id ON tenants(external_id)`)
        .run();

      // The contract signing key now comes exclusively from Sites → Secrets.
      // Older builds kept an auto-generated copy in the database: drop it.
      await db.prepare(`DELETE FROM meta WHERE key = 'signing_key'`).run();

      // BrickSign signs its contracts itself; the external qualified-signature
      // adapter is gone, so drop its configuration row as well.
      await db.prepare(`DELETE FROM integrations WHERE id = 'youtrust'`).run();

      // One seal per contract: de-duplicate legacy rows, then enforce it so two
      // parties signing at once cannot produce two codes.
      await db
        .prepare(
          `DELETE FROM seals WHERE rowid NOT IN (SELECT MIN(rowid) FROM seals GROUP BY tenant_id, contract_id)`,
        )
        .run();
      await db
        .prepare(
          `CREATE UNIQUE INDEX IF NOT EXISTS idx_seals_unique ON seals(tenant_id, contract_id)`,
        )
        .run();

      // One-time wipe of one-time signature codes that older builds stored in
      // clear text. The code is now only stored as `sha256(token:code)`.
      const requestTables = await db
        .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name GLOB 'signature_requests_*'`)
        .all<{ name: string }>();
      for (const table of requestTables.results) {
        const columns = await db.prepare(`PRAGMA table_info(${table.name})`).all<{ name: string }>();
        if (!columns.results.some((column) => column.name === "otp_plain")) continue;
        await db.prepare(`UPDATE ${table.name} SET otp_plain = NULL WHERE otp_plain IS NOT NULL`).run();
        try {
          await db.prepare(`ALTER TABLE ${table.name} DROP COLUMN otp_plain`).run();
        } catch {
          // SQLite without DROP COLUMN support: the column stays, but emptied.
        }
      }
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}

export const INTEGRATION_LABELS: Record<string, string> = {
  mailjet: "Mailjet · envío de contratos por email",
  stripe: "Stripe · suscripciones y pagos",
  cloudflare: "Bases de datos independientes por cliente (avanzado)",
};

export async function metaGet(key: string): Promise<string | null> {
  const row = await one<{ value: string }>(`SELECT value FROM meta WHERE key = ?`, [key]);
  return row?.value ?? null;
}

export async function metaSet(key: string, value: string): Promise<void> {
  await run(
    `INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value],
  );
}

export function newId(prefix = ""): string {
  const id = crypto.randomUUID().replace(/-/g, "");
  return prefix ? `${prefix}_${id}` : id;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function currentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}
