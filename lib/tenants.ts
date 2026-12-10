import { all, currentPeriod, ensureSchema, newId, one, run } from "./db";
import { getPlan, type Plan } from "./plans";
import { createDedicatedDatabase, TenantDatabase } from "./tenant-db";

export interface TenantRow {
  id: string;
  slug: string;
  name: string;
  legal_name: string | null;
  cif: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  plan_id: string;
  status: string;
  owner_sub: string;
  brand_color: string;
  brand_accent: string;
  logo_text: string | null;
  d1_mode: "shared" | "dedicated";
  d1_id: string | null;
  d1_name: string | null;
  /** Ids de Stripe de Live (los históricos). */
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  /** Ids del modo de prueba: una prueba nunca sobrescribe los de Live. */
  stripe_test_customer_id: string | null;
  stripe_test_subscription_id: string | null;
  subscription_status: string | null;
  current_period_end: string | null;
  /** "month" o "year"; NULL en los espacios anteriores al pago anual. */
  billing_interval: string | null;
  /** Última activación manual de plan desde superadmin (NULL si nunca). */
  plan_granted_at: string | null;
  plan_granted_by: string | null;
  plan_granted_note: string | null;
  contracts_month: number;
  usage_period: string | null;
  /** Id de la misma cuenta en el sistema que integra; NULL si nació en BrickSign. */
  external_id: string | null;
  created_at: string;
  updated_at: string;
}

export type PortfolioScope = "all" | "own";

export interface MembershipRow {
  id: string;
  tenant_id: string;
  user_sub: string;
  role: "owner" | "admin" | "agent";
  name: string | null;
  email: string | null;
  /** Sede a la que pertenece el usuario, si la agencia tiene varias. */
  office_id: string | null;
  /** "all" ve toda la cartera del espacio; "own" solo sus contratos. */
  scope: PortfolioScope;
  created_at: string;
}

export interface OfficeRow {
  id: string;
  tenant_id: string;
  name: string;
  address: string | null;
  created_at: string;
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return base || "despacho";
}

export async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name);
  let candidate = base;
  let i = 1;
  while (await one(`SELECT id FROM tenants WHERE slug = ?`, [candidate])) {
    candidate = `${base}-${i++}`;
  }
  return candidate;
}

export async function getTenant(id: string): Promise<TenantRow | null> {
  await ensureSchema();
  return one<TenantRow>(`SELECT * FROM tenants WHERE id = ?`, [id]);
}

export async function listTenants(): Promise<Array<TenantRow & { users: number }>> {
  await ensureSchema();
  return all<TenantRow & { users: number }>(
    `SELECT t.*, (SELECT COUNT(*) FROM memberships m WHERE m.tenant_id = t.id) AS users
     FROM tenants t ORDER BY t.created_at DESC`,
  );
}

export async function membershipsForSub(sub: string): Promise<MembershipRow[]> {
  await ensureSchema();
  return all<MembershipRow>(
    `SELECT * FROM memberships WHERE user_sub = ? ORDER BY created_at ASC`,
    [sub],
  );
}

export async function membershipsForTenant(tenantId: string): Promise<MembershipRow[]> {
  await ensureSchema();
  return all<MembershipRow>(
    `SELECT * FROM memberships WHERE tenant_id = ? ORDER BY created_at ASC`,
    [tenantId],
  );
}

