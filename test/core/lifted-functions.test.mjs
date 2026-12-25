// The functions of one value over arrays and clusters, and the comparisons in both modes (DT-155), against what LabVIEW 2026 Q3 for Linux gives, case by case
// (test/fixtures/lifted-functions.json: block, Compare Aggregates?, types, inputs, outputs; from labview-captures/reports/2026-12-25-time-and-compare.md §1).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import * as Gr from "../../core/model/graph.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const CASES = JSON.parse(readFileSync(new URL("../fixtures/lifted-functions.json", import.meta.url)));
const PLAIN = { string: "str", boolean: "bool", path: "path" };
const NAMED = { NaN, Infinity, "-Infinity": -Infinity, "-0": -0 };

const panelBlock = (type, kind) => (type.cluster ? `cluster-${kind}` : type.array ? `arr-${kind}` : PLAIN[type] ? `${PLAIN[type]}-${kind}` : kind);
const typeConfig = (type) => (PLAIN[type] ? null : { type });

/** A value of the fixture as Solder has it: only in a number are the names NaN and the infinities. */
function valueOf(type, given) {
  if (type.array) return given.map((element) => valueOf(type.dims === 2 ? { array: type.array } : type.array, element));
  if (type.cluster) return given.map((element, field) => valueOf(type.cluster[field].type, element));
  if (type === "path") return { kind: 0, components: given.split("/").filter(Boolean) };
  return typeof given === "string" && type !== "string" ? NAMED[given] : given;
}
/** As it is compared: arrays of any kind as plain ones, a table with no columns as an empty one, −0 as 0 and Booleans as such. */
function plain(value) {
  if (!Array.isArray(value) && !ArrayBuffer.isView(value)) return value === 0 ? 0 : value;
  const elements = Array.from(value, plain);
  return elements.length > 0 && elements.every((element) => Array.isArray(element) && element.length === 0) ? [] : elements;
}
const outputOf = (type, given) => plain(typeof type === "object" || type !== "boolean" ? valueOf(type, given) : given);

/** The diagram of a node of `block` with controls of `types`: its graph, its types and the ids of the controls. */
function diagramOf(block, aggregates, types) {
  const config = aggregates ? { "compare-aggregates": true } : null;
  const ovi = buildOVI(CAT, (b) => {
    b.node("node", block, config);
    types.forEach((type, input) => {
      b.node(`in ${input}`, panelBlock(type, "control"), typeConfig(type));
      b.wire(`in ${input}.result`, `node.${CAT.puertos({ tipo: block, config }).in[input].name}`);
    });
  });
  return { g: ovi.g, node: ovi.id.node, controls: types.map((_, input) => ovi.id[`in ${input}`]), resolved: Gr.tipos(ovi.g, CAT) };
}

