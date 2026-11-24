import assert from "node:assert/strict";
import { pbkdf2Sync } from "node:crypto";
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

test("verifyPassword reproduce el hash encadenado de 210 000 iteraciones", async () => {
  // Cálculo independiente (node:crypto) del mismo esquema que guarda hashPassword:
  // 100 000 + 100 000 + 10 000 iteraciones, cada tramo con la salida anterior como sal.
  const salt = Buffer.from("0123456789abcdef");
  let block: Buffer = salt;
  for (const step of [100_000, 100_000, 10_000]) {
    block = pbkdf2Sync("contraseña-larga", block, step, 32, "sha256");
  }
  const stored = `pbkdf2$210000$${salt.toString("base64")}$${block.toString("base64")}`;

  assert.equal(await verifyPassword("contraseña-larga", stored), true);
  assert.equal(await verifyPassword("otra-contraseña", stored), false);
  // Un hash con otro total de iteraciones no valida: la cadena no es casual.
  assert.equal(await verifyPassword("contraseña-larga", stored.replace("$210000$", "$100000$")), false);
  // Tope defensivo al leer la base.
  assert.equal(await verifyPassword("contraseña-larga", stored.replace("$210000$", "$2000000$")), false);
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
