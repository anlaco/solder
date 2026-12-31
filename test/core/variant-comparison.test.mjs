// Equal?, Not Equal? and Select with variants (DT-147 §5–6): every row measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-23-variant-attributes-survival-and-equal.md §2–4 and 2026-12-23-variant-structures-and-nodes.md).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const of = (type, value, attributes = {}) => ({ type, value, attributes: Object.entries(attributes).map(([name, variant]) => ({ name, variant })) });
const empty = (attributes) => { const { type, value, ...held } = of(undefined, undefined, attributes); return held; };
const i32 = (value, attributes) => of("i32", value, attributes);
const dbl = (value) => of("number", value);
const text = (value) => of("string", value);
const nested = (variant) => of("variant", variant);
const cluster = (type, names, values) => of({ cluster: names.map((name) => ({ name, type })) }, values);
const array = (type, values) => of({ array: type }, values);

const EQUAL = [
  ["the same number", i32(3), i32(3)],
  ["the same text", text("ab"), text("ab")],
  ["the same attribute", i32(3, { unit: text("m") }), i32(3, { unit: text("m") })],
  ["two that hold nothing", empty(), empty()],
  ["two that hold nothing with the same attribute", empty({ a: i32(1) }), empty({ a: i32(1) })],
  ["two nested alike", nested(i32(7)), nested(i32(7))],
  ["clusters whose elements have other names", cluster("i32", ["a", "b"], [1, 2]), cluster("i32", ["x", "y"], [1, 2])],
  ["enums of the same items", of({ enum: ["a", "b"] }, 1), of({ enum: ["a", "b"] }, 1)],
  ["NaN and NaN", dbl(NaN), dbl(NaN)],
  ["-0 and 0", dbl(-0), dbl(0)],
  ["the same array", array("i32", [1, 2]), array("i32", [1, 2])],
  ["two empty arrays of a type", array("i32", []), array("i32", [])],
  ["arrays of NaN", array("number", [NaN]), array("number", [NaN])],
  // By the rules above, not a row of their own.
  ["-0 and 0 inside an attribute, a cluster and a variant", i32(1, { a: cluster("number", ["n"], [-0]), b: nested(dbl(-0)) }), i32(1, { a: cluster("number", ["m"], [0]), b: nested(dbl(0)) })],
];
const DIFFERENT = [
  ["the same number of other types", i32(3), dbl(3)],
  ["the same number, narrower", i32(3), of("u8", 3)],
  ["two numbers", i32(3), i32(4)],
  ["two texts", text("ab"), text("ac")],
  ["a text and a number", text("3"), i32(3)],
  ["an attribute on one side only", i32(3, { unit: text("m") }), i32(3)],
  ["an attribute's value", i32(3, { unit: text("m") }), i32(3, { unit: text("s") })],
  ["an attribute's name", i32(3, { unit: i32(1) }), i32(3, { other: i32(1) })],
  ["an attribute's name in capitals", i32(3, { a: i32(1) }), i32(3, { A: i32(1) })],
  ["an attribute's type", i32(3, { a: i32(1) }), i32(3, { a: dbl(1) })],
  ["nothing and 0", empty(), i32(0)],
  ["nothing with an attribute and nothing", empty({ a: i32(1) }), empty()],
  ["one level more", nested(i32(7)), i32(7)],
  ["clusters of other values", cluster("i32", ["a", "b"], [1, 2]), cluster("i32", ["a", "b"], [1, 3])],
  ["clusters of other types", cluster("i32", ["a", "b"], [1, 2]), cluster("number", ["a", "b"], [1, 2])],
  ["enums of other items", of({ enum: ["a", "b"] }, 0), of({ enum: ["x", "y"] }, 0)],
  ["arrays of other values", array("i32", [1, 2]), array("i32", [1, 3])],
  ["arrays of other sizes", array("i32", [1, 2]), array("i32", [1, 2, 3])],
  ["arrays of other types", array("i32", [1, 2]), array("number", [1, 2])],
  ["empty arrays of other types", array("i32", []), array("number", [])],
  ["an array of one and a number", array("i32", [1]), i32(1)],
];