/** Compiles the diagram with an indicator on each output and gives the function that runs it on some inputs. */
function runnerOf({ g, node, controls, resolved }) {
  const { tipo, config } = g.nodos.find(({ id }) => id === node);
  const outputs = CAT.puertos({ tipo, config }).out.map(({ name }) => ({ name, type: resolved.salidas.get(`${node}.${name}`) }));
  let whole = g;
  const shown = outputs.map(({ name, type }) => {
    const made = Gr.crearNodo(whole, CAT, panelBlock(type, "indicator"), 0, 0);
    whole = PLAIN[type] ? made.g : Gr.fijarConfig(made.g, made.id, { type });
    whole = Gr.conectar(whole, CAT, { nodo: node, puerto: name, dir: "out" }, { nodo: made.id, puerto: "value", dir: "in" }).g;
    return made.id;
  });
  const compiled = compilar(whole, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  return async (values) => {
    const written = await ejecutar(compiled, Object.fromEntries(controls.map((id, input) => [id, values[input]])));
    return shown.map((id) => plain(written[id]));
  };
}

for (const block of new Set(CASES.map(([name]) => name))) {
  test(`${block} over arrays and clusters gives what LabVIEW gives`, async () => {
    const runners = new Map();
    const wrong = [];
    for (const [, aggregates, types, inputs, outputs] of CASES.filter(([name]) => name === block)) {
      const key = JSON.stringify([aggregates, types]);
      if (!runners.has(key)) {
        const diagram = diagramOf(block, aggregates, types);
        runners.set(key, { run: runnerOf(diagram), outs: CAT.puertos({ tipo: block }).out.map(({ name }) => diagram.resolved.salidas.get(`${diagram.node}.${name}`)) });
      }
      const { run, outs } = runners.get(key);
      const actual = await run(inputs.map((given, input) => valueOf(types[input], given)));
      // The two outputs of In Range and Coerce were measured apart: null is the one not read.
      const expected = outputs.map((given, output) => (given === null ? actual[output] : outputOf(outs[output], given)));
      try {
        assert.deepEqual(actual, expected);
      } catch {
        wrong.push(`${key} ${JSON.stringify(inputs)} gave ${JSON.stringify(actual)}, LabVIEW ${JSON.stringify(outputs)}`);
      }
    }
    assert.equal(wrong.length, 0, `${wrong.length} wrong\n${wrong.slice(0, 8).join("\n")}`);
  });
}

const [LIST, TABLE, NAMES] = [{ array: "number" }, { array: "number", dims: 2 }, { array: "string" }];
const cluster = (...types) => ({ cluster: types.map((type, place) => ({ name: `e${place}`, type })) });
const POINT = cluster("number", "number");

test("what does not go together breaks a wire, as LabVIEW's table says", () => {
  const isBroken = (block, types, aggregates = false) => [...diagramOf(block, aggregates, types).resolved.cables.values()].some(({ roto }) => roto);
  const BROKEN = [
    ["equal", [LIST, TABLE]], ["equal", [POINT, cluster("number", "number", "number")]], ["equal", [{ array: POINT }, LIST]], ["equal", [LIST, NAMES]], ["add", [LIST, TABLE]], ["add", [POINT, LIST]],
    ["add", [{ array: POINT }, LIST]], ["add", [cluster("number", "string"), cluster("number", "string")]], ["string-length", [LIST]], ["string-length", [cluster("number", "string")]], ["equal-to-0", [{ array: "boolean" }]],
    ["equal", [LIST, "number"], true], ["equal", [POINT, "number"], true], ["equal", [{ array: POINT }, POINT], true], ["max-and-min", [LIST, "number"], true], ["in-range-and-coerce", [LIST, "number", "number"], true],
    ["select", ["number", "boolean", LIST]], ["select", [LIST, "boolean", TABLE]], ["select", [LIST, { array: "boolean" }, LIST]],
  ];
  for (const [block, types, aggregates] of BROKEN) assert.ok(isBroken(block, types, aggregates), `${block} ${JSON.stringify(types)}`);
  const WHOLE = [["equal", [LIST, "number"]], ["equal", [{ array: POINT }, POINT]], ["add", [{ array: POINT }, "number"]], ["equal", [LIST, { array: "i32" }], true], ["max-and-min", ["string", "string"]]];
  for (const [block, types, aggregates] of WHOLE) assert.ok(!isBroken(block, types, aggregates), `${block} ${JSON.stringify(types)}`);
});

test("a cluster with a path and a string goes field by field through Empty String/Path?", async () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("path", "path-control");
    b.node("text", "str-control");
    b.node("bundle", "bundle", { elements: 2 });
    b.node("empty", "empty-string-path");
  });
  let { g } = ovi;
  const connect = (from, out, to, into) => { g = Gr.conectar(g, CAT, { nodo: from, puerto: out, dir: "out" }, { nodo: to, puerto: into, dir: "in" }).g; };
  const rows = () => CAT.puertos(g.nodos.find(({ id }) => id === ovi.id.bundle)).in.filter(({ name }) => name !== "cluster").map(({ name }) => name);
  connect(ovi.id.path, "result", ovi.id.bundle, rows()[0]);
  connect(ovi.id.text, "result", ovi.id.bundle, rows()[1]);
  connect(ovi.id.bundle, CAT.puertos({ tipo: "bundle", config: { elements: 2 } }).out[0].name, ovi.id.empty, "string-path");
  const type = Gr.tipos(g, CAT).salidas.get(`${ovi.id.empty}.result`);
  assert.deepEqual(type.cluster.map((field) => field.type), ["boolean", "boolean"]);
  const made = Gr.crearNodo(g, CAT, "cluster-indicator", 0, 0);
  g = Gr.fijarConfig(made.g, made.id, { type });
  connect(ovi.id.empty, "result", made.id, "value");
  const compiled = compilar(g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const shown = async (components, text) => plain((await ejecutar(compiled, { [ovi.id.path]: { kind: 0, components }, [ovi.id.text]: text }))[made.id]);
  assert.deepEqual([await shown(["a"], ""), await shown([], "x")], [[false, true], [true, false]]);
});

test("a path inside a cluster goes in from its control and comes out to its indicator, in an array too", async () => {
  const [FILE, NONE] = [{ kind: 0, components: ["tmp", "a b.txt"] }, { kind: 0, components: [] }];
  const record = cluster("path", "string", { array: "path" });
  for (const [type, value] of [[record, [FILE, "x", [FILE, NONE]]], [{ array: cluster("number", record) }, [[1, [NONE, "", []]], [2, [FILE, "y", [FILE]]]]]]) {
    const ovi = buildOVI(CAT, (b) => {
      b.node("in", panelBlock(type, "control"), { type });
      b.node("out", panelBlock(type, "indicator"), { type });
      b.wire("in.result", "out.value");
    });
    const compiled = compilar(ovi.g, CAT);
    assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
    for (const engine of ["v8", "wasmtime"]) assert.deepEqual((await ejecutar(compiled, { [ovi.id.in]: value }, { engine }))[ovi.id.out], value, engine);
  }
});
