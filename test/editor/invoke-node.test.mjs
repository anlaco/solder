// The Invoke Node in the editor (DT-184): placing, look, terminals, menus, Select Method and what makes one. The sizes, the rows and the lists
// are LabVIEW 2026 Q3's (labview-captures/reports/2026-12-31-invoke-node-look.md), but for what a test calls ours.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import * as Q from "../../core/model/ovi-format.ts";
import { copyFragment, pasteFragment } from "../../core/model/clipboard.ts";
import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import { CAT, INV } from "../helpers.mjs";
import { CTX, TEXTS, inHierarchy, labels, menuOn, only, placedOn, rowsOf, settled, wired } from "./ovi-reference-scenes.mjs";

const HERE = { cat: CAT, ctx: CTX };
const MENU = "context.invoke-node";
const invokeOf = (d) => only(d.g, "invoke-node");
const configOf = (d) => invokeOf(d).config;
const pick = (d, id) => settled(ED.orden(d, id, CTX), HERE);
const drawn = (d) => D.contenido(d, CTX, Gr.tipos(d.g, CAT));
const runs = (g) => Gr.ejecutable(g, CAT, Gr.tipos(g, CAT));
const whyNot = (id) => INV.explicacion(INV.resolver(id)).solder;
const boxOf = (d) => { const { ancho, alto } = D.caja(invokeOf(d), CTX); return [ancho, alto]; };
const dropAt = (d, at) => settled(ED.pulsar(ED.moverA(d, CTX, at), CTX, { tipo: "fondo" }, at), HERE);

/** A node from the palette, and a static reference to add.ovi. */
const fromPalette = () => placedOn(placedOn(ED.inicial(), CTX, "static-ovi-reference", { x: 60, y: 100 }), CTX, "invoke-node", { x: 260, y: 100 });
/** The same, wired. */
function withReference() {
  const d = fromPalette();
  return wired(HERE, only(d.g, "static-ovi-reference").id, "reference", invokeOf(d).id, "reference", d);
}
const withMethod = (method, d = withReference()) => pick(menuOn(d, invokeOf(d).id), `${MENU}.select-method.${method}`);
const SET = "control-value.set";
/** A diagram with a panel object of type `block`, labelled `num`. */
function withPanelObject(block, config) {
  const made = Gr.crearEnPanel(Gr.nuevo(), CAT, block, 40, 40, "num", config);
  return { d: { ...ED.inicial(), g: made.g }, id: made.id };
}
const linked = (block = "control") => {
  const { d, id } = withPanelObject(block);
  const node = d.g.nodos.find((candidate) => candidate.id === id);
  return dropAt(ED.orden(menuOn(d, id), `${D.menuDe(node, null, d.g, false, CAT)}.create.invoke-node.reinitialize-to-default`, CTX), { x: 300, y: 100 });
};

test("it is placed from Application Control as App, with no method", () => {
  assert.equal(INV.resolver("palette.functions.programming.application-control.invoke-node").bloque, "invoke-node");
  const d = fromPalette();
  assert.deepEqual(configOf(d), { class: "Application", method: null, link: null });
  const html = drawn(d);
  assert.match(html, />App<[\s\S]*>Method</);
  assert.equal(runs(d.g), false);
});

test("a reference wired to it gives it its class, and the menu's methods with it", () => {
  const d = withReference();
  assert.equal(configOf(d).class, "OVI");
  assert.match(drawn(d), />OVI</);
  assert.equal([...Gr.tipos(d.g, CAT).cables.values()].some((wire) => wire.roto), false);
  assert.equal(rowsOf(menuOn(d, invokeOf(d).id), CTX).find(({ label }) => label === "| Select Class").greyed, true);
});

