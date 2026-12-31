// Listbox, Multicolumn Listbox and Table on the Front Panel (DT-186): the palette, their look, typing in their cells, their bars and columns,
// their menus and what a Property Node writes. Every measure comes from labview-captures/reports/2026-12-31-panel-lists.md and its captures
// (local evidence, never committed).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as CV from "../../core/model/control-values.ts";
import * as Gr from "../../core/model/graph.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import * as PO from "../../editor/src/front-panel/panel-operation.mjs";
import * as PP from "../../editor/src/front-panel/panel-properties.mjs";
import * as RV from "../../editor/src/window/run-values.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ".");
const FOLDER = "palette.controls.modern.list-table-and-tree";
const MENUS = { "listbox-control": "context.listbox", "multicolumn-listbox-control": "context.multicolumn-listbox", "table-control": "context.table" };
const CORNER = { x: 100, y: 100 };
const FAR = { x: 900, y: 900 };
const GREEK = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta", "Iota", "Kappa", "Lambda", "Mu"];

/** The panel with only an object `block`, its corner at (100, 100), holding `value` now. */
function panelWith(block, config, value) {
  const { g } = Gr.crearEnPanel(Gr.nuevo(), CAT, block, CORNER.x, CORNER.y, "It", config);
  return P.inicial(value === undefined ? g : CV.setCurrentValue(g, g.nodos[0].id, value));
}
const listbox = (items, list = {}, value, type = "i32") => panelWith("listbox-control", { type, value: type === "i32" ? 0 : [], list: { items, ...list } }, value);
const table = (value, list) => panelWith("table-control", list && { list }, value);
const only = (p) => p.g.nodos[0];
const listOf = (p) => only(p).config.list ?? {};
const valueOf = (p) => CV.currentValue(only(p));
const html = (p) => P.objectHtml(p, CTX, only(p).id);
const sizeOf = (p) => { const { ancho, alto } = P.caja(only(p)); return [ancho, alto]; };
/** The cells drawn, `{ at: "row,column", classes, text }`. */
const cells = (p) => [...html(p).matchAll(/<span class="sd-cell([^"]*)" data-list-cell="([^"]*)"[^>]*><span class="sd-value">([^<]*)</g)].map(([, classes, at, text]) => ({ at, classes: classes.trim(), text }));
const textAt = (p, at) => cells(p).find((cell) => cell.at === at)?.text;
const chosen = (p) => cells(p).filter(({ classes }) => classes.includes("sd-chosen")).map(({ at }) => at);
const target = (p, part) => ({ id: only(p).id, ...part });
const cellAt = (row, column = 0) => ({ tipo: "celda-lista", cell: { row, column } });
const press = (p, part, at = CORNER) => P.pulsar(p, CTX, target(p, part), at);
const typed = (p, text) => [...text].reduce((panel, key) => PO.typeInPanel(panel, { key }), p);
const key = (p, name, more = {}) => PO.typeInPanel(p, { key: name, ...more });
const menuOf = (p, place) => ED.abrirMenuDelPanel(p, P.menuDe(only(p)), only(p).id, 0, 0, place);
const pick = (p, row, place) => { const menu = menuOf(p, place); return ED.orden(menu, `${menu.menu.raiz}.${row}`, CTX); };

test("List, Table & Tree has the three, with LabVIEW's names, sizes and terminals", () => {
  const looks = { listbox: ["Listbox", [175, 151], "I32"], "multicolumn-listbox": ["Multicolumn Listbox", [250, 150], "I32"], table: ["Table Control", [250, 150], "abc"] };
  for (const [name, [label, size, tag]] of Object.entries(looks)) {
    const entry = INV.entrada(`${FOLDER}.${name}`);
    assert.ok(!esHueco(entry));
    const p = P.confirmar(P.pulsar(P.moverA(P.coger(P.inicial(), entry.bloque, entry.config), CTX, FAR), CTX, { tipo: "fondo" }, FAR));
    assert.deepEqual([only(p).tipo, only(p).label.text, sizeOf(p)], [`${name}-control`, label, size]);
    assert.match(D.contenido(ED.recibir(ED.inicial(), p.g), CTX, Gr.tipos(p.g, CAT)), new RegExp(`>${tag}<`), `the terminal of ${name}`);
  }
  for (const name of ["tree", "ex-table"]) assert.ok(esHueco(INV.entrada(`${FOLDER}.${name}`)), name);
});

