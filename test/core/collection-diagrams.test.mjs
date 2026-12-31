// Random diagrams that make, change, nest, gather and let go of maps and sets (DT-179): what each node gives is checked against a plain evaluator, whose
// values are copied whole and share nothing, and a second Run of the same OVI has to leave as many blocks in use as the first
// (heap-census.mjs). The map's values are sets, which are shared and not written as bytes. SOLDER_PROPERTY_DIAGRAMS asks for a longer hunt,
// from SOLDER_PROPERTY_FIRST_SEED on.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";
import { blocksInUse } from "./heap-census.mjs";
import { randomSource } from "./random-diagrams.mjs";

const DIAGRAMS = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 40);
const FIRST_SEED = Number(process.env.SOLDER_PROPERTY_FIRST_SEED ?? 1);
/** More turns than a node of the tree has slots, so that nodes are split and joined. */
const [TURNS, REGISTERS, NODES] = [45, 2, 10];
const NAMES = ["", "a", "channel", "channel 1", "unit"];

const pool = createNodePool(3);
after(() => pool.close());

const SET = { set: "i32" };
const MAP = { map: { key: "string", value: SET } };
const TYPES = { map: MAP, set: SET };
const byKey = ([one], [other]) => (one < other ? -1 : 1);
const without = (map, name) => map.filter(([key]) => key !== name);
const withElement = (set, element) => [...new Set([...set, element])].sort((one, other) => one - other);

const place = (b, id, block, wires, config = null, inside = "loop") => {
  b.node(id, block, config, inside);
  for (const [port, from] of Object.entries(wires)) b.wire(from, `${id}.${port}`);
};
const nameNode = (b, id, name) => {
  b.node(`${id} name`, "str-const", { value: name }, "loop");
  return `${id} name.result`;
};
const clusterOf = (kind) => ({ cluster: [{ name: "n", type: "i32" }, { name: "held", type: TYPES[kind] }] });

/** Nodes of the kind `kind` that give back what they are given, by another way. */
const passing = (kind) => ({
  chosen: {
    takes: [kind, kind], gives: kind,
    value: ([whenTrue, whenFalse], { turn }) => (turn % 4 === 0 ? whenTrue : whenFalse),
    build: (b, id, [whenTrue, whenFalse]) => (place(b, id, "select", { t: whenTrue, s: "is fourth.result", f: whenFalse }), `${id}.result`),
  },
  before: {
    takes: [kind], gives: kind,
    value: (_, { before }) => before ?? [],
    keeps: ([value]) => value,
    build: (b, id, [value]) => (place(b, id, "feedback-node", { input: value, initializer: `none ${kind}.result` }), `${id}.output`),
  },
  clustered: {
    takes: [kind], gives: kind,
    value: ([value]) => value,
    build(b, id, [value]) {
      place(b, `${id} cluster`, "bundle", { "campo-0": "turn4.remainder", "campo-1": value }, { type: clusterOf(kind) });
      place(b, id, "unbundle", { value: `${id} cluster.result` }, { type: clusterOf(kind) });
      return `${id}.campo-1`;
    },
  },
  indexed: {
    takes: [kind, kind], gives: kind,
    value: (values, { turn }) => values[turn % 4] ?? [],
    build(b, id, values) {
      place(b, `${id} array`, "build-array", Object.fromEntries(values.map((from, index) => [`element-${index}`, from])), { inputs: values.length });
      place(b, id, "index-array", { array: `${id} array.result`, index: "turn4.remainder" }, { dims: 1 });
      return `${id}.element`;
    },
  },
  throughVariant: {
    takes: [kind], gives: kind,
    value: ([value]) => value,
    build(b, id, [value]) {
      place(b, `${id} variant`, "to-variant", { anything: value });
      place(b, id, "variant-to-data", { variant: `${id} variant.variant`, type: `none ${kind}.result` });
      return `${id}.data`;
    },
  },
});

