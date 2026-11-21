import assert from "node:assert/strict";
import test from "node:test";

import {
  consumeCode,
  hashPassword,
  issueCode,
  registerAccount,
  verifyPassword,
} from "../lib/accounts";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv();

test("la contraseña se guarda con sal y se verifica", async () => {
  const hash = await hashPassword("una-contraseña-larga");
  assert.match(hash, /^pbkdf2\$\d+\$[^$]+\$[^$]+$/);
  assert.equal(await hashPassword("una-contraseña-larga") === hash, false);
  assert.equal(await verifyPassword("una-contraseña-larga", hash), true);
  assert.equal(await verifyPassword("otra-contraseña-larga", hash), false);
  assert.equal(await verifyPassword("cualquiera", null), false);
});

test("el alta normaliza el email, exige longitud y rechaza duplicados", async () => {
  const short = await registerAccount({ email: "corta@example.com", password: "corta" });
  assert.deepEqual(short, { ok: false, error: "password" });

  const first = await registerAccount({
    email: "Ana@Example.com",
    name: "Ana",
    password: "contraseña-larga",
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.account.email, "ana@example.com");
  assert.equal(first.account.email_verified_at, null);

  const again = await registerAccount({ email: "ana@example.com", password: "otra-contraseña" });
  assert.deepEqual(again, { ok: false, error: "existe" });
});

test("el código es de un solo uso y falla con otro", async () => {
  await registerAccount({ email: "codigo@example.com", password: "contraseña-larga" });
  const issued = await issueCode("codigo@example.com", "verify");
  assert.equal(issued.ok, true);
  if (!issued.ok) return;

  const wrong = issued.code === "000000" ? "111111" : "000000";
  assert.equal(await consumeCode("codigo@example.com", "verify", wrong), false);
  assert.equal(await consumeCode("codigo@example.com", "verify", issued.code), true);
  assert.equal(await consumeCode("codigo@example.com", "verify", issued.code), false);
});

test("no se emiten dos códigos seguidos para el mismo email", async () => {
  await registerAccount({ email: "rate@example.com", password: "contraseña-larga" });
  const first = await issueCode("rate@example.com", "reset");
  assert.equal(first.ok, true);
  const second = await issueCode("rate@example.com", "reset");
  assert.deepEqual(second, { ok: false, error: "rate" });
});
