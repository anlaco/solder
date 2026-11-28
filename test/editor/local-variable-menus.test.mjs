// The right-click menu of the Local Variable (DT-111 §7) and Create ▸ Local Variable on a control's terminal and panel object.
// Every row, its order, its greying and what it does come from labview-captures/reports/2026-11-28-local-variable-menus.md and
// -look.md (Q5, Q7), local evidence that is never committed; what the reports did not measure is marked in the modules.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.mjs";
import { DBL } from "../../core/model/types.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as H from "../../editor/src/block-diagram/undo-history.mjs";
import * as LV from "../../editor/src/block-diagram/local-variable-geometry.mjs";
import * as LVM from "../../editor/src/block-diagram/local-variable-menus.mjs";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import * as DV from "../../editor/src/debugging/debug-view.mjs";
import * as DebugState from "../../editor/src/debugging/debug-state.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = { ...D.contexto(CAT, D.glifosPorBloque(INV), ","), oviName: "menus" };
const ROOT = "context.local-variable";
const nodeOf = (g, id) => g.nodos.find((candidate) => candidate.id === id);
const boxOf = (g, id) => D.caja(nodeOf(g, id), CTX, undefined, g);
const centreX = (g, id) => boxOf(g, id).x + boxOf(g, id).ancho / 2;

/** A panel object `kind` labelled `label` (a control, or an indicator), and its node. */
function withObject(g, kind, label, type) {
  const made = Gr.crearEnPanel(g, CAT, kind, 20, 20, label, type ? { type } : undefined);
  return { g: made.g, id: made.id, name: nodeOf(made.g, made.id).name };
}

/** A diagram with the controls and indicators of `labels` (DBL ones, unless `kinds` says another block) and a local at (200, 100) linked to the first (`write`, or reading). */
function diagramWith(labels, { write = true, linked = labels[0], kinds = {} } = {}) {
  let g = Gr.nuevo();
  const objects = {};
  for (const label of labels) {
    const made = withObject(g, kinds[label] ?? (label === "Result" ? "indicator" : "control"), label, kinds[label] ? undefined : DBL);
    g = made.g;
    objects[label] = made;
  }
  const local = Gr.crearNodo(g, CAT, "local-variable", 200, 100);
  g = Gr.fijarConfig(local.g, local.id, { link: linked === null ? null : objects[linked].name, write });
  return { g, objects, localId: local.id };
}

// ——— Reading a menu ———

const openMenu = (d, nodeId, port = null) => ED.abrirMenu(d, D.menuDe(nodeOf(d.g, nodeId), port, d.g, false, CAT), nodeId, 5, 6, port);

/** The rows of a right-click menu (or of one of its submenus): label, greyed, ticked, and a separator before it. */
function menuRows(d, parent = d.menu.raiz) {
  const drawing = D.menuContextual(INV, { ...d.menu, x: 0, y: 0 }, ED.marcados(d, CTX), (text) => text.length * 6, ED.variantes(d, CTX));
  const menu = drawing.split('<div class="menu-contextual"').find((part) => part.includes(`data-menu="${parent}"`));
  return [...menu.matchAll(/(<div class="separador-menu"[^>]*><\/div>)?<div class="item-menu([^"]*)" data-id="([^"]+)"[^>]*><span class="texto-menu"[^>]*>([^<]*)</g)].map((m) => ({
    id: m[3], label: m[4].replaceAll("&amp;", "&"), greyed: /hueco|desactivado/.test(m[2]), separated: !!m[1], checked: /marcado/.test(m[2]),
  }));
}
const hover = (d, ...ids) => ids.reduce((menu, id) => ED.sobreMenu(menu, id, true), d);
const shown = (rows) => rows.flatMap((row) => (row.separated ? ["---", row.label] : [row.label]));
const greyed = (rows) => rows.filter((row) => row.greyed).map((row) => row.label);
const menuOf = (diagram, port = null) => openMenu({ ...ED.inicial(), g: diagram.g }, diagram.localId, port);
const run = (d, row) => ED.orden(d, `${ROOT}.${row}`, CTX);

