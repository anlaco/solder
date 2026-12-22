// The Event Structure in the editor (DT-146): placing it, its picture, its event data node, its menus and the Edit Events
// dialog, as measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-22-event-structure-look-dialog.md,
// local evidence never committed). No browser: every module is pure functions.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import { copyFragment, pasteFragment } from "../../core/model/clipboard.ts";
import { dataNodeOf, filterNodeOf, withDataItems } from "../../core/model/event-structure-edits.ts";
import { eventStructureProblems, offeredItems, shownItems } from "../../core/model/event-structure.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as EE from "../../editor/src/block-diagram/edit-events-dialog.mjs";
import * as EV from "../../editor/src/block-diagram/event-structure-view.mjs";
import { collect } from "../../editor/src/debugging/error-list.mjs";
import * as MD from "../../editor/src/window/modal-dialog.mjs";
import { CAT, INV } from "../helpers.mjs";
import { oldSchoolToken } from "./old-school-theme.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",");
const BACKGROUND = { tipo: "fondo" };
const ROOT = "context.event-structure";
const DIALOG = "dialog.edit-events";
const nodeOf = (d, id) => d.g.nodos.find((node) => node.id === id);
const structureOf = (d) => d.g.nodos.find((node) => node.tipo === "event-structure");
const eventsOf = (d) => structureOf(d).config.marcos.map((frame) => frame.eventos);

/** A diagram with the panel controls `a` and `b`, numbers, and an Event Structure of 300 x 200 at (100, 100). */
function placed() {
  let g = Gr.nuevo();
  for (const label of ["a", "b"]) g = Gr.crearEnPanel(g, CAT, "control", 20, 20, label).g;
  let d = ED.moverA(ED.coger({ ...ED.inicial(), g }, "event-structure"), CTX, { x: 100, y: 100 });
  d = ED.pulsar(d, CTX, BACKGROUND, { x: 100, y: 100 });
  d = ED.moverA(d, CTX, { x: 400, y: 300 });
  return ED.soltar(d, CTX, BACKGROUND, { x: 400, y: 300 });
}
const controlName = (d, label) => d.g.nodos.find((node) => node.label?.text === label).name;

const menuOn = (d, id, port = null) => ED.abrirMenu(d, D.menuDe(nodeOf(d, id), port, d.g, false, CAT), id, 5, 5, port);
const choose = (d, id, row, port) => ED.orden(menuOn(d, id, port), row, CTX, INV);
/** The dialog after clicks on `parts`, and the diagram when the last one accepts or cancels it. */
function inDialog(d, ...parts) {
  for (const part of parts) {
    const open = MD.openDialog(d, null);
    const intent = MD.clickIntent(open, `${DIALOG}.${part}`);
    if (intent.cancel) d = { ...d, editEventsDialog: null };
    else if (intent.accept) d = { ...d, g: MD.accepted(open, d.g), editEventsDialog: null };
    else if (intent.dialog) d = { ...d, editEventsDialog: intent.dialog };
  }
  return d;
}
/** `placed` with a second case that handles the Value Change of `a`. */
const withValueChange = (d = placed()) => inDialog(choose(d, structureOf(d).id, `${ROOT}.add-event-case`), "group-controls", "control-0", "event.value-change", "ok");
const drawn = (d) => D.contenido(d, CTX);

test("an Event Structure is placed with two clicks, with its Timeout case and its event data node", () => {
  const d = placed();
  const structure = structureOf(d);
  assert.deepEqual([structure.x, structure.y, structure.tam], [100, 100, { ancho: 300, alto: 200 }]);
  assert.deepEqual(eventsOf(d), [[{ event: "timeout" }]]);
  const node = dataNodeOf(d.g, structure.id, 0);
  assert.deepEqual([node.x, node.y, shownItems(node)], [108, 160, ["Source", "Type", "Time"]]);
  const terminal = d.g.nodos.find((candidate) => candidate.tipo === "event-timeout");
  assert.deepEqual(D.caja(terminal, CTX), { x: 100, y: 100, ancho: 14, alto: 15 });
  assert.equal(Gr.ejecutable(d.g, CAT, Gr.tipos(d.g, CAT)), true, "it runs as it is");
});

