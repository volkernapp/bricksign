import assert from "node:assert/strict";
import test from "node:test";

import { volkernLeadBody } from "../lib/volkern";

test("el lead del plan Business llega al CRM con WhatsApp empresa y etiqueta", () => {
  const body = volkernLeadBody({
    nombre: "Ana Pérez",
    empresa: "Agencia Centro",
    email: "ana@example.test",
    telefono: "+34 600 000 000",
    notas: "Formulario de la web · banda Business / API",
    contextoProyecto: "Quiero saber precios del plan Business / API.",
  });

  assert.equal(body.nombre, "Ana Pérez");
  assert.equal(body.email, "ana@example.test");
  assert.equal(body.telefono, "+34 600 000 000");
  assert.equal(body.empresa, "Agencia Centro");
  assert.equal(body.canal, "web");
  assert.deepEqual(body.etiquetas, ["bricksign", "plan-business"]);
  assert.equal(body.contextoProyecto, "Quiero saber precios del plan Business / API.");
  assert.equal("estado" in body, false, "el CRM pone «nuevo» al crear y no mueve la etapa al actualizar");
});