// ——— The rows ———

test("the right-click menu of a Local Variable has LabVIEW's rows in order, for write, read and no item", () => {
  const rowsAfterLabel = ["Visible Items", "Find", "Select Item"];
  const rowsFromHelp = ["Help", "Examples", "Description and Tip...", "---", "Add Breakpoint"];
  const bound = (changeTo) => [...rowsAfterLabel, changeTo, ...rowsFromHelp, "---", "Numeric Palette", "Create", "---", "Replace", "---", "Open Front Panel", "---", "Remove and Rewire", "---", "Properties"];
  const write = menuOf(diagramWith(["Numeric"]));
  assert.equal(write.menu.raiz, ROOT);
  assert.deepEqual(shown(menuRows(write)), bound("Change To Read"));
  assert.deepEqual(shown(menuRows(menuOf(diagramWith(["Numeric"], { write: false })))), bound("Change To Write"), "a reading local offers Write");
  assert.deepEqual(greyed(menuRows(write)), ["Help", "Examples", "Description and Tip...", "Numeric Palette", "Replace", "Properties"], "greyed with their reason, not hidden");
  for (const hole of menuRows(write).filter((row) => row.greyed)) assert.match(INV.explicacion(INV.resolver(hole.id)).solder, /^Missing: /, hole.label);

  const find = menuRows(hover(write, `${ROOT}.find`), `${ROOT}.find`);
  assert.deepEqual([shown(find), greyed(find)], [["Control", "Terminal", "Local Variables"], ["Local Variables"]], "no Search Results window yet");
  assert.match(INV.explicacion(INV.resolver(`${ROOT}.find.local-variables`)).solder, /Search Results window/);
  const create = menuRows(hover(write, `${ROOT}.create`), `${ROOT}.create`);
  assert.deepEqual(shown(create), ["Constant", "Control", "Indicator", "Channel Writer...", "---", "All Controls and Indicators", "All Constants"]);
  assert.deepEqual(greyed(create), ["Channel Writer...", "All Controls and Indicators", "All Constants"]);
  assert.deepEqual(menuRows(hover(write, `${ROOT}.visible-items`), `${ROOT}.visible-items`).map((row) => [row.label, row.checked]), [["Label", false]]);
  assert.equal(D.menuDe(nodeOf(write.g, write.menu.nodo), "value", write.g, false, CAT), ROOT, "the menu is the node's from its terminal too");

  // No item: Find is greyed and has no palette row, so Create takes its separator; the first four rows of Create are greyed (measured).
  const unbound = menuOf(diagramWith(["Numeric"], { linked: null }));
  assert.deepEqual(shown(menuRows(unbound)), ["Visible Items", "Find", "Select Item", "Change To Read", ...rowsFromHelp, "---", "Create", "---", "Replace", "---", "Open Front Panel", "---", "Remove and Rewire", "---", "Properties"]);
  assert.deepEqual(greyed(menuRows(unbound)), ["Find", "Help", "Examples", "Description and Tip...", "Replace", "Properties"]);
  assert.deepEqual(greyed(menuRows(hover(unbound, `${ROOT}.create`), `${ROOT}.create`)), ["Constant", "Control", "Indicator", "Channel Writer...", "All Controls and Indicators", "All Constants"]);
  assert.equal(ED.menuRowHasSubmenu(unbound, CTX, INV, `${ROOT}.find`), false, "a greyed Find opens nothing");
  assert.equal(ED.menuRowHasSubmenu(write, CTX, INV, `${ROOT}.find`), true);
  const add = menuRows(write).find((row) => row.label === "Add Breakpoint");
  assert.equal(add.greyed, false);
});

