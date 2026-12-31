// The type of a shift register with an initial value of one numeric type and a next value of another: the wider, whichever
// comes first. Measured in LabVIEW 2026 Q3 on 2026-12-31 (labview-captures/reports/2026-12-31-recursion.md).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

/** A loop of `turns` turns whose register starts as `initial` and takes `next`, each `{ type, value }`. */
async function runRegister(initial, next, turns) {
  const { g, id } = buildOVI(CAT, (b) => {
    b.node("turns", "control", { type: "i32" });
    b.node("initial", "control", { type: initial.type });
    b.node("next", "control", { type: next.type });
    b.loop("f", "for-loop");
    b.shiftRegister("sr", "f");
    b.node("final", "indicator");
    b.wire("turns.result", "f:N.count");
    b.wire("initial.result", "sr.left.init");
    b.wire("next.result", "sr.right.value");
    b.wire("sr.right.result", "final.value");
  });
  const compiled = compilar(g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const written = await ejecutar(compiled, { [id.turns]: turns, [id.initial]: initial.value, [id.next]: next.value });
  return written[id.final];
}

test("a shift register of a DBL and an I32 is a DBL, whichever is its initial value", async () => {
  const [double, integer] = [{ type: "number", value: 2.6 }, { type: "i32", value: 7 }];
  assert.deepEqual([await runRegister(double, integer, 0), await runRegister(double, integer, 1)], [2.6, 7]);
  assert.deepEqual([await runRegister(integer, double, 0), await runRegister(integer, double, 1)], [7, 2.6]);
});
