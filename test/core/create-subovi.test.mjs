// Create SubOVI (DT-164), as measured in LabVIEW 2026 Q3 on 2026-12-25 (labview-captures/reports/2026-12-25-create-subvi-1-basic.md, -2-hard-cases.md and -3-shadow-contents-wires.md, local
// evidence never committed). That a program goes on giving the same is create-subovi-properties.test.mjs's.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createSubOvi, createSubOviFromWires } from "../../core/model/create-subovi.ts";
import { connectorFor, panelPlaces } from "../../core/model/create-subovi-connector.ts";
import { escribir, leer } from "../../core/model/ovi-format.ts";
import * as Gr from "../../core/model/graph.ts";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";

const NEW_OVI = "/new.ovi";

/** An OVI built as in buildOVI, whose panel objects are labelled as they are named and stand where `places` says. */
function labelled(steps, places = {}) {
  const ovi = buildOVI(CAT, steps);
  const names = new Map(Object.entries(ovi.id).map(([name, id]) => [id, name]));
  ovi.g = {
    ...ovi.g,
    nodos: ovi.g.nodos.map((node) => {
      const [x, y] = places[names.get(node.id)] ?? [node.x, node.y];
      return { ...node, x, y, ...(CAT.bloque(node.tipo).panel && { label: { text: names.get(node.id) }, panel: { x: 0, y: 0 } }) };
    }),
  };
  return ovi;
}

const take = (ovi, ...names) => createSubOvi(ovi.g, CAT, names.map((name) => ovi.id[name]));

/** The new OVI's terminals as `label`, and `cell`, from the top of the diagram. */
function terminalsOf({ subOvi }) {
  const label = (name) => subOvi.nodos.find((node) => node.name === name).label.text;
  const { pattern, inputs, outputs } = subOvi.vi.connector;
  return { pattern, inputs: Object.fromEntries(inputs.map(({ name, cell }) => [label(name), cell])), outputs: Object.fromEntries(outputs.map(({ name, cell }) => [label(name), cell])) };
}

async function run(g, catalog, values = {}) {
  const compiled = compilar(g, catalog);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  return ejecutar(compiled, values);
}

/** Runs the caller whole and split, and checks that `indicators` show the same. */
async function sameResults(ovi, created, values, indicators) {
  const byId = Object.fromEntries(Object.entries(values).map(([name, value]) => [ovi.id[name], value]));
  const [whole, split] = [await run(ovi.g, CAT, byId), await run(created.callerWith(NEW_OVI).g, callerCatalog({ [NEW_OVI]: { g: created.subOvi } }), byId)];
  for (const name of indicators) assert.deepEqual(split[ovi.id[name]], whole[ovi.id[name]], name);
  return split;
}

/** r = (a + b) * c, the case all the measures begin with. */
const base = () =>
  labelled((b) => {
    for (const name of ["a", "b", "c"]) b.node(name, "control");
    b.node("add", "add");
    b.node("mul", "mul");
    b.node("r", "indicator");
    b.wire("a.result", "add.a");
    b.wire("b.result", "add.b");
    b.wire("add.result", "mul.a");
    b.wire("c.result", "mul.b");
    b.wire("mul.result", "r.value");
  }, { a: [100, 200], b: [100, 260], c: [100, 320], add: [220, 226], mul: [300, 260], r: [420, 254] });

test("the new OVI has a control for each source, named as it is, and an indicator that does not take its indicator's name", async () => {
  const ovi = base();
  const created = take(ovi, "add", "mul");
  assert.deepEqual(terminalsOf(created), { pattern: 4815, inputs: { a: 11, b: 10, c: 9 }, outputs: { Numeric: 3 } });
  assert.equal((await sameResults(ovi, created, { a: 1, b: 2, c: 3 }, ["r"]))[ovi.id.r], 9);
  assert.ok(leer(escribir(created.subOvi, CAT), CAT), "it is saved and opens");
});

