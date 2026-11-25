import assert from "node:assert/strict";
import test from "node:test";

import { all, ensureSchema, getDb } from "../lib/db";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv();

/** `plans` y `tenants` tal y como están en una instalación anterior (Live solo). */
const LEGACY_TABLES = `
CREATE TABLE plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tagline TEXT,
  price_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'EUR',
  interval TEXT NOT NULL DEFAULT 'month',
  max_contracts_month INTEGER NOT NULL DEFAULT 3,
  max_users INTEGER NOT NULL DEFAULT 1,
  qualified_signature INTEGER NOT NULL DEFAULT 0,
  branding INTEGER NOT NULL DEFAULT 0,
  api_access INTEGER NOT NULL DEFAULT 0,
  allowed_types TEXT NOT NULL DEFAULT '[]',
  features TEXT NOT NULL DEFAULT '[]',
  stripe_price_id TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  cost_note TEXT
);
CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  legal_name TEXT,
  cif TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  plan_id TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'active',
  owner_sub TEXT NOT NULL,
  brand_color TEXT NOT NULL DEFAULT '#0d3b4f',
  brand_accent TEXT NOT NULL DEFAULT '#c85a2b',
  logo_text TEXT,
  d1_mode TEXT NOT NULL DEFAULT 'shared',
  d1_id TEXT,
  d1_name TEXT,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  subscription_status TEXT,
  current_period_end TEXT,
  contracts_month INTEGER NOT NULL DEFAULT 0,
  usage_period TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

test("una base con datos de Live gana las columnas de Stripe por modo sin perder nada", async () => {
  const db = await getDb();
  await db.exec(LEGACY_TABLES);
  await db
    .prepare(`INSERT INTO plans (id, name, price_cents, stripe_price_id) VALUES ('premium', 'Premium', 1500, 'price_live_previo')`)
    .run();
  await db
    .prepare(
      `INSERT INTO tenants (id, slug, name, owner_sub, stripe_customer_id, stripe_subscription_id, created_at, updated_at)
       VALUES ('t_legacy', 'legacy', 'Legacy', 'user_legacy', 'cus_live_previo', 'sub_live_previo', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
    )
    .run();

  await ensureSchema();

  const planColumns = await all<{ name: string }>(`PRAGMA table_info(plans)`);
  assert.ok(planColumns.some((column) => column.name === "stripe_test_price_id"));
  const tenantColumns = await all<{ name: string }>(`PRAGMA table_info(tenants)`);
  assert.ok(tenantColumns.some((column) => column.name === "stripe_test_customer_id"));
  assert.ok(tenantColumns.some((column) => column.name === "stripe_test_subscription_id"));

  const plan = await all<{
    stripe_price_id: string | null;
    stripe_test_price_id: string | null;
  }>(`SELECT * FROM plans WHERE id = 'premium'`);
  assert.equal(plan[0]?.stripe_price_id, "price_live_previo", "el Price de Live se conserva");
  assert.equal(plan[0]?.stripe_test_price_id, null);

  const tenant = await all<{
    stripe_customer_id: string | null;
    stripe_subscription_id: string | null;
    stripe_test_customer_id: string | null;
    stripe_test_subscription_id: string | null;
  }>(`SELECT * FROM tenants WHERE id = 't_legacy'`);
  assert.equal(tenant[0]?.stripe_customer_id, "cus_live_previo", "los ids de Live se conservan");
  assert.equal(tenant[0]?.stripe_subscription_id, "sub_live_previo");
  assert.equal(tenant[0]?.stripe_test_customer_id, null);
  assert.equal(tenant[0]?.stripe_test_subscription_id, null);
});