test("the palette row is named after the type of the item", () => {
  const cluster = { cluster: [{ name: "n", type: DBL }, { name: "s", type: "string" }] };
  // Measured (menus report Q4): Numeric for a DBL, an I32 and a DBL array; Boolean; String; "Cluster, Class, & Variant".
  const cases = [[DBL, "Numeric Palette"], ["i32", "Numeric Palette"], [{ array: DBL }, "Numeric Palette"], ["boolean", "Boolean Palette"], ["string", "String Palette"], [cluster, "Cluster, Class, & Variant Palette"]];
  for (const [type, label] of cases) {
    const object = withObject(Gr.nuevo(), "control", "Item", type);
    const local = Gr.crearNodo(object.g, CAT, "local-variable", 100, 100);
    const g = Gr.fijarConfig(local.g, local.id, { link: object.name });
    const rows = menuRows(openMenu({ ...ED.inicial(), g }, local.id));
    assert.ok(shown(rows).includes(label), `${JSON.stringify(type)}: ${shown(rows).join(" | ")}`);
  }
});

// ——— Visible Items ▸ Label ———

test("Visible Items Label shows the OVI's name above the node and hides it again", () => {
  const diagram = diagramWith(["Numeric"]);
  assert.equal(nodeOf(diagram.g, diagram.localId).label, undefined, "hidden by default");
  const shownLabel = run(hover(menuOf(diagram), `${ROOT}.visible-items`), "visible-items.label");
  const node = nodeOf(shownLabel.g, diagram.localId);
  assert.deepEqual(node.label, { text: "menus" }, "its text is the OVI's name (look report Q7)");
  const label = D.cajaEtiqueta(node, CTX, undefined, shownLabel.g);
  const box = boxOf(shownLabel.g, diagram.localId);
  assert.deepEqual([label.x - box.x, label.y - box.y], [19, -15], "above the node at (+19, -15)");
  assert.match(D.contenido({ ...ED.inicial(), g: shownLabel.g }, CTX, Gr.tipos(shownLabel.g, CAT)), />menus<\/div>/, "and it is drawn");
  assert.ok(menuRows(hover(openMenu(shownLabel, diagram.localId), `${ROOT}.visible-items`), `${ROOT}.visible-items`)[0].checked, "ticked while shown");
  const hiddenAgain = run(hover(openMenu(shownLabel, diagram.localId), `${ROOT}.visible-items`), "visible-items.label");
  assert.equal(nodeOf(hiddenAgain.g, diagram.localId).label, undefined);
});

// ——— Select Item ▸ ———

test("Select Item lists the labelled objects by character code, ticks the linked one and relinks about the centre", () => {
  let diagram = diagramWith(["Numeric", "bravo", "Text 2", "Count"]);
  const unlabelled = withObject(diagram.g, "control", "gone", DBL);
  diagram = { ...diagram, g: Gr.fijarEtiqueta(unlabelled.g, unlabelled.id, "") };
  const open = hover(menuOf(diagram), `${ROOT}.select-item`);
  const rows = menuRows(open, `${ROOT}.select-item`);
  assert.deepEqual(rows.map((row) => row.label), ["Count", "Numeric", "Text 2", "bravo"], "uppercase before lowercase; an unlabelled object is absent (Q2)");
  assert.deepEqual(rows.filter((row) => row.checked).map((row) => row.label), ["Numeric"]);
  assert.equal(rows.some((row) => row.greyed), false);
  const unbound = menuOf(diagramWith(["Numeric", "Count"], { linked: null }));
  assert.deepEqual(menuRows(hover(unbound, `${ROOT}.select-item`), `${ROOT}.select-item`).map((row) => [row.label, row.checked]), [["Count", false], ["Numeric", false]], "unbound: the same list, none ticked");

  // Choosing Count (shorter) relinks, keeps the centre, changes the width and leaves no tick on Numeric.
  const [widthBefore, centreBefore] = [boxOf(diagram.g, diagram.localId).ancho, centreX(diagram.g, diagram.localId)];
  const count = rows[0];
  const chosen = ED.orden(open, count.id, CTX);
  assert.equal(nodeOf(chosen.g, diagram.localId).config.link, diagram.objects.Count.name);
  assert.equal(chosen.menu, null);
  const widthAfter = boxOf(chosen.g, diagram.localId).ancho;
  assert.notEqual(widthAfter, widthBefore, "the width follows the new text");
  assert.ok(Math.abs(centreX(chosen.g, diagram.localId) - centreBefore) <= 0.5, `centre ${centreBefore} became ${centreX(chosen.g, diagram.localId)}`);
  assert.deepEqual(menuRows(hover(openMenu(chosen, diagram.localId), `${ROOT}.select-item`), `${ROOT}.select-item`).filter((row) => row.checked).map((row) => row.label), ["Count"]);
  // One step of undo.
  const history = H.registrar(H.registrar(H.nuevo(Gr.nuevo()), diagram.g), chosen.g);
  assert.equal(H.deshacer(history).g, diagram.g);
});

