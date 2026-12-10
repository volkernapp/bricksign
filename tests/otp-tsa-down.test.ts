import assert from "node:assert/strict";
import test from "node:test";

import { sha256Hex } from "../lib/hash";
import { getSeal, signAsParty } from "../lib/signature-engine";
import { createTenant, tenantDb } from "../lib/tenants";
import { useTestEnv } from "./helpers/fake-env";

const originalFetch = globalThis.fetch;

/** Clave ECDSA P-256 efímera: la firma real necesita una clave de plataforma. */
async function testSigningKey(): Promise<string> {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ]);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  return Buffer.from(pkcs8).toString("base64");
}

async function pendingContract(token: string, otp: string) {
  const tenant = await createTenant({ name: "Prueba OTP", ownerSub: "user_1" });
  const db = tenantDb(tenant);
  const contractId = "c-otp";

  await db.create({
    id: contractId,
    type: "arras",
    status: "pending_signature",
    title: "Arras de prueba",
    data: "{}",
    doc_hash: null,
    created_by: "user_1",
    created_by_name: null,
    created_at: "2026-11-19T09:00:00.000Z",
    updated_at: "2026-11-19T09:00:00.000Z",
    signed_at: null,
    signature_provider: null,
    signature_ref: null,
  });

  await db.createSignatureRequest({
    id: "srq-otp",
    contract_id: contractId,
    role: "arrendatario",
    signer_name: "Jorge Ruiz",
    signer_email: "jorge@example.com",
    signer_doc: "12345678Z",
    doc_hash: "",
    token,
    token_hash: await sha256Hex(token),
    otp_hash: await sha256Hex(`${token}:${otp}`),
    attempts: 0,
    status: "pending",
    expires_at: "2027-01-01T00:00:00.000Z",
    created_at: "2026-11-19T09:00:00.000Z",
    signed_at: null,
    party_kind: "signer",
    signing_order: 1,
  });

  return { tenant, db, contractId };
}

test("con la TSA caída el flujo OTP no registra la firma", async () => {
  const signingKey = await testSigningKey();
  useTestEnv({ TSA_URL: "https://tsa.example.test/", SIGNING_PRIVATE_KEY: signingKey });
  const { tenant, db, contractId } = await pendingContract("token-otp", "123456");

  globalThis.fetch = async () => new Response("sin servicio", { status: 503 });

  try {
    const result = await signAsParty({
      tenantId: tenant.id,
      token: "token-otp",
      otp: "123456",
      consent: true,
      ip: "203.0.113.10",
      userAgent: "prueba",
    });

    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /sello de tiempo/i);
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.deepEqual(await db.listSignatures(contractId), []);
  assert.equal((await db.getSignatureRequestByToken(await sha256Hex("token-otp")))?.status, "pending");
  assert.equal((await db.get(contractId))?.status, "pending_signature");
  assert.equal(await getSeal(tenant.id, contractId), null);
});
