import assert from "node:assert/strict";
import test from "node:test";

import { sha256Hex } from "../lib/hash";
import { getSeal, prepareCertificateSigning, signAsPartyWithCertificate } from "../lib/signature-engine";
import { createTenant, tenantDb } from "../lib/tenants";
import { useTestEnv } from "./helpers/fake-env";

const originalFetch = globalThis.fetch;

/**
 * Firmar de verdad exige un certificado que encadene hasta la FNMT, y esas
 * claves no están disponibles: se sustituye solo la verificación del CMS.
 */
const cades = require("../lib/cades") as {
  verifyCadesSignature: (typeof import("../lib/cades"))["verifyCadesSignature"];
};

test("con la TSA caída no se registra la firma aunque el CMS sea válido", async () => {
  useTestEnv({ TSA_URL: "https://tsa.example.test/" });
  const tenant = await createTenant({ name: "Prueba TSA", ownerSub: "user_1" });
  const db = tenantDb(tenant);
  const contractId = "c-tsa";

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

  const token = "token-de-prueba";
  await db.createSignatureRequest({
    id: "srq-1",
    contract_id: contractId,
    role: "arrendatario",
    signer_name: "Jorge Ruiz",
    signer_email: "jorge@example.com",
    signer_doc: "12345678Z",
    doc_hash: "",
    token,
    token_hash: await sha256Hex(token),
    otp_hash: "",
    attempts: 0,
    status: "pending",
    expires_at: "2027-01-01T00:00:00.000Z",
    created_at: "2026-11-19T09:00:00.000Z",
    signed_at: null,
    party_kind: "signer",
    signing_order: 1,
  });

  const prepared = await prepareCertificateSigning(tenant.id, token);
  if (!prepared.payload || !prepared.payloadHash) throw new Error(prepared.error);

  const realVerify = cades.verifyCadesSignature;
  cades.verifyCadesSignature = async () => ({
    ok: true,
    subject: "JORGE RUIZ",
    nif: "12345678Z",
    issuer: "AC de prueba",
    serial: "1",
    notBefore: "2026-01-01T00:00:00.000Z",
    notAfter: "2027-01-01T00:00:00.000Z",
    signedAt: "2026-11-19T10:00:00.000Z",
    digest: "SHA-256",
  });
  globalThis.fetch = async () => new Response("sin servicio", { status: 503 });

  try {
    const result = await signAsPartyWithCertificate({
      tenantId: tenant.id,
      token,
      payloadHash: prepared.payloadHash,
      signatureBase64: "AQID",
      consent: true,
      ip: "203.0.113.10",
      userAgent: "prueba",
    });

    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /sello de tiempo/i);
  } finally {
    cades.verifyCadesSignature = realVerify;
    globalThis.fetch = originalFetch;
  }

  assert.deepEqual(await db.listSignatures(contractId), []);
  assert.equal((await db.getSignatureRequestByToken(await sha256Hex(token)))?.status, "pending");
  assert.equal((await db.get(contractId))?.status, "pending_signature");
  assert.equal(await getSeal(tenant.id, contractId), null);
});