test("a wire that no longer fits the new item stays and is broken; one that fits is healthy", () => {
  let diagram = diagramWith(["Numeric", "Text"], { kinds: { Text: "str-control" } });
  const constant = Gr.crearNodo(diagram.g, CAT, "num-const", 100, 100);
  const wired = Gr.conectar(constant.g, CAT, { nodo: constant.id, puerto: "result", dir: "out" }, { nodo: diagram.localId, puerto: "value", dir: "in" });
  diagram = { ...diagram, g: wired.g };
  const select = (name) => ED.orden(hover(menuOf(diagram), `${ROOT}.select-item`), `${ROOT}.select-item.${name}`, CTX);
  const strings = select(diagram.objects.Text.name);
  assert.equal(strings.g.cables.length, 1, "the wire is kept");
  assert.ok(Gr.tipos(strings.g, CAT).cables.get(strings.g.cables[0].id).roto, "and it is broken: a number into a string");
  const back = ED.orden(hover(openMenu(strings, diagram.localId), `${ROOT}.select-item`), `${ROOT}.select-item.${diagram.objects.Numeric.name}`, CTX);
  assert.ok(!Gr.tipos(back.g, CAT).cables.get(back.g.cables[0].id).roto, "a number into a number fits, so it is healthy again");
});

// ——— Change To Read / Write ———

test("Change To Read and Change To Write flip the direction about the centre, leave the wire and are one step of undo", () => {
  let diagram = diagramWith(["Numeric"]);
  const constant = Gr.crearNodo(diagram.g, CAT, "num-const", 100, 100);
  const wired = Gr.conectar(constant.g, CAT, { nodo: constant.id, puerto: "result", dir: "out" }, { nodo: diagram.localId, puerto: "value", dir: "in" });
  assert.equal(wired.motivo, undefined);
  diagram = { ...diagram, g: wired.g };
  const [before, centreBefore] = [boxOf(diagram.g, diagram.localId), centreX(diagram.g, diagram.localId)];
  const read = run(menuOf(diagram), "change-to-read");
  assert.equal(nodeOf(read.g, diagram.localId).config.write, false);
  assert.deepEqual([boxOf(read.g, diagram.localId).x, boxOf(read.g, diagram.localId).ancho], [before.x, before.ancho], "the same box: its centre stays");
  assert.equal(centreX(read.g, diagram.localId), centreBefore);
  assert.deepEqual(read.g.cables, diagram.g.cables, "the wire stays where it was");
  assert.ok(Gr.tipos(read.g, CAT).cables.get(read.g.cables[0].id).roto, "and is broken, as the typing shows it (Q1)");
  assert.equal(shownLabelOf(read, diagram.localId), "Change To Write", "the row now offers the other direction");
  // And back: Change To Write.
  const written = run(openMenu(read, diagram.localId), "change-to-read");
  assert.equal(nodeOf(written.g, diagram.localId).config.write, true);
  assert.ok(!Gr.tipos(written.g, CAT).cables.get(written.g.cables[0].id).roto, "the wire is healthy again");
  // One step of undo each.
  const history = H.registrar(H.registrar(H.nuevo(Gr.nuevo()), diagram.g), read.g);
  assert.equal(H.deshacer(history).g, diagram.g);
});
const shownLabelOf = (d, localId) => menuRows(openMenu(d, localId)).find((row) => row.id === `${ROOT}.change-to-read`).label;