test("the nodes keep their places among them, the call goes to the middle of what it replaces and nothing else moves", () => {
  const ovi = base();
  const created = take(ovi, "add", "mul");
  const at = (g, id) => g.nodos.find((node) => node.id === id);
  const [add, mul] = [at(created.subOvi, ovi.id.add), at(created.subOvi, ovi.id.mul)];
  assert.deepEqual([mul.x - add.x, mul.y - add.y], [80, 34]);
  const a = created.subOvi.nodos.find((node) => node.label?.text === "a");
  assert.deepEqual([a.x, a.y, add.x, add.y], [20, 10, 140, 36], "the measured places");
  const { g, call } = created.callerWith(NEW_OVI);
  assert.deepEqual([at(g, call).x, at(g, call).y], [260, 243], "the mean of the two centres");
  for (const name of ["a", "b", "c", "r"]) assert.deepEqual([at(g, ovi.id[name]).x, at(g, ovi.id[name]).y], [at(ovi.g, ovi.id[name]).x, at(ovi.g, ovi.id[name]).y]);
});

test("each object of the panel is where its cell is on the pane, with no empty column nor row", () => {
  const cells = [11, 10, 9, 3];
  assert.deepEqual(panelPlaces(cells, 4815, cells.map(() => ({ width: 0, height: 0 }))), [{ x: 25, y: 30 }, { x: 25, y: 126 }, { x: 25, y: 222 }, { x: 133, y: 30 }]);
});

test("the pattern is the first with room for the inputs and the outputs, and it uses the cells LabVIEW uses", () => {
  const measured = [[1, 1, 4815, [11]], [3, 1, 4815, [9, 10, 11]], [6, 1, 4815, [4, 6, 7, 9, 10, 11]], [7, 1, 4815, [4, 5, 6, 7, 9, 10, 11]], [8, 1, 4815, [4, 5, 6, 7, 8, 9, 10, 11]], [9, 2, 4833, [0, 1, 2, 5, 7, 9, 12, 13, 14]], [10, 1, 4833, [0, 1, 2, 3, 5, 7, 9, 12, 13, 14]], [11, 1, 4833, [0, 1, 2, 3, 5, 7, 9, 11, 12, 13, 14]], [12, 1, 4834, [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 13]], [13, 1, 4834, [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13]], [19, 1, 4835, [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]], [20, 1, 4835, [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 27]]];
  for (const [inputs, outputs, pattern, cells] of measured) {
    const connector = connectorFor({ inputs, outputs });
    assert.deepEqual([connector.pattern, connector.inputs.toSorted((one, other) => one - other)], [pattern, cells], `${inputs}/${outputs}`);
  }
  assert.deepEqual(connectorFor({ inputs: 5, outputs: 3 }).outputs, [3, 2, 1]);
  assert.deepEqual(connectorFor({ inputs: 2, outputs: 2, errorInput: 0, errorOutput: 1 }), { pattern: 4815, inputs: [8, 11], outputs: [3, 0] }, "errors at the bottom corners, wherever they come from");
  for (let inputs = 0; inputs <= 28; inputs++) for (let outputs = 0; inputs + outputs <= 28; outputs++) {
    const { inputs: ins, outputs: outs } = connectorFor({ inputs, outputs, ...(inputs && { errorInput: inputs - 1 }), ...(outputs && { errorOutput: 0 }) });
    assert.deepEqual([ins.length, outs.length, new Set([...ins, ...outs]).size], [inputs, outputs, inputs + outputs], `${inputs}/${outputs}: a cell each`);
    assert.ok([...ins, ...outs].every((cell) => cell !== undefined));
  }
  assert.equal(connectorFor({ inputs: 28, outputs: 1 }), null);
});

