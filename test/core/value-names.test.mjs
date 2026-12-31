// The names a value carries and those of a cluster's elements (DT-161), as measured in LabVIEW 2026 Q3 on 2026-12-25
// (labview-captures/reports/2026-12-25-bundle-names.md, local evidence never committed).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { elementTypeId } from "../../core/compiler/nodes/synchronization-emission.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import * as Gr from "../../core/model/graph.ts";
import { followWiredClusters } from "../../core/model/wired-clusters.ts";
import { CAT } from "../helpers.mjs";

const cluster = (...fields) => ({ cluster: fields.map(([name, type]) => ({ name, type })) });
const numbers = (...names) => cluster(...names.map((name) => [name, "number"]));
const namesOf = (type) => (type.array ?? type).cluster.map((field) => field.name);

/** A diagram built by names: `add(name, block, config, label)`, and wires as "node.port". */
class Diagram {
  g = Gr.nuevo();
  ids = {};

  place(name, created) {
    this.g = created.g;
    this.ids[name] = created.id;
  }

  add(name, block, config, label) {
    this.place(name, Gr.crearNodo(this.g, CAT, block, 0, 0));
    if (config) this.g = Gr.fijarConfig(this.g, this.ids[name], config);
    if (label !== undefined) this.label(name, label);
  }

  label(name, text) {
    this.g = { ...this.g, nodos: this.g.nodos.map((node) => (node.id === this.ids[name] ? { ...node, label: { text } } : node)) };
  }

  terminal(end, dir) {
    const [name, port] = end.split(".");
    return { nodo: this.ids[name], puerto: port, dir };
  }

  wire(from, to) {
    const { g, motivo } = Gr.conectar(this.g, CAT, this.terminal(from, "out"), this.terminal(to, "in"));
    assert.ok(!motivo, `${from} → ${to}: ${motivo}`);
    this.g = g;
  }

  type(end) {
    const { nodo, puerto } = this.terminal(end, "out");
    return Gr.tipos(this.g, CAT).salidas.get(`${nodo}.${puerto}`);
  }

  /** The names a Bundle gives to elements wired from `sources`. */
  bundled(...sources) {
    const name = `bundle ${Object.keys(this.ids).length}`;
    this.add(name, "bundle", { rows: sources.length });
    sources.forEach((source, row) => this.wire(source, `${name}.campo-${row}`));
    return namesOf(this.type(`${name}.result`));
  }

  async run(values = {}) {
    const compiled = compilar(this.g, CAT);
    assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
    const shown = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([name, value]) => [this.ids[name], value])));
    return Object.fromEntries(Object.entries(this.ids).map(([name, id]) => [name, shown[id]]));
  }
}

test("a Bundle names its elements after the labels of what is wired to them, and a function's result has none", () => {
  const d = new Diagram();
  d.add("alpha", "control", undefined, "Alpha");
  d.add("empty", "control", undefined, "");
  d.add("konst", "const", undefined, "Konst");
  d.add("bare", "const", undefined, "");
  d.add("sum", "add", undefined, "Add");
  d.wire("alpha.result", "sum.a");
  d.wire("alpha.result", "sum.b");
  assert.deepEqual(d.bundled("alpha.result", "empty.result", "konst.result", "bare.result", "sum.result", "alpha.result"), ["Alpha", "", "Konst", "", "", "Alpha"]);
  d.label("alpha", "Renamed");
  assert.deepEqual(d.bundled("alpha.result"), ["Renamed"]);
});

test("an Unbundle's outputs keep the names of the cluster's elements, and a cluster its own inside another", () => {
  const d = new Diagram();
  d.add("outer", "cluster-control", { type: numbers("p", "q") }, "Outer");
  d.add("unbundle", "unbundle");
  d.wire("outer.result", "unbundle.value");
  d.g = followWiredClusters(d.g, CAT);
  d.add("by name", "unbundle-by-name", { items: ["q"] });
  d.wire("outer.result", "by name.cluster");
  assert.deepEqual(d.bundled("unbundle.campo-1", "unbundle.campo-0", "by name.element-0", "outer.result"), ["q", "p", "q", "Outer"]);
  d.add("nest", "bundle", { rows: 1 });
  d.wire("outer.result", "nest.campo-0");
  assert.deepEqual(d.type("nest.result"), cluster(["Outer", numbers("p", "q")]));
});