// ——— Create ▸ Constant, Control and Indicator ———

test("Create Constant, Control and Indicator on a Local Variable make the object, wired beside it", () => {
  const diagram = diagramWith(["Text"]);
  const stringDiagram = { ...diagram, g: Gr.fijarConfig(diagram.g, diagram.objects.Text.id, { type: "string" }) };
  const writeBox = boxOf(stringDiagram.g, stringDiagram.localId);
  const terminalY = writeBox.y + 8;

  // A constant to the left of the write local, 8 px from it, centred on its wire (Q5).
  const constant = run(menuOf(stringDiagram), "create.constant");
  const constantNode = constant.g.nodos.find((node) => node.tipo === "str-const");
  assert.ok(constantNode, "a string constant, as the item's type");
  const constantBox = D.caja(constantNode, CTX, undefined, constant.g);
  assert.equal(constantBox.x + constantBox.ancho, writeBox.x - 8, "8 px gap");
  assert.ok(Math.abs(constantBox.y + constantBox.alto / 2 - terminalY) <= 0.5, "centred on the wire");
  assert.deepEqual(constant.g.cables.map((wire) => [wire.de.nodo, wire.a.nodo, wire.a.puerto]), [[constantNode.id, stringDiagram.localId, "value"]]);

  // A control: a new control with the item's label made unique ("Text 2"), its terminal left of the local, vertically centred, wired.
  const control = run(menuOf(stringDiagram), "create.control");
  const created = control.g.nodos.find((node) => node.id !== stringDiagram.localId && node.id !== stringDiagram.objects.Text.id);
  assert.equal(created.label.text, "Text 2", "the item's label, made unique");
  const createdBox = D.caja(created, CTX, undefined, control.g);
  assert.equal(createdBox.x + createdBox.ancho, writeBox.x - 16);
  assert.ok(Math.abs(createdBox.y + createdBox.alto / 2 - terminalY) <= 0.5, "vertically centred on the wire");
  assert.equal(control.g.cables.length, 1);
  assert.equal(control.g.cables[0].a.nodo, stringDiagram.localId);
  assert.equal(control.edicion?.etiqueta, true, "its label is left in edit mode");

  // An indicator on a read local: to its right, wired.
  const reading = { ...stringDiagram, g: Gr.fijarConfig(stringDiagram.g, stringDiagram.localId, { write: false }) };
  const readBox = boxOf(reading.g, reading.localId);
  const indicator = run(menuOf(reading), "create.indicator");
  const shownIndicator = indicator.g.nodos.find((node) => node.tipo === "str-indicator");
  assert.equal(shownIndicator.label.text, "Text 2");
  const indicatorBox = D.caja(shownIndicator, CTX, undefined, indicator.g);
  assert.equal(indicatorBox.x, readBox.x + readBox.ancho + 16);
  assert.equal(indicator.g.cables[0].de.nodo, reading.localId);
});

// ——— Remove and Rewire ———