test("its frame is 9 px of stripes, and its selector names the case with its number", () => {
  const html = drawn(placed());
  assert.match(html, /id="event-structure-stripes"/);
  assert.match(html, /<tspan class="numero-caso">\[0\]<\/tspan> Timeout/);
  const tile = EV.eventFrame(40, 40);
  assert.match(tile, /<rect width="18" height="18" fill="var\(--event-structure-stripe-light\)"\/>/);
  assert.equal(oldSchoolToken("--event-structure-stripe-light"), "#ffffe5");
  assert.match(drawn(withValueChange()), /\[1\]<\/tspan> &quot;a&quot;: Value Change/);
});

test("the event data node stays on the frame: it slides along it and never leaves its case", () => {
  let d = placed();
  const structure = structureOf(d);
  const { id } = dataNodeOf(d.g, structure.id, 0);
  const drag = (to) => {
    d = ED.pulsar(d, CTX, { tipo: "nodo", id }, { x: 110, y: 170 });
    d = ED.moverA(d, CTX, to);
    d = ED.soltar(d, CTX, BACKGROUND, to);
    return nodeOf(d, id);
  };
  assert.deepEqual((({ x, y }) => [x, y])(drag({ x: 150, y: 190 })), [108, 180]);
  const far = drag({ x: 900, y: 900 });
  assert.deepEqual([far.dentro, far.marco, far.x, far.y], [structure.id, 0, 108, 300 - 9 - 49]);
});

test("a structure that is placed around nodes takes them into the case in view", () => {
  let d = ED.coger(ED.inicial(), "increment");
  d = ED.pulsar(ED.moverA(d, CTX, { x: 200, y: 200 }), CTX, BACKGROUND, { x: 200, y: 200 });
  const [inside] = d.seleccion;
  d = ED.coger(d, "event-structure");
  for (const point of [{ x: 100, y: 100 }, { x: 400, y: 300 }]) d = ED.soltar(ED.pulsar(ED.moverA(d, CTX, point), CTX, BACKGROUND, point), CTX, BACKGROUND, point);
  assert.deepEqual([nodeOf(d, inside).dentro, nodeOf(d, inside).marco], [structureOf(d).id, 0]);
});

// ——— Edit Events ———

test("Edit Events opens on the case in view and OK writes its events", () => {
  let d = withValueChange();
  const structure = structureOf(d);
  assert.deepEqual(eventsOf(d), [[{ event: "timeout" }], [{ source: controlName(d, "a"), event: "value-change", lock: true }]], "Lock panel is ticked for a new event");
  assert.equal(structure.config.activo, 1, "the new case is in view");
  assert.deepEqual(shownItems(dataNodeOf(d.g, structure.id, 1)), ["Source", "Type", "Time", "CtlRef", "OldVal", "NewVal"]);

  d = choose(d, structure.id, `${ROOT}.edit-events-handled-by-this-case`);
  assert.equal(d.editEventsDialog.current, 1);
  assert.match(EE.view(INV, d.editEventsDialog), /width:780px;height:586px/);
  d = inDialog(d, "lock", "limit", "add", "group-controls", "control-1", "event.value-change", "ok");
  assert.deepEqual(eventsOf(d)[1], [{ source: controlName(d, "a"), event: "value-change", limit: 1 }, { source: controlName(d, "b"), event: "value-change", lock: true }]);
  assert.match(drawn(d), /&quot;a&quot;, &quot;b&quot;: Value Change/);
});

/** `placed` with a second case that handles Panel Close?. */
const withPanelClose = () => {
  const d = placed();
  return inDialog(choose(d, structureOf(d).id, `${ROOT}.add-event-case`), "source-this-ovi", "event.panel-close-filter", "ok");
};

