import assert from "node:assert/strict";
import test from "node:test";

import { TenantDatabase, type ContractStatus } from "../lib/tenant-db";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv();

const db = new TenantDatabase({ id: "t1", name: "Prueba", d1_mode: "shared", d1_id: null });

const contract = (id: string, status: ContractStatus) => ({
  id,
  type: "arras" as const,
  status,
  title: "Arras de prueba",
  data: "{}",
  doc_hash: null,
  created_by: "user_1",
  created_by_name: null,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  signed_at: null,
  signature_provider: null,
  signature_ref: null,
});

test("updateDraft rechaza un contrato con la solicitud de firma enviada", async () => {
  await db.create(contract("c-pending", "pending_signature"));

  await assert.rejects(
    db.updateDraft("c-pending", { title: "Otro título", data: '{"cambiado":true}' }),
    /solicitud de firma/i,
  );

  const stored = await db.get("c-pending");
  assert.equal(stored?.title, "Arras de prueba");
  assert.equal(stored?.data, "{}");
});

test("la sentencia UPDATE tampoco escribe si el estado cambió tras la lectura", async () => {
  await db.create(contract("c-race", "pending_signature"));
  const realGet = db.get.bind(db);
  // Lectura obsoleta: el guardián de la capa de datos deja pasar la edición y
  // es la condición del UPDATE la que impide el cambio.
  db.get = async (id: string) => {
    const row = await realGet(id);
    return row && id === "c-race" ? { ...row, status: "draft" as const } : row;
  };
  try {
    await db.updateDraft("c-race", { title: "No debe escribirse" });
  } finally {
    db.get = realGet;
  }

  const stored = await db.get("c-race");
  assert.equal(stored?.title, "Arras de prueba");
});

test("updateDraft sigue permitiendo un borrador", async () => {
  await db.create(contract("c-draft", "draft"));

  await db.updateDraft("c-draft", { title: "Título corregido", data: '{"precio":"1000"}' });

  const stored = await db.get("c-draft");
  assert.equal(stored?.title, "Título corregido");
  assert.equal(stored?.data, '{"precio":"1000"}');
});