const compared = buildOVI(CAT, (b) => {
  for (const name of ["x", "y"]) b.node(name, "variant-control");
  for (const block of ["equal", "not-equal"]) {
    b.node(block, block);
    b.wire("x.result", `${block}.x`);
    b.wire("y.result", `${block}.y`);
    b.node(`${block} shown`, "bool-indicator");
    b.wire(`${block}.result`, `${block} shown.value`);
  }
});
const compiled = compilar(compared.g, CAT);

/** What Equal? and Not Equal? of `x` and `y` answer. */
async function answers(x, y) {
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const shown = await ejecutar(compiled, { [compared.id.x]: x, [compared.id.y]: y });
  return [shown[compared.id["equal shown"]], shown[compared.id["not-equal shown"]]];
}

for (const [rows, equal] of [[EQUAL, true], [DIFFERENT, false]]) {
  for (const [what, x, y] of rows) {
    test(`${what}: ${equal ? "equal" : "not equal"}, in both orders`, async () => {
      assert.deepEqual(await answers(x, y), [equal, !equal]);
      assert.deepEqual(await answers(y, x), [equal, !equal]);
    });
  }
}

test("the order in which attributes were set does not count", async () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("nothing", "variant-constant");
    const ends = [["a", "b"], ["b", "a"]].map((names, side) => names.reduce((from, name) => {
      const id = `${name}${side}`;
      b.node(`${id} name`, "str-const", { value: name });
      b.node(id, "set-variant-attribute");
      b.wire(from, `${id}.variant`);
      b.wire(`${id} name.result`, `${id}.name`);
      b.wire(`${id} name.result`, `${id}.value`);
      return `${id}.variant-out`;
    }, "nothing.result"));
    b.node("equal", "equal");
    b.wire(ends[0], "equal.x");
    b.wire(ends[1], "equal.y");
    b.node("shown", "bool-indicator");
    b.wire("equal.result", "shown.value");
  });
  const module = compilar(ovi.g, CAT);
  assert.equal(module.errores, undefined, JSON.stringify(module.errores));
  assert.equal((await ejecutar(module, {}))[ovi.id.shown], true);
});

/** An OVI with the node `block` whose terminals `first` and `second` are wired, in that order, from controls. */
const wiredTo = (block, wires, result) => buildOVI(CAT, (b) => {
  b.node("variant", "variant-control");
  b.node("other", "variant-control");
  b.node("number", "control", { type: "number" });
  b.node("s", "bool-control");
  b.node("node", block);
  for (const [from, to] of wires) b.wire(`${from}.result`, `node.${to}`);
  b.node("shown", result);
  b.wire("node.result", "shown.value");
});

test("a variant compared with a plain value breaks the wire, whichever is wired first", () => {
  for (const block of ["equal", "not-equal", "less"]) {
    for (const wires of [[["variant", "x"], ["number", "y"]], [["number", "x"], ["variant", "y"]], [["number", "y"], ["variant", "x"]]]) {
      const { errores } = compilar(wiredTo(block, wires, "bool-indicator").g, CAT);
      assert.ok(errores?.length, `${block} ${JSON.stringify(wires)}`);
    }
  }
});

test("which of two variants is less is not measured, and is not made up", () => {
  const { errores } = compilar(wiredTo("less", [["variant", "x"], ["other", "y"]], "bool-indicator").g, CAT);
  assert.match(JSON.stringify(errores), /not measured/);
});

test("Select gives a variant when either of its values is one, and turns the other into one", async () => {
  const [seven, half] = [i32(7, { unit: text("m") }), 2.5];
  for (const [whenTrue, whenFalse] of [["variant", "number"], ["number", "variant"], ["variant", "other"]]) {
    const ovi = wiredTo("select", [[whenTrue, "t"], ["s", "s"], [whenFalse, "f"]], "variant-indicator");
    const module = compilar(ovi.g, CAT);
    assert.equal(module.errores, undefined, JSON.stringify(module.errores));
    const values = { variant: seven, other: text("other"), number: half };
    // A value that is turned into a variant takes the label of its control with it (measured).
    const expected = { ...values, number: { ...dbl(half), label: "control_1" } };
    for (const [s, chosen] of [[true, whenTrue], [false, whenFalse]]) {
      const shown = await ejecutar(module, { ...Object.fromEntries(Object.entries(values).map(([name, value]) => [ovi.id[name], value])), [ovi.id.s]: s });
      assert.deepEqual(shown[ovi.id.shown], expected[chosen], `${whenTrue} or ${whenFalse}, ${s}`);
    }
  }
});