test("Remove and Rewire removes the local and its wire and a wired constant, and keeps a control's terminal", () => {
  const diagram = diagramWith(["Numeric", "Source"]);
  const constant = run(menuOf(diagram), "create.constant");
  const constantId = constant.g.nodos.find((node) => node.tipo === "num-const").id;
  const removedWithConstant = run(openMenu(constant, diagram.localId), "remove-and-rewire");
  assert.equal(removedWithConstant.g.nodos.some((node) => node.id === diagram.localId || node.id === constantId), false, "the local and its constant are gone");
  assert.equal(removedWithConstant.g.cables.length, 0);
  assert.deepEqual(removedWithConstant.seleccion, []);

  // A control's terminal feeding the local stays; the wire goes.
  const withControl = Gr.conectar(diagram.g, CAT, { nodo: diagram.objects.Source.id, puerto: "result", dir: "out" }, { nodo: diagram.localId, puerto: "value", dir: "in" });
  assert.equal(withControl.motivo, undefined);
  const removed = run(menuOf({ ...diagram, g: withControl.g }), "remove-and-rewire");
  assert.equal(removed.g.nodos.some((node) => node.id === diagram.localId), false);
  assert.ok(nodeOf(removed.g, diagram.objects.Source.id), "the control's terminal stays");
  assert.equal(removed.g.cables.length, 0);
  // A constant that also feeds another node stays (not measured).
  const shared = Gr.crearNodo(constant.g, CAT, "add", 300, 40);
  const branch = Gr.conectar(shared.g, CAT, { nodo: constantId, puerto: "result", dir: "out" }, { nodo: shared.id, puerto: "a", dir: "in" });
  const keptConstant = run(openMenu({ ...constant, g: branch.g }, diagram.localId), "remove-and-rewire");
  assert.ok(nodeOf(keptConstant.g, constantId), "the constant that feeds something else stays");
});

// ——— Find and Open Front Panel ———

test("Find Terminal selects the terminal and its label; Find Control and Open Front Panel ask the other window", () => {
  const diagram = diagramWith(["Numeric"]);
  const object = diagram.objects.Numeric;
  const found = run(hover(menuOf(diagram), `${ROOT}.find`), "find.terminal");
  assert.deepEqual(found.seleccion, [object.id, `${object.id}#etiqueta`]);
  assert.equal(found.menu, null);
  assert.equal(found.g, diagram.g, "no edit: nothing to undo");
  const open = menuOf(diagram);
  assert.deepEqual(LVM.windowRequest(open, `${ROOT}.find.control`), { kind: "find-control", object: object.id });
  assert.deepEqual(LVM.windowRequest(open, `${ROOT}.open-front-panel`), { kind: "show-panel" });
  assert.equal(LVM.windowRequest(open, `${ROOT}.visible-items.label`), null);
  // With no item, Find has nothing to find, but the Front Panel still opens (Q7).
  const unbound = menuOf(diagramWith(["Numeric"], { linked: null }));
  assert.equal(LVM.windowRequest(unbound, `${ROOT}.find.control`), null);
  assert.deepEqual(LVM.windowRequest(unbound, `${ROOT}.open-front-panel`), { kind: "show-panel" });
  assert.equal(INV.entrada(`${ROOT}.open-front-panel`).estado, "built");
});

// ——— Create ▸ Local Variable on a control or indicator ———

/** Drops what hangs from the cursor at (x, y), as the next click does. */
const dropAt = (d, x, y) => ED.pulsar(ED.moverA(d, CTX, { x, y }), CTX, { tipo: "fondo" }, { x, y });

test("Create Local Variable on a control's or indicator's terminal hangs a writing local linked by node name, dropped centred on the click", () => {
  let g = Gr.nuevo();
  const kinds = [["control", "Numeric"], ["indicator", "Result"], ["bool-control", "Flag"], ["str-control", "Message"], ["str-indicator", "Echo"]];
  const objects = kinds.map(([kind, label]) => {
    const made = withObject(g, kind, label);
    g = made.g;
    return made;
  });
  for (const object of objects) {
    const node = nodeOf(g, object.id);
    const port = CAT.puertos(node).out[0]?.name ?? CAT.puertos(node).in[0].name;
    const root = D.menuDe(node, port, g, false, CAT);
    const opened = ED.abrirMenu({ ...ED.inicial(), g }, root, object.id, 5, 6, port);
    const hung = ED.orden(opened, `${root}.create.local-variable`, CTX);
    assert.equal(hung.menu, null);
    assert.deepEqual(hung.accion, { tipo: "colocar", bloque: "local-variable", config: { link: object.name, write: true }, ...hung.accion }, `${node.tipo}: hangs from the cursor`);
    assert.deepEqual(hung.accion.config, { link: object.name, write: true }, `${node.tipo}: a writing local, even for an indicator`);
    // The picture that hangs from the cursor is as wide as the item's label too, and centred on the cursor.
    const ghost = ED.moverA(hung, CTX, { x: 400, y: 300 }).accion;
    const ghostWidth = LV.localVariableSize({ tipo: "local-variable", config: hung.accion.config }, g).ancho;
    assert.ok(Math.abs(ghost.x + ghostWidth / 2 - 400) <= 1, `${node.tipo}: the ghost is centred (${ghost.x} + ${ghostWidth} / 2)`);
    const dropped = dropAt(hung, 400, 300);
    const local = dropped.g.nodos.at(-1);
    assert.equal(local.tipo, "local-variable");
    assert.deepEqual(local.config, { link: object.name, write: true });
    const box = D.caja(local, CTX, undefined, dropped.g);
    assert.ok(box.ancho > 29, "as wide as its item's label, not the unbound 29");
    assert.ok(Math.abs(box.x + box.ancho / 2 - 400) <= 1 && Math.abs(box.y + box.alto / 2 - 300) <= 1, `${node.tipo}: centred on the click (${box.x}, ${box.y}, ${box.ancho})`);
    assert.deepEqual(dropped.seleccion, [local.id]);
  }
});

