// The variant (DT-147): a value that travels with its type and its attributes. What each rule comes from is measured in
// LabVIEW 2026 Q3 (labview-captures/reports/2026-12-22-variant-conversions.md and 2026-12-23-variant-*.md); the pairs of types Variant To Data
// converts are variant-conversions.test.mjs.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ERROR } from "../../core/model/types.ts";
import { variantTypeBytes, variantTypeOf } from "../../core/model/variant-type.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { decodeVariant, encodeVariant } from "../../core/runtime/variant-value.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const pool = createNodePool(4);
after(() => pool.close());
const MODES = [
  { where: "on one thread", options: () => ({}) },
  { where: "on a pool of threads", options: () => ({ poolPorts: pool.connect() }) },
];

/** Runs the OVI that `steps` build and gives its indicators by the name they were built with. */
async function run(steps, { values = {}, options = () => ({}) } = {}) {
  const ovi = buildOVI(CAT, steps);
  const compiled = compilar(ovi.g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const shown = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([name, value]) => [ovi.id[name], value])), options());
  return Object.fromEntries(Object.entries(ovi.id).filter(([, id]) => id in shown).map(([name, id]) => [name, shown[id]]));
}

const NOTHING = { attributes: [] };
const POINT = { cluster: [{ name: "x", type: "number" }, { name: "label", type: "string" }] };
const SAMPLES = [
  { type: "i64", value: 9007199254740993n },
  { type: "string", value: "año\n" },
  { type: "path", value: { kind: 1, components: ["a", "b"] } },
  { type: { enum: ["one", "dos"] }, value: 1 },
  { type: { array: "number", dims: 2 }, value: [[1, 2.5], [3, 4]] },
  { type: { array: POINT }, value: [[1, "p"], [2, ""]] },
  { type: ERROR, value: { status: true, code: 7, source: "here" } },
  { type: "variant", value: { type: "i32", value: 7, attributes: [] } },
  { type: { refnum: "Queue", of: "string" }, value: 3 },
];

test("a variant's type and value are read back as they were written, attributes included", () => {
  for (const { type, value } of SAMPLES) {
    assert.deepEqual(variantTypeOf(variantTypeBytes(type)), type);
    const variant = { type, value, attributes: [{ name: "unit", variant: { type: "string", value: "bar", attributes: [] } }] };
    assert.deepEqual(decodeVariant(encodeVariant(variant)), variant);
  }
  assert.deepEqual(decodeVariant(encodeVariant(NOTHING)), NOTHING);
  assert.deepEqual(decodeVariant(encodeVariant({ attributes: [{ name: "a", variant: NOTHING }] })), { attributes: [{ name: "a", variant: NOTHING }] });
});

for (const { where, options } of MODES) {
  test(`a value wired into a variant indicator takes its type with it, and a variant control gives what a viewer wrote ${where}`, async () => {
    const written = { type: POINT, value: [2.5, "hose"], attributes: [{ name: "bar", variant: { type: "i32", value: 7, attributes: [] } }] };
    const shown = await run((b) => {
      b.node("control", "variant-control");
      b.node("echo", "variant-indicator");
      b.wire("control.result", "echo.value");
      b.node("number", "const", { value: 60 });
      b.node("dot", "variant-indicator");
      b.wire("number.result", "dot.value");
      b.node("nothing", "variant-constant");
      b.node("empty", "variant-indicator");
      b.wire("nothing.result", "empty.value");
    }, { values: { control: written }, options });
    assert.deepEqual(shown.echo, written);
    assert.deepEqual(shown.dot, { type: "number", value: 60, attributes: [] });
    assert.deepEqual(shown.empty, NOTHING);
  });

  test(`To Variant wraps a variant, Variant To Data reaches its data through every level and takes one off for a variant ${where}`, async () => {
    const shown = await run((b) => {
      b.node("seven", "num-const", { type: "i32", value: 7 });
      b.node("once", "to-variant");
      b.node("twice", "to-variant");
      b.wire("seven.result", "once.anything");
      b.wire("once.variant", "twice.anything");
      b.node("wrapped", "variant-indicator");
      b.wire("twice.variant", "wrapped.value");
      b.node("data", "variant-to-data");
      b.wire("twice.variant", "data.variant");
      b.wire("seven.result", "data.type");
      b.node("number", "indicator", { type: "i32" });
      b.wire("data.data", "number.value");
      b.node("inner", "variant-to-data");
      b.wire("twice.variant", "inner.variant");
      b.wire("once.variant", "inner.type");
      b.node("unwrapped", "variant-indicator");
      b.wire("inner.data", "unwrapped.value");
    }, { options });
    const seven = { type: "i32", value: 7, attributes: [] };
    assert.deepEqual(shown, { wrapped: { type: "variant", value: seven, attributes: [] }, number: 7, unwrapped: seven });
  });
}

