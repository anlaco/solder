// Broken wires with a loose end (DT-046): deleting a panel object leaves its
// wires broken, an OVI whose subOVI lost a terminal still opens, and Ctrl+B
// removes broken wires.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import { compilar } from "../../core/compiler/compiler.ts";
import { CAT } from "../helpers.mjs";

/** A control x → Add.a, constant 3 → Add.b, Add → indicator. */
function adder() {
  let g = Gr.nuevo();
  let r = Gr.crearEnPanel(g, CAT, "control", 20, 20, "x");
  g = r.g;
  const x = r.id;
  r = Gr.crearNodo(g, CAT, "const", 0, 60);
  g = Gr.fijarConfig(r.g, r.id, { value: 3 });
  const three = r.id;
  r = Gr.crearNodo(g, CAT, "add", 100, 40);
  g = r.g;
  const add = r.id;
  r = Gr.crearEnPanel(g, CAT, "indicator", 200, 20, "sum");
  g = r.g;
  const sum = r.id;
  for (const [a, pa, b, pb] of [[x, "result", add, "a"], [three, "result", add, "b"], [add, "result", sum, "value"]]) {
    g = Gr.conectar(g, CAT, { nodo: a, puerto: pa, dir: "out" }, { nodo: b, puerto: pb, dir: "in" }).g;
  }
  return { g, x, three, add, sum };
}

test("deleting a control keeps its wire, broken, with a loose end where the terminal was", () => {
  const { g, x, add } = adder();
  const deleted = Gr.borrarDejandoCables(g, [x], () => [20, 25]);
  const wire = deleted.cables.find((c) => c.a.nodo === add && c.a.puerto === "a");
  assert.deepEqual(wire.de, { suelto: [20, 25] });
  const resolved = Gr.tipos(deleted, CAT);
  assert.equal(resolved.cables.get(wire.id).roto, Gr.LOOSE_WIRE_REASONS.noSource, "the wire lost its source");
  assert.equal(Gr.ejecutable(deleted, CAT, resolved), false);
  assert.ok(compilar(deleted, CAT).errores, "a VI with a loose wire does not compile");
});

test("a loose end is saved and read back", () => {
  const { g, x } = adder();
  const deleted = Gr.borrarDejandoCables(g, [x], () => [20, 25]);
  const text = aTexto(deleted, CAT);
  assert.match(text, /"loose": \[\s*20,\s*25\s*\]/);
  const read = leer(text, CAT);
  assert.equal(aTexto(read, CAT), text);
  assert.equal(read.cables.filter((c) => Gr.esSuelto(c.de)).length, 1);
});

test("Ctrl+B removes broken wires: all, or only those selected", () => {
  const { g, x } = adder();
  const deleted = Gr.borrarDejandoCables(g, [x]);
  const loose = deleted.cables.find((c) => Gr.esSuelto(c.de));
  assert.equal(Gr.quitarCablesRotos(deleted, CAT).cables.length, deleted.cables.length - 1);
  assert.equal(Gr.quitarCablesRotos(deleted, CAT, []).cables.length, deleted.cables.length, "with an empty selection, nothing");
  assert.equal(Gr.quitarCablesRotos(deleted, CAT, [loose.id]).cables.length, deleted.cables.length - 1);
});

test("a caller whose subOVI lost a connector terminal still opens, with that wire broken", () => {
  let sub = Gr.nuevo();
  let r = Gr.crearEnPanel(sub, CAT, "control", 0, 0, "a");
  sub = r.g;
  const a = r.id;
  r = Gr.crearEnPanel(sub, CAT, "indicator", 100, 0, "b");
  sub = r.g;
  const b = r.id;
  sub = Gr.conectar(sub, CAT, { nodo: a, puerto: "result", dir: "out" }, { nodo: b, puerto: "value", dir: "in" }).g;
  const nameOf = (id) => sub.nodos.find((n) => n.id === id).name;
  const withBoth = { ...sub, vi: { connector: { inputs: [nameOf(a)], outputs: [nameOf(b)] } } };
  const catWith = (callee) => Gr.conSubOVIs(CAT, (path) => (path === "sub.qvi" ? { key: "sub.qvi", g: callee, cat: CAT } : null));
  let caller = Gr.nuevo();
  r = Gr.crearNodo(caller, catWith(withBoth), "subvi", 50, 50);
  caller = Gr.fijarConfig(r.g, r.id, { vi: "sub.qvi" });
  const call = r.id;
  r = Gr.crearNodo(caller, CAT, "const", 0, 50);
  caller = r.g;
  caller = Gr.conectar(caller, catWith(withBoth), { nodo: r.id, puerto: "result", dir: "out" }, { nodo: call, puerto: nameOf(a), dir: "in" }).g;
  const text = aTexto(caller, catWith(withBoth));
  const withoutInput = { ...sub, vi: { connector: { inputs: [], outputs: [nameOf(b)] } } };
  const reopened = leer(text, catWith(withoutInput));
  const wire = reopened.cables[0];
  assert.ok(Gr.esSuelto(wire.a), "the wire to the lost terminal is loose");
  assert.equal(Gr.tipos(reopened, catWith(withoutInput)).cables.get(wire.id).roto, Gr.LOOSE_WIRE_REASONS.looseEnd, "it has a source but reaches nothing");
  const refreshed = Gr.aflojarCablesHuerfanos(caller, catWith(withoutInput));
  assert.ok(Gr.esSuelto(refreshed.cables[0].a), "an open caller loosens it too when its subOVI changes");
});

