// Start and Wait On Asynchronous Call in the editor (DT-182): their palette, look, terminals and menus, and the Timeout... dialog. Measured
// in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-31-asynchronous-calls.md, part 1, local evidence, never committed) unless a
// test says otherwise. The drawings are ours. What they do is test/core/asynchronous-calls.test.mjs's.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import * as Gr from "../../core/model/graph.ts";
import * as Q from "../../core/model/ovi-format.ts";
import { pathFromText } from "../../core/model/paths.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import * as TimeoutDialog from "../../editor/src/block-diagram/asynchronous-call-timeout-dialog.ts";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as G from "../../editor/src/common/glyphs.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import { buildHierarchy } from "../../editor/src/window/hierarchy-client.mjs";
import { accepted, clickIntent, keyIntent, openDialog } from "../../editor/src/window/modal-dialog.mjs";
import { CAT, INV } from "../helpers.mjs";
import { CTX, TEXTS, greyed, inHierarchy, labels, labelsOf, menuOn, placedOn, referenceAndCall, rowsOf, wired, withReferenceWired } from "./ovi-reference-scenes.mjs";

const PALETTE = "palette.functions.programming.application-control";
const START = "start-asynchronous-call";
const WAIT = "wait-on-asynchronous-call";
const nodeOf = (d, id) => d.g.nodos.find((node) => node.id === id);
/** One of the two with a strict reference to add.ovi wired to it. */
const adapted = (block) => withReferenceWired(referenceAndCall("add.ovi", true, TEXTS, block));

test("the two are placed from Application Control", () => {
  for (const block of [START, WAIT]) {
    const entry = INV.entrada(`${PALETTE}.${block}`);
    assert.ok(!esHueco(entry));
    const d = placedOn(ED.inicial(), CTX, entry.bloque, { x: 100, y: 100 });
    assert.equal(d.g.nodos[0].tipo, block);
    const box = D.caja({ id: "n", tipo: block, x: 0, y: 0 }, CTX);
    assert.deepEqual([box.ancho, box.alto], [43, 61]);
    assert.deepEqual(D.terminales({ id: "n", tipo: block, x: 0, y: 0 }, CTX).map(({ puerto, x, y }) => [puerto, x, y]), [["reference", 0, 4.5], ["error-in", 0, 13.5], ["reference-out", 43, 4.5], ["error-out", 43, 13.5]]);
  }
  assert.equal(new Set(["call-by-reference", START, WAIT].map((block) => G.FUNCIONES[block])).size, 3, "each has its own mark in the header");
});

test("each takes from the strict reference only the terminals of its side", () => {
  const [start, wait] = [adapted(START), adapted(WAIT)];
  const sidesOf = ({ cat, d, call }) => ["in", "out"].map((dir) => labelsOf(cat, d.g, call, dir));
  assert.deepEqual(sidesOf(start), [["reference", "error in (no error)", "left", "right"], ["reference out", "error out"]]);
  assert.deepEqual(sidesOf(wait), [["reference", "error in (no error)"], ["reference out", "error out", "result"]]);
  assert.deepEqual(D.terminales(nodeOf(wait.d, wait.call), wait.ctx).filter(({ puerto }) => puerto.startsWith("terminal-")).map(({ puerto, dir }) => [puerto, dir]), [["terminal-2", "out"]]);
  assert.ok(greyed(rowsOf(menuOn(start.d, start.call), start.ctx), "Adapt to Reference Input"), "there is never anything left to adapt to");
});

test("the cells of the other side are white, and an output keeps its thick border", () => {
  const colour = "#0000ff";
  const { config: { type } } = nodeOf(adapted(START).d, adapted(START).call);
  const coloured = (block) => G.connectorCallGlyph(block, type).split(colour).length - 1;
  assert.deepEqual([coloured("call-by-reference"), coloured(START), coloured(WAIT)], [3, 2, 1], "two inputs and one output of I32");
  const thickBorders = (block) => [...G.connectorCallGlyph(block, type).matchAll(/<rect x="24" y="0" width="8" height="8"/g)].length;
  assert.equal(thickBorders(START), thickBorders("call-by-reference"));
});

// ——— The menus and the dialog ———

const HEAD = ["Visible Items", "Help", "Examples", "Description and Tip...", "| Add Breakpoint", "| Application Control Palette", "Replace", "| Adapt to Reference Input", "OVI Server"];
const TAIL = ["| Remove and Rewire", "Create", "| Properties"];

test("the menus have LabVIEW's rows in its order, and Timeout... only on the one that waits", () => {
  for (const [block, own] of [[START, []], [WAIT, ["Timeout..."]]]) {
    const { d, ctx, call } = adapted(block);
    assert.deepEqual(labels(rowsOf(menuOn(d, call), ctx)), [...HEAD, ...own, ...TAIL]);
  }
});

test("Create makes what fits the reference and the terminals", () => {
  const { d, cat, ctx, call } = adapted(WAIT);
  const made = (port, kind) => {
    const after = ED.orden(menuOn(d, call, port), `context.${WAIT}.create.${kind}`, ctx);
    assert.equal(Gr.tipos(after.g, cat).cables.get(after.g.cables.at(-1).id).roto, null, `the wire of ${port} is whole`);
    return after.g.nodos.find((node) => !d.g.nodos.some((old) => old.id === node.id));
  };
  assert.deepEqual([made("terminal-2", "indicator").tipo, made("terminal-2", "indicator").config.type], ["indicator", "i32"]);
  assert.equal(made("reference-out", "indicator").tipo, "refnum-indicator");
});

