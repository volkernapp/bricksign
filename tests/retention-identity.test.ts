import assert from "node:assert/strict";
import test from "node:test";

import { all, ensureSchema } from "../lib/db";
import { runRetention } from "../lib/retention";
import { tenantDb, type TenantRow } from "../lib/tenants";
import { useTestEnv } from "./helpers/fake-env";

const tenant = {
  id: "t1",
  name: "Prueba",
  d1_mode: "shared",
  d1_id: null,
} as TenantRow;

test("la purga borra las imágenes de identidad del expediente", async () => {
  const { files } = useTestEnv();
  await ensureSchema();

  const db = tenantDb(tenant);
  await db.create({
    id: "c-old",
    type: "arras",
    status: "signed",
    title: "Arras caducadas",
    data: "{}",
    doc_hash: null,
    created_by: "user_1",
    created_by_name: null,
    created_at: "2020-01-01T00:00:00.000Z",
    updated_at: "2020-01-01T00:00:00.000Z",
    signed_at: null,
    signature_provider: null,
    signature_ref: null,
  });

  const keys = [
    "identity/t1/c-old/check1/front.jpg",
    "identity/t1/c-old/check1/back.jpg",
    "identity/t1/c-old/check1/selfie.jpg",
  ];
  await db.createIdentityCheck({
    id: "check1",
    contract_id: "c-old",
    request_id: null,
    signer_name: "Jorge Ruiz",
    signer_email: "jorge@example.com",
    signer_doc: null,
    doc_type: "dni",
    front_key: keys[0],
    back_key: keys[1],
    selfie_key: keys[2],
    status: "verified",
    notes: null,
    created_at: "2020-01-01T00:00:00.000Z",
    reviewed_by: null,
    reviewed_at: null,
  });
  for (const key of keys) await files.put(key, new Uint8Array([1, 2, 3]));

  const result = await runRetention(tenant);

  assert.equal(result.deleted, 1);
  assert.deepEqual(files.keys(), []);
  assert.equal(await db.get("c-old"), null);
  assert.deepEqual(await db.listIdentityChecks("c-old"), []);

  const log = await all<{ type: string }>(
    `SELECT type FROM retention_log WHERE contract_id = ?`,
    ["c-old"],
  );
  assert.deepEqual(log.map((row) => row.type).sort(), ["arras", "identidad"]);
});
