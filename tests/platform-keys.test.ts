import assert from "node:assert/strict";
import test from "node:test";

import { authenticateApiRequest, createApiKey, isTenantCaller } from "../lib/api-keys";
import { all, ensureSchema, nowIso, run } from "../lib/db";
import {
  authenticatePlatformKey,
  createPlatformKey,
  listPlatformKeys,
  MAX_ACTIVE_PLATFORM_KEYS,
  recordPlatformUse,
  revokePlatformKey,
} from "../lib/platform-keys";
import { tenantPlan } from "../lib/tenants";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv();

function bearer(token: string): Request {
  return new Request("https://bricksign.test/v1/plans", {
    headers: { authorization: `Bearer ${token}` },
  });
}

/** Libera el cupo de claves activas entre pruebas. */
async function revokeAll(): Promise<void> {
  await ensureSchema();
  await run(`UPDATE platform_keys SET revoked_at = ? WHERE revoked_at IS NULL`, [nowIso()]);
}

async function insertTenant(id: string, externalId: string | null): Promise<void> {
  const now = nowIso();
  await run(
    `INSERT INTO tenants (id, slug, name, plan_id, status, owner_sub, created_at, updated_at, external_id)
     VALUES (?, ?, ?, 'free', 'active', ?, ?, ?, ?)`,
    [id, id, id, `u_${id}`, now, now, externalId],
  );
}

test("crea la clave, la guarda hasheada y la autentica", async () => {
  await revokeAll();
  const created = await createPlatformKey("Volkern");
  assert.equal(created.ok, true);
  if (!created.ok) return;

  assert.ok(created.key.startsWith("bs_platform_"));
  const row = (await listPlatformKeys()).find((item) => item.id === created.row.id);
  assert.ok(row, "la clave queda guardada");
  assert.equal(row.hash === created.key, false, "no se guarda el secreto");
  assert.equal(row.hash.length, 64);
  assert.equal(row.prefix, created.key.slice(0, 20));

  assert.equal((await authenticatePlatformKey(bearer(created.key)))?.id, created.row.id);
  assert.equal(await authenticatePlatformKey(bearer("bs_platform_desconocida")), null);
  assert.equal(await authenticatePlatformKey(bearer("bs_live_de_cuenta")), null);
});

test("rechaza una clave sin nombre", async () => {
  await revokeAll();
  const before = (await listPlatformKeys()).length;
  const created = await createPlatformKey("   ");
  assert.equal(created.ok, false);
  if (!created.ok) assert.equal(created.error, "nombre");
  assert.equal((await listPlatformKeys()).length, before, "no guarda nada");
});

test("una clave revocada deja de valer", async () => {
  await revokeAll();
  const created = await createPlatformKey("Volkern");
  assert.equal(created.ok, true);
  if (!created.ok) return;

  await revokePlatformKey(created.row.id);
  assert.equal(await authenticatePlatformKey(bearer(created.key)), null);
});

test("admite dos claves activas y rechaza la tercera", async () => {
  await revokeAll();
  assert.equal(MAX_ACTIVE_PLATFORM_KEYS, 2);
  assert.equal((await createPlatformKey("Rotación A")).ok, true);
  assert.equal((await createPlatformKey("Rotación B")).ok, true);

  const third = await createPlatformKey("Rotación C");
  assert.equal(third.ok, false);
  if (!third.ok) assert.equal(third.error, "limite");

  const first = (await listPlatformKeys()).find((row) => row.name === "Rotación A");
  assert.ok(first);
  await revokePlatformKey(first.id);
  assert.equal((await createPlatformKey("Rotación C")).ok, true, "tras revocar cabe otra");
});

test("el uso queda registrado con la cuenta y la fecha", async () => {
  await revokeAll();
  const created = await createPlatformKey("Volkern");
  assert.equal(created.ok, true);
  if (!created.ok) return;
  await insertTenant("t_volkern", "volkern_1");

  await recordPlatformUse({
    keyId: created.row.id,
    tenantId: "t_volkern",
    route: "/v1/accounts/volkern_1/entitlements",
  });

  const [use] = await all<{ tenant_id: string; route: string; created_at: string }>(
    `SELECT tenant_id, route, created_at FROM platform_key_usage WHERE key_id = ?`,
    [created.row.id],
  );
  assert.equal(use.tenant_id, "t_volkern");
  assert.equal(use.route, "/v1/accounts/volkern_1/entitlements");
  assert.ok(Date.parse(use.created_at) > 0);

  const row = (await listPlatformKeys()).find((item) => item.id === created.row.id);
  assert.ok(row?.last_used_at, "se guarda la última vez que se usó");
});

test("la clave de plataforma salta api_access y la de cuenta no", async () => {
  await revokeAll();
  const created = await createPlatformKey("Volkern");
  assert.equal(created.ok, true);
  if (!created.ok) return;
  await insertTenant("t_cuenta", null);
  const account = await createApiKey("t_cuenta", "Clave de la cuenta", "u_t_cuenta");

  const platform = await authenticateApiRequest(bearer(created.key));
  const tenant = await authenticateApiRequest(bearer(account.key));
  assert.equal(platform?.kind, "platform");
  assert.equal(tenant?.kind, "tenant");
  if (!platform || tenant?.kind !== "tenant") return;

  assert.equal(isTenantCaller(platform), false);
  assert.equal(isTenantCaller(tenant), true);
  // El plan gratuito no incluye API: la clave de cuenta se quedaría en 403.
  assert.equal(Boolean((await tenantPlan(tenant.tenant)).api_access), false);
});
