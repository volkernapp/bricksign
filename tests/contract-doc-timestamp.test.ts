import assert from "node:assert/strict";
import test from "node:test";

import { CONTRACT_TYPES } from "../lib/contracts";
import { renderContractHtml } from "../lib/contract-doc";
import type { SignatureRow } from "../lib/tenant-db";
import { contractValues } from "./fixtures/contract-values";

const tenant = {
  id: "tenant_timestamp",
  slug: "timestamp",
  name: "BrickSign Test",
  legal_name: "BrickSign Test SL",
  cif: "B12345678",
  email: "test@example.com",
  phone: "+34 600 000 000",
  address: "Calle Mayor 1, 08001 Barcelona",
} as Parameters<typeof renderContractHtml>[0]["tenant"];

const contractId = "c1234567-0000-0000-0000-000000000000";
const createdAt = "2026-01-01T10:00:00.000Z";
const model = CONTRACT_TYPES.find((type) => type.id === "arrendamiento_vivienda")!;

/** Signers of the landlord and tenant blocks in the shared fixture. */
const LANDLORD = contractValues.arrendador_nombre;
const TENANT = contractValues.arrendatario_nombre;

const TSA = "Autoridad de Certificación FNMT-RCM";
const POLICY = "1.3.6.1.4.1.57448.3.1";
const STAMP_TIME = "2026-02-03T09:15:00.000Z";
const DOC_HASH = "a".repeat(64);
const CHAIN_HASH = "b".repeat(64);

/** Evidence as both signing flows store it. */
type StampEvidence = {
  timestamped: boolean;
  timestamp?: { tsa: string; time: string; serial: string; policy: string; chain_valid: boolean } | null;
  timestamp_error?: string | null;
};

const stamped: StampEvidence = {
  timestamped: true,
  timestamp: { tsa: TSA, time: STAMP_TIME, serial: "0a1b2c", policy: POLICY, chain_valid: true },
};

/** Neither a signed OTP nor a certificate flow writes a stamp object without `timestamped`. */
const unstamped: Array<StampEvidence | null> = [
  { timestamped: false, timestamp: null, timestamp_error: null },
  { timestamped: false, timestamp: null, timestamp_error: "La TSA no respondió" },
  null,
];

function signature(signerName: string, evidence: StampEvidence | null): SignatureRow {
  return {
    id: `sig_${signerName.length}`,
    contract_id: contractId,
    role: "arrendador",
    signer_name: signerName,
    signer_email: "firmante@example.com",
    signer_doc: "12345678Z",
    method: "otp",
    provider: "bricksign",
    provider_ref: null,
    doc_hash: DOC_HASH,
    evidence: evidence ? JSON.stringify(evidence) : null,
    status: "signed",
    prev_hash: null,
    hash: CHAIN_HASH,
    created_at: STAMP_TIME,
    completed_at: STAMP_TIME,
  };
}

const render = (signatures: SignatureRow[], language?: string) =>
  renderContractHtml({
    type: model,
    values: language ? { ...contractValues, idioma_contrato: language } : contractValues,
    tenant,
    contractId,
    createdAt,
    signatures,
  });

/** Text of the timestamp line inside a signature block, if it is there. */
function stampLine(html: string, label: string): string | null {
  const match = html.match(new RegExp(`<br/>${label}: ([^<]*)</p>`));
  return match ? match[1] : null;
}

/** The evidence paragraph prints the document and chained hashes. */
function assertEvidenceRendered(html: string): void {
  assert.ok(html.includes(`${DOC_HASH.slice(0, 32)}…`), "the signature block must print its document hash");
  assert.ok(html.includes(`${CHAIN_HASH.slice(0, 32)}…`), "the signature block must print its chained hash");
}

const LANGS = [
  { language: undefined, label: "Sello de tiempo", locale: "es-ES", policyWord: "política" },
  { language: "Català", label: "Segell de temps", locale: "ca-ES", policyWord: "política" },
  { language: "English", label: "Timestamp", locale: "en-GB", policyWord: "policy" },
] as const;

test("the signed document shows the timestamp of a stamped signature in every language", () => {
  for (const lang of LANGS) {
    const html = render([signature(LANDLORD, stamped)], lang.language);

    assert.equal(
      stampLine(html, lang.label),
      `${TSA} · ${new Date(STAMP_TIME).toLocaleString(lang.locale)} · ${lang.policyWord} ${POLICY}`,
      `${lang.label}: the timestamp line must carry the TSA, the stamp time and the policy`,
    );
  }
});

test("a signature without a stamp shows no timestamp line", () => {
  for (const lang of LANGS) {
    for (const evidence of unstamped) {
      const html = render([signature(LANDLORD, evidence)], lang.language);

      assert.equal(stampLine(html, lang.label), null, `${lang.label}: no stamp, no timestamp line`);
      assertEvidenceRendered(html);
    }
  }
});

test("only the stamped signature gets the timestamp line", () => {
  const html = render([signature(LANDLORD, stamped), signature(TENANT, null)]);

  assert.equal((html.match(/class="sig-evidence"/g) ?? []).length, 2, "both signers need their evidence block");
  assert.equal((html.match(/<br\/>Sello de tiempo: /g) ?? []).length, 1, "only the stamped signer gets the line");
});
