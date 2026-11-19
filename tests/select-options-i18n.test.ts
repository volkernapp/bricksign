import assert from "node:assert/strict";
import test from "node:test";

import { CONTRACT_TYPES } from "../lib/contracts";
import { renderContractHtml } from "../lib/contract-doc";
import { CHOICE_KEYS, localizeChoice } from "../lib/doc-values";
import { contractValues } from "./fixtures/contract-values";

/**
 * Campos `select` que no pasan por `CHOICES` / `CHOICE_KEYS` porque no se
 * imprimen en el contrato: solo alimentan validación y expediente. Si algún día
 * se imprimen, hay que quitarlos de aquí, traducir sus opciones y añadirlos a
 * `CHOICE_KEYS`.
 */
const NOT_PRINTED_FIELDS = new Set([
  "arrendador_titularidad",
  "cedula_habitabilidad",
  "documentacion",
  "entrega_llaves",
  "gastos",
  "prorroga_obligatoria",
]);

/**
 * Campos `select` que sí se imprimen pero se resuelven por otra vía:
 *  - `comunidad_autonoma`: la traduce `comunidadLabel` con la variante;
 *  - `idioma_contrato`: es el propio selector de idioma;
 *  - `inmueble_propiedad_horizontal`, `propietario_reside`, `seguro_arrendatario`,
 *    `incumplimiento`: el renderizador compara el valor castellano y redacta la
 *    cláusula ya traducida;
 *  - `arras_tipo`, `financiacion`: el renderizador los traduce con
 *    `localizeChoice` después de comparar el valor castellano.
 * En todos ellos añadirlos a `CHOICE_KEYS` rompería la comparación, porque
 * `withLocalizedChoices` sustituiría el valor antes de leerlo.
 */
const TRANSLATED_ELSEWHERE_FIELDS = new Set([
  "arras_tipo",
  "comunidad_autonoma",
  "financiacion",
  "idioma_contrato",
  "incumplimiento",
  "inmueble_propiedad_horizontal",
  "propietario_reside",
  "seguro_arrendatario",
]);

/** Números y letras de certificado energético: se leen igual en los tres idiomas. */
const NEUTRAL_OPTION = /^(?:\d+|[A-G])$/;

const CHOICE_KEY_SET = new Set<string>(CHOICE_KEYS);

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

const render = (type: (typeof CONTRACT_TYPES)[number], values: Record<string, string>) =>
  renderContractHtml({
    type,
    values,
    tenant,
    contractId: "c1234567-0000-0000-0000-000000000000",
    createdAt: "2026-01-01T10:00:00.000Z",
    signatures: [],
  });

/** Marca única e inválida como opción: si aparece en el HTML, el campo se imprime. */
const sentinel = (field: string) => `ZQX${field.toUpperCase().replace(/_/g, "")}ZQX`;

test("every select option printed in the document is translated", () => {
  const seenFields = new Set<string>();
  const untranslated: string[] = [];
  const unkeyed = new Set<string>();

  for (const type of CONTRACT_TYPES) {
    for (const section of type.sections) {
      for (const field of section.fields) {
        if (field.type !== "select") continue;
        seenFields.add(field.name);
        if (NOT_PRINTED_FIELDS.has(field.name)) continue;
        if (TRANSLATED_ELSEWHERE_FIELDS.has(field.name)) continue;

        const options = field.options ?? [];
        // Una opción con traducción en `doc-values.ts` no basta: si el campo no
        // está en `CHOICE_KEYS`, `withLocalizedChoices` no lo mira y el valor
        // castellano llega tal cual al documento catalán o inglés.
        if (options.some((option) => !NEUTRAL_OPTION.test(option)) && !CHOICE_KEY_SET.has(field.name)) {
          unkeyed.add(field.name);
        }

        for (const option of options) {
          if (NEUTRAL_OPTION.test(option)) continue;
          if (!localizeChoice("ca", option) || !localizeChoice("en", option)) {
            untranslated.push(`${field.name}: ${option}`);
          }
        }
      }
    }
  }

  assert.ok(seenFields.size > 0, "no select fields found: the walk is broken");
  for (const field of [...NOT_PRINTED_FIELDS, ...TRANSLATED_ELSEWHERE_FIELDS]) {
    assert.ok(seenFields.has(field), `"${field}" is whitelisted but is not a select field`);
  }

  assert.deepEqual(
    [...unkeyed],
    [],
    `select fields printed without a CHOICE_KEYS entry:\n  ${[...unkeyed].join("\n  ")}`,
  );
  assert.deepEqual(
    untranslated,
    [],
    `select options without a translation in doc-values.ts:\n  ${untranslated.join("\n  ")}`,
  );
});

/**
 * La exención de `NOT_PRINTED_FIELDS` no debe tapar una fuga futura: si alguno
 * de esos campos empieza a imprimirse, el valor aparece en el documento y este
 * test lo delata. Se renderiza cada modelo en los tres idiomas con un valor
 * imposible en cada campo exento, para no depender del texto de las cláusulas.
 */
test("fields exempted as not printed never reach the document", () => {
  const control = "ZQXCONTROLIMPRESOZQX";
  for (const type of CONTRACT_TYPES) {
    assert.ok(
      render(type, { ...contractValues, inmueble_direccion: control }).includes(control),
      `${type.id}: harness broken, a printed value did not reach the document`,
    );
  }

  const leaked: string[] = [];
  for (const type of CONTRACT_TYPES) {
    for (const language of [undefined, "Català", "English"] as const) {
      const values = { ...contractValues };
      if (language) values.idioma_contrato = language;
      const marks = new Map<string, string>();
      for (const field of NOT_PRINTED_FIELDS) {
        marks.set(field, sentinel(field));
        values[field] = sentinel(field);
      }

      const html = render(type, values);
      for (const [field, mark] of marks) {
        if (html.includes(mark)) leaked.push(`${type.id} (${language ?? "Castellano"}): ${field}`);
      }
    }
  }

  assert.deepEqual(
    leaked,
    [],
    `exempt fields now printed, translate their options and drop them from NOT_PRINTED_FIELDS:\n  ${leaked.join("\n  ")}`,
  );
});