test("a list shows as many rows as fit, the last one cut, and its selection in the first column", () => {
  const p = listbox(GREEK, {}, 2);
  assert.deepEqual(cells(p).map(({ text }) => text), GREEK.slice(0, 9));
  assert.deepEqual(chosen(p), ["2,0"]);
  const grid = panelWith("multicolumn-listbox-control", { type: "i32", value: 1, list: { items: [["a", "b"], ["c", "d"]], "column-headers": ["X"] } });
  assert.deepEqual([textAt(grid, "-1,0"), textAt(grid, "-1,1"), textAt(grid, "1,1")], ["X", "", "d"]);
  assert.deepEqual(chosen(grid), ["1,0"]);
  assert.deepEqual(chosen(pick(grid, "selection-mode.highlight-entire-row")), ["1,0", "1,1", "1,2", "1,3", "1,4"]);
  assert.equal(cells(grid).some(({ classes }) => classes.includes("sd-row-header")), false);
});

test("a click on an item types in it, Return goes on to the next one and what is typed past the last makes it", () => {
  let p = typed(press(listbox(["a", "b"]), cellAt(0)), "1");
  p = key(p, "Enter");
  assert.deepEqual([listOf(p).items, p.edicion.listCell, p.edicion.todo], [["a1", "b"], { row: 1, column: 0 }, true]);
  p = key(typed(p, "z"), "Escape");
  assert.deepEqual([listOf(p).items, p.edicion], [["a1", "b"], null]);
  p = key(typed(press(p, cellAt(4)), "far"), "Enter", { code: "NumpadEnter" });
  assert.deepEqual([listOf(p).items, p.edicion, p.seleccion], [["a1", "b", "", "", "far"], null, [only(p).id]]);
  assert.equal(valueOf(p), 0, "typing in the items does not select");
  assert.equal(press(p, cellAt(0)).accion.tipo, "mover", "a list already selected is moved");
});

test("Shift+Return puts a new item after the one typed, and in a table goes on as Return does", () => {
  const p = key(typed(press(listbox(["a", "b"]), cellAt(0)), "1"), "Enter", { shiftKey: true });
  assert.deepEqual([listOf(p).items, p.edicion.listCell.row], [["a1", "", "b"], 1]);
  const grid = key(typed(press(table([["a"], ["b"]]), cellAt(0)), "1"), "Enter", { shiftKey: true });
  assert.deepEqual([valueOf(grid), grid.edicion.listCell.row], [[["a1"], ["b"]], 1]);
});

test("a table's cells are its value and grow as they are typed, and its headers are its own", () => {
  let p = typed(press(table([["a", "b"], ["c", "d"]]), cellAt(3, 2)), "x");
  p = P.confirmar(p);
  assert.deepEqual(valueOf(p), [["a", "b", ""], ["c", "d", ""], ["", "", ""], ["", "", "x"]]);
  p = pick(pick(p, "visible-items.column-headers"), "visible-items.row-headers");
  p = key(typed(press(p, cellAt(-1, 1)), "H"), "Enter");
  assert.deepEqual([listOf(p)["column-headers"], p.edicion.listCell], [["", "H"], { row: -1, column: 2 }]);
  p = P.confirmar(typed(press(P.confirmar(p), cellAt(1, -1)), "R"));
  assert.deepEqual([listOf(p)["row-headers"], textAt(p, "1,-1")], [["", "R"], "R"]);
  const shown = panelWith("table-indicator", undefined, [["a"]]);
  assert.equal(press(shown, cellAt(0)).edicion, null, "an indicator's value is the diagram's");
});

test("the bars go through the rows and the columns, and nothing moves when all fits", () => {
  const step = (p, eje, by) => press(p, { tipo: "paso", eje, paso: by });
  let p = step(step(listbox(GREEK), "fila", 1), "fila", 1);
  assert.deepEqual([listOf(p)["top-row"], textAt(p, "2,0"), textAt(p, "1,0")], [2, "Gamma", undefined]);
  p = step(step(p, "fila", -1), "fila", -1);
  assert.equal(listOf(p)["top-row"], undefined);
  assert.equal(html(listbox(["a"])).includes("data-paso"), false);
  const wide = panelWith("multicolumn-listbox-control", { type: "i32", list: { items: [["a", "b", "c", "d", "e", "f", "g"]] } });
  assert.deepEqual(listOf(step(wide, "columna", 1))["top-left"], [0, 1]);
});