/** Variant To Data of `variant` as `type`, with `error` coming in. */
const asked = (variant, type, error) => run((b) => {
  b.node("variant", "variant-control");
  b.node("type", type === "variant" ? "variant-control" : "control", type === "variant" ? undefined : { type });
  b.node("errorIn", "cluster-control", { type: ERROR });
  b.node("asked", "variant-to-data");
  for (const [from, to] of [["variant", "variant"], ["type", "type"], ["errorIn", "error-in"]]) b.wire(`${from}.result`, `asked.${to}`);
  b.node("data", type === "variant" ? "variant-indicator" : "indicator", type === "variant" ? undefined : { type });
  b.node("errorOut", "cluster-indicator", { type: ERROR });
  b.wire("asked.data", "data.value");
  b.wire("asked.error-out", "errorOut.value");
}, { values: { variant, errorIn: error ?? { status: false, code: 0, source: "" } } });

test("a variant that holds nothing gives error 91, and error 1 when it is asked for as a variant", async () => {
  assert.deepEqual(await asked(NOTHING, "number"), { data: 0, errorOut: { status: true, code: 91, source: "Variant To Data" } });
  const { data, errorOut } = await asked(NOTHING, "variant");
  assert.deepEqual([data, errorOut.status, errorOut.code], [NOTHING, true, 1]);
});

test("Variant To Data does nothing with an error in, and passes a warning on with the data", async () => {
  const pressure = { type: "number", value: 3.7, attributes: [] };
  const error = { status: true, code: 5000, source: "before" };
  assert.deepEqual(await asked(pressure, "number", error), { data: 0, errorOut: error });
  const warning = { ...error, status: false };
  assert.deepEqual(await asked(pressure, "number", warning), { data: 3.7, errorOut: warning });
});

const UNIT = [{ name: "unit", variant: { type: "string", value: "m", attributes: [] } }];
const FLOW_7 = { type: "i32", value: 7, attributes: UNIT };

test("asked for as a variant, a variant loses the attributes of its outer level and keeps those of the one inside", async () => {
  const { data, errorOut } = await asked(FLOW_7, "variant");
  assert.deepEqual([data, errorOut.code], [{ type: "i32", value: 7, attributes: [] }, 0]);
  const wrapped = { type: "variant", value: FLOW_7, attributes: [{ name: "own", variant: FLOW_7 }] };
  assert.deepEqual((await asked(wrapped, "variant")).data, FLOW_7);
});

const HALF = { type: "number", value: 2.5, attributes: [] };

test("where a number meets a variant the result is a variant, whichever is wired first", async () => {
  for (const [first, second] of [["number", "variant"], ["variant", "number"]]) {
    const inOrder = (values) => [first, second].map((name) => values[name]);
    const kept = { number: HALF, variant: FLOW_7 };
    for (const [selector, expected] of inOrder(kept).entries()) {
      const { out, both } = await run((b) => {
        b.node("variant", "variant-control");
        b.node("number", "const", { value: 2.5 });
        b.node("selector", "bool-control");
        b.loop("case", "case-structure");
        b.wire("selector.result", "case:sel.selector");
        b.tunnel("tunnel", "case", "out");
        b.node("array", "build-array", { inputs: 2 });
        for (const [index, name] of [first, second].entries()) {
          b.wire(`${name}.result`, `tunnel.x-${index}`);
          b.wire(`${name}.result`, `array.element-${index}`);
        }
        b.node("out", "variant-indicator");
        b.wire("tunnel.y", "out.value");
        b.node("both", "arr-indicator", { type: { array: "variant" } });
        b.wire("array.result", "both.value");
      }, { values: { variant: FLOW_7, selector: selector === 1 } });
      assert.deepEqual(out, expected);
      assert.deepEqual(both, inOrder(kept));
    }
  }
});

test("each turn of a loop makes a variant of its own: indexed out, and the one before through a shift register", async () => {
  const shown = await run((b) => {
    b.loop("loop", "for-loop");
    b.node("turns", "num-const", { type: "i32", value: 3 });
    b.wire("turns.result", "loop:N.count");
    b.shiftRegister("register", "loop");
    b.node("nothing", "variant-constant");
    b.wire("nothing.result", "register.left.init");
    b.node("made", "to-variant", null, "loop");
    b.wire("loop:i.i", "made.anything");
    b.wire("made.variant", "register.right.value");
    for (const [name, from] of [["every", "made.variant"], ["before", "register.left.value"]]) {
      b.node(name, "arr-indicator", { type: { array: "variant" } });
      b.wire(from, `${name}.value`);
    }
  });
  const turn = (value) => ({ type: "i32", value, attributes: [] });
  assert.deepEqual(shown, { every: [turn(0), turn(1), turn(2)], before: [NOTHING, turn(0), turn(1)] });
});
