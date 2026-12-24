// What a hand-written .ovi, or one an AI writes, can hold and the editor never makes. The file opens with its fault marked, as
// LabVIEW opens a broken VI, and does not run: before, each of these ran and gave a value that nothing in the diagram said.
// Issues #4 (two wires into one input), #6 (a value in two frames of a Case), #8 (a default out of its type's range) and #13 (a
// wire that crosses a structure's border).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { VERSION, leer } from "../../core/model/ovi-format.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT } from "../helpers.mjs";

const integer = (name, value) => ({ name, type: "num-const", config: { type: "i32", default: value } });
const indicatorNode = { name: "r", type: "indicator" };

/** The file of a diagram whose one indicator is "r". */
const file = (blockDiagram, type = "i32", controls = []) => ({
  solder: VERSION,
  "front-panel": [{ name: "r", role: "indicator", type }, ...controls],
  "block-diagram": blockDiagram,
});

/** Why the diagram does not run: the reasons of its errors. */
const reasons = (blockDiagram, ...rest) => (compilar(leer(file(blockDiagram, ...rest), CAT), CAT).errores ?? []).map(({ motivo }) => motivo);

// ——— Two wires into one input (issue #4) ———

test("two wires into one input break, both", () => {
  const found = reasons({
    nodes: [indicatorNode, integer("one", 1), integer("two", 2)],
    wires: [{ from: "one.result", to: "r.value" }, { from: "two.result", to: "r.value" }],
  });
  assert.equal(found.length, 2);
  for (const reason of found) assert.match(reason, /more than one wire/);
});

// ——— Wires across a border (issue #13) ———

const incrementInside = { nodes: [{ name: "inc", type: "increment" }] };
const across = (body, wires) => reasons({ nodes: [indicatorNode, integer("k", 5), integer("n", 3)], structures: [{ name: "loop", kind: "for-loop", body }], wires: [{ from: "n.result", to: "loop.N" }, ...wires] });

test("a wire into a loop with no tunnel breaks, and so does one out of it", () => {
  assert.match(across(incrementInside, [{ from: "k.result", to: "inc.x" }]).join(), /go through a tunnel/);
  assert.match(across(incrementInside, [{ from: "inc.result", to: "r.value" }]).join(), /go through a tunnel/);
});

test("a wire from one frame of a Case into another breaks", () => {
  const found = reasons({
    nodes: [indicatorNode, integer("k", 0)],
    structures: [{
      name: "choice", kind: "case-structure",
      frames: [{ match: [0], body: { nodes: [integer("inside", 1)] } }, { default: true, body: incrementInside }],
    }],
    wires: [{ from: "k.result", to: "choice.selector" }, { from: "inside.result", to: "inc.x" }],
  });
  assert.match(found.join(), /different frames/);
});

test("a wire to a Feedback Node's initializer moved out of its loop crosses that loop's border, and only that one", () => {
  const feedback = (initializerLoopsOut) => ({ nodes: [{ name: "last", type: "feedback-node", config: { type: "i32", initializerLoopsOut } }], wires: [{ from: "last.output", to: "last.input" }] });
  const initializer = { from: "k.result", to: "last.initializer" };
  assert.deepEqual(across(feedback(1), [initializer]), []);
  assert.match(across(feedback(0), [initializer]).join(), /go through a tunnel/);
});

// ——— A value in two frames (issue #6) ———

/** Why a Case with `frames` (each its `match`, or "default") and a selector of `type` does not run. */
function caseReasons(frames, type, { value, ...structure }) {
  const selector = { name: "selector", role: "control", type, default: value };
  return reasons({
    nodes: [indicatorNode, { name: "selector", type: "control" }, integer("k", 0)],
    structures: [{ name: "choice", kind: "case-structure", ...structure, frames: frames.map((match) => (match === "default" ? { default: true, body: {} } : { match, body: {} })) }],
    wires: [{ from: "selector.result", to: "choice.selector" }, { from: "k.result", to: "r.value" }],
  }, "i32", [selector]);
}
const onInteger = (...frames) => caseReasons([...frames, "default"], "i32", { value: 5 });
const onString = (frames, structure) => caseReasons([...frames, "default"], "string", { value: "a", ...structure });
const IN_TWO_FRAMES = /a value is in two frames/;