test("a Bundle with its top wired has the names of the top, even empty ones", () => {
  const d = new Diagram();
  d.add("top", "cluster-control", { type: numbers("p", "") }, "Top");
  d.add("alpha", "control", undefined, "Alpha");
  d.add("bundle", "bundle");
  d.wire("top.result", "bundle.cluster");
  d.g = followWiredClusters(d.g, CAT);
  d.wire("alpha.result", "bundle.campo-1");
  assert.deepEqual(namesOf(d.type("bundle.result")), ["p", ""]);
});

test("a name goes through a tunnel and a shift register, whose value has the name of the initial one", () => {
  const d = new Diagram();
  d.add("alpha", "control", undefined, "Alpha");
  d.add("beta", "control", undefined, "Beta");
  d.place("loop", Gr.crearEstructura(d.g, CAT, "for-loop", 0, 0, 200, 150));
  const register = Gr.crearRegistro(d.g, CAT, d.ids.loop, 20);
  d.g = register.g;
  Object.assign(d.ids, { left: register.izquierdo, right: register.derecho });
  for (const side of ["in", "out"]) d.place(`tunnel ${side}`, Gr.crearTunel(d.g, CAT, d.ids.loop, side, 60));
  d.g = Gr.fijarConfig(d.g, d.ids["tunnel out"], { indexado: false });
  d.wire("beta.result", "left.init");
  d.wire("alpha.result", "tunnel in.x");
  d.wire("tunnel in.y", "tunnel out.x");
  d.wire("tunnel in.y", "right.value");
  assert.deepEqual(d.bundled("tunnel out.y", "right.result"), ["Alpha", "Beta"]);
});

/** Two clusters of two numbers named `first` and `second`, in controls "one" and "two". */
function twoClusters(first, second) {
  const d = new Diagram();
  d.add("one", "cluster-control", { type: numbers(...first) }, "One");
  d.add("two", "cluster-control", { type: numbers(...second) }, "Two");
  return d;
}

test("where clusters meet, each element takes the last name that is not empty", () => {
  for (const [first, second, merged] of [[["a", "b"], ["x", "y"], ["x", "y"]], [["a", ""], ["", "b"], ["a", "b"]], [["c", "d"], ["a", ""], ["a", "d"]]]) {
    const d = twoClusters(first, second);
    d.add("array", "build-array", { inputs: 2 });
    // The order of the inputs counts, and not that of the wires (measured).
    d.wire("two.result", "array.element-1");
    d.wire("one.result", "array.element-0");
    d.add("select", "select");
    d.add("chosen", "bool-control");
    d.wire("chosen.result", "select.s");
    d.wire("two.result", "select.f");
    d.wire("one.result", "select.t");
    assert.deepEqual(namesOf(d.type("array.result")), merged);
    assert.deepEqual(namesOf(d.type("select.result")), merged);
  }
});

test("a Case's output takes the names of its last frame", () => {
  const d = twoClusters(["c", "d"], ["a", ""]);
  d.place("case", Gr.crearEstructura(d.g, CAT, "case-structure", 0, 0, 200, 150));
  d.place("out", Gr.crearTunel(d.g, CAT, d.ids.case, "out", 0));
  for (const [frame, source] of ["one", "two"].entries()) {
    d.place(`in ${source}`, Gr.crearTunel(d.g, CAT, d.ids.case, "in", 20 + 20 * frame));
    d.wire(`${source}.result`, `in ${source}.x`);
    d.wire(`in ${source}.y`, `out.x-${frame}`);
  }
  assert.deepEqual(namesOf(d.type("out.y")), ["a", "d"]);
  assert.deepEqual(d.bundled("out.y"), ["Two"]);
});

