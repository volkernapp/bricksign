import "./helpers/module-alias";

import assert from "node:assert/strict";
import test from "node:test";

import { currentPeriod } from "../lib/db";
import { ensureSchema, nowIso, run } from "../lib/db";
import { createApiKey } from "../lib/api-keys";
import { useTestEnv } from "./helpers/fake-env";

import { POST } from "../app/api/v1/contracts/route";

useTestEnv();

async function insertTenant(
  id: string,
  contractsMonth: number,
): Promise<void> {
  const now = nowIso();
  await run(
    `INSERT INTO tenants (id, slug, name, plan_id, status, owner_sub, created_at, updated_at, contracts_month, usage_period)
     VALUES (?, ?, ?, 'free', 'active', ?, ?, ?, ?, ?)`,
    [id, id, id, `u_${id}`, now, now, contractsMonth, currentPeriod()],
  );
}

async function enableApiAccess(): Promise<void> {
  await run(`UPDATE plans SET api_access = 1 WHERE id = 'free'`);
}

test("POST /v1/contracts responde 402 si el plan no incluye el modelo", async () => {
  await ensureSchema();
  await enableApiAccess();
  await insertTenant("t_plan", 0);
  const account = await createApiKey("t_plan", "Clave", "u_t_plan");

  const request = new Request("https://bricksign.test/api/v1/contracts", {
    method: "POST",
    headers: {
      authorization: `Bearer ${account.key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ type: "arras", data: {} }),
  });

  const response = await POST(request);
  assert.equal(response.status, 402);
  const body = (await response.json()) as { code?: string };
  assert.equal(body.code, "plan_type");
});

test("POST /v1/contracts responde 429 con Retry-After si se agotó la cuota", async () => {
  await ensureSchema();
  await enableApiAccess();
  // El plan free admite 2 contratos al mes: se deja la cuota agotada.
  await insertTenant("t_quota", 2);
  const account = await createApiKey("t_quota", "Clave", "u_t_quota");

  const request = new Request("https://bricksign.test/api/v1/contracts", {
    method: "POST",
    headers: {
      authorization: `Bearer ${account.key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ type: "arrendamiento_vivienda", data: {} }),
  });

  const response = await POST(request);
  assert.equal(response.status, 429);
  assert.ok(Number(response.headers.get("Retry-After")) > 0);
  const body = (await response.json()) as { code?: string };
  assert.equal(body.code, "quota");
});