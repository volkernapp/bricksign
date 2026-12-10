import assert from "node:assert/strict";
import test from "node:test";

import { editBlockedReason } from "../lib/contracts";

test("a contract is editable only while no signing link is out", () => {
  assert.equal(editBlockedReason({ status: "draft", immutable: 0 }), null);
  assert.equal(editBlockedReason({ status: "cancelled", immutable: 0 }), null);

  assert.match(
    editBlockedReason({ status: "pending_signature", immutable: 0 }) ?? "",
    /solicitud de firma enviada/,
  );
  assert.match(editBlockedReason({ status: "signed", immutable: 1 }) ?? "", /inmutable/);
  assert.match(editBlockedReason({ status: "cancelled", immutable: 0 }, true) ?? "", /firmas registradas/);
});