test("an Invoke Node linked to a control that stays outside refuses it: a method cannot be called by a reference to a control yet (DT-184)", () => {
  const ovi = labelled((b) => {
    b.node("level", "control", { value: 1 });
    b.node("reset", "invoke-node", { class: "Control", method: "Reinitialize To Default", link: "level" });
    b.node("one", "const", { value: 1 });
    b.node("more", "add");
    b.wire("one.result", "more.a");
    b.wire("one.result", "more.b");
  });
  const link = ovi.g.nodos.find((node) => node.id === ovi.id.level).name;
  ovi.g = Gr.fijarConfig(ovi.g, ovi.id.reset, { link });
  assert.match(take(ovi, "reset", "more").refused, /Invoke Node calls a method of "level"/);
  assert.equal(take(ovi, "more").refused, undefined);
});

test("a Tree's method goes on a reference to the Tree, which comes in from the caller (DT-187)", async () => {
  const ovi = labelled((b) => {
    b.node("tree", "tree-control", { list: { items: [["old", [], "old", 0, false, false, 0]] } });
    b.node("add", "invoke-node", { class: "TreeControl", method: "Edit Tree Items:Add Item", link: b.nodeName("tree") });
    b.node("text", "str-control", { value: "new" });
    b.node("tag", "str-indicator");
    b.wire("text.result", "add.left-cell-string");
    b.wire("add.method", "tag.value");
  });
  const created = take(ovi, "add");
  assert.equal(created.refused, undefined);
  assert.equal(created.subOvi.nodos.find(({ tipo }) => tipo === "invoke-node").config.link, null);
  assert.equal((await sameResults(ovi, created, { text: "new" }, ["tag"]))[ovi.id.tag], "new");
});

test("over 28 terminals it is refused, and so is part of a loop with something outside it", () => {
  const ovi = labelled((b) => {
    b.node("build", "build-array", { inputs: 29 });
    for (let index = 0; index < 29; index++) { b.node(`c${index}`, "control"); b.wire(`c${index}.result`, `build.element-${index}`); }
    b.loop("loop", "for-loop");
    b.node("inside", "increment", undefined, "loop");
  });
  assert.match(take(ovi, "build").refused, /29 terminals/);
  assert.match(take(ovi, "build", "inside").refused, /inside a structure and part is outside/);
  assert.deepEqual(take(ovi, "loop:i"), { nothing: true }, "an iteration terminal alone does nothing");
  assert.deepEqual(createSubOvi(ovi.g, CAT, []), { nothing: true });
});

test("one source is one input and one output, however many places it goes to", async () => {
  const ovi = labelled((b) => {
    for (const [name, block] of [["x", "control"], ["one", "increment"], ["two", "negate"], ["y", "indicator"], ["z", "indicator"], ["w", "indicator"]]) b.node(name, block);
    b.wire("x.result", "one.x"); b.wire("x.result", "two.x");
    b.wire("one.result", "y.value"); b.wire("one.result", "z.value"); b.wire("two.result", "w.value");
  });
  const created = take(ovi, "one", "two");
  assert.deepEqual([created.subOvi.vi.connector.inputs.length, created.subOvi.vi.connector.outputs.length], [1, 2]);
  await sameResults(ovi, created, { x: 5 }, ["y", "z", "w"]);
});

/** x → Increment → y, and x → Negate → w outside. */
const passing = () =>
  labelled((b) => {
    for (const [name, block] of [["x", "control"], ["inc", "increment"], ["y", "indicator"], ["neg", "negate"], ["w", "indicator"]]) b.node(name, block);
    b.wire("x.result", "inc.x"); b.wire("inc.result", "y.value"); b.wire("x.result", "neg.x"); b.wire("neg.result", "w.value");
  });

