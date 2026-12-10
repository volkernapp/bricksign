import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { CONTRACT_TYPES } from "../lib/contracts";
import { renderContractHtml } from "../lib/contract-doc";
import { contractValues } from "./fixtures/contract-values";

const tenant = {
  id: "tenant_i18n",
  slug: "i18n",
  name: "BrickSign Test",
  legal_name: "BrickSign Test SL",
  cif: "B12345678",
  email: "test@example.com",
  phone: "+34 600 000 000",
  address: "Calle Mayor 1, 08001 Barcelona",
} as Parameters<typeof renderContractHtml>[0]["tenant"];

const contractId = "c1234567-0000-0000-0000-000000000000";
const createdAt = "2026-01-01T10:00:00.000Z";

const hash = (html: string) => createHash("sha256").update(html).digest("hex");

const render = (type: (typeof CONTRACT_TYPES)[number], language?: string) =>
  renderContractHtml({
    type,
    values: language ? { ...contractValues, idioma_contrato: language } : contractValues,
    tenant,
    contractId,
    createdAt,
    signatures: [],
  });

/**
 * Fingerprints of the rendered HTML, one per model and language. They pin the
 * full output: a change in any translation, layout or timestamp handling shows
 * up here, so a mismatch means the diff has to be reviewed on purpose.
 *
 * `es` predates CA/EN support and must never change, so contracts already
 * signed keep their fingerprint. `ca`/`en` are the current translations.
 */
const EXPECTED_HASHES: Record<"es" | "ca" | "en", Record<string, string>> = {
  es: {
    arrendamiento_vivienda: "18fb05998967521ed722297dacecbc78cfeaa7354f772bef91289fc7ce0b372f",
    arrendamiento_temporal: "e1f840d30616ee9b496bbc804fa4da3b8fad74351001ef9acf0dbcab28583c77",
    arrendamiento_habitacion: "bc06facaaef265a80669311b5ce5d52840c1e332322debccf5e73b57e7f96147",
    arras: "68a5144ca60f8c0ec310182f21c63168c53b1d4fc2b228247ebe07f9a73171b5",
    encargo_venta: "107277b3455e41b2dfe2d36df2433a66b78d77b1a804db40b1967b69e17dc5cc",
  },
  ca: {
    arrendamiento_vivienda: "4c87f7815229fdd9830719ca9fddc903b5d2fb7a7be8986efa8b63d32e2ab3e1",
    arrendamiento_temporal: "07d855d68b4b527fb30f2efdb5d693db09ba4bcd60b12bd7b0667b45e6daac0a",
    arrendamiento_habitacion: "40d37bdec7e0cae1512ec2098c69005fe7c0ff6719bc2d651f10b8c63032425e",
    arras: "d5716ab1f93ad9afe6a07e751f899c26d892c2e95bcd54b0a6680018b94e816a",
    encargo_venta: "07b86f485b9d2d05df4d5efe1321d744ea4a44669cb34064dc857c8f2249d906",
  },
  en: {
    arrendamiento_vivienda: "d67ec819e8dd00161534839816cdb7db2ee6d9577e8fa3aac238b3a8d4783546",
    arrendamiento_temporal: "92b6ef79b9c8e03e21420f783f1ccde2ecaa38ceff73b3a862596fff6b0a780e",
    arrendamiento_habitacion: "8d3893b4007237c597048d8b08bf620b5ef15fef8a2f4d12b1ab0e56c59c38e2",
    arras: "a0b6c86caa9b0d1928d4ec8389b5380a76a72310f0b63a48f54586f17aebfe6f",
    encargo_venta: "fc31fd4bd2f15780ac0ec1bc9623d2a9543acfdb9122c092c27ab25ad7ed81d8",
  },
};

test("every model keeps its pinned fingerprint in each language", () => {
  for (const type of CONTRACT_TYPES) {
    const spanish = hash(render(type));

    assert.equal(spanish, EXPECTED_HASHES.es[type.id], `${type.id}: the Spanish fingerprint must not change`);
    assert.equal(
      hash(render(type, "Castellano")),
      spanish,
      `${type.id}: "Castellano" must render exactly like a contract without the language field`,
    );
    assert.equal(hash(render(type, "Català")), EXPECTED_HASHES.ca[type.id], `${type.id}: the Catalan translation changed`);
    assert.equal(hash(render(type, "English")), EXPECTED_HASHES.en[type.id], `${type.id}: the English translation changed`);
  }
});