// labview-captures/windows-install/test.qvi: a loop's output tunnel wired back into its own input tunnel
// passed `check` and the compiler emitted invalid WebAssembly.
test("a wire from a loop's output back into the same loop closes a cycle and is broken", () => {
  let g = Gr.nuevo();
  let r = Gr.crearEstructura(g, CAT, "while-loop", 0, 0, 200, 150);
  g = r.g;
  const loop = r.id;
  r = Gr.crearNodo(g, CAT, "bool-control", 50, 50);
  g = Gr.meter(r.g, CAT, [r.id], loop);
  const stop = r.id;
  const condition = g.nodos.find((n) => n.dentro === loop && n.tipo === "loop-condition").id;
  g = Gr.conectar(g, CAT, { nodo: stop, puerto: "result", dir: "out" }, { nodo: condition, puerto: "stop", dir: "in" }).g;
  const out = Gr.crearTunel(g, CAT, loop, "out", 40);
  g = out.g;
  const into = Gr.crearTunel(g, CAT, loop, "in", 80);
  g = into.g;
  g = Gr.conectar(g, CAT, { nodo: stop, puerto: "result", dir: "out" }, { nodo: out.id, puerto: "x", dir: "in" }).g;
  const back = Gr.conectar(g, CAT, { nodo: out.id, puerto: "y", dir: "out" }, { nodo: into.id, puerto: "x", dir: "in" });
  const resolved = Gr.tipos(back.g, CAT);
  assert.equal(resolved.cables.get(back.id).roto, Gr.STRUCTURE_CYCLE_REASON);
  assert.equal(Gr.ejecutable(back.g, CAT, resolved), false);
  assert.ok(compilar(back.g, CAT).errores, "the compiler refuses it instead of emitting invalid WebAssembly");
});

test("a terminal flipped after it was wired keeps its wire broken, and the OVI saves and opens again", () => {
  const { g, x, add } = adder();
  // Change to Indicator on the control x, as the editor does it: the node flips and the wire keeps its port renamed.
  const flipped = {
    ...g,
    nodos: g.nodos.map((node) => (node.id === x ? { ...node, tipo: "indicator" } : node)),
    cables: g.cables.map((wire) => (wire.de.nodo === x ? { ...wire, de: { nodo: x, puerto: "value" } } : wire)),
  };
  const wire = flipped.cables.find((c) => c.a.nodo === add && c.a.puerto === "a");
  assert.ok(Gr.tipos(flipped, CAT).cables.get(wire.id).roto, "the wire faces the wrong way: broken");
  assert.equal(Gr.ejecutable(flipped, CAT, Gr.tipos(flipped, CAT)), false);
  const text = aTexto(flipped, CAT);
  const read = leer(text, CAT);
  assert.equal(aTexto(read, CAT), text, "it opens as it was saved");
  assert.deepEqual(read.cables.find((c) => c.a.puerto === "a").de, { nodo: x, puerto: "value" });
});

/** Nodes of the given types and the wires between them, each `[from, output, to, input]` with the nodes by position. */
function diagramOf(types, wires) {
  let g = Gr.nuevo();
  const ids = types.map((type) => {
    const placed = Gr.crearNodo(g, CAT, type, 0, 0);
    g = placed.g;
    return placed.id;
  });
  const wireIds = wires.map(([from, output, to, input]) => {
    const wired = Gr.conectar(g, CAT, { nodo: ids[from], puerto: output, dir: "out" }, { nodo: ids[to], puerto: input, dir: "in" });
    g = wired.g;
    return wired.id;
  });
  return { g, ids, wireIds };
}

const brokenOnes = (g, wireIds) => wireIds.map((id) => Boolean(Gr.tipos(g, CAT).cables.get(id).roto));

// Issue #17: spec/03 Rule 9 asks for the specific cycle.
test("a cycle is reported without the nodes that come after it, whose wires stay whole", () => {
  const { g, ids, wireIds } = diagramOf(["increment", "add", "add", "increment"], [[2, "result", 3, "x"], [3, "result", 0, "x"], [1, "result", 2, "a"], [2, "result", 1, "a"]]);
  assert.deepEqual(Gr.orden(g).ciclo, [ids[1], ids[2]]);
  assert.deepEqual(brokenOnes(g, wireIds), [false, false, true, true]);
  assert.deepEqual(Gr.orden(g).orden.slice(-2), [ids[3], ids[0]], "what the cycle feeds comes after it, in order");
});

test("a wire from one cycle to another belongs to neither", () => {
  const { g, ids, wireIds } = diagramOf(["add", "add", "add", "add"], [[0, "result", 1, "a"], [1, "result", 0, "a"], [1, "result", 2, "b"], [2, "result", 3, "a"], [3, "result", 2, "a"]]);
  assert.deepEqual(Gr.orden(g).ciclo, ids);
  assert.deepEqual(brokenOnes(g, wireIds), [true, true, false, true, true]);
});

test("a cycle through a structure does not break the wires that come out of it", () => {
  let { g, ids } = diagramOf(["add", "increment"], []);
  const placed = Gr.crearEstructura(g, CAT, "while-loop", 0, 0, 200, 150);
  const out = Gr.crearTunel(placed.g, CAT, placed.id, "out", 40);
  const into = Gr.crearTunel(out.g, CAT, placed.id, "in", 80);
  const wires = [
    [{ nodo: out.id, puerto: "y" }, { nodo: ids[0], puerto: "a" }],
    [{ nodo: ids[0], puerto: "result" }, { nodo: into.id, puerto: "x" }],
    [{ nodo: ids[0], puerto: "result" }, { nodo: ids[1], puerto: "x" }],
  ];
  g = into.g;
  const wireIds = wires.map(([de, a]) => {
    const wired = Gr.conectar(g, CAT, { ...de, dir: "out" }, { ...a, dir: "in" });
    g = wired.g;
    return wired.id;
  });
  assert.deepEqual(brokenOnes(g, wireIds), [true, true, false]);
});