test("dragging the divider of a column widens it alone, to the pixel", () => {
  const p = panelWith("multicolumn-listbox-control", { type: "i32", list: { items: [["a", "b"]] } });
  const dragged = P.soltar(P.moverA(press(p, { tipo: "divisor-lista", column: 0 }, { x: 155, y: 110 }), CTX, { x: 172, y: 110 }), CTX, null, { x: 172, y: 110 });
  assert.deepEqual(listOf(dragged)["column-widths"], [null, 67]);
  const leftOf = (panel, at) => Number(html(panel).match(new RegExp(`data-list-cell="${at}"[^>]*style="left:(\\d+)px`))[1]);
  assert.deepEqual([leftOf(p, "0,1"), leftOf(dragged, "0,1"), leftOf(dragged, "0,2")], [51, 68, 119]);
});

test("the menus have LabVIEW's rows, each list its own", () => {
  const rowsOf = (block) => INV.hijos(MENUS[block]).map(({ etiqueta }) => etiqueta);
  assert.deepEqual(rowsOf("listbox-control"), ["Visible Items", "Find Terminal", "Change to Indicator", "Change to Array", "Make Type Def.", "Description and Tip...", "Create", "Replace", "Data Operations", "Advanced", "Fit Control to Pane", "Scale Object with Pane", "Row Options", "Editable Cells", "Selection Mode", "Drag and Drop", "Keyboard Mode", "Disable Item", "Item Symbol", "Insert Row Before", "Delete Row", "Delete All Rows", "Properties"]);
  for (const [block, root] of Object.entries(MENUS)) {
    assert.equal(P.menuDe(only(panelWith(block))), root);
    assert.equal(D.menuDe(only(panelWith(block)), undefined, panelWith(block).g), "context.list-terminal");
  }
  const variants = ED.variantes(menuOf(listbox(["a"]), { row: 3, column: 0 }), CTX, INV);
  for (const row of ["disable-item", "insert-row-before", "delete-row"]) assert.ok(variants.desactivados.has(`context.listbox.${row}`), row);
});

test("Visible Items shows and hides the parts of a list", () => {
  let p = panelWith("multicolumn-listbox-control", { type: "i32", list: { items: [["a"]] } });
  for (const [row, key, isShown] of [["column-headers", "column-headers-visible", false], ["row-headers", "row-headers-visible", true], ["vertical-scrollbar", "vertical-scrollbar-visible", false], ["horizontal-scrollbar", "horizontal-scrollbar-visible", false], ["vertical-lines", "vertical-lines-visible", false], ["horizontal-lines", "horizontal-lines-visible", false]]) {
    p = pick(p, `visible-items.${row}`);
    assert.equal(listOf(p)[key], isShown, row);
    assert.equal(ED.marcados(menuOf(p)).has(`context.multicolumn-listbox.visible-items.${row}`), isShown, `the tick of ${row}`);
  }
  assert.equal(html(p).includes("data-barra"), false);
  assert.equal(textAt(p, "-1,0"), undefined);
});

test("Selection Mode and Data Type change how many rows are selected and the type of the value", () => {
  const several = pick(listbox(GREEK, {}, 2), "selection-mode.0-or-more-items");
  assert.deepEqual([listOf(several)["selection-mode"], only(several).config.type, valueOf(several)], [2, { array: "i32" }, [2]]);
  assert.ok(ED.marcados(menuOf(several)).has("context.listbox.selection-mode.0-or-more-items"));
  const scalar = pick(pick(several, "selection-mode.1-item"), "selection-mode.data-type.scalar");
  assert.deepEqual([only(scalar).config.type, valueOf(scalar)], ["i32", 2]);
});

