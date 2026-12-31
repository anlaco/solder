// The stack of the runtime library's functions (library-join.ts). It has to start at a multiple of 16, which compiled code counts on: a block of the heap is only a multiple of 4, and
// functions gave wrong results (a U32 read from its bytes in Unflatten From String, the first that showed it).

import assert from "node:assert/strict";
import { test } from "node:test";

import { LIBRARY_STACK_BYTES } from "../../core/compiler/library-join.ts";
import { compilar } from "../../core/compiler/compiler.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const [I32_CONST, I32_AND, GLOBAL_SET] = [0x41, 0x71, 0x24];
/** -16 as a signed LEB128. */
const MINUS_SIXTEEN = 0x70;

test("every function that sets the library's stack pointer first takes it down to a multiple of 16", () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("number", "control");
    b.node("text", "number-to-fractional-string");
    b.node("shown", "str-indicator");
    b.wire("number.result", "text.number");
    b.wire("text.f-format-string", "shown.value");
  });
  const compiled = compilar(ovi.g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const bodies = compiled.modulo.funciones.flatMap(({ rawBody }) => (rawBody ? [Buffer.from(rawBody)] : []));
  // 65536 as a LEB128, given to library_stack and then added to where the block starts.
  const size = Buffer.from([I32_CONST, 0x80, 0x80, 0x04]);
  assert.equal(LIBRARY_STACK_BYTES, 65536);
  const setters = bodies.filter((body) => body.includes(size));
  assert.ok(setters.length > 0, "a function of the library that uses the stack is joined");
  for (const body of setters) {
    const afterAddition = body.indexOf(size, body.indexOf(size) + size.length) + size.length + 1;
    assert.deepEqual([...body.subarray(afterAddition, afterAddition + 4)], [I32_CONST, MINUS_SIXTEEN, I32_AND, GLOBAL_SET]);
  }
});
