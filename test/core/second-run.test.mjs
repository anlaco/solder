// A second Run of the same compiled OVI starts from the memory the first one left (DT-045), which may be larger than a
// fresh memory: restoring it grows the memory. On wasmtime by calls that once failed in the editor ("this host gives no
// external buffers", reports/2026-12-09-engine-editor-try-2.md F1), and no test ran it. This one runs in every pass of
// `npm test`: V8, wasmtime over a buffer, and wasmtime by calls under Electron's binary (DT-114 amendment of 2026-12-09).

import assert from "node:assert/strict";
import { test } from "node:test";
import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

/** Enough I32 elements that the first Run's memory outgrows a fresh one. */
const ARRAY_LENGTH = 1_000_000;
const ELEMENT = 7;

/** An array of `ARRAY_LENGTH` copies of `ELEMENT` made at run time, and its size shown. */
const growingOVI = () =>
  buildOVI(CAT, (b) => {
    b.node("element", "const", { value: ELEMENT, type: "i32" });
    b.node("length", "const", { value: ARRAY_LENGTH, type: "i32" });
    b.node("made", "initialize-array");
    b.node("size", "array-size");
    b.node("shown", "indicator", { type: "i32" });
    b.wire("element.result", "made.element");
    b.wire("length.result", "made.size");
    b.wire("made.result", "size.array");
    b.wire("size.size", "shown.value");
  });

test("an OVI whose first Run grew the memory runs a second and a third time with its memory restored", async () => {
  const vi = growingOVI();
  const compiled = compilar(vi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const estado = {};
  for (let run = 1; run <= 3; run++) {
    const written = await ejecutar(compiled, {}, { estado });
    assert.equal(written[vi.id.shown], ARRAY_LENGTH, `Run ${run}`);
  }
  assert.ok(estado.memory.byteLength > 65536 * 16, "the kept memory is larger than a fresh one");
});