test("rows and columns are put in and taken away from the menu", () => {
  const at = (row, column = 0) => ({ row, column });
  assert.deepEqual(listOf(pick(listbox(["a", "b"]), "insert-row-before", at(1))).items, ["a", "", "b"]);
  assert.deepEqual(listOf(pick(listbox(["a", "b"]), "delete-row", at(0))).items, ["b"]);
  assert.equal(only(pick(listbox(["a", "b"]), "delete-all-rows", at(0))).config.list, undefined);
  const disabled = pick(listbox(["a", "b"]), "disable-item", at(1));
  assert.deepEqual([listOf(disabled)["disabled-items"], cells(disabled)[1].classes], [[1], "sd-off"]);
  assert.equal(listOf(pick(disabled, "disable-item", at(1)))["disabled-items"], undefined);
  const cellsOf = (row, place) => valueOf(pick(table([["a", "b"], ["c", "d"]]), `data-operations.${row}`, place));
  assert.deepEqual(cellsOf("insert-column-before", at(0, 1)), [["a", "", "b"], ["c", "", "d"]]);
  assert.deepEqual(cellsOf("delete-column", at(0, 0)), [["b"], ["d"]]);
  assert.deepEqual(cellsOf("delete-row", at(0)), [["c", "d"]]);
});

test("Data Operations keeps the cells of a table as the default, goes back to them and empties it", () => {
  const kept = pick(table([["a"]]), "data-operations.make-current-value-default");
  assert.deepEqual(only(kept).config.value, [["a"]]);
  const empty = pick(kept, "data-operations.empty-table");
  assert.deepEqual(valueOf(empty), []);
  assert.deepEqual(valueOf(pick(empty, "data-operations.reinitialize-to-default-value")), [["a"]]);
});

test("Change to Control turns an indicator into a control and back", () => {
  for (const kind of ["listbox", "multicolumn-listbox", "table"]) {
    const flipped = pick(panelWith(`${kind}-control`), "change-to-indicator");
    assert.equal(only(flipped).tipo, `${kind}-indicator`);
    assert.equal(only(pick(flipped, "change-to-indicator")).tipo, `${kind}-control`);
  }
});

test("Create ▸ Property Node lists the properties of each class and makes the node", () => {
  const menu = menuOf(listbox(["a"]));
  const rows = ED.variantes(menu, CTX, INV).submenus.get("context.listbox.create.property-node").map(({ etiqueta }) => etiqueta);
  assert.ok(rows.includes("Item Names") && rows.includes("Disabled") && !rows.includes("Column Header Strings[]"));
  const made = ED.orden(menu, "context.listbox.create.property-node.item-names", CTX);
  const node = made.g.nodos.find(({ tipo }) => tipo === "property-node");
  assert.deepEqual([node.config.class, node.config.rows], ["ListBox", [{ property: "Item Names", write: false }]]);
  const referenced = ED.orden(menuOf(table([])), "context.table.create.reference", CTX);
  assert.ok(referenced, "Create ▸ Reference");
});

test("what a Property Node writes to a list stays in it, and the next Run starts from what shows", () => {
  const p = listbox(["a"]);
  const id = only(p).id;
  const write = (g, property, value) => PP.writeProperty(g, PP.emptyRunState(), id, property, value).graph;
  let g = write(p.g, "Item Names", ["x", "y"]);
  g = write(g, "Number of Rows", 3);
  assert.deepEqual([g.nodos[0].config.list.items, P.caja(g.nodos[0]).alto], [["x", "y"], 61]);
  const { list } = PP.runStartState(g, PP.emptyRunState(), [id]).objects[id];
  assert.deepEqual([list["Item Names"], list["Number of Rows"], list["Top Row"]], [["x", "y"], 3, 0]);
  const wide = write(panelWith("table-control").g, "Number of Columns", 3);
  assert.equal(P.caja(wide.nodos[0]).ancho, 179);
});

test("the list's own state is saved in the file and read back", () => {
  const list = { items: [["a", "b"]], "column-headers": ["X"], "selection-mode": 2, "column-widths": [null, 67], "top-left": [1, 0], "entire-rows": true };
  const { g } = panelWith("multicolumn-listbox-control", { type: { array: "i32" }, value: [0], list });
  const read = leer(aTexto(g, CAT), CAT);
  const node = (read.g ?? read).nodos[0];
  assert.deepEqual([node.config.list, node.config.type, node.config.value], [list, { array: "i32" }, [0]]);
});