test("a terminal of the panel stays in the caller, and its value goes through the connector", async () => {
  const cases = [
    [["x", "inc"], ["x in"], ["Numeric", "x out"]],
    [["inc", "y"], ["x"], ["y"]],
    [["inc"], ["x"], ["Numeric"]],
    [["x"], ["x in"], ["x out"]],
    [["y"], ["Numeric"], ["y"]],
  ];
  for (const [selected, inputs, outputs] of cases) {
    const ovi = passing();
    const created = take(ovi, ...selected);
    const terminals = terminalsOf(created);
    assert.deepEqual([Object.keys(terminals.inputs).sort(), Object.keys(terminals.outputs).sort()], [inputs, outputs], selected.join());
    const { g } = created.callerWith(NEW_OVI);
    for (const name of ["x", "y"]) assert.ok(g.nodos.some((node) => node.id === ovi.id[name]), `${name} stays`);
    await sameResults(ovi, created, { x: 5 }, ["y", "w"]);
  }
});

test("a code that waits for what it gives can only be an OVI apart", () => {
  const ovi = labelled((b) => {
    for (const [name, block] of [["x", "control"], ["a", "increment"], ["b", "negate"], ["c", "increment"], ["y", "indicator"]]) b.node(name, block);
    b.wire("x.result", "a.x"); b.wire("a.result", "b.x"); b.wire("b.result", "c.x"); b.wire("c.result", "y.value");
  });
  const created = take(ovi, "a", "c");
  assert.equal(created.callerWith, null);
  assert.deepEqual([created.subOvi.vi.connector.inputs.length, created.subOvi.vi.connector.outputs.length], [2, 2]);
  assert.ok(take(ovi, "a", "b", "c").callerWith);
  const objects = created.subOvi.nodos.filter((node) => node.panel);
  for (const one of objects) for (const other of objects) assert.ok(one === other || Math.abs(one.x - other.x) >= 40 || Math.abs(one.y - other.y) >= 40, "the two ends of what is left outside are in two places");
});

test("a loop with its Stop button is taken out with a warning: the button stays, and its value comes in once", async () => {
  const ovi = labelled((b) => {
    b.loop("loop", "while-loop");
    b.node("stop", "bool-control", undefined, "loop");
    b.node("count", "indicator");
    b.wire("stop.result", "loop:stop.stop");
    b.wire("loop:i.i", "count.value");
  });
  const created = take(ovi, "loop");
  assert.deepEqual(created.warnings.terminalsInLoops.map(({ label }) => label.text), ["stop"]);
  const inside = created.subOvi.nodos.find((node) => node.id === ovi.id.stop);
  assert.equal(inside.dentro, ovi.id.loop, "the new OVI has a button of its own, in the loop");
  const { g } = created.callerWith(NEW_OVI);
  assert.equal(g.nodos.find((node) => node.id === ovi.id.stop).dentro, undefined, "the caller's is out, wired to the call");
  await sameResults(ovi, created, { stop: true }, ["count"]);
  assert.equal(take(base(), "add").warnings.terminalsInLoops.length, 0);
});

test("a local variable becomes a node on a reference that comes in from the caller", async () => {
  const ovi = labelled((b) => {
    for (const [name, block] of [["x", "control"], ["inc", "increment"], ["y", "indicator"]]) b.node(name, block);
    b.node("local", "local-variable", { link: b.nodeName("x"), write: false });
    b.wire("local.value", "inc.x"); b.wire("inc.result", "y.value");
  });
  const created = take(ovi, "local", "inc");
  assert.deepEqual(Object.keys(terminalsOf(created).inputs), ["Digital in"]);
  assert.ok(!created.subOvi.nodos.some((node) => node.tipo === "local-variable"));
  const { g } = created.callerWith(NEW_OVI);
  assert.equal(g.nodos.find((node) => node.tipo === "control-reference").config.link, ovi.g.nodos.find((node) => node.id === ovi.id.x).name);
  const compiled = compilar(g, callerCatalog({ [NEW_OVI]: { g: created.subOvi } }));
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
});

