import assert from "node:assert/strict";
import test from "node:test";

import { all, run } from "../lib/db";
import { getAppEnv } from "../lib/env";
import { decryptJson, getIntegrationSecrets, saveIntegration } from "../lib/integrations";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv();

const ENV_KEY = "clave-de-entorno-de-prueba-para-la-migracion";

test("la clave de entorno migra las credenciales cifradas con la clave local", async () => {
  await saveIntegration("mailjet", { api_key: "k-1", secret_key: "s-1" }, "test", true);

  const env = await getAppEnv();
  assert.equal(env.INTEGRATIONS_ENCRYPTION_KEY, undefined);

  // Se define el secreto del Worker después de haber guardado credenciales.
  env.INTEGRATIONS_ENCRYPTION_KEY = ENV_KEY;

  const migrated = await getIntegrationSecrets("mailjet");
  assert.deepEqual(migrated, { api_key: "k-1", secret_key: "s-1" });

  const rows = await all<{ cipher: string }>(`SELECT cipher FROM integrations WHERE id = ?`, ["mailjet"]);
  assert.equal(rows.length, 1);

  // Ya está reescrito con la clave nueva: sin ella el ciphertext no se abre.
  delete env.INTEGRATIONS_ENCRYPTION_KEY;
  assert.equal(await decryptJson(rows[0].cipher), null);

  env.INTEGRATIONS_ENCRYPTION_KEY = ENV_KEY;
  assert.deepEqual(await decryptJson(rows[0].cipher), { api_key: "k-1", secret_key: "s-1" });
});

test("sin clave de entorno, la clave local sigue sirviendo", async () => {
  const env = await getAppEnv();
  delete env.INTEGRATIONS_ENCRYPTION_KEY;
  await saveIntegration("cloudflare", { api_token: "cf-1" }, "test", true);
  assert.deepEqual(await getIntegrationSecrets("cloudflare"), { api_token: "cf-1" });
});

test("no sobrescribe credenciales que la clave actual no puede descifrar", async () => {
  const env = await getAppEnv();
  delete env.INTEGRATIONS_ENCRYPTION_KEY;
  await saveIntegration("stripe", { secret_key: "sk-antigua" }, "test", true);

  // Se pierde la clave local: las credenciales guardadas dejan de abrirse.
  await run(`DELETE FROM meta WHERE key = 'integrations_local_key'`);

  await assert.rejects(
    () => saveIntegration("stripe", { secret_key: "sk-nueva" }, "test", true),
    /No se pudieron descifrar/,
  );
  const rows = await all<{ cipher: string }>(`SELECT cipher FROM integrations WHERE id = ?`, ["stripe"]);
  assert.equal(await decryptJson(rows[0].cipher), null);
});