export async function createTenant(input: {
  name: string;
  ownerSub: string;
  ownerEmail?: string | null;
  ownerName?: string | null;
  planId?: string;
  cif?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  dedicated?: boolean;
  /** Only superadmin may create a workspace directly on a paid plan. */
  allowPaidPlan?: boolean;
}): Promise<TenantRow> {
  await ensureSchema();
  const planId = input.planId ?? "free";
  const plan = await getPlan(planId);
  if (!plan) throw new Error("Plan no válido");
  if (plan.price_cents > 0 && !input.allowPaidPlan) {
    throw new Error(
      "Los planes de pago se activan desde Plan y facturación, no al crear el espacio.",
    );
  }

  const id = newId("t");
  const slug = await uniqueSlug(input.name);
  const now = new Date().toISOString();

  let d1Mode: "shared" | "dedicated" = "shared";
  let d1Id: string | null = null;
  let d1Name: string | null = null;

  if (input.dedicated) {
    const db = await createDedicatedDatabase(input.name, id);
    d1Mode = "dedicated";
    d1Id = db.id;
    d1Name = db.name;
  }

  await run(
    `INSERT INTO tenants (id, slug, name, legal_name, cif, email, phone, address, plan_id, status, owner_sub,
       brand_color, brand_accent, logo_text, d1_mode, d1_id, d1_name, contracts_month, usage_period, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, '#0d3b4f', '#c85a2b', ?, ?, ?, ?, 0, ?, ?, ?)`,
    [
      id,
      slug,
      input.name,
      input.name,
      input.cif ?? null,
      input.email ?? input.ownerEmail ?? null,
      input.phone ?? null,
      input.address ?? null,
      planId,
      input.ownerSub,
      input.name,
      d1Mode,
      d1Id,
      d1Name,
      currentPeriod(),
      now,
      now,
    ],
  );

  await run(
    `INSERT INTO memberships (id, tenant_id, user_sub, role, name, email, created_at)
     VALUES (?, ?, ?, 'owner', ?, ?, ?)`,
    [newId("mem"), id, input.ownerSub, input.ownerName ?? null, input.ownerEmail ?? null, now],
  );

  const tenantDb = new TenantDatabase({ id, name: input.name, d1_mode: d1Mode, d1_id: d1Id });
  await tenantDb.ensure();

  const created = await getTenant(id);
  if (!created) throw new Error("No se pudo crear el espacio de trabajo");
  return created;
}

/** Lo que el webhook y el checkout escriben en un espacio, separado por modo. */
export type TenantBillingPatch = Partial<
  Pick<
    TenantRow,
    | "plan_id"
    | "subscription_status"
    | "current_period_end"
    | "stripe_customer_id"
    | "stripe_subscription_id"
    | "stripe_test_customer_id"
    | "stripe_test_subscription_id"
    | "billing_interval"
  >
>;

export async function updateTenant(
  id: string,
  patch: Partial<
    Pick<
      TenantRow,
      | "name"
      | "legal_name"
      | "cif"
      | "email"
      | "phone"
      | "address"
      | "plan_id"
      | "status"
      | "brand_color"
      | "brand_accent"
      | "logo_text"
      | "subscription_status"
      | "stripe_customer_id"
      | "stripe_subscription_id"
      | "stripe_test_customer_id"
      | "stripe_test_subscription_id"
      | "current_period_end"
      | "billing_interval"
      | "plan_granted_at"
      | "plan_granted_by"
      | "plan_granted_note"
    >
  >,
): Promise<void> {
  const entries = Object.entries(patch).filter(([, value]) => value !== undefined);
  if (!entries.length) return;
  const fields = entries.map(([key]) => `${key} = ?`).join(", ");
  await run(`UPDATE tenants SET ${fields}, updated_at = ? WHERE id = ?`, [
    ...entries.map(([, value]) => value),
    new Date().toISOString(),
    id,
  ]);
}

export async function addMember(
  tenantId: string,
  userSub: string,
  role: "owner" | "admin" | "agent",
  name?: string | null,
  email?: string | null,
  officeId?: string | null,
  scope: PortfolioScope = "all",
): Promise<void> {
  await run(
    `INSERT INTO memberships (id, tenant_id, user_sub, role, name, email, office_id, scope, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(tenant_id, user_sub) DO UPDATE SET role = excluded.role, office_id = excluded.office_id, scope = excluded.scope`,
    [
      newId("mem"),
      tenantId,
      userSub,
      role,
      name ?? null,
      email ?? null,
      officeId ?? null,
      scope,
      new Date().toISOString(),
    ],
  );
}

/** Offices of one workspace (multi-sede). */
export async function listOffices(tenantId: string): Promise<OfficeRow[]> {
  await ensureSchema();
  return all<OfficeRow>(`SELECT * FROM offices WHERE tenant_id = ? ORDER BY name ASC`, [tenantId]);
}

