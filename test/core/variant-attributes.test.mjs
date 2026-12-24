// Set, Get and Delete Variant Attribute (DT-147): each row is what LabVIEW 2026 Q3 gave
// (labview-captures/reports/2026-12-23-variant-attributes.md).

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ERROR } from "../../core/model/types.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const pool = createNodePool(4);
after(() => pool.close());

const NO_ERROR = { status: false, code: 0, source: "" };
const MINE = { status: true, code: 5000, source: "mine" };
const errorOf = (code, source) => ({ status: true, code, source });

const variant = (type, value, attributes = {}) => ({ type, value, attributes: Object.entries(attributes).map(([name, held]) => ({ name, variant: held })) });
const i32 = (value, attributes) => variant("i32", value, attributes);
const text = (value) => variant("string", value);
const NOTHING = { attributes: [] };
const SEVEN = i32(7);
/** The variant most rows ask: I32 7 with three attributes, in the order of their names. */
const HELD = i32(7, { d: variant("number", 3.7), n: i32(5), s: text("abc") });

const compiledOf = (steps) => {
  const ovi = buildOVI(CAT, steps);
  return { ovi, compiled: compilar(ovi.g, CAT) };
};

/** A panel's value with the labels that variants keep of the controls their data came from taken off (variant-events.test.mjs looks at them). */
const withoutLabels = (value) => JSON.parse(JSON.stringify(value, (key, held) => (key === "label" && typeof held === "string" ? undefined : held)));

/** Runs the OVI that `steps` build with `values` and gives its indicators by name. */
async function run(steps, values, options = {}) {
  const { ovi, compiled } = compiledOf(steps);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const shown = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([name, value]) => [ovi.id[name], value])), options);
  return Object.fromEntries(Object.entries(ovi.id).filter(([, id]) => id in shown).map(([name, id]) => [name, withoutLabels(shown[id])]));
}

const BLOCK_OF = { string: "str", variant: "variant", boolean: "bool" };
const panelBlock = (type, role) => [BLOCK_OF[type], role].filter(Boolean).join("-");
const configOf = (type) => (BLOCK_OF[type] ? undefined : { type });

/** One node `block` with a control on each input of `inputs` ({ port: [type, value] }) and an indicator on each of `outputs`. */
async function outputsOf(block, inputs, outputs, error) {
  const wired = { ...inputs, ...(error && { "error-in": [ERROR, error] }) };
  const shown = await run((b) => {
    b.node("node", block);
    for (const [port, [type]] of Object.entries(wired)) {
      b.node(`in ${port}`, port === "error-in" ? "cluster-control" : panelBlock(type, "control"), configOf(type));
      b.wire(`in ${port}.result`, `node.${port}`);
    }
    for (const [port, type] of Object.entries({ ...outputs, "error-out": ERROR })) {
      b.node(port, type === ERROR ? "cluster-indicator" : type.array ? "arr-indicator" : panelBlock(type, "indicator"), configOf(type));
      b.wire(`node.${port}`, `${port}.value`);
    }
  }, Object.fromEntries(Object.entries(wired).map(([port, [, value]]) => [`in ${port}`, value])));
  return [...Object.keys(outputs), "error-out"].map((port) => shown[port]);
}

const set = (held, name, [type, value], error) => outputsOf("set-variant-attribute", { variant: ["variant", held], name: ["string", name], value: [type, value] }, { "variant-out": "variant", replaced: "boolean" }, error);
const deleted = (held, name, error) => outputsOf("delete-variant-attribute", { variant: ["variant", held], ...(name !== undefined && { name: ["string", name] }) }, { "variant-out": "variant", found: "boolean" }, error);
const get = (held, name, [type, value] = [], error) =>
  outputsOf("get-variant-attribute", { variant: ["variant", held], name: ["string", name], ...(type && { "default-value": [type, value] }) }, { values: type ?? "variant", names: "boolean", "duplicate-variant": "variant" }, error);
const all = (held, error) => outputsOf("get-variant-attribute", { variant: ["variant", held] }, { names: { array: "string" }, values: { array: "variant" } }, error);

