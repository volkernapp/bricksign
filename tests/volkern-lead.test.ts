import assert from "node:assert/strict";
import test from "node:test";

import { volkernLeadArguments } from "../lib/volkern";

test("el lead del plan Business llega al CRM con WhatsApp empresa y etiqueta", () => {
  const args = volkernLeadArguments({
    nombre: "Ana Pérez",
    empresa: "Agencia Centro",
    email: "ana@example.test",
    telefono: "+34 600 000 000",
    notas: "Formulario de la web · banda Business / API",
    contextoProyecto: "Quiero saber precios del plan Business / API.",
  });

  assert.equal(args.nombre, "Ana Pérez");
  assert.equal(args.email, "ana@example.test");
  assert.equal(args.telefono, "+34 600 000 000");
  assert.equal(args.empresa, "Agencia Centro");
  assert.equal(args.canal, "web");
  assert.equal(args.estado, "nuevo");
  assert.deepEqual(args.etiquetas, ["bricksign", "plan-business"]);
  assert.equal(args.contextoProyecto, "Quiero saber precios del plan Business / API.");
});