test("Create Local Variable on a control or indicator, on its terminal or its panel object, makes a writing local linked by node name", () => {
  const rows = INV.entradas.filter((entry) => entry.id.endsWith(".create.local-variable"));
  assert.ok(rows.length >= 24, "every context's row");
  assert.deepEqual(rows.filter((row) => row.estado !== "built").map((row) => row.id), []);
  // From every such menu, whichever its root: on the panel the other window is asked, on the diagram the local hangs from the cursor.
  const object = withObject(Gr.nuevo(), "control", "Numeric", DBL);
  for (const row of rows) {
    const root = row.id.slice(0, -".create.local-variable".length);
    const onPanel = ED.abrirMenuDelPanel({ ...ED.inicial(), g: object.g }, root, object.id, 5, 6);
    assert.deepEqual(LVM.windowRequest(onPanel, row.id), { kind: "create-local", config: { link: object.name, write: true } }, `${root}: from the panel`);
    assert.equal(ED.orden(onPanel, row.id, CTX), onPanel, `${root}: the panel's own state is left to the window`);
    const onDiagram = ED.abrirMenu({ ...ED.inicial(), g: object.g }, root, object.id, 5, 6);
    assert.deepEqual(ED.orden(onDiagram, row.id, CTX).accion.config, { link: object.name, write: true }, `${root}: from the diagram`);
    assert.equal(LVM.windowRequest(onDiagram, row.id), null, `${root}: nothing for the other window`);
  }
  // The roots real objects open: each kind that has a row in the inventory has it built.
  const kinds = ["control", "indicator", "bool-control", "bool-indicator", "str-control", "str-indicator", "waveform-chart", "waveform-graph", "xy-graph", "visa-control", "visa-indicator"];
  let covered = 0;
  for (const kind of kinds) {
    const made = withObject(Gr.nuevo(), kind, "Item");
    const node = nodeOf(made.g, made.id);
    const port = CAT.puertos(node).out[0]?.name ?? CAT.puertos(node).in[0]?.name ?? null;
    for (const root of [D.menuDe(node, port, made.g, false, CAT), P.menuDe(node, false)].filter(Boolean)) {
      const row = INV.entrada(`${root}.create.local-variable`);
      if (!row) continue;
      covered += 1;
      assert.equal(row.estado, "built", `${kind}: ${root}`);
    }
  }
  assert.ok(covered >= kinds.length, `${covered} menus of real objects have the row`);
});

// ——— Right-clicking a wired local ———