test("an integer inside another frame's range is in two frames", () => {
  assert.match(onInteger([{ min: 0, max: 10 }], [5]).join(), IN_TWO_FRAMES);
  assert.match(onInteger([10], [{ min: 0, max: 10 }]).join(), IN_TWO_FRAMES, "both ends count");
  assert.match(onInteger([{ min: 0, max: 5 }], [{ min: 5 }]).join(), IN_TWO_FRAMES);
  assert.match(onInteger([{ max: 0 }], [{ max: -5 }]).join(), IN_TWO_FRAMES);
});

test("values and ranges that do not meet run", () => {
  assert.deepEqual(onInteger([{ max: -1 }], [{ min: 0, max: 4 }], [5, 7], [{ min: 8 }]), []);
  assert.deepEqual(onInteger([{ min: 3, max: 1 }], [2]), [], "a range that holds nothing");
  assert.deepEqual(onInteger([{ min: 0, max: 10 }, 5]), [], "in one frame it is not ambiguous");
});

test("a string range leaves its upper end out, and case counts unless told otherwise", () => {
  const range = [{ min: "a", max: "c" }];
  assert.match(onString([range, ["bzz"]]).join(), IN_TWO_FRAMES);
  assert.deepEqual(onString([range, ["c"], ["B"]]), []);
  assert.match(onString([range, ["B"]], { "case-insensitive": true }).join(), IN_TWO_FRAMES);
});

test("the items of an enum are compared by their order, not by their names", () => {
  const states = { enum: ["Init", "Heat", "Cool", "Done"] };
  const onStates = (...frames) => caseReasons([...frames, "default"], states, { value: 0 });
  assert.match(onStates([{ min: "Init", max: "Cool" }], ["Heat"]).join(), IN_TWO_FRAMES);
  assert.deepEqual(onStates([{ min: "Init", max: "Heat" }], ["Done"], ["Cool"]), []);
});

test("a fraction is not a value of an integer selector", () => {
  assert.match(onInteger([1.5]).join(), /Selector values have wrong type/);
});

// ——— A default out of its type's range (issue #8) ———

/** What the indicator, of `type`, shows when it is wired to a control of the same type with `value` as its default. */
async function shownFor(type, value) {
  const graph = leer(file({ nodes: [indicatorNode, { name: "c", type: "control" }], wires: [{ from: "c.result", to: "r.value" }] }, type, [{ name: "c", role: "control", type, default: value }]), CAT);
  const compiled = compilar(graph, CAT);
  assert.deepEqual(compiled.errores ?? [], []);
  const values = Object.fromEntries(graph.nodos.filter((node) => node.tipo === "control").map((node) => [node.id, node.config?.value]));
  return Object.values(await ejecutar(compiled, values))[0];
}

test("a default out of its integer's range is read as the end of the range, rounded to even", async () => {
  const cases = [["i8", 1000, 127], ["i8", -1000, -128], ["u8", -1, 0], ["u8", 300, 255], ["u8", 2.5, 2], ["i16", 40000, 32767], ["u16", -5, 0], ["u32", 4294967296, 4294967295], ["i32", 3000000000, 2147483647]];
  for (const [type, stored, shown] of cases) assert.equal(await shownFor(type, stored), shown, `${stored} in ${type}`);
});

test("a value given to a Run is kept in its control's range too", async () => {
  const graph = leer(file({ nodes: [indicatorNode, { name: "c", type: "control" }], wires: [{ from: "c.result", to: "r.value" }] }, "u8", [{ name: "c", role: "control", type: "u8" }]), CAT);
  const control = graph.nodos.find((node) => node.tipo === "control").id;
  assert.deepEqual(Object.values(await ejecutar(compilar(graph, CAT), { [control]: -1 })), [0]);
});

test("a constant out of its integer's range is read within it", async () => {
  const constant = { name: "k", type: "num-const", config: { type: "u8", default: -1 } };
  const compiled = compilar(leer(file({ nodes: [indicatorNode, constant], wires: [{ from: "k.result", to: "r.value" }] }, "number"), CAT), CAT);
  assert.deepEqual(Object.values(await ejecutar(compiled)), [0]);
});
