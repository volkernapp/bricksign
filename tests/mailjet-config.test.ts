import assert from "node:assert/strict";
import test from "node:test";

import { run } from "../lib/db";
import { getAppEnv } from "../lib/env";
import { saveIntegration } from "../lib/integrations";
import { mailjetConfig } from "../lib/mailjet";
import { useTestEnv } from "./helpers/fake-env";

useTestEnv();

test("sin secretos del Worker, Mailjet usa la integración guardada", async () => {
  await saveIntegration(
    "mailjet",
    { api_key: "k-db", secret_key: "s-db", from_email: "db@bricksign.es", from_name: "Desde la base" },
    "test",
    true,
  );

  const config = await mailjetConfig();
  assert.equal(config.configured, true);
  assert.equal(config.apiKey, "k-db");
  assert.equal(config.secretKey, "s-db");
  assert.equal(config.fromEmail, "db@bricksign.es");
  assert.equal(config.fromName, "Desde la base");
});

test("los secretos del Worker mandan sobre la integración guardada", async () => {
  const env = await getAppEnv();
  env.MAILJET_API_KEY = "k-env";
  env.MAILJET_SECRET_KEY = "s-env";
  env.EMAIL_SENDER = "env@bricksign.es";
  env.EMAIL_SENDER_NAME = "Desde el Worker";

  const config = await mailjetConfig();
  assert.equal(config.configured, true);
  assert.equal(config.apiKey, "k-env");
  assert.equal(config.secretKey, "s-env");
  assert.equal(config.fromEmail, "env@bricksign.es");
  assert.equal(config.fromName, "Desde el Worker");
});

test("sin remitente, las claves no bastan para enviar", async () => {
  const env = await getAppEnv();
  env.MAILJET_API_KEY = "k-env";
  env.MAILJET_SECRET_KEY = "s-env";
  delete env.EMAIL_SENDER;
  delete env.EMAIL_SENDER_NAME;
  await run(`DELETE FROM integrations`);

  const config = await mailjetConfig();
  assert.equal(config.configured, false);
  assert.equal(config.fromEmail, "");
});
