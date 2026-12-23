// The memory of an array whose elements keep blocks of their own (strings, clusters with strings, the rows of a 2D array being
// gathered): what it held is used again when it is filled again, so a program that runs for months takes no more than its
// first turns do (DT-042). The heap's top after the Run is compared, never the process' memory.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { HEAP_END } from "../../core/compiler/linear-memory.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const FEW_TURNS = 6;
const MANY_TURNS = 300;
/** A string longer than any of the small blocks, so a lost one shows. */
const TEXT = "x".repeat(1000);
const NAMED = { cluster: [{ name: "name", type: "string" }, { name: "value", type: "number" }] };

/**
 * An outer loop of `turns` with an inner For Loop, "inner", whose count is `counts[turn mod 3]`; `body` puts the rest and gives
 * the output it reads. The heap's top after its Run and what its indicators show.
 */
async function runOuterLoop(turns, counts, body) {
  const ovi = buildOVI(CAT, (b) => {
    b.node("turns", "num-const", { type: "i32", value: turns });
    b.loop("outer", "for-loop");
    b.wire("turns.result", "outer:N.count");
    b.node("counts", "arr-const", { type: { array: "i32" }, value: counts }, "outer");
    b.node("three", "num-const", { type: "i32", value: counts.length }, "outer");
    b.node("which", "quotient-remainder", null, "outer");
    b.wire("outer:i.i", "which.x");
    b.wire("three.result", "which.y");
    b.node("count", "index-array", null, "outer");
    b.wire("counts.result", "count.array");
    b.wire("which.remainder", "count.index");
    b.loop("inner", "for-loop");
    b.inside("inner", "outer");
    b.wire("count.element", "inner:N.count");
    b.node("text", "str-control");
    body(b);
  });
  const compiled = compilar(ovi.g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const state = {};
  const shown = await ejecutar(compiled, { [ovi.id.text]: TEXT }, { estado: state });
  return { top: new DataView(state.memory.buffer).getInt32(HEAP_END, true), last: shown[ovi.id.last] };
}

/**
 * `last` shows the size of the array that `from` gives. Not the array: the panel's outbox takes the room of the longest one it
 * happens to report, which depends on when it is read.
 */
function showSize(b, from, type = "i32") {
  b.node("size", "array-size", null, "outer");
  b.wire(from, "size.array");
  b.node("last", type === "i32" ? "indicator" : "arr-indicator", { type }, "outer");
  b.wire("size.size", "last.value");
}

const upper = (b) => {
  b.node("upper", "to-upper-case", null, "inner");
  b.wire("text.result", "upper.string");
};

const BODIES = {
  "strings indexed out of a For Loop": (b) => {
    upper(b);
    showSize(b, "upper.all-upper-case-string");
  },
  "clusters with a string indexed out of a For Loop": (b) => {
    upper(b);
    b.node("named", "bundle", { type: NAMED }, "inner");
    b.wire("upper.all-upper-case-string", "named.campo-0");
    b.wire("inner:i.i", "named.campo-1");
    showSize(b, "named.result");
  },
  "rows of numbers gathered into a 2D array": (b) => {
    b.node("five", "num-const", { type: "i32", value: 500 }, "inner");
    b.loop("row", "for-loop");
    b.inside("row", "inner");
    b.wire("five.result", "row:N.count");
    b.node("cell", "increment", null, "row");
    b.wire("row:i.i", "cell.x");
    showSize(b, "cell.result", { array: "i32" });
  },
  "strings in an array subset": (b) => {
    b.node("strings", "arr-const", { type: { array: "string" }, value: Array(20).fill(TEXT) }, "outer");
    b.node("subset", "array-subset", null, "outer");
    b.wire("strings.result", "subset.array");
    b.wire("count.element", "subset.length");
    showSize(b, "subset.result");
  },
};

for (const [what, body] of Object.entries(BODIES)) {
  for (const [how, counts] of [["of the same size", [20, 20, 20]], ["that shrinks, empties and grows", [20, 3, 0]]]) {
    test(`${what}: an array ${how} takes no more memory after ${MANY_TURNS} turns than after ${FEW_TURNS}`, async () => {
      const [few, many] = [await runOuterLoop(FEW_TURNS, counts, body), await runOuterLoop(MANY_TURNS, counts, body)];
      assert.equal(many.top, few.top);
    });
  }
}

test("an array that was longer keeps nothing of what it held when it is filled again", async () => {
  const lengths = [4, 1, 3];
  for (const turns of [1, 2, 3, 4, 5, 6]) {
    const { last } = await runOuterLoop(turns, lengths, (b) => {
      b.node("digits", "number-to-decimal-string", null, "inner");
      b.node("sum", "add", null, "inner");
      b.wire("inner:i.i", "sum.a");
      b.wire("outer:i.i", "sum.b");
      b.wire("sum.result", "digits.number");
      b.node("last", "arr-indicator", { type: { array: "string" } }, "outer");
      b.wire("digits.decimal-integer-string", "last.value");
    });
    const turn = turns - 1;
    assert.deepEqual(last, Array.from({ length: lengths[turn % 3] }, (_, index) => String(index + turn)));
  }
});