test("Set gives the variant the attribute, and says whether it replaced one", async () => {
  const withUnit = i32(7, { unit: variant("number", 2.5) });
  assert.deepEqual(await set(SEVEN, "unit", ["number", 2.5]), [withUnit, false, NO_ERROR]);
  assert.deepEqual(await set(withUnit, "unit", ["string", "V"]), [i32(7, { unit: text("V") }), true, NO_ERROR]);
  assert.deepEqual(await set(NOTHING, "k", ["i32", 1]), [{ attributes: [{ name: "k", variant: i32(1) }] }, false, NO_ERROR]);
  assert.deepEqual(await set(i32(7, { A: i32(1) }), "a", ["i32", 2]), [i32(7, { A: i32(1), a: i32(2) }), false, NO_ERROR]);
});

test("Set keeps a variant as it comes, with its attributes, and an empty one", async () => {
  for (const value of [i32(9), variant("variant", i32(9)), i32(1, { inner: i32(2) }), NOTHING]) {
    assert.deepEqual(await set(SEVEN, "k", ["variant", value]), [i32(7, { k: value }), false, NO_ERROR]);
  }
});

test("Set with an empty name is error 1, and with an error in does nothing", async () => {
  assert.deepEqual(await set(SEVEN, "", ["i32", 1]), [SEVEN, false, errorOf(1, "Set Variant Attribute")]);
  assert.deepEqual(await set(HELD, "n", ["i32", 1], MINE), [HELD, false, MINE]);
});

test("Get gives the attribute of a name as a variant, and an empty one when there is none", async () => {
  assert.deepEqual(await get(HELD, "n"), [i32(5), true, HELD, NO_ERROR]);
  for (const [held, name] of [[HELD, "zz"], [HELD, "N"], [HELD, ""], [NOTHING, "n"]]) assert.deepEqual(await get(held, name), [NOTHING, false, held, NO_ERROR], name);
  assert.deepEqual(await get(HELD, "n", undefined, MINE), [NOTHING, false, HELD, MINE]);
});

test("Get with a default gives the attribute in the default's type, and the default when there is none", async () => {
  const rows = [
    [HELD, "n", ["i32", 9], 5, true],
    [HELD, "n", ["number", 9], 5, true],
    [HELD, "d", ["i32", 9], 4, true],
    [i32(7, { big: i32(300) }), "big", ["u8", 9], 44, true],
    [HELD, "n", ["variant", i32(9)], i32(5), true],
    [HELD, "n", ["variant", NOTHING], i32(5), true],
    [HELD, "zz", ["i32", 9], 9, false],
    [HELD, "zz", ["string", "dflt"], "dflt", false],
    [HELD, "zz", ["variant", i32(9)], i32(9), false],
    [NOTHING, "n", ["i32", 9], 9, false],
  ];
  for (const [held, name, fallback, value, found] of rows) assert.deepEqual(await get(held, name, fallback), [value, found, held, NO_ERROR], `${name} as ${fallback[0]}`);
  assert.deepEqual(await get(HELD, "n", ["i32", 9], MINE), [9, false, HELD, MINE]);
});

test("Get of an attribute that does not go into the default's type is error 91 with the default", async () => {
  const error = errorOf(91, "Get Variant Attribute");
  assert.deepEqual(await get(HELD, "n", ["string", "dflt"]), ["dflt", false, HELD, error]);
  assert.deepEqual(await get(HELD, "s", ["i32", 9]), [9, false, HELD, error]);
});

test("Get with no name gives every name and value in the order of the names' bytes", async () => {
  let held = SEVEN;
  for (const [index, name] of ["b", "a", "C", "ä", "10", "2", "B", "_x", "A"].entries()) [held] = await set(held, name, ["i32", index]);
  assert.deepEqual(await all(held), [["10", "2", "A", "B", "C", "_x", "a", "b", "ä"], [4, 5, 8, 6, 2, 7, 1, 0, 3].map((value) => i32(value)), NO_ERROR]);
  for (const none of [SEVEN, NOTHING]) assert.deepEqual(await all(none), [[], [], NO_ERROR]);
  assert.deepEqual(await all(HELD, MINE), [[], [], MINE]);
});