export async function createOffice(
  tenantId: string,
  name: string,
  address: string | null,
): Promise<OfficeRow> {
  await ensureSchema();
  const row: OfficeRow = {
    id: newId("off"),
    tenant_id: tenantId,
    name,
    address,
    created_at: new Date().toISOString(),
  };
  await run(`INSERT INTO offices (id, tenant_id, name, address, created_at) VALUES (?, ?, ?, ?, ?)`, [
    row.id,
    row.tenant_id,
    row.name,
    row.address,
    row.created_at,
  ]);
  return row;
}

/** Assigns a member to an office and decides whether they see everything. */
export async function updateMemberAccess(
  tenantId: string,
  userSub: string,
  access: { officeId: string | null; scope: PortfolioScope },
): Promise<void> {
  await run(
    `UPDATE memberships SET office_id = ?, scope = ? WHERE tenant_id = ? AND user_sub = ? AND role <> 'owner'`,
    [access.officeId, access.scope, tenantId, userSub],
  );
}

export async function removeMember(tenantId: string, userSub: string): Promise<void> {
  await run(`DELETE FROM memberships WHERE tenant_id = ? AND user_sub = ? AND role <> 'owner'`, [
    tenantId,
    userSub,
  ]);
}

/** Increments the monthly contract counter, resetting it when the month changes. */
export async function consumeContract(tenantId: string): Promise<number> {
  const tenant = await getTenant(tenantId);
  if (!tenant) throw new Error("Cuenta no encontrada");
  const period = currentPeriod();
  const nextCount = tenant.usage_period === period ? tenant.contracts_month + 1 : 1;
  await run(`UPDATE tenants SET contracts_month = ?, usage_period = ?, updated_at = ? WHERE id = ?`, [
    nextCount,
    period,
    new Date().toISOString(),
    tenantId,
  ]);
  return nextCount;
}

/** Resuelve la cuenta que un integrador identifica por su `external_id`. */
export async function getTenantByExternalId(externalId: string): Promise<TenantRow | null> {
  const id = externalId.trim();
  if (!id) return null;
  await ensureSchema();
  return one<TenantRow>(`SELECT * FROM tenants WHERE external_id = ?`, [id]);
}

export async function contractsThisMonth(tenant: TenantRow): Promise<number> {
  return tenant.usage_period === currentPeriod() ? tenant.contracts_month : 0;
}

export function tenantDb(tenant: TenantRow): TenantDatabase {
  return new TenantDatabase({
    id: tenant.id,
    name: tenant.name,
    d1_mode: tenant.d1_mode,
    d1_id: tenant.d1_id,
  });
}

export async function tenantPlan(tenant: TenantRow): Promise<Plan> {
  const plan = await getPlan(tenant.plan_id);
  if (!plan) throw new Error("Plan del cliente no encontrado");
  return plan;
}

export async function platformStats() {
  await ensureSchema();
  const totals = await one<{
    tenants: number;
    users: number;
    contracts: number;
    signed: number;
  }>(
    `SELECT
      (SELECT COUNT(*) FROM tenants) AS tenants,
      (SELECT COUNT(*) FROM memberships) AS users,
      (SELECT COALESCE(SUM(contracts_month), 0) FROM tenants) AS contracts,
      (SELECT COUNT(*) FROM signature_events WHERE status = 'signed') AS signed`,
  );
  const byPlan = await all<{ plan_id: string; count: number }>(
    `SELECT plan_id, COUNT(*) AS count FROM tenants GROUP BY plan_id`,
  );
  const revenue = await one<{ mrr: number }>(
    `SELECT COALESCE(SUM(p.price_cents), 0) AS mrr
     FROM tenants t JOIN plans p ON p.id = t.plan_id
     WHERE t.status = 'active' AND t.subscription_status IN ('active', 'trialing', 'verified')`,
  );
  return {
    tenants: Number(totals?.tenants ?? 0),
    users: Number(totals?.users ?? 0),
    contracts: Number(totals?.contracts ?? 0),
    signed: Number(totals?.signed ?? 0),
    mrr: Number(revenue?.mrr ?? 0),
    byPlan: byPlan.map((row) => ({ plan: row.plan_id, count: Number(row.count) })),
  };
}
