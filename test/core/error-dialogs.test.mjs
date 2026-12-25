// The error dialogs computed inside the module (DT-141): the Simple Error Handler's message, composed by the runtime
// library (native/solder-library/src/error_message.rs), is the editor's (core/runtime/error-codes.mjs), code by code;
// and the library's table of texts is the one generated from their one source (core/model/error-texts.ts).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ERROR_TEXTS } from "../../core/model/error-texts.ts";
import { mensaje } from "../../core/runtime/error-codes.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { ERROR_TEXTS_RUST_PATH, errorTextsRust } from "../../scripts/error-texts-rust.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

/** A code no text defines, as a third-party one would be. */
const UNDEFINED_CODE = 5000;

/** The Simple Error Handler's message for the error `incoming` at its error in, run with no dialog to wait for. */
async function messageOf(incoming) {
  const vi = buildOVI(CAT, (b) => {
    b.node("incoming", "error-cluster-constant", { value: incoming });
    b.node("handler", "simple-error-handler");
    b.node("message", "str-indicator");
    // No dialog: the other types leave warnings out of the message too (test/core/error-functions.test.mjs).
    b.node("none", "num-const", { type: "u16", value: 0 });
    b.wire("none.result", "handler.dialog-type");
    b.wire("incoming.result", "handler.error-in");
    b.wire("handler.message", "message.value");
  });
  const compiled = compilar(vi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const written = await ejecutar(compiled, {});
  return written[vi.id.message];
}

const cases = [
  ...Object.keys(ERROR_TEXTS).map((code) => ({ status: true, code: Number(code), source: `Function ${code} in Caller.ovi` })),
  { status: true, code: UNDEFINED_CODE, source: "" },
  { status: false, code: -1, source: "Here" },
  { status: false, code: 7, source: "A warning" },
  { status: true, code: 7, source: "Read from Text File<APPEND>\r\n/no/such/file.txt" },
  { status: true, code: 7, source: "Read<APPEND>\rkept" },
  { status: false, code: 0, source: "dropped" },
];

test("the module composes the Simple Error Handler's message as the editor does, code by code", async () => {
  for (const error of cases) {
    assert.equal(await messageOf(error), mensaje(error), JSON.stringify(error));
  }
});

test("the runtime library's table of error texts is the one generated from its source", () => {
  assert.equal(readFileSync(new URL(`../../${ERROR_TEXTS_RUST_PATH}`, import.meta.url), "utf8"), errorTextsRust(), "run node scripts/build-library.mjs");
});