test("a strict reference, and a control's, give theirs too", () => {
  let d = fromPalette();
  const source = only(d.g, "static-ovi-reference").id;
  const { catalog } = inHierarchy(Gr.fijarConfig(d.g, source, { vi: "add.ovi", strict: true }), TEXTS);
  d = { ...d, g: Gr.fijarConfig(d.g, source, { vi: "add.ovi", strict: true }) };
  assert.equal(configOf(wired({ cat: catalog, ctx: CTX }, source, "reference", invokeOf(d).id, "reference", d)).class, "OVI");
  // It goes on strict, as it came in: a Call By Reference after it takes the OVI's terminals.
  let chain = wired({ cat: catalog, ctx: CTX }, source, "reference", invokeOf(d).id, "reference", d);
  chain = placedOn(chain, CTX, "call-by-reference", { x: 420, y: 100 });
  chain = wired({ cat: catalog, ctx: CTX }, invokeOf(chain).id, "reference-out", only(chain.g, "call-by-reference").id, "reference", chain);
  assert.equal(only(chain.g, "call-by-reference").config.type.connector.terminals.length, 3);
  assert.equal([...Gr.tipos(chain.g, catalog).cables.values()].some((wire) => wire.roto), false);
  const { d: panel, id } = withPanelObject("control");
  const name = panel.g.nodos.find((node) => node.id === id).name;
  let c = placedOn(panel, CTX, "invoke-node", { x: 260, y: 100 });
  c = dropAt(ED.coger(c, "control-reference", { type: { refnum: "Numeric" }, link: name }), { x: 100, y: 200 });
  c = wired(HERE, only(c.g, "control-reference").id, "reference", invokeOf(c).id, "reference", c);
  assert.equal(configOf(c).class, "Numeric");
  assert.ok(ED.variantes(menuOn(c, invokeOf(c).id), CTX, INV).redirigidos.has(`${MENU}.select-method.reinitialize-to-default`));
});

test("Select Method ▸ lists the methods, ticks the current one and greys those that do not run", () => {
  const d = withMethod("run-ovi");
  const open = menuOn(d, invokeOf(d).id);
  const variants = ED.variantes(open, CTX, INV);
  const names = (row) => variants.submenus.get(`${MENU}.select-method${row}`).map(({ etiqueta }) => etiqueta);
  assert.deepEqual(names("").slice(0, 7), ["Browse...", "Abort OVI", "Block Diagram", "Clear History", "Control Value", "Default Values", "Detect Parallel Loops"]);
  assert.equal(names("").length, 24);
  assert.deepEqual(names(".control-value"), ["Get", "Get All", "Set"]);
  assert.deepEqual(names(".front-panel.run-time-position"), ["Centered", "Custom", "Get Position", "Maximized", "Minimized", "Unchanged"]);
  const marks = ED.marcados(open, CTX);
  assert.ok(marks.has(`${MENU}.select-method.run-ovi`) && !marks.has(`${MENU}.select-method.abort-ovi`));
  assert.ok(ED.marcados(menuOn(withMethod(SET), invokeOf(d).id), CTX).has(`${MENU}.select-method.control-value`));
  const picked = [...variants.submenus].filter(([id]) => id.includes("select-method")).flatMap(([, rows]) => rows).filter(({ id }) => !variants.redirigidos.has(id) && !variants.submenus.has(id));
  assert.deepEqual(picked.map(({ etiqueta }) => etiqueta).sort(), ["Abort OVI", "Get", "Reinitialize All To Default", "Run OVI", "Set"]);
  const hole = variants.redirigidos.get(`${MENU}.select-method.clear-history`);
  assert.match(whyNot(hole), /not done yet/);
  assert.equal(ED.orden(open, `${MENU}.select-method.clear-history`, CTX).g, open.g);
});

