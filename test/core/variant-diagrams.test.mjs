// Random diagrams that make, change, nest, gather and let go of variants (DT-147, amendment of 2026-12-23): what each node gives
// is checked against a plain evaluator, whose values are copied whole and share nothing, and a second Run of the same OVI has to
// leave as many blocks in use as the first (heap-census.mjs). SOLDER_PROPERTY_DIAGRAMS asks for a longer hunt, from
// SOLDER_PROPERTY_FIRST_SEED on.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ERROR } from "../../core/model/types.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";
import { blocksInUse } from "./heap-census.mjs";
import { randomSource } from "./random-diagrams.mjs";

const DIAGRAMS = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 40);
const FIRST_SEED = Number(process.env.SOLDER_PROPERTY_FIRST_SEED ?? 1);
const [TURNS, REGISTERS, NODES] = [7, 3, 10];
const NAMES = ["a", "b", "channel", "channel 1", "unit"];
/** A diagram whose values grow past this many variants, one holding itself again and again, is left out. */
const MOST_VARIANTS = 3000;

const pool = createNodePool(3);
after(() => pool.close());

const NOTHING = { attributes: [] };
const number = (value) => ({ type: "i32", value, attributes: [] });
const withoutAttribute = (variant, name) => ({ ...variant, attributes: variant.attributes.filter((attribute) => attribute.name !== name) });
const byName = (one, other) => (one.name < other.name ? -1 : 1);
const sizeOf = (variant) => 1 + (variant.type === "variant" ? sizeOf(variant.value) : 0) + variant.attributes.reduce((size, attribute) => size + sizeOf(attribute.variant), 0);

/** Adds a node to `b` and wires its variants from `sources`; answers the terminal it gives. */
const place = (b, id, block, wires, config = null) => {
  b.node(id, block, config, "loop");
  for (const [port, from] of Object.entries(wires)) b.wire(from, `${id}.${port}`);
};
const nameNode = (b, id, name) => {
  b.node(`${id} name`, "str-const", { value: name }, "loop");
  return `${id} name.result`;
};
const HELD = { cluster: [{ name: "n", type: "i32" }, { name: "held", type: "variant" }] };

/**
 * What a node does, twice: `value` in the evaluator, from its inputs, the turn, its name and what it gave a turn ago; `build` in the
 * diagram, which answers its output terminal.
 */
const KINDS = {
  number: { inputs: 0, value: (_, { turn }) => number(turn % 3), build: (b, id) => (place(b, id, "to-variant", { anything: "turn3.remainder" }), `${id}.variant`) },
  set: {
    inputs: 2,
    value: ([variant, value], { name }) => ({ ...variant, attributes: [...withoutAttribute(variant, name).attributes, { name, variant: value }].sort(byName) }),
    build: (b, id, [variant, value], name) => (place(b, id, "set-variant-attribute", { variant, name: nameNode(b, id, name), value }), `${id}.variant-out`),
  },
  delete: { inputs: 1, value: ([variant], { name }) => withoutAttribute(variant, name), build: (b, id, [variant], name) => (place(b, id, "delete-variant-attribute", { variant, name: nameNode(b, id, name) }), `${id}.variant-out`) },
  deleteAll: { inputs: 1, value: ([variant]) => ({ ...variant, attributes: [] }), build: (b, id, [variant]) => (place(b, id, "delete-variant-attribute", { variant }), `${id}.variant-out`) },
  get: {
    inputs: 2,
    value: ([variant, otherwise], { name }) => variant.attributes.find((attribute) => attribute.name === name)?.variant ?? otherwise,
    build: (b, id, [variant, otherwise], name) => (place(b, id, "get-variant-attribute", { variant, name: nameNode(b, id, name), "default-value": otherwise }), `${id}.values`),
  },
  wrap: { inputs: 1, value: ([variant]) => ({ type: "variant", value: variant, attributes: [] }), build: (b, id, [variant]) => (place(b, id, "to-variant", { anything: variant }), `${id}.variant`) },
  unwrap: {
    inputs: 1,
    value: ([variant]) => (variant.type === undefined ? NOTHING : variant.type === "variant" ? variant.value : { ...variant, attributes: [] }),
    build(b, id, [variant]) {
      place(b, id, "variant-to-data", { variant, type: variant });
      // Wired, so that one that holds nothing opens no error dialog.
      place(b, `${id} error`, "cluster-indicator", { value: `${id}.error-out` }, { type: ERROR });
      return `${id}.data`;
    },
  },
  indexed: {
    inputs: 3,
    value: (variants, { turn }) => variants[turn % 4] ?? NOTHING,
    build(b, id, variants) {
      place(b, `${id} array`, "build-array", Object.fromEntries(variants.map((from, index) => [`element-${index}`, from])), { inputs: variants.length });
      place(b, id, "index-array", { array: `${id} array.result`, index: "turn4.remainder" }, { dims: 1 });
      return `${id}.element`;
    },
  },
  clustered: {
    inputs: 1,
    value: ([variant]) => variant,
    build(b, id, [variant]) {
      place(b, `${id} cluster`, "bundle", { "campo-0": "turn3.remainder", "campo-1": variant }, { type: HELD });
      place(b, id, "unbundle", { value: `${id} cluster.result` }, { type: HELD });
      return `${id}.campo-1`;
    },
  },
  chosen: {
    inputs: 2,
    value: ([whenFalse, whenTrue], { turn }) => (turn % 4 === 0 ? whenTrue : whenFalse),
    build(b, id, variants) {
      b.loop(`${id} case`, "case-structure");
      b.inside(`${id} case`, "loop");
      b.wire("is fourth.result", `${id} case:sel.selector`);
      b.tunnel(id, `${id} case`, "out");
      variants.forEach((from, index) => b.wire(from, `${id}.x-${index}`));
      return `${id}.y`;
    },
  },
  selected: {
    inputs: 2,
    value: ([whenTrue, whenFalse], { turn }) => (turn % 4 === 0 ? whenTrue : whenFalse),
    build: (b, id, [whenTrue, whenFalse]) => (place(b, id, "select", { t: whenTrue, s: "is fourth.result", f: whenFalse }), `${id}.result`),
  },
  before: {
    inputs: 1,
    value: (_, { before }) => before ?? NOTHING,
    keeps: ([variant]) => variant,
    build: (b, id, [variant]) => (place(b, id, "feedback-node", { input: variant, initializer: "nothing.result" }), `${id}.output`),
  },
};