test("Timeout... says how long the node waits, and -1 is for ever", () => {
  const { d, ctx, call } = adapted(WAIT);
  const opened = ED.orden(menuOn(d, call), `context.${WAIT}.timeout`, ctx);
  const dialogOf = (state) => openDialog(state, null);
  assert.equal(dialogOf(opened).dialog.text, "-1");
  assert.match(TimeoutDialog.view(INV, dialogOf(opened).dialog), /Timeout \(milliseconds\)/);
  /** The dialog after each of `inputs`: a key, or a part that is clicked. */
  const after = (inputs) => inputs.reduce((open, input) => {
    const isPart = ["increment", "decrement"].includes(input);
    return { ...open, dialog: (isPart ? clickIntent(open, `${TimeoutDialog.DIALOG_ID}.${input}`) : keyIntent(open, { key: input })).dialog };
  }, dialogOf(opened));
  const timeoutAfter = (...inputs) => nodeOf({ g: accepted(after(inputs), d.g) }, call).config.timeout;
  assert.equal(timeoutAfter("2", "0", "0"), 200, "the first key replaces what was there");
  assert.equal(timeoutAfter("0"), 0);
  assert.equal(timeoutAfter("-", "5"), undefined, "less than -1 is -1, which the file does not keep");
  assert.equal(timeoutAfter("-"), undefined, "what is not a number changes nothing (ours: not measured)");
  assert.equal(timeoutAfter(..."99999999999"), 2 ** 31 - 1, "no longer than an I32 (ours: not measured)");
  assert.equal(timeoutAfter("7", "Backspace", "8"), 8);
  assert.deepEqual([timeoutAfter("increment"), timeoutAfter("5", "increment"), timeoutAfter("5", "decrement"), timeoutAfter("decrement")], [0, 6, 4, undefined]);
  assert.deepEqual([keyIntent(dialogOf(opened), { key: "Enter" }), clickIntent(dialogOf(opened), `${TimeoutDialog.DIALOG_ID}.ok`)], [{ accept: true }, { accept: true }]);
  assert.deepEqual([keyIntent(dialogOf(opened), { key: "Escape" }), clickIntent(dialogOf(opened), `${TimeoutDialog.DIALOG_ID}.cancel`)], [{ cancel: true }, { cancel: true }]);
  // It opens again with what it was given.
  const kept = { ...d, g: accepted(after(["2", "5"]), d.g) };
  assert.equal(dialogOf(ED.orden(menuOn(kept, call), `context.${WAIT}.timeout`, ctx)).dialog.text, "25");
});

test("a reference that is not strict breaks the wire, and the reason names the node", () => {
  const { d, cat, ctx, source, call } = adapted(START);
  const loose = ED.orden(menuOn(d, source), "context.static-ovi-reference.strictly-typed-ovi-reference", ctx);
  const wire = loose.g.cables.find(({ a }) => a.nodo === call);
  assert.match(Gr.tipos(loose.g, cat).cables.get(wire.id).roto, /Start Asynchronous Call must be a strict OVI reference/);
});

// ——— From the diagram to the Run ———

/** A function that places a node with its configuration, on a new line below the last one, and gives the diagram and its id. */
const placer = (ctx) => {
  let y = 300;
  return (d, block, config) => {
    const placed = placedOn(d, ctx, block, { x: 60, y: (y += 80) });
    const { id } = placed.g.nodos.at(-1);
    // A constant is placed with its text being typed: the value is given here instead.
    return [{ ...placed, edicion: null, g: config ? Gr.fijarConfig(placed.g, id, config) : placed.g }, id];
  };
};

/** Opens /p/add.ovi to call and collect, starts it with 7 and 5, and waits for it: the diagram as a user draws it, and the indicator of its output. */
function startAndWaitDrawn() {
  const COLLECT = 0x100;
  let scene = referenceAndCall("add.ovi", true, TEXTS, START);
  const place = placer(scene.ctx);
  let d = scene.d;
  let open, wait, path, options, left, right;
  [d, open] = place(d, "open-ovi-reference");
  [d, wait] = place(d, WAIT, { timeout: 5000 });
  [d, path] = place(d, "path-constant", { value: pathFromText("/p/add.ovi", "posix") });
  [d, options] = place(d, "num-const", { type: "i32", value: COLLECT });
  [d, left] = place(d, "num-const", { type: "i32", value: 7 });
  [d, right] = place(d, "num-const", { type: "i32", value: 5 });
  scene = { ...scene, cat: inHierarchy(d.g).catalog };
  const wires = [
    [scene.source, "reference", open, "type-specifier"], [path, "result", open, "ovi-path"], [options, "result", open, "options"],
    [open, "ovi-reference", scene.call, "reference"], [open, "error-out", scene.call, "error-in"],
    [scene.call, "reference-out", wait, "reference"], [scene.call, "error-out", wait, "error-in"],
    [left, "result", scene.call, "terminal-0"], [right, "result", scene.call, "terminal-1"],
  ];
  for (const wire of wires) d = wired(scene, ...wire, d);
  return ED.orden(menuOn(d, wait, "terminal-2"), `context.${WAIT}.create.indicator`, scene.ctx).g;
}

test("what is drawn with them is saved, read, compiled and run", async () => {
  const text = Q.aTexto(startAndWaitDrawn(), CAT);
  assert.equal(JSON.stringify(JSON.parse(text)).includes('"timeout":5000'), true);
  const opened = buildHierarchy({ rootKey: "/p/main.ovi", rootText: text, texts: TEXTS, baseCatalog: CAT, readOVI: Q.leer });
  assert.deepEqual(opened.errors, []);
  assert.ok(Gr.ejecutable(opened.graph, opened.catalog, Gr.tipos(opened.graph, opened.catalog)));
  const results = await ejecutar(compilar(opened.graph, opened.catalog));
  assert.equal(results[opened.graph.nodos.find(({ tipo }) => tipo === "indicator").id], 7 + 5);
});