test("the sizes and the rows are LabVIEW's", () => {
  const heights = { "run-ovi": 67, "abort-ovi": 35, [SET]: 67, "control-value.get": 51, "default-values.reinitialize-all-to-default": 35 };
  for (const [method, height] of Object.entries(heights)) assert.equal(boxOf(withMethod(method))[1], height, method);
  assert.equal(boxOf(fromPalette())[1], 35);
  assert.equal(boxOf(linked())[1], 26);
  const run = drawn(withMethod("run-ovi"));
  assert.equal(run.match(/#eeeeee/g).length, 2, "both parameters may be left unwired");
  const set = drawn(withMethod(SET));
  assert.ok(!set.includes("#eeeeee"));
  assert.equal(set.match(/invoke-tick/g).length, 2);
  assert.match(set, />Ctrl Val.Set<[\s\S]*#ff00ff">Control Name<[\s\S]*#7f007f">Value</i);
});

test("a row's terminal is the half of it at its side", () => {
  const d = withMethod("control-value.get");
  const node = invokeOf(d);
  const terminals = Object.fromEntries(D.terminales(node, CTX, undefined, d.g).map((terminal) => [terminal.puerto, terminal]));
  const [width] = boxOf(d);
  assert.deepEqual([terminals.method.x - node.x, terminals.method.y - node.y, terminals["control-name"].x - node.x, terminals["control-name"].y - node.y], [width, 26, 0, 42]);
  assert.deepEqual(terminals["control-name"].zona, { x: node.x, y: node.y + 35, ancho: Math.floor(width / 2), alto: 15 });
  assert.equal(terminals.method.zona.x + terminals.method.zona.ancho, node.x + width);
  assert.deepEqual([terminals.reference.y, terminals["error-out"].y].map((y) => y - node.y), [4, 13]);
});

const OWN_ROWS = ["Visible Items", "Help For Invoke Node", "Help For Run OVI", "Examples", "Description and Tip...", "| Add Breakpoint", "| Select Method", "| Application Control Palette", "Create", "Replace", "| Select Class", "Downcast to Class", "Name Format", "Link to", "| Use UTF-8 Overrides When Available", "| Remove and Rewire", "| Properties"];

test("the menus have LabVIEW's rows in its order", () => {
  const unwired = pick(menuOn(pick(menuOn(fromPalette(), invokeOf(fromPalette()).id), `${MENU}.select-class.vi-server.ovi`), invokeOf(fromPalette()).id), `${MENU}.select-method.run-ovi`);
  assert.deepEqual(labels(rowsOf(menuOn(unwired, invokeOf(unwired).id), CTX)), OWN_ROWS);
  const d = withMethod("run-ovi");
  const rows = rowsOf(menuOn(d, invokeOf(d).id), CTX);
  assert.deepEqual(labels(rows), OWN_ROWS.filter((label) => label !== "Link to"));
  const onRow = labels(rowsOf(menuOn(d, invokeOf(d).id, "wait-until-done"), CTX));
  assert.deepEqual(onRow.slice(7, 10), ["| Application Control Palette", "Boolean Palette", "Create"]);
  const get = withMethod("control-value.get");
  assert.ok(labels(rowsOf(menuOn(get, invokeOf(get).id, "method"), CTX)).includes("Variant Palette"));
  assert.ok(labels(rowsOf(menuOn(get, invokeOf(get).id, "control-name"), CTX)).includes("String Palette"));
});

test("the menu of a linked node has Find and Disconnect From Control", () => {
  const d = linked();
  const rows = labels(rowsOf(menuOn(d, invokeOf(d).id), CTX));
  assert.deepEqual(rows, ["Find", "Visible Items", "Help For Invoke Node", "Help For Reinitialize To Default", "Examples", "Description and Tip...", "| Add Breakpoint", "| Select Method", "| Application Control Palette", "Create", "| Replace", "| Select Class", "Downcast to Class", "Name Format", "Disconnect From Control", "Link to", "| Use UTF-8 Overrides When Available", "| Remove and Rewire", "| Properties"]);
});

test("Create ▸ has Constant, Control and Indicator on a terminal, greyed on the rest of a parameter's row, and not on the header", () => {
  const d = withMethod("run-ovi");
  const variantsOn = (port) => ED.variantes(menuOn(d, invokeOf(d).id, port), CTX, INV);
  const row = `${MENU}.create.constant`;
  assert.ok(variantsOn(null).ocultos.has(row) && variantsOn("row-0").ocultos.has(row));
  assert.ok(!variantsOn("row-1").ocultos.has(row) && variantsOn("row-1").desactivados.has(row));
  assert.ok(!variantsOn("wait-until-done").ocultos.has(row) && !variantsOn("wait-until-done").desactivados.has(row));
});

test("Create on a parameter makes its constant and its control", () => {
  const run = withMethod("run-ovi");
  const withConstant = pick(menuOn(run, invokeOf(run).id, "wait-until-done"), `${MENU}.create.constant`);
  assert.ok(!only(withConstant.g, "bool-const").config?.value, "false, though the parameter is true when nothing is wired (measured)");
  const set = withMethod(SET);
  const withControl = pick(menuOn(set, invokeOf(set).id, "control-name"), `${MENU}.create.control`);
  assert.equal(only(withControl.g, "str-control").label.text, "Control Name");
  assert.ok(withControl.g.cables.some(({ a }) => a.puerto === "control-name"));
  assert.ok(only(pick(menuOn(set, invokeOf(set).id, "value"), `${MENU}.create.constant`).g, "variant-constant"));
});

test("a change of method keeps the middle of the node and the wire of a terminal of the same name, and leaves the others loose (ours)", () => {
  let d = withMethod(SET);
  for (const [port, kind] of [["control-name", "constant"], ["value", "constant"]]) d = pick(menuOn(d, invokeOf(d).id, port), `${MENU}.create.${kind}`);
  const middle = (state) => invokeOf(state).x + boxOf(state)[0] / 2;
  const after = withMethod("control-value.get", d);
  const wider = withMethod("default-values.reinitialize-all-to-default", d);
  assert.ok(boxOf(wider)[0] > boxOf(d)[0] + 10 && Math.abs(middle(wider) - middle(d)) <= 1);
  const ends = after.g.cables.map(({ a }) => a.puerto ?? "loose");
  assert.deepEqual(ends.sort(), ["control-name", "loose", "reference"]);
  const same = withMethod(SET, withMethod(SET));
  assert.equal(same.g.cables.length, 1);
});

test("Create ▸ Invoke Node ▸ makes a node linked to the object, from its terminal and from the panel", () => {
  const ids = INV.entradas.filter(({ id, estado }) => id.endsWith(".create.invoke-node") && estado === "built").map(({ id }) => id.replace(".create.invoke-node", ""));
  assert.equal(ids.length, 31);
  const { d, id } = withPanelObject("control");
  for (const root of ids) {
    const command = `${root}.create.invoke-node.reinitialize-to-default`;
    const menu = ED.abrirMenu(d, root, id, 0, 0);
    let made = ED.orden(menu, command, CTX);
    if (made.accion) made = dropAt(made, { x: 300, y: 100 });
    assert.deepEqual(configOf(made), { class: "Control", method: "Reinitialize To Default", link: d.g.nodos.find((node) => node.id === id).name }, root);
  }
});

test("a node linked to an object of each kind compiles, but a chart's", () => {
  const kinds = { control: 0, indicator: 0, "bool-control": 0, "str-control": 0, "path-control": 0, "variant-control": 0, "time-stamp-control": 0, "waveform-graph": 0, "listbox-control": 0, "table-control": 0 };
  for (const block of Object.keys(kinds)) {
    const { d, id } = withPanelObject(block);
    const { name } = d.g.nodos.find((node) => node.id === id);
    const g = dropAt(ED.coger(d, "invoke-node", { class: "Control", method: "Reinitialize To Default", link: name }), { x: 300, y: 100 }).g;
    assert.doesNotThrow(() => compilar(g, CAT), block);
  }
  const chart = withPanelObject("waveform-chart");
  const { name } = chart.d.g.nodos.find((node) => node.id === chart.id);
  const g = dropAt(ED.coger(chart.d, "invoke-node", { class: "Control", method: "Reinitialize To Default", link: name }), { x: 300, y: 100 }).g;
  assert.equal(runs(g), false);
});

test("a linked node shows the label of its object, a bar of its colour and no reference", () => {
  const d = linked();
  assert.match(drawn(d), /Reinit To Default<[\s\S]*etiqueta-enlace">num</);
  assert.deepEqual(D.terminales(invokeOf(d), CTX, undefined, d.g).map(({ puerto }) => puerto), ["error-in", "error-out"]);
});

test("Create ▸ Method for OVI Class ▸ of a reference makes a node of its class", () => {
  for (const [block, root] of [["static-ovi-reference", "context.static-ovi-reference"], ["vi-server-reference", "context.vi-server-reference"]]) {
    const d = placedOn(ED.inicial(), CTX, block, { x: 60, y: 100 });
    const made = dropAt(ED.orden(menuOn(d, d.g.nodos[0].id), `${root}.create.method-for-class.run-ovi`, CTX), { x: 300, y: 100 });
    assert.deepEqual(configOf(made), { class: "OVI", method: "Run OVI", link: null });
    assert.equal(made.g.cables.length, 0, "unwired, as the Property Node");
  }
  const d = withMethod("run-ovi");
  const more = dropAt(ED.orden(menuOn(d, invokeOf(d).id), `${MENU}.create.method-for-class.control-value.get`, CTX), { x: 400, y: 200 });
  assert.equal(more.g.nodos.filter(({ tipo }) => tipo === "invoke-node").length, 2);
});

test("the methods of a control by its reference are greyed and say why", () => {
  const { d, id } = withPanelObject("control");
  const { name } = d.g.nodos.find((node) => node.id === id);
  const c = dropAt(ED.coger(d, "control-reference", { type: { refnum: "Numeric" }, link: name }), { x: 100, y: 200 });
  const variants = ED.variantes(menuOn(c, only(c.g, "control-reference").id), CTX, INV);
  const parent = "context.control-reference.create.method-for-class";
  assert.ok(variants.submenus.get(parent).every((row) => variants.redirigidos.has(row.id) || variants.submenus.has(row.id)));
  assert.match(whyNot(variants.redirigidos.get(`${parent}.reinitialize-to-default`)), /by a reference/);
});

test("Select Class ▸ and Link to ▸ change what the node is of", () => {
  const { d: panel } = withPanelObject("control");
  const d = placedOn(panel, CTX, "invoke-node", { x: 260, y: 100 });
  const open = menuOn(d, invokeOf(d).id);
  assert.ok(ED.marcados(open, CTX).has(`${MENU}.select-class.vi-server.application`));
  const ovi = pick(open, `${MENU}.select-class.vi-server.ovi`);
  assert.equal(configOf(ovi).class, "OVI");
  const { name } = panel.g.nodos[0];
  assert.deepEqual(ED.variantes(open, CTX, INV).submenus.get(`${MENU}.link-to.pane`).map(({ etiqueta }) => etiqueta), ["Pane", "num"]);
  const link = pick(menuOn(ovi, invokeOf(ovi).id), `${MENU}.link-to.pane.${name}`);
  assert.deepEqual(configOf(link), { class: "Control", method: "Reinitialize To Default", link: name });
  assert.equal(runs(link.g), true);
});

test("a copy follows the copy of its control, and alone stays linked to the original", () => {
  const d = linked();
  const [control, node] = [only(d.g, "control"), invokeOf(d)];
  const pasted = (ids) => {
    const { g, ids: made } = pasteFragment(d.g, copyFragment(d.g, ids), { dx: 20, dy: 20 });
    return g.nodos.filter(({ id }) => made.includes(id)).find(({ tipo }) => tipo === "invoke-node").config.link;
  };
  assert.equal(pasted([node.id]), control.name);
  assert.notEqual(pasted([control.id, node.id]), control.name);
});

test("what is drawn with it is saved, read, compiled and run", async () => {
  let d = linked();
  const { id } = only(d.g, "control");
  d = { ...d, g: Gr.fijarConfig(d.g, id, { value: 5 }) };
  const read = Q.leer(Q.aTexto(d.g, CAT), CAT);
  assert.deepEqual(only(read, "invoke-node").config, configOf(d));
  assert.equal(runs(read), true);
  await assert.doesNotReject(ejecutar(compilar(read, CAT)));
});
