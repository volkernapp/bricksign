import assert from "node:assert/strict";
import test from "node:test";

import { SIGN_COPY } from "../lib/sign-ui";

test("the signing email is written in the language of the contract", () => {
  const es = SIGN_COPY.es.email;

  for (const lang of ["ca", "en"] as const) {
    const copy = SIGN_COPY[lang].email;
    for (const key of ["intro", "reference", "cta", "fallback", "footer"] as const) {
      assert.notEqual(copy[key], es[key], `${lang}: "${key}" is still Spanish`);
    }
    assert.notEqual(copy.otpIntro("Jorge"), es.otpIntro("Jorge"), `${lang}: the greeting is still Spanish`);
    assert.notEqual(copy.otpNote(7), es.otpNote(7), `${lang}: the expiry note is still Spanish`);
    assert.match(copy.otpNote(7), /7/, `${lang}: the expiry note must state the days`);
  }

  assert.match(es.otpIntro("Jorge"), /Jorge/);
});
