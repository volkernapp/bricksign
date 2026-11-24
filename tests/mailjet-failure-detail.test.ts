import assert from "node:assert/strict";
import test from "node:test";

import { mailjetFailureDetail } from "../lib/mailjet";

test("un remitente sin validar se muestra con el mensaje, el código y el campo", () => {
  const detail = mailjetFailureDetail({
    status: 400,
    statusText: "Bad Request",
    payload: {
      Messages: [
        {
          Status: "error",
          Errors: [
            {
              ErrorIdentifier: "8f3c1a",
              ErrorCode: "mj-0003",
              StatusCode: 400,
              ErrorMessage: "Sender email address not validated",
              ErrorRelatedTo: ["From"],
            },
          ],
        },
      ],
    },
  });

  assert.match(detail, /Sender email address not validated/);
  assert.match(detail, /código mj-0003/);
  assert.match(detail, /campo From/);
  assert.match(detail, /HTTP 400 Bad Request/);
});

test("unas credenciales rechazadas muestran el error del proveedor y el 401", () => {
  const detail = mailjetFailureDetail({
    status: 401,
    statusText: "Unauthorized",
    payload: { ErrorMessage: "invalid api key", ErrorCode: "mj-0001" },
  });

  assert.match(detail, /invalid api key/);
  assert.match(detail, /código mj-0001/);
  assert.match(detail, /HTTP 401/);
  // Sin campo afectado no se inventa uno.
  assert.doesNotMatch(detail, /campo/);
});

test("una respuesta que no es JSON deja al menos el estado HTTP", () => {
  const detail = mailjetFailureDetail({ status: 502, statusText: "Bad Gateway", payload: null });

  assert.equal(detail, "HTTP 502 Bad Gateway");
});

test("un 200 sin Status success dice que Mailjet no confirmó el envío", () => {
  const detail = mailjetFailureDetail({ status: 200, payload: { Messages: [{ Status: "queued" }] } });

  assert.equal(detail, "Mailjet no confirmó el envío");
});
