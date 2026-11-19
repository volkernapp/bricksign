import assert from "node:assert/strict";
import test from "node:test";

import { INTERMEDIATE_CAS_PEM, TRUSTED_ROOTS_PEM } from "../lib/fnmt-trust";
import { certificateFromPem, validateCertificateChain } from "../lib/x509";

/** AC FNMT Usuarios, emitida por la raíz FNMT-RCM. */
const userCa = certificateFromPem(INTERMEDIATE_CAS_PEM[0].pem);
const signingTime = new Date("2026-11-19T10:00:00.000Z");

const rootByLabel = (label: string) => {
  const root = TRUSTED_ROOTS_PEM.find((item) => item.label === label);
  assert.ok(root, `no está la raíz ${label}`);
  return certificateFromPem(root.pem);
};

test("acepta una cadena que llega a una raíz incrustada", async () => {
  const result = await validateCertificateChain(userCa, [], signingTime, {
    roots: [rootByLabel("FNMT-RCM")],
  });

  assert.equal(result.ok, true, result.error);
  assert.equal(result.chain?.length, 2);
  assert.match(result.rootLabel ?? "", /FNMT/);
});

test("rechaza una cadena que no llega a una raíz de confianza", async () => {
  // La raíz del DNIe es de confianza, pero no emitió esta cadena: la AC de la
  // FNMT no puede encadenar hasta ella.
  const result = await validateCertificateChain(userCa, [], signingTime, {
    roots: [rootByLabel("DNIe")],
  });

  assert.equal(result.ok, false);
  assert.equal(result.root, undefined);
});