test("Equal? of two clusters names its Booleans only where both elements have one name", () => {
  const d = twoClusters(["a", "b"], ["a", "y"]);
  d.add("equal", "equal");
  d.wire("one.result", "equal.x");
  d.wire("two.result", "equal.y");
  assert.deepEqual(d.type("equal.result"), cluster(["a", "boolean"], ["", "boolean"]));
});

test("clusters whose elements have other names are wired whole, with no dot, and their values go by position", async () => {
  const d = new Diagram();
  d.add("source", "cluster-control", { type: numbers("a", "b") }, "Source");
  d.add("swapped", "cluster-indicator", { type: numbers("b", "a") }, "Swapped");
  d.wire("source.result", "swapped.value");
  d.add("list", "arr-control", { type: { array: cluster(["a", "string"], ["b", "number"]) } }, "List");
  d.add("other list", "arr-indicator", { type: { array: cluster(["x", "string"], ["y", "number"]) } }, "Other list");
  d.wire("list.result", "other list.value");
  for (const wire of Gr.tipos(d.g, CAT).cables.values()) assert.deepEqual([wire.roto, wire.coercion], [null, false]);
  const shown = await d.run({ source: [1, 2], list: [["hi", 3], ["yo", 4]] });
  assert.deepEqual(shown.swapped, [1, 2]);
  assert.deepEqual(shown["other list"], [["hi", 3], ["yo", 4]]);
});

test("a cluster of other types, or of an enum with other items, still breaks the wire", () => {
  const enumOf = (...items) => cluster(["mode", { enum: items }]);
  for (const [from, to] of [[numbers("a", "b"), numbers("a")], [cluster(["a", "string"]), cluster(["a", "boolean"])], [enumOf("on", "off"), enumOf("on", "none")]]) {
    const d = new Diagram();
    d.add("source", "cluster-control", { type: from });
    d.add("shown", "cluster-indicator", { type: to });
    d.g = Gr.conectar(d.g, CAT, d.terminal("source.result", "out"), d.terminal("shown.value", "in")).g;
    assert.ok([...Gr.tipos(d.g, CAT).cables.values()][0].roto, JSON.stringify([from, to]));
  }
});

test("a queue of a name is found by a cluster of the same types, whatever their names", () => {
  assert.equal(elementTypeId(numbers("a", "b")), elementTypeId(numbers("x", "y")));
  assert.notEqual(elementTypeId(numbers("a", "b")), elementTypeId(cluster(["a", "number"], ["b", "string"])));
});

test("Flatten To JSON takes what a Bundle of labelled controls makes", async () => {
  const d = new Diagram();
  d.add("volts", "control", undefined, "Volts");
  d.add("name", "str-control", undefined, "Name");
  d.add("bundle", "bundle", { rows: 2 });
  d.wire("volts.result", "bundle.campo-0");
  d.wire("name.result", "bundle.campo-1");
  d.add("json", "flatten-to-json");
  d.wire("bundle.result", "json.anything");
  d.add("text", "str-indicator");
  d.wire("json.json", "text.value");
  assert.equal((await d.run({ volts: 1.5, name: "hi" })).text, '{"Volts":1.5,"Name":"hi"}');
});

test("a By Name node saved when a Bundle's elements had no names still reads the first one", async () => {
  const d = new Diagram();
  d.add("volts", "control", undefined, "Volts");
  d.add("amps", "control", undefined, "Amps");
  d.add("bundle", "bundle", { rows: 2 });
  d.wire("volts.result", "bundle.campo-0");
  d.wire("amps.result", "bundle.campo-1");
  d.add("by name", "unbundle-by-name", { items: [""] });
  d.wire("bundle.result", "by name.cluster");
  d.add("shown", "indicator");
  d.wire("by name.element-0", "shown.value");
  assert.equal((await d.run({ volts: 3, amps: 4 })).shown, 3);
});