/** What a node does, twice: `value` in the evaluator and `build` in the diagram, which answers its output terminal. */
const KINDS = {
  ...Object.fromEntries(["map", "set"].flatMap((kind) => Object.entries(passing(kind)).map(([name, node]) => [`${name} ${kind}`, node]))),
  insert: {
    takes: ["map", "set"], gives: "map",
    value: ([map, set], { name }) => [...without(map, name), [name, set]].sort(byKey),
    build: (b, id, [map, value], name) => (place(b, id, "insert-into-map", { map, key: nameNode(b, id, name), value }), `${id}.map-out`),
  },
  remove: {
    takes: ["map"], gives: "map",
    value: ([map], { name }) => without(map, name),
    build: (b, id, [map], name) => (place(b, id, "remove-from-map", { map, key: nameNode(b, id, name) }), `${id}.map-out`),
  },
  removed: {
    takes: ["map"], gives: "set",
    value: ([map], { name }) => map.find(([key]) => key === name)?.[1] ?? [],
    build: (b, id, [map], name) => (place(b, id, "remove-from-map", { map, key: nameNode(b, id, name) }), `${id}.value`),
  },
  look: {
    takes: ["map", "set"], gives: "set",
    value: ([map, otherwise], { name }) => map.find(([key]) => key === name)?.[1] ?? otherwise,
    build: (b, id, [map, otherwise], name) => (place(b, id, "look-in-map", { map, key: nameNode(b, id, name), "default-value": otherwise }), `${id}.value`),
  },
  built: {
    takes: ["set", "set"], gives: "map",
    value: ([, second], { name }) => [[name, second]],
    build: (b, id, [first, second], name) => (place(b, id, "build-map", { "key-0": nameNode(b, id, name), "value-0": first, "key-1": `${id} name.result`, "value-1": second }, { inputs: 2 }), `${id}.map`),
  },
  add: { takes: ["set"], gives: "set", value: ([set], { turn }) => withElement(set, turn), build: (b, id, [set]) => (place(b, id, "insert-into-set", { set, element: "loop:i.i" }), `${id}.set-out`) },
  drop: { takes: ["set"], gives: "set", value: ([set], { turn }) => set.filter((element) => element !== turn % 4), build: (b, id, [set]) => (place(b, id, "remove-from-set", { set, element: "turn4.remainder" }), `${id}.set-out`) },
  gathered: {
    takes: ["map"], gives: "set",
    // The number of elements of each of the map's sets, by a loop that indexes it.
    value: ([map]) => map.map(([, set]) => set.length).reduce(withElement, []),
    build(b, id, [map]) {
      b.loop(`${id} each`, "for-loop");
      b.inside(`${id} each`, "loop");
      b.tunnel(`${id} in`, `${id} each`, "in");
      b.tunnelMode(`${id} in`, "indexing");
      b.wire(map, `${id} in.x`);
      const pair = { cluster: [{ name: "key", type: "string" }, { name: "value", type: SET }] };
      place(b, `${id} pair`, "unbundle", { value: `${id} in.y` }, { type: pair }, `${id} each`);
      place(b, `${id} size`, "collection-size", { collection: `${id} pair.campo-1` }, null, `${id} each`);
      b.shiftRegister(`${id} register`, `${id} each`);
      b.wire("none set.result", `${id} register.left.init`);
      place(b, `${id} put`, "insert-into-set", { set: `${id} register.left.value`, element: `${id} size.size` }, null, `${id} each`);
      b.wire(`${id} put.set-out`, `${id} register.right.value`);
      return `${id} register.right.result`;
    },
  },
};

/** A random body: each node takes registers and nodes before it, of the kind it needs, and each register keeps one for the next turn. */
function randomBody(random) {
  const nodes = [];
  // A place below 0 is a register: the first ones hold maps and the others sets.
  const placesOf = (kind) => [
    ...Array.from({ length: REGISTERS }, (_, index) => -1 - index - (kind === "set" ? REGISTERS : 0)),
    ...nodes.flatMap((node, index) => (KINDS[node.kind].gives === kind ? [index] : [])),
  ];
  for (let index = 0; index < NODES; index++) {
    const kind = random.pick(Object.keys(KINDS));
    nodes.push({ kind, name: random.pick(NAMES), inputs: KINDS[kind].takes.map((taken) => random.pick(placesOf(taken))) });
  }
  return { nodes, kept: ["map", "set"].flatMap((kind) => Array.from({ length: REGISTERS }, () => random.pick(placesOf(kind)))) };
}

/** What each node gives in the last turn. */
function evaluate({ nodes, kept }) {
  let registers = kept.map(() => []);
  let held = nodes.map(() => undefined);
  let given = [];
  for (let turn = 0; turn < TURNS; turn++) {
    given = [];
    const valueAt = (from) => (from < 0 ? registers[-from - 1] : given[from]);
    for (const [index, { kind, name, inputs }] of nodes.entries()) given.push(KINDS[kind].value(inputs.map(valueAt), { turn, name, before: held[index] }));
    held = nodes.map(({ kind, inputs }) => KINDS[kind].keeps?.(inputs.map(valueAt)));
    registers = kept.map(valueAt);
  }
  return given;
}

/** The body in a For Loop, each node's output shown by an indicator in it. */
function build({ nodes, kept }) {
  return buildOVI(CAT, (b) => {
    b.loop("loop", "for-loop");
    b.node("turns", "num-const", { type: "i32", value: TURNS });
    b.wire("turns.result", "loop:N.count");
    // A wire of a map or a set that enters a For Loop is indexed (measured): each scope has empty ones of its own.
    for (const [name, inside] of [["no", null], ["none", "loop"]]) for (const kind of ["map", "set"]) b.node(`${name} ${kind}`, `${kind}-constant`, { type: TYPES[kind] }, inside);
    b.node("four", "num-const", { type: "i32", value: 4 }, "loop");
    place(b, "turn4", "quotient-remainder", { x: "loop:i.i", y: "four.result" });
    b.node("zero", "num-const", { type: "i32", value: 0 }, "loop");
    place(b, "is fourth", "equal", { x: "turn4.remainder", y: "zero.result" });
    kept.forEach((_, index) => {
      b.shiftRegister(`register${index}`, "loop");
      b.wire(`no ${index < REGISTERS ? "map" : "set"}.result`, `register${index}.left.init`);
    });
    const outputs = [];
    const terminal = (from) => (from < 0 ? `register${-from - 1}.left.value` : outputs[from]);
    nodes.forEach(({ kind, name, inputs }, index) => {
      outputs.push(KINDS[kind].build(b, `node${index}`, inputs.map(terminal), name));
      const { gives } = KINDS[kind];
      place(b, `shown${index}`, `${gives}-indicator`, { value: outputs[index] }, { type: TYPES[gives] });
    });
    kept.forEach((from, index) => b.wire(terminal(from), `register${index}.right.value`));
  });
}

test("a random diagram of maps and sets gives what a plain evaluator does, and its second Run leaves the blocks of its first", async () => {
  for (let seed = FIRST_SEED; seed < FIRST_SEED + DIAGRAMS; seed++) {
    const body = randomBody(randomSource(seed));
    const expected = evaluate(body);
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
});