/** A random body: each node takes registers and nodes before it, and each register keeps one of them for the next turn. */
function randomBody(random) {
  const kinds = Object.keys(KINDS);
  const nodes = [];
  for (let index = 0; index < NODES; index++) {
    const kind = index === 0 ? "number" : random.pick(kinds);
    nodes.push({ kind, name: random.pick(NAMES), inputs: Array.from({ length: KINDS[kind].inputs }, () => random.below(REGISTERS + index) - REGISTERS) });
  }
  return { nodes, kept: Array.from({ length: REGISTERS }, () => random.below(NODES)) };
}

/** What each node gives in the last turn; null when the values grow too large. */
function evaluate({ nodes, kept }) {
  let registers = Array(REGISTERS).fill(NOTHING);
  let held = nodes.map(() => undefined);
  let given = [];
  for (let turn = 0; turn < TURNS; turn++) {
    given = [];
    const valueAt = (place) => (place < 0 ? registers[-place - 1] : given[place]);
    for (const [index, { kind, name, inputs }] of nodes.entries()) {
      const value = KINDS[kind].value(inputs.map(valueAt), { turn, name, before: held[index] });
      if (sizeOf(value) > MOST_VARIANTS) return null;
      given.push(value);
    }
    held = nodes.map(({ kind, inputs }) => KINDS[kind].keeps?.(inputs.map(valueAt)));
    registers = kept.map((place) => given[place]);
  }
  return given;
}

/** The body in a For Loop, each node's output shown by an indicator in it. */
function build({ nodes, kept }) {
  return buildOVI(CAT, (b) => {
    b.loop("loop", "for-loop");
    b.node("turns", "num-const", { type: "i32", value: TURNS });
    b.wire("turns.result", "loop:N.count");
    b.node("nothing", "variant-constant");
    for (const [name, divisor] of [["turn3", 3], ["turn4", 4]]) {
      b.node(`${name} by`, "num-const", { type: "i32", value: divisor }, "loop");
      place(b, name, "quotient-remainder", { x: "loop:i.i", y: `${name} by.result` });
    }
    b.node("zero", "num-const", { type: "i32", value: 0 }, "loop");
    place(b, "is fourth", "equal", { x: "turn4.remainder", y: "zero.result" });
    kept.forEach((_, index) => {
      b.shiftRegister(`register${index}`, "loop");
      b.wire("nothing.result", `register${index}.left.init`);
    });
    const outputs = [];
    const terminal = (place) => (place < 0 ? `register${-place - 1}.left.value` : outputs[place]);
    nodes.forEach(({ kind, name, inputs }, index) => {
      outputs.push(KINDS[kind].build(b, `node${index}`, inputs.map(terminal), name));
      place(b, `shown${index}`, "variant-indicator", { value: outputs[index] });
    });
    kept.forEach((place, index) => b.wire(outputs[place], `register${index}.right.value`));
  });
}

test("a random diagram of variants gives what a plain evaluator does, and its second Run leaves the blocks of its first", async () => {
  let checked = 0;
  for (let seed = FIRST_SEED; seed < FIRST_SEED + DIAGRAMS; seed++) {
    const body = randomBody(randomSource(seed));
    const expected = evaluate(body);
    if (!expected) continue;
    checked++;
    const context = `seed ${seed}: ${JSON.stringify(body)}`;
    const ovi = build(body);
    const compiled = compilar(ovi.g, CAT);
    assert.equal(compiled.errores, undefined, `${context}: ${JSON.stringify(compiled.errores)}`);
    const state = {};
    const inUse = [];
    for (const options of [{}, {}, { poolPorts: pool.connect() }]) {
      const shown = await ejecutar(compiled, {}, { estado: state, runHost: "javascript", ...options });
      body.nodes.forEach(({ kind }, index) => assert.deepEqual(shown[ovi.id[`shown${index}`]], expected[index], `${context}: node ${index}, ${kind}`));
      inUse.push(blocksInUse(compiled, new DataView(state.memory.buffer, state.memory.byteOffset, state.memory.byteLength)).size);
    }
    assert.equal(inUse[1], inUse[0], `${context}: blocks in use after each Run`);
  }
  assert.ok(checked >= DIAGRAMS / 2, `only ${checked} diagrams were small enough`);
});