test("Panel Close? always locks the panel, and its case has a node on the right with Discard?", () => {
  const start = placed();
  const chosen = inDialog(choose(start, structureOf(start).id, `${ROOT}.add-event-case`), "source-this-ovi", "event.panel-close-filter").editEventsDialog;
  assert.deepEqual(["lock", "limit"].filter((part) => EE.enabled(chosen, part)), [], "greyed, as measured");
  assert.match(EE.view(INV, chosen), /pv-check marcada desactivada" data-id="dialog.edit-events.lock"/);

  let d = withPanelClose();
  const structure = structureOf(d);
  assert.deepEqual(eventsOf(d)[1], [{ source: { scope: "this-ovi" }, event: "panel-close?" }]);
  assert.equal(filterNodeOf(d.g, structure.id, 0), undefined, "a Timeout answers nothing");
  const node = filterNodeOf(d.g, structure.id, 1);
  const box = D.caja(node, CTX);
  assert.deepEqual([box.x + box.ancho, shownItems(node)], [400 - 8, ["Discard?"]], "on the frame's inner line");
  assert.equal(Gr.ejecutable(d.g, CAT, Gr.tipos(d.g, CAT)), true, "unwired, it runs");
  assert.match(drawn(d), />Discard\?</);
  assert.match(drawn(d), /\[1\]<\/tspan> Panel Close\?/);

  d = ED.borrarSeleccion?.({ ...d, seleccion: [node.id] }, CTX) ?? d;
  assert.ok(filterNodeOf(d.g, structure.id, 1), "it is the case's, and is not deleted");
  d = inDialog(choose(d, structure.id, `${ROOT}.edit-events-handled-by-this-case`), "group-controls", "control-0", "event.value-change", "ok");
  assert.equal(filterNodeOf(d.g, structure.id, 1), undefined, "a case of another event has none");
});

test("the node of Discard? stays on the right as its structure is stretched", () => {
  const d = withPanelClose();
  const structure = structureOf(d);
  const wider = ED.fijarBordes({ ...d.g, nodos: d.g.nodos.map((node) => (node.id === structure.id ? { ...node, tam: { ...node.tam, ancho: 500 } } : node)) }, CAT);
  const box = D.caja(filterNodeOf(wider, structure.id, 1), CTX);
  assert.equal(box.x + box.ancho, 600 - 8);
});

test("Add Event Case makes a case with its event data node and Cancel leaves none", () => {
  const d = placed();
  const id = structureOf(d).id;
  const opened = choose(d, id, `${ROOT}.add-event-case`);
  assert.equal(opened.g, d.g, "nothing reaches the diagram before OK");
  assert.equal(inDialog(opened, "group-controls", "control-0", "cancel").g, d.g);
  const empty = inDialog(opened, "ok");
  assert.deepEqual(eventsOf(empty), [[{ event: "timeout" }], []], "OK with no event is taken");
  assert.match(eventStructureProblems(empty.g).map(({ text }) => text).join(), /case \[1\] has no event/);
  const rows = collect({ graph: empty.g, catalog: CAT, resolved: Gr.tipos(empty.g, CAT) });
  assert.ok(rows.some((row) => /case \[1\] has no event/.test(row.text)), JSON.stringify(rows));
});

test("the dialog's parts answer as measured: what is greyed, a source without its event, and an event of another case", () => {
  const d = withValueChange();
  const parts = ["lock", "limit", "limit-number", "add", "remove"];
  const answering = (dialog) => parts.filter((part) => EE.enabled(dialog, part));
  const after = (dialog, ...ids) => ids.reduce((state, id) => EE.click(state, `${DIALOG}.${id}`).dialog, dialog);
  const structure = structureOf(d);
  const fresh = EE.open(d.g, CAT, structure, "new");
  assert.deepEqual(answering(fresh), []);
  assert.deepEqual(EE.eventRows(fresh), [], "no event before the source");
  const source = after(fresh, "group-controls", "control-1");
  assert.deepEqual(answering(source), []);
  assert.deepEqual(EE.eventRows(source).map((row) => row.text), ["Key", "Mouse", "Drag", "Shortcut Menu", "Value Change"]);
  const complete = after(source, "event.value-change");
  assert.deepEqual(answering(complete), ["lock", "limit", "add", "remove"]);
  assert.deepEqual(answering(after(complete, "limit")), parts);
  const added = after(complete, "add");
  assert.deepEqual([added.row, answering(added)], [1, ["remove"]]);
  assert.deepEqual(answering(EE.open({ ...d.g }, CAT, { ...structure, config: { ...structure.config, activo: 0 } })), ["add", "remove"], "Timeout locks nothing and has no limit");
  const repeated = after(fresh, "group-controls", "control-0", "event.value-change");
  assert.deepEqual([EE.description(repeated).warning, /Case 1 /.test(EE.description(repeated).text)], [true, true]);
  assert.equal(after(repeated, "remove", "remove").cases[2].rows.length, 1, "one row is always left");
});

test("the sources and the events are LabVIEW's, in order, and what is not done is greyed and says why", () => {
  const d = withValueChange();
  const dialog = EE.click(EE.open(d.g, CAT, structureOf(d)), `${DIALOG}.group-controls`).dialog;
  assert.deepEqual(EE.sourceRows(dialog).map((row) => row.text), ["<Application>", "<This OVI>", "Dynamic", "Panes", "Splitters", "Controls", "a", "b"]);
  const events = EE.click(dialog, `${DIALOG}.group-events-key`).dialog;
  const keyDown = EE.eventRows(events).find((row) => row.text === "Key Down?");
  assert.deepEqual([keyDown.hole, keyDown.filter], [true, true]);
  assert.deepEqual(EE.click(events, `${DIALOG}.${keyDown.id}`), { explain: true });
  for (const scope of ["application", "this-ovi", "pane"]) {
    const row = scope === "pane" ? ["group-panes", "source-pane"] : [`source-${scope}`];
    const chosen = row.reduce((state, id) => EE.click(state, `${DIALOG}.${id}`).dialog, dialog);
    const open = { ...chosen, eventFilter: " " };
    for (const { id, hole } of EE.eventRows({ ...open, opened: ["events-key", "events-mouse", "events-shortcut-menu"] })) if (hole) assert.match(INV.explicacion(INV.resolver(`${DIALOG}.${id}`)).solder, /^Missing: /, id);
  }
});

test("typing filters the trees, and the number of instances is typed over", () => {
  const d = withValueChange();
  const type = (dialog, text) => [...text].reduce((state, letter) => EE.key(state, { key: letter }).dialog, dialog);
  const click = (dialog, part) => EE.click(dialog, `${DIALOG}.${part}`).dialog;
  const dialog = EE.open(d.g, CAT, structureOf(d));
  assert.deepEqual(EE.sourceRows(type(click(dialog, "source-filter"), "B")).filter((row) => row.source).map((row) => row.text), ["b"]);
  assert.deepEqual(EE.eventRows(type(click(dialog, "event-filter"), "value")).map((row) => row.text), ["Value Change"]);
  const limited = type(click(click(dialog, "limit"), "limit-number"), "25");
  assert.equal(limited.cases[1].rows[0].limit, 25);
  assert.deepEqual(EE.key(limited, { key: "Enter" }), { accept: true });
});

test("Duplicate Event Case copies what is inside the case in view", () => {
  let d = withValueChange();
  d = ED.coger(d, "increment");
  d = ED.pulsar(ED.moverA(d, CTX, { x: 300, y: 220 }), CTX, BACKGROUND, { x: 300, y: 220 });
  d = inDialog(choose(d, structureOf(d).id, `${ROOT}.duplicate-event-case`), "group-controls", "control-1", "event.value-change", "ok");
  const { id } = structureOf(d);
  assert.deepEqual(d.g.nodos.filter((node) => node.dentro === id && node.tipo === "increment").map((node) => node.marco), [1, 2]);
  assert.ok(dataNodeOf(d.g, id, 2));
});

test("Delete This Event Case takes the case in view and is greyed on the only one", () => {
  const d = withValueChange();
  const { id } = structureOf(d);
  const row = `${ROOT}.delete-this-event-case`;
  assert.ok(ED.variantes(menuOn(placed(), structureOf(placed()).id), CTX).desactivados.has(row));
  const left = choose(d, id, row);
  assert.deepEqual(eventsOf(left), [[{ event: "timeout" }]]);
  assert.equal(left.g.nodos.filter((node) => node.tipo === "event-data-node").length, 1, "its data node goes with it");
});

// ——— The menus and the event data node ———

function rowsOf(d, parent = d.menu.raiz) {
  const html = D.menuContextual(INV, { ...d.menu, x: 0, y: 0 }, ED.marcados(d, CTX), (text) => text.length * 6, ED.variantes(d, CTX));
  const menu = html.split('<div class="menu-contextual"').find((part) => part.includes(`data-menu="${parent}"`));
  return [...menu.matchAll(/(<div class="separador-menu"[^>]*><\/div>)?<div class="item-menu([^"]*)" data-id="([^"]+)"[^>]*><span class="texto-menu"[^>]*>([^<]*)</g)].map((m) => ({ text: m[4], ticked: /marcado/.test(m[2]), separated: !!m[1] }));
}
const texts = (rows) => rows.flatMap((row) => (row.separated ? ["---", row.text] : [row.text]));

test("the menus of an Event Structure have LabVIEW's rows in their order", () => {
  const d = withValueChange();
  const structure = structureOf(d);
  assert.deepEqual(texts(rowsOf(menuOn(d, structure.id))), [
    "Event Inspector Window", "Visible Items", "Help", "Examples", "Description and Tip...", "---", "Add Breakpoint", "---", "Structures Palette", "Auto Grow", "Exclude from Diagram Cleanup",
    "Remove Event Structure", "---", "Edit Events Handled by This Case...", "Add Event Case...", "Duplicate Event Case...", "Delete This Event Case", "---", "Show Case...", "Rearrange Cases...",
    "---", "Find Control", "---", "Remove and Rewire", "---", "Properties",
  ]);
  const alone = placed();
  const short = texts(rowsOf(menuOn(alone, structureOf(alone).id)));
  assert.deepEqual(["Show Case...", "Rearrange Cases...", "Find Control"].filter((row) => short.includes(row)), []);
  const timeout = d.g.nodos.find((node) => node.tipo === "event-timeout");
  assert.deepEqual(texts(rowsOf(menuOn(d, timeout.id, "timeout"))), ["Create Constant", "Create Control", "Create Indicator", "Numeric Palette", "---", "Remove and Rewire", "---", "Properties"]);
  const data = dataNodeOf(d.g, structure.id, 1);
  assert.deepEqual(texts(rowsOf(menuOn(d, data.id, "row-1"))), ["Select Item", "Add Element", "Remove Element", "Numeric Palette", "Create", "---", "Remove and Rewire", "---", "Properties"]);
});

test("Visible Items takes the event data node away and brings it back", () => {
  const d = withValueChange();
  const { id } = structureOf(d);
  const row = `${ROOT}.visible-items.event-data-node`;
  assert.ok(ED.marcados(menuOn(d, id), CTX).has(row));
  const hidden = choose(d, id, row);
  assert.equal(dataNodeOf(hidden.g, id, 1), undefined);
  assert.ok(!ED.marcados(menuOn(hidden, id), CTX).has(row));
  assert.ok(dataNodeOf(choose(hidden, id, row).g, id, 1));
});

test("the event data node's rows are chosen, added and removed from its menu", () => {
  const d = withValueChange();
  const data = dataNodeOf(d.g, structureOf(d).id, 1);
  const itemsAfter = (row, port) => shownItems(nodeOf(choose(d, data.id, `context.event-data-node.${row}`, port), data.id));
  assert.deepEqual(itemsAfter("select-item.5", "row-0"), ["NewVal", "Type", "Time", "CtlRef", "OldVal", "NewVal"]);
  assert.deepEqual(itemsAfter("remove-element", "row-2"), ["Source", "Type", "CtlRef", "OldVal", "NewVal"]);
  assert.equal(itemsAfter("add-element", "row-2").length, 7);
  assert.ok(ED.marcados(menuOn(d, data.id, "row-3"), CTX).has("context.event-data-node.select-item.3"));
});

test("a wire of the event data node follows its item when the rows change, and one whose item goes is left broken", () => {
  let d = withValueChange();
  const { id } = structureOf(d);
  const data = dataNodeOf(d.g, id, 1);
  let g = d.g;
  const sinks = ["row-4", "row-5"].map((port) => {
    const made = Gr.crearNodo(g, CAT, "increment", 300, 200);
    g = Gr.meter(made.g, CAT, [made.id], id, 1);
    g = Gr.conectar(g, CAT, { nodo: data.id, puerto: port, dir: "out" }, { nodo: made.id, puerto: "x", dir: "in" }).g;
    return made.id;
  });
  g = withDataItems(g, CAT, data.id, ["NewVal", "Type"]);
  const from = (sink) => g.cables.find((wire) => wire.a.nodo === sink).de;
  assert.deepEqual(from(sinks[1]), { nodo: data.id, puerto: "row-0" });
  assert.ok(from(sinks[0]).suelto, "OldVal is not shown any more");
});

test("the event data node is stretched by its bottom edge a row at a time", () => {
  const d = withValueChange();
  const data = dataNodeOf(d.g, structureOf(d).id, 1);
  const stretch = (dy) => {
    const start = { x: data.x + 20, y: data.y + 97 };
    let e = ED.pulsar({ ...d, seleccion: [data.id] }, CTX, { tipo: "asa", id: data.id, nodo: data.id, lado: "abajo" }, start);
    e = ED.moverA(e, CTX, { x: start.x, y: start.y + dy });
    return shownItems(nodeOf(ED.soltar(e, CTX, BACKGROUND, { x: start.x, y: start.y + dy }), data.id));
  };
  assert.deepEqual(stretch(-64), ["Source", "Type"]);
  assert.equal(stretch(16).length, 7);
  assert.equal(stretch(-500).length, 1);
});

test("the Event Timeout terminal makes its constant, with -1", () => {
  const d = placed();
  const terminal = d.g.nodos.find((node) => node.tipo === "event-timeout");
  const made = choose(d, terminal.id, "context.event-timeout.create-constant", "timeout");
  const wire = made.g.cables.find((candidate) => candidate.a.nodo === terminal.id);
  const constant = nodeOf(made, wire.de.nodo);
  assert.deepEqual([constant.config.value, constant.config.type], [-1, "i32"]);
});

// ——— Its controls ———

test("deleting a control from the panel leaves its case with no event, and the OVI broken", () => {
  const d = withValueChange();
  const control = d.g.nodos.find((node) => node.label?.text === "a");
  for (const g of [Gr.borrarDejandoCables(d.g, [control.id]), Gr.borrar(d.g, [control.id])]) {
    assert.deepEqual(eventsOf({ g }), [[{ event: "timeout" }], []]);
    assert.equal(Gr.ejecutable(g, CAT, Gr.tipos(g, CAT)), false);
    assert.deepEqual(offeredItems(structureOf({ g }).config.marcos[1]), ["Source", "Type", "Time"]);
    assert.match(drawn({ ...d, g }), /\[1\]<\/tspan> ?</);
  }
});

test("a structure pasted with its control handles the copy's events, and pasted alone the original's", () => {
  const d = withValueChange();
  const [structure, control] = [structureOf(d), d.g.nodos.find((node) => node.label?.text === "a")];
  const sourceAfter = (ids) => {
    const pasted = pasteFragment(d.g, copyFragment(d.g, ids), { dx: 10, dy: 10 });
    return pasted.g.nodos.filter((node) => node.tipo === "event-structure").at(-1).config.marcos[1].eventos[0].source;
  };
  assert.equal(sourceAfter([structure.id]), control.name);
  assert.notEqual(sourceAfter([structure.id, control.id]), control.name);
});