/** What the window's hit test reports over `node`'s terminal `port`. */
const overTerminal = (g, nodeId, port) => {
  const terminal = D.terminales(nodeOf(g, nodeId), CTX, undefined, g).find((candidate) => candidate.puerto === port);
  return { tipo: "terminal", nodo: nodeId, puerto: port, dir: terminal.dir };
};
const terminalPoint = (g, nodeId, port) => {
  const { x, y } = D.terminales(nodeOf(g, nodeId), CTX, undefined, g).find((candidate) => candidate.puerto === port);
  return { x, y };
};
/** `diagram` with its control's terminal wired to its (writing) local, by two clicks as the user makes them. */
function wiredByClicks(diagram) {
  const control = diagram.objects.Numeric.id;
  const controlPort = D.terminales(nodeOf(diagram.g, control), CTX, undefined, diagram.g)[0].puerto;
  let d = { ...ED.inicial(), g: diagram.g };
  d = ED.pulsar(d, CTX, overTerminal(d.g, control, controlPort), terminalPoint(d.g, control, controlPort));
  return ED.pulsar(d, CTX, overTerminal(d.g, diagram.localId, "value"), terminalPoint(d.g, diagram.localId, "value"));
}

test("a right-click on a wired local's terminal, its whole box, is not the wire's: its own menu opens (tried in the editor)", () => {
  const wired = wiredByClicks(diagramWith(["Numeric"]));
  assert.equal(wired.g.cables.length, 1, "clicking its terminal still wires it (left-click wiring is untouched)");
  const [wire] = wired.g.cables;
  const localId = wired.g.nodos.find((node) => node.tipo === "local-variable").id;
  assert.equal(ED.wireForMenu(wired.g, overTerminal(wired.g, localId, "value")), undefined, "the local's terminal: no wire menu");
  assert.equal(ED.wireForMenu(wired.g, { tipo: "tramo", cable: wire.id })?.id, wire.id, "a stretch of the wire still has the wire's");
  const controlId = wire.de.nodo;
  assert.equal(ED.wireForMenu(wired.g, overTerminal(wired.g, controlId, wire.de.puerto))?.id, wire.id, "the other end, a control's terminal, keeps the wire's menu");
  const opened = openMenu({ ...ED.inicial(), g: wired.g }, localId, "value");
  assert.equal(opened.menu.raiz, ROOT);
});

test("a click wires from a local's terminal as well, a reading one to an indicator", () => {
  const diagram = diagramWith(["Numeric", "Result"], { write: false });
  const indicator = diagram.objects.Result.id;
  const indicatorPort = D.terminales(nodeOf(diagram.g, indicator), CTX, undefined, diagram.g)[0].puerto;
  let d = { ...ED.inicial(), g: diagram.g };
  d = ED.pulsar(d, CTX, overTerminal(d.g, diagram.localId, "value"), terminalPoint(d.g, diagram.localId, "value"));
  d = ED.pulsar(d, CTX, overTerminal(d.g, indicator, indicatorPort), terminalPoint(d.g, indicator, indicatorPort));
  assert.deepEqual(d.g.cables.map((wire) => [wire.de.nodo, wire.a.nodo]), [[diagram.localId, indicator]]);
});

test("an unbound local greys Constant, Control, Indicator and Channel Writer in Create, by its own variants; the All rows stay the inventory's (Q5)", () => {
  const unbound = menuOf(diagramWith(["Numeric"], { linked: null }));
  const greyedByVariants = ED.variantes(unbound, CTX, INV).desactivados;
  for (const name of ["constant", "control", "indicator", "channel-writer"]) assert.ok(greyedByVariants.has(`${ROOT}.create.${name}`), name);
  for (const name of ["all-controls-and-indicators", "all-constants"]) assert.equal(greyedByVariants.has(`${ROOT}.create.${name}`), false, `${name}: not the menu's to grey`);
  // Through the debugger's merge, which is what the window draws: the rows stay greyed.
  const merged = DV.mergeVariants(ED.variantes(unbound, CTX, INV), DV.menuVariants(DebugState.initial(), unbound.g, new Map(), unbound.menu));
  assert.equal(merged.desactivados.has(`${ROOT}.create.constant`), true);
  const bound = menuOf(diagramWith(["Numeric"]));
  assert.equal(ED.variantes(bound, CTX, INV).desactivados.has(`${ROOT}.create.constant`), false, "a bound local's Create is open");
});