test("Get with a default value and no name does not run", () => {
  const { compiled } = compiledOf((b) => {
    b.node("variant", "variant-control");
    b.node("default", "const", { value: 9 });
    b.node("get", "get-variant-attribute");
    b.wire("variant.result", "get.variant");
    b.wire("default.result", "get.default-value");
  });
  assert.match(compiled.errores[0].motivo, /missing a wire on its input "name"/);
});

test("Delete takes one attribute away, or all with no name or an empty one", async () => {
  assert.deepEqual(await deleted(HELD, "n"), [i32(7, { d: variant("number", 3.7), s: text("abc") }), true, NO_ERROR]);
  for (const name of ["zz", "N"]) assert.deepEqual(await deleted(HELD, name), [HELD, false, NO_ERROR]);
  for (const name of [undefined, ""]) {
    assert.deepEqual(await deleted(HELD, name), [SEVEN, true, NO_ERROR]);
    assert.deepEqual(await deleted(SEVEN, name), [SEVEN, true, NO_ERROR], "found, with none to delete");
    assert.deepEqual(await deleted(NOTHING, name), [NOTHING, false, NO_ERROR]);
    assert.deepEqual(await deleted(HELD, name, MINE), [HELD, false, MINE]);
  }
});

test("a warning passes through the three", async () => {
  const warning = { ...MINE, status: false };
  assert.deepEqual((await set(SEVEN, "n", ["i32", 5], warning)), [i32(7, { n: i32(5) }), false, warning]);
  assert.deepEqual(await get(HELD, "n", undefined, warning), [i32(5), true, HELD, warning]);
  assert.deepEqual(await all(SEVEN, warning), [[], [], warning]);
  assert.deepEqual(await deleted(HELD, "", warning), [SEVEN, true, warning]);
});

for (const [where, options] of [["on one thread", () => ({})], ["on a pool of threads", () => ({ poolPorts: pool.connect() })]]) {
  test(`a variant that gathers an attribute each turn keeps the ones before, and the wire that branched off it does not change ${where}`, async () => {
    const TURNS = 20;
    const shown = await run((b) => {
      b.loop("loop", "for-loop");
      b.node("turns", "num-const", { type: "i32", value: TURNS });
      b.wire("turns.result", "loop:N.count");
      b.shiftRegister("register", "loop");
      b.node("start", "variant-control");
      b.wire("start.result", "register.left.init");
      b.node("name", "number-to-decimal-string", null, "loop");
      b.wire("loop:i.i", "name.number");
      b.node("set", "set-variant-attribute", null, "loop");
      b.wire("register.left.value", "set.variant");
      b.wire("name.decimal-integer-string", "set.name");
      b.wire("loop:i.i", "set.value");
      b.wire("set.variant-out", "register.right.value");
      b.node("get", "get-variant-attribute", null, "loop");
      b.wire("register.left.value", "get.variant");
      for (const [name, type, from] of [["steps", "variant", "set.variant-out"], ["before", "variant", "get.duplicate-variant"]]) {
        b.node(name, "arr-indicator", { type: { array: type } });
        b.wire(from, `${name}.value`);
      }
      b.node("start again", "variant-indicator");
      b.wire("start.result", "start again.value");
    }, { start: SEVEN }, options());
    const after = (turns) => i32(7, Object.fromEntries(Array.from({ length: turns }, (_, turn) => [`t${turn}`, i32(turn)])));
    const sorted = ({ attributes, ...held }) => ({ ...held, attributes: attributes.map(({ name, variant: value }) => ({ name: name.replace("t", ""), variant: value })).sort((one, other) => (one.name < other.name ? -1 : 1)) });
    assert.deepEqual(shown.steps, Array.from({ length: TURNS }, (_, turn) => sorted(after(turn + 1))));
    assert.deepEqual(shown.before, Array.from({ length: TURNS }, (_, turn) => sorted(after(turn))));
    assert.deepEqual(shown["start again"], SEVEN);
  });
}
