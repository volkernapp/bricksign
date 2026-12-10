import assert from "node:assert/strict";
import test from "node:test";

import { all, ensureSchema, getDb, run } from "../lib/db";
import { getTenantByExternalId } from "../lib/tenants";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv();

/** `tenants` tal y como está en una instalación anterior, sin `external_id`. */
const LEGACY_TENANTS = `
CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  plan_id TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'active',
  owner_sub TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

test("una base antigua gana external_id, su índice único y resuelve la cuenta", async () => {
  const db = await getDb();
  await db.exec(LEGACY_TENANTS);
  await run(
    `INSERT INTO tenants (id, slug, name, owner_sub, created_at, updated_at)
     VALUES ('t_legacy', 'legacy', 'Legacy', 'user_legacy', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
  );

  await ensureSchema();

  const columns = await all<{ name: string }>(`PRAGMA table_info(tenants)`);
  assert.ok(columns.some((column) => column.name === "external_id"));

  const indexes = await all<{ name: string; unique: number }>(`PRAGMA index_list(tenants)`);
  const index = indexes.find((row) => row.name === "idx_tenants_external_id");
  assert.ok(index, "el índice existe");
  assert.equal(index.unique, 1, "el índice es único");

  // Las cuentas que ya existían se quedan sin id externo y no chocan entre sí.
  assert.equal(await getTenantByExternalId(""), null);
  assert.equal(await getTenantByExternalId("no_existe"), null);

  await run(`UPDATE tenants SET external_id = ? WHERE id = ?`, ["volkern_cmw1", "t_legacy"]);
  const tenant = await getTenantByExternalId("volkern_cmw1");
  assert.equal(tenant?.id, "t_legacy");
  assert.equal(tenant?.external_id, "volkern_cmw1");
});