test("an Event Structure is warned of, and its cases handle no event of the caller's controls", () => {
  const ovi = labelled((b) => {
    b.loop("events", "event-structure");
    b.node("k", "control");
    b.frames("events", [{ eventos: [{ event: "timeout" }] }, { eventos: [{ event: "value-change", source: b.nodeName("k") }] }]);
  });
  const created = take(ovi, "events");
  assert.equal(created.warnings.hasEventStructure, true);
  const structure = created.subOvi.nodos.find((node) => node.id === ovi.id.events);
  assert.deepEqual(structure.config.marcos.map(({ eventos }) => eventos.map(({ event }) => event)), [["timeout"], []]);
});

test("the new OVI runs as the caller does, and an uninitialised shift register keeps its value between runs", async () => {
  const ovi = labelled((b) => {
    b.node("n", "const", { value: 3 });
    b.loop("loop", "for-loop");
    b.shiftRegister("sum", "loop");
    b.node("inc", "increment", undefined, "loop");
    b.node("y", "indicator");
    b.wire("n.result", "loop:N.count"); b.wire("sum.left.value", "inc.x"); b.wire("inc.result", "sum.right.value"); b.wire("sum.right.result", "y.value");
    b.execution({ reentrancy: "preallocated" });
  });
  const created = take(ovi, "loop");
  assert.deepEqual(created.subOvi.vi.execution, { reentrancy: "preallocated" });
  const compiled = compilar(created.callerWith(NEW_OVI).g, callerCatalog({ [NEW_OVI]: { g: created.subOvi } }));
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const estado = {};
  const shown = [];
  for (let turn = 0; turn < 2; turn++) shown.push((await ejecutar(compiled, {}, { estado }))[ovi.id.y]);
  assert.deepEqual(shown, [3, 6]);
});

test("two inputs of one name are numbered, and the types are those of their sources", () => {
  const ovi = labelled((b) => {
    b.node("up", "control"); b.node("down", "control", { type: "i32", value: 0 }); b.node("add", "add"); b.node("y", "indicator");
    b.wire("up.result", "add.a"); b.wire("down.result", "add.b"); b.wire("add.result", "y.value");
  }, { up: [0, 0], down: [0, 90] });
  ovi.g = { ...ovi.g, nodos: ovi.g.nodos.map((node) => (["up", "down"].some((name) => ovi.id[name] === node.id) ? { ...node, label: { text: "dup" } } : node)) };
  const { subOvi } = take(ovi, "add");
  const types = Object.fromEntries(subOvi.nodos.filter((node) => node.tipo === "control").map((node) => [node.label.text, node.config.type]));
  assert.deepEqual(types, { "dup 2": "number", dup: "i32" });
});

test("from a wire, the value goes through the new OVI and the wire's other branches stay as they are", async () => {
  const ovi = passing();
  const wireInto = (name) => ovi.g.cables.find((wire) => wire.a.nodo === ovi.id[name]).id;
  const one = createSubOviFromWires(ovi.g, CAT, [wireInto("inc")], { x: 100, y: 50 });
  assert.deepEqual(terminalsOf(one), { pattern: 4815, inputs: { x: 11 }, outputs: { Numeric: 3 } });
  const { g, call } = one.callerWith(NEW_OVI);
  const node = g.nodos.find(({ id }) => id === call);
  assert.deepEqual([node.x, node.y], [84, 34], "its middle is the point clicked");
  assert.equal(g.cables.find((wire) => wire.a.nodo === ovi.id.neg).de.nodo, ovi.id.x, "the other branch");
  await sameResults(ovi, one, { x: 5 }, ["y", "w"]);
  const two = createSubOviFromWires(ovi.g, CAT, [wireInto("y"), wireInto("w")], { x: 0, y: 0 });
  assert.deepEqual([two.subOvi.vi.connector.inputs.length, two.subOvi.vi.connector.outputs.length], [2, 2]);
  await sameResults(ovi, two, { x: 5 }, ["y", "w"]);
  assert.equal(createSubOviFromWires(ovi.g, CAT, [wireInto("inc"), wireInto("y")], { x: 0, y: 0 }).callerWith, null, "one after the other through Increment, it would wait for itself");
});
