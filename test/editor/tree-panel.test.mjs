// The Tree on the Front Panel (DT-187): what it draws, the symbols that open and close, typing, its menu and its operation while its
// OVI runs. Measured in LabVIEW 2026 Q3: labview-captures/reports/2026-12-31-tree-look.md, -tree-operation.md and -tree-methods.md.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import * as CV from "../../core/model/control-values.ts";
import * as Gr from "../../core/model/graph.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import { storedTreeItems, treeItemsFrom } from "../../core/model/tree-items.ts";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import { listOperations } from "../../editor/src/front-panel/list-reports.ts";
import * as LP from "../../editor/src/front-panel/list-panel.ts";
import * as PO from "../../editor/src/front-panel/panel-operation.mjs";
import * as PP from "../../editor/src/front-panel/panel-properties.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ".");
const MENU = "context.tree";
const CORNER = { x: 100, y: 100 };
const item = (text, indent = 0, more = {}) => ({ text, cells: [], tag: text.toLowerCase(), indent, childOnly: false, isDisabled: false, symbol: 0, ...more });
/** Alpha > (Beta, Gamma > Gold), Delta (disabled), Epsilon. */
const ITEMS = [item("Alpha", 0, { cells: ["1"] }), item("Beta", 1), item("Gamma", 1), item("Gold", 2), item("Delta", 0, { isDisabled: true }), item("Epsilon")];

function tree(list = {}, { type = "string", value = type === "string" ? "" : [], items = ITEMS, block = "tree-control" } = {}) {
  const { g } = Gr.crearEnPanel(Gr.nuevo(), CAT, block, CORNER.x, CORNER.y, "It", { type, value, list: { items: storedTreeItems(items), ...list } });
  return P.inicial(g);
}
const only = (p) => p.g.nodos[0];
const valueOf = (p) => CV.currentValue(only(p));
const itemsOf = (p) => treeItemsFrom(only(p).config.list?.items);
const outline = (p) => itemsOf(p).map(({ tag, indent }) => ".".repeat(indent) + tag).join(" ");
const html = (p) => P.objectHtml(p, CTX, only(p).id);
const texts = (p) => [...html(p).matchAll(/data-list-cell="\d+,0"[^>]*>.*?<span class="sd-value">([^<]+)</g)].map(([, text]) => text);
const symbols = (p) => [...html(p).matchAll(/sd-tree-(open|closed)"/g)].map(([, state]) => state);
const margins = (p) => [...html(p).matchAll(/data-tree-margin style="width:(\d+)px">(?:<svg[^>]*><path d="([^"]*)")?/g)].map(([, width, lines]) => ({ width: Number(width), lines }));
const menuOf = (p, row) => ED.abrirMenuDelPanel(p, MENU, only(p).id, 0, 0, row === undefined ? undefined : { row, column: 0 });
const pick = (p, name, row) => ED.orden(menuOf(p, row), `${MENU}.${name}`, CTX);
const ticks = (p, row) => [...ED.marcados(menuOf(p, row))].map((id) => id.slice(MENU.length + 1));
const greyed = (p, row) => [...ED.variantes(menuOf(p, row), CTX, INV).desactivados].map((id) => id.slice(MENU.length + 1)).filter((name) => !name.includes(".")).sort();
const cell = (row, column = 0, more = {}) => ({ tipo: "celda-lista", cell: { row, column }, ...more });
const press = (p, part, point = CORNER) => P.pulsar(p, CTX, { id: only(p).id, ...part }, point);
const click = (p, part, modifiers) => PO.pressWhileRunning(p, CTX, { id: only(p).id, ...part }, CORNER, modifiers).panel;
const key = (p, pressed, more) => PO.typeInPanel(p, { key: pressed, ...more }, { isRunning: true });
const typed = (p, text) => [...text].reduce((panel, letter) => PO.typeInPanel(panel, { key: letter }), p);

test("it draws the items that no closed one hides, each as far in as it is, with a symbol beside the ones with children", () => {
  assert.deepEqual([texts(tree()).slice(0, 6), symbols(tree())], [["Alpha", "Beta", "Gamma", "Gold", "Delta", "Epsilon"], ["open", "open"]]);
  assert.deepEqual([texts(tree({ closed: ["alpha"] })), symbols(tree({ closed: ["alpha"] }))], [["Alpha", "Delta", "Epsilon"], ["closed"]]);
  assert.deepEqual(margins(tree()).map(({ width }) => (width - 34) / 16), [0, 1, 1, 2, 0, 0], "16 pixels a level");
  assert.deepEqual(symbols(tree({ "symbol-at-root": false })), ["open"]);
  assert.deepEqual(symbols(tree({ "symbol-type": 0 })), []);
  assert.match(html(tree()), /data-list-cell="4,0"/);
});

test("the item of its value is selected, and a tag that is not there selects none", () => {
  const chosen = (p) => [...html(p).matchAll(/sd-chosen[^"]*" data-list-cell="([^"]*)"/g)].map(([, at]) => at);
  assert.deepEqual(chosen(tree({}, { value: "gamma" })), ["2,0"]);
  assert.deepEqual(chosen(tree({}, { value: "nowhere" })), []);
  assert.deepEqual(chosen(tree({ closed: ["alpha"] }, { type: { array: "string" }, value: ["epsilon", "beta"] })), ["2,0"]);
});

test("a press on a symbol opens or closes its item, while editing and while running, and the Run is told", () => {
  const symbol = cell(0, 0, { symbol: true });
  const closed = press(tree(), symbol);
  assert.deepEqual(only(closed).config.list.closed, ["alpha"]);
  assert.equal(only(press(closed, symbol)).config.list.closed, undefined);
  const operated = click(tree(), symbol);
  assert.deepEqual([texts(operated), valueOf(operated)], [["Alpha", "Delta", "Epsilon"], ""]);
  assert.deepEqual(listOperations(tree().g.nodos, operated.g.nodos).map(({ nodo, value }) => [nodo.split("/").slice(1).join("/"), value]), [["Closed Items", ["alpha"]]]);
});

test("the lines go down at the levels with an item after, and across to each text, where LabVIEW has them", () => {
  const lines = margins(tree()).map(({ lines: path }) => path);
  // Alpha: down to Delta at the root, down to its children, and across from its box. Beta: down past it, and across.
  assert.deepEqual(lines.slice(0, 2), ["M10 13V17M26 9V17M16 8h14", "M10 0V17M26 0V8M26 8V17M27 8h14"]);
  assert.equal(lines[2], "M10 0V17M26 0V3M42 9V17M32 8h14", "Gamma is the last under Alpha");
  assert.equal(lines[5], "M10 0V8M11 8h14", "Epsilon is the last");
  assert.deepEqual(margins(pick(tree(), "visible-items.hierarchy-line-visibility.invisible")).map(({ lines: path }) => path), Array(6).fill(undefined));
});

test("the rows and the columns have LabVIEW's sizes", () => {
  const g = LP.geometryOf(only(tree()), { x: 0, y: 0, ancho: 250, alto: 150 });
  assert.deepEqual([g.rowHeight, g.headerHeight, g.rows, g.columns, LP.columnWidth(only(tree()), 0), LP.columnWidth(only(tree()), 1)], [17, 17, 7, 6, 69, 34]);
  assert.equal(LP.geometryOf(only(pick(tree(), "visible-items.horizontal-lines")), { x: 0, y: 0, ancho: 250, alto: 150 }).rowHeight, 19);
  const sized = (name, count) => LP.withListProperty({ ...only(tree()), panel: { x: 0, y: 0 } }, name, count, { x: 0, y: 0, ancho: 250, alto: 150 }).panel;
  assert.deepEqual([sized("Number of Rows", 4).h, sized("Number of Columns", 3).w], [109, 164]);
});

test("typing in an item changes its text and its tag, and past the last one makes a new item at the root", () => {
  const changed = P.confirmar(typed(press(tree(), cell(1)), "!"));
  assert.deepEqual([itemsOf(changed)[1].text, itemsOf(changed)[1].tag], ["Beta!", "Beta!"]);
  const closed = P.confirmar(typed(press(tree({ closed: ["gamma"] }), cell(2)), "!"));
  assert.deepEqual(only(closed).config.list.closed, ["Gamma!"], "a closed one stays closed");
  assert.equal(outline(P.confirmar(typed(press(tree(), cell(6)), "New"))), "alpha .beta .gamma ..gold delta epsilon New");
  assert.equal(outline(P.confirmar(typed(press(tree(), cell(8)), "New"))), "alpha .beta .gamma ..gold delta epsilon _1 _2 New");
  assert.deepEqual(itemsOf(P.confirmar(typed(press(tree(), cell(1, 2)), "x")))[1].cells, ["", "x"]);
  assert.deepEqual(itemsOf(P.confirmar(typed(press(tree(), cell(6)), "Beta")))[6].tag, "Beta");
});

test("Shift+Return puts a new item at the root after the one being typed, and the deeper ones that follow are its children", () => {
  assert.equal(outline(P.confirmar(PO.typeInPanel(press(tree(), cell(0)), { key: "Enter", shiftKey: true }))), "alpha _1 .beta .gamma ..gold delta epsilon");
  assert.equal(outline(P.confirmar(PO.typeInPanel(press(tree({ closed: ["alpha"] }), cell(0)), { key: "Enter", shiftKey: true }))), "alpha .beta .gamma ..gold _1 delta epsilon");
});

test("while editing, a press left of the text makes the item the value", () => {
  const p = press(tree(), cell(1, 0, { margin: true }));
  assert.deepEqual([valueOf(p), p.edicion], ["beta", null]);
});

test("its menu has LabVIEW's rows, ticks and greyed ones", () => {
  assert.deepEqual(INV.hijos(MENU).map(({ etiqueta }) => etiqueta), ["Visible Items", "Find Terminal", "Change to Indicator", "Change to Array", "Make Type Def.", "Description and Tip...", "Create", "Replace", "Data Operations", "Advanced", "Fit Control to Pane", "Scale Object with Pane", "Representation", "Moveable Column Separators", "Row Options", "Editable Cells", "Selection Mode", "Drag and Drop", "Keyboard Mode", "Item Symbol", "Expand/Contract Symbol Type", "Edit Items...", "Indent Item", "Outdent Item", "Delete Item", "Delete All Items", "Open All Items", "Close All Items", "Insert Item Before", "Disable Item", "Child-Only Item", "Properties"]);
  assert.equal(P.menuDe(only(tree())), MENU);
  const ticked = ticks(tree(), 1);
  for (const row of ["visible-items.column-headers", "visible-items.vertical-lines", "visible-items.hierarchy-line-visibility.visible", "visible-items.symbols", "selection-mode.0-or-1-item", "selection-mode.data-type.scalar", "selection-mode.allow-selection-of-parent-items", "expand-contract-symbol-type.default", "expand-contract-symbol-type.show-at-indent-level-0"]) assert.ok(ticked.includes(row), row);
  assert.equal(ticked.includes("visible-items.horizontal-lines"), false);
  // By what is clicked, as the table of the report (§3).
  assert.deepEqual(greyed(tree(), 1), ["indent-item"]);
  assert.deepEqual(greyed(tree(), 0), ["child-only-item", "indent-item", "outdent-item"]);
  assert.deepEqual(greyed(tree(), 4), ["outdent-item"]);
  assert.deepEqual(greyed(pick(tree(), "child-only-item", 1), 1), ["indent-item", "outdent-item"]);
  assert.ok(ticks(pick(tree(), "child-only-item", 1), 1).includes("child-only-item"));
  const blank = ["child-only-item", "delete-item", "disable-item", "indent-item", "insert-item-before", "item-symbol", "outdent-item"];
  assert.deepEqual(greyed(tree(), 6), blank);
  assert.deepEqual(greyed(tree({}, { items: [] }), 0), [...blank, "delete-all-items", "edit-items", "open-all-items", "close-all-items"].sort());
  const labelOf = (row) => ED.variantes(menuOf(tree(), row), CTX, INV).rotulos.get(`${MENU}.disable-item`);
  assert.deepEqual([labelOf(1), labelOf(4), labelOf(6)], [undefined, "Enable Item", "Enable Item"]);
});

test("the menu changes the items as LabVIEW's", () => {
  assert.equal(outline(pick(tree(), "indent-item", 5)), "alpha .beta .gamma ..gold delta .epsilon");
  assert.equal(outline(pick(tree(), "outdent-item", 2)), "alpha .beta gamma .gold delta epsilon");
  assert.equal(outline(pick(tree(), "outdent-item", 1)), "alpha beta .gamma ..gold delta epsilon", "the ones after it become its children");
  assert.equal(outline(pick(tree(), "delete-item", 2)), "alpha .beta delta epsilon");
  assert.equal(valueOf(pick(tree({}, { value: "gamma" }), "delete-item", 2)), "gamma", "the value stays");
  assert.equal(outline(pick(tree(), "insert-item-before", 1)), "alpha ._1 .beta .gamma ..gold delta epsilon");
  assert.equal(outline(pick(tree(), "delete-all-items", 1)), "");
  assert.equal(itemsOf(pick(tree(), "disable-item", 4))[4].isDisabled, false);
  assert.deepEqual(texts(pick(tree(), "close-all-items", 0)), ["Alpha", "Delta", "Epsilon"]);
  assert.equal(only(pick(pick(tree(), "close-all-items", 0), "open-all-items", 0)).config.list.closed, undefined);
});

test("the menu shows and hides the lines and the symbols, and says which items can be selected", () => {
  assert.deepEqual(symbols(pick(tree(), "expand-contract-symbol-type.none")), []);
  assert.deepEqual(symbols(pick(tree(), "expand-contract-symbol-type.show-at-indent-level-0")), ["open"]);
  assert.equal(only(pick(tree(), "selection-mode.allow-selection-of-parent-items")).config.list["selects-parents"], false);
  assert.ok(ticks(pick(tree(), "visible-items.hierarchy-line-visibility.default")).includes("visible-items.hierarchy-line-visibility.default"));
});

test("what the menu changes is saved and read again", () => {
  const rows = ["visible-items.hierarchy-line-visibility.invisible", "visible-items.row-headers", "visible-items.horizontal-lines", "expand-contract-symbol-type.none", "expand-contract-symbol-type.show-at-indent-level-0", "selection-mode.0-or-more-items", "selection-mode.highlight-entire-row", "selection-mode.allow-selection-of-parent-items", "selection-mode.limit-multiselect-to-siblings", "close-all-items", "child-only-item"];
  const { g } = rows.reduce((p, row) => pick(p, row, 1), tree());
  assert.equal(Object.keys(g.nodos[0].config.list).length, rows.length);
  assert.deepEqual(leer(aTexto(g, CAT), CAT).nodos[0].config, g.nodos[0].config);
});

test("Selection Mode and Data Type make the value a tag or an array of them", () => {
  const several = pick(tree({}, { value: "beta" }), "selection-mode.0-or-more-items");
  assert.deepEqual([only(several).config.type, valueOf(several)], [{ array: "string" }, []]);
  const one = pick(several, "selection-mode.data-type.scalar");
  assert.deepEqual([only(one).config.type, valueOf(one), only(one).config.list["selection-mode"]], ["string", "", undefined]);
});

test("Data Operations goes back to the default tag and keeps the one selected as the default", () => {
  const kept = pick(tree({}, { value: "beta" }), "data-operations.make-current-value-default");
  const chosen = click(kept, cell(5));
  assert.equal(valueOf(chosen), "epsilon");
  assert.equal(valueOf(pick(chosen, "data-operations.reinitialize-to-default-value")), "beta");
});

test("Create ▸ Property Node and Invoke Node list the Tree's", () => {
  const menu = menuOf(tree());
  const { submenus, redirigidos } = ED.variantes(menu, CTX, INV);
  const names = (row) => submenus.get(`${MENU}.create.${row}`).map(({ etiqueta }) => etiqueta);
  assert.ok(names("property-node").includes("All Tags") && !names("property-node").includes("Item Names"));
  assert.deepEqual(names("invoke-node").slice(-6), ["Custom Item Symbols", "Double Click", "Edit Tree Items", "Navigate Tree", "Open/Close", "Point to Row Column"]);
  assert.deepEqual(names("invoke-node.edit-tree-items").filter((_, at) => !redirigidos.has(submenus.get(`${MENU}.create.invoke-node.edit-tree-items`)[at].id)), ["Add Item", "Add Item to End", "Add Multiple Items to End", "Delete Item", "Move Item", "Set Tag"]);
  const made = ED.orden(menu, `${MENU}.create.invoke-node.edit-tree-items.add-item`, CTX);
  const node = made.g.nodos.find(({ tipo }) => tipo === "invoke-node");
  assert.deepEqual(node.config, { class: "TreeControl", method: "Edit Tree Items:Add Item", link: only(tree()).name });
  assert.deepEqual(Object.keys(Object.fromEntries(CAT.puertos(node).in.map(({ name }) => [name, 1]))), ["error-in", "parent-tag", "child-position", "left-cell-string", "child-text", "child-tag", "child-only"]);
  assert.match(D.contenido(ED.recibir(ED.inicial(), made.g), CTX, Gr.tipos(made.g, CAT)), />Edit Tree Items.Add Item</);
});

test("a method is called by the reference that Create ▸ Reference makes", () => {
  let d = ED.orden(menuOf(tree()), `${MENU}.create.reference`, CTX);
  if (d.accion) d = ED.pulsar(ED.moverA(d, CTX, { x: 300, y: 300 }), CTX, { tipo: "fondo" }, { x: 300, y: 300 });
  const reference = d.g.nodos.find(({ tipo }) => tipo === "control-reference");
  const made = Gr.crearNodo(d.g, CAT, "invoke-node", 400, 300);
  const g = Gr.fijarConfig(made.g, made.id, { class: "TreeControl", method: "Open/Close:All", link: null });
  const wired = Gr.conectar(g, CAT, { nodo: reference.id, puerto: "reference", dir: "out" }, { nodo: made.id, puerto: "reference", dir: "in" });
  assert.equal([...Gr.tipos(wired.g, CAT).cables.values()].some(({ roto }) => roto), false);
  assert.ok(!compilar(wired.g, CAT).errores);
});

test("it is in the palette with LabVIEW's name, size and terminal", () => {
  const entry = INV.entrada("palette.controls.modern.list-table-and-tree.tree");
  const far = { x: 300, y: 300 };
  const p = P.confirmar(P.pulsar(P.moverA(P.coger(P.inicial(), entry.bloque, entry.config), CTX, far), CTX, { tipo: "fondo" }, far));
  const { ancho, alto } = P.caja(only(p), CTX);
  assert.deepEqual([only(p).tipo, only(p).label.text, ancho, alto], ["tree-control", "Tree", 250, 150]);
  assert.match(D.contenido(ED.recibir(ED.inicial(), p.g), CTX, Gr.tipos(p.g, CAT)), />abc</);
});

// ——— While running: labview-captures/reports/2026-12-31-tree-operation.md, by its numbers ———

const TWICE = { twice: true };
const CTRL = { ctrl: true };
const SHIFT = { shift: true };
const TAGS = { type: { array: "string" } };
const several = (list = {}, more = {}) => tree({ "selection-mode": 2, ...list }, { ...TAGS, ...more });
/** The value after the presses, each `[row, modifiers]`, and then the keys, each a name or `[name, modifiers]`. */
const after = (p, presses, keys = []) => {
  const pressed = presses.reduce((panel, [row, modifiers]) => click(panel, cell(row), modifiers), p);
  return keys.reduce((panel, pressedKey) => { const [name, more] = [pressedKey].flat(); return key(panel, name, { shiftKey: more?.shift, ctrlKey: more?.ctrl }) ?? panel; }, pressed);
};
const chosenAfter = (...args) => valueOf(after(...args));

test("while running, a press selects an item by its tag, or none on a blank row or a disabled item, by the mode (1)", () => {
  assert.equal(chosenAfter(tree(), [[2]]), "gamma");
  assert.equal(chosenAfter(tree(), [[2], [6]]), "");
  assert.equal(chosenAfter(tree(), [[2], [4]]), "", "disabled");
  assert.equal(chosenAfter(tree(), [[2], [4, CTRL]]), "gamma");
  assert.equal(chosenAfter(tree(), [[2], [2, CTRL]]), "");
  assert.equal(chosenAfter(tree(), [[2], [1, CTRL]]), "beta");
  const one = () => tree({ "selection-mode": 1 });
  for (const press of [[6], [4], [2, CTRL]]) assert.equal(chosenAfter(one(), [[2], press]), "gamma");
});

test("without Allow Selection of Parent Items only the ones that take no children are selected (3)", () => {
  const items = [...ITEMS, item("Eta", 0, { childOnly: true })];
  assert.equal(chosenAfter(tree({ "selects-parents": false }, { items }), [[5]]), "", "an item with nothing inside is a parent too");
  assert.equal(chosenAfter(tree({ "selects-parents": false }, { items }), [[6]]), "eta");
});

test("a double click on an item with children opens or closes it, and the value does not change (3)", () => {
  const p = after(tree(), [[2], [2, TWICE]]);
  assert.deepEqual([valueOf(p), texts(p).slice(0, 4)], ["gamma", ["Alpha", "Beta", "Gamma", "Delta"]]);
  assert.deepEqual(texts(after(tree(), [[1], [1, TWICE]])).length, 6);
});

test("with several items, only siblings are selected together unless the menu says otherwise", () => {
  assert.ok(ticks(several()).includes("selection-mode.limit-multiselect-to-siblings"));
  assert.deepEqual(chosenAfter(several(), [[1], [5, CTRL]]), ["beta"]);
  assert.deepEqual(chosenAfter(several(), [[5], [0, CTRL]]), ["epsilon", "alpha"], "in the order they were selected");
  assert.deepEqual(chosenAfter(several(), [[0], [5, SHIFT]]), ["alpha", "epsilon"], "the disabled one and the children are not in the range");
  assert.deepEqual(chosenAfter(several(), [[1], [5, SHIFT]]), ["beta"]);
  assert.deepEqual(chosenAfter(several(), [[0], [1, CTRL], [5, SHIFT]]), ["alpha"], "the range starts from the one pressed last");
  const free = () => pick(several(), "selection-mode.limit-multiselect-to-siblings");
  assert.equal(only(free()).config.list["siblings-only"], false);
  assert.deepEqual(chosenAfter(free(), [[1], [5, SHIFT]]), ["beta", "gamma", "gold", "epsilon"]);
  assert.deepEqual(chosenAfter(free(), [[5], [1, SHIFT]]), ["epsilon", "gold", "gamma", "beta"]);
  assert.deepEqual(chosenAfter(free(), [[1], [5, CTRL], [1, CTRL]]), ["epsilon"]);
  for (const [press, left] of [[[6], []], [[6, CTRL], ["beta"]], [[6, SHIFT], ["beta"]], [[4], []], [[4, CTRL], ["beta"]]]) assert.deepEqual(chosenAfter(free(), [[1], press]), left);
  const needed = () => several({ "selection-mode": 3 });
  for (const press of [[1, CTRL], [6], [4], [5, CTRL]]) assert.deepEqual(chosenAfter(needed(), [[1], press]), ["beta"]);
  assert.deepEqual(chosenAfter(needed(), [[1], [2, CTRL], [1, CTRL]]), ["gamma"]);
});

test("the arrows go through the items shown, open and close them and go to the parent (4)", () => {
  assert.equal(chosenAfter(tree(), [[1]], ["ArrowDown", "ArrowDown"]), "gold");
  assert.equal(chosenAfter(tree(), [[3]], ["ArrowDown"]), "", "onto a disabled one, none");
  assert.equal(chosenAfter(tree(), [[3]], ["ArrowDown", "ArrowDown"]), "epsilon");
  assert.deepEqual([chosenAfter(tree(), [[1]], ["Home"]), chosenAfter(tree(), [[1]], ["End"]), chosenAfter(tree(), [[0]], ["ArrowUp"])], ["alpha", "epsilon", "alpha"]);
  const closed = after(tree(), [[2]], ["ArrowLeft"]);
  assert.deepEqual([only(closed).config.list.closed, valueOf(closed)], [["gamma"], "gamma"]);
  assert.equal(valueOf(key(closed, "ArrowLeft")), "alpha");
  assert.equal(only(key(closed, "ArrowRight")).config.list.closed, undefined);
  assert.equal(chosenAfter(tree(), [[2]], ["ArrowRight"]), "gold");
  assert.equal(chosenAfter(tree(), [[1]], ["ArrowRight"]), "beta");
  assert.deepEqual(only(after(tree(), [[0]], ["-"])).config.list.closed, ["alpha"]);
  assert.equal(only(after(tree(), [[0]], ["-", "+"])).config.list.closed, undefined);
  for (const name of ["Escape", "Enter", " "]) assert.equal(chosenAfter(tree(), [[1]], [name, "ArrowDown"]), "gamma", `${name} does nothing`);
  assert.equal(after(tree(), [[1]], ["Tab"]).listCursor, null);
});

test("the keys go on from an item that a closed one hides, and a symbol moves neither them nor the value (2)", () => {
  const hidden = click(after(tree(), [[3]]), cell(2, 0, { symbol: true }));
  assert.equal(valueOf(hidden), "gold");
  assert.deepEqual([valueOf(key(hidden, "ArrowDown")), valueOf(key(hidden, "ArrowUp")), valueOf(key(hidden, "ArrowLeft"))], ["alpha", "alpha", "gamma"]);
  const above = click(after(tree(), [[5]]), cell(0, 0, { symbol: true }));
  assert.equal(valueOf(key(above, "ArrowUp")), "", "from Epsilon, now in the third row, to Delta");
  assert.match(html(above), /sd-cursor[^"]*" data-list-cell="2,0"/);
});

test("a page goes to the edge of the view, on past an item that cannot be selected, and then a page more (4)", () => {
  const long = [...ITEMS, ...Array.from({ length: 14 }, (_, n) => item(`N${n}`))];
  const paged = (...keys) => chosenAfter(tree({}, { items: long }), [[1]], keys);
  assert.deepEqual([paged("PageDown"), paged("PageDown", "PageDown"), paged("PageDown", "PageDown", "PageUp")], ["epsilon", "n5", "n0"], "six rows show whole");
  const disabledLast = long.map((one, place) => ({ ...one, isDisabled: place === 5 }));
  assert.equal(chosenAfter(tree({}, { items: disabledLast }), [[1]], ["PageDown"]), "n0");
});

test("with Shift the keys take a range, with Ctrl they move alone, and the space bar adds the item (6)", () => {
  const free = () => several({ "siblings-only": false });
  assert.deepEqual(chosenAfter(free(), [[1]], [["ArrowDown", SHIFT], ["ArrowDown", SHIFT], ["ArrowUp", SHIFT]]), ["beta", "gamma"]);
  assert.deepEqual(chosenAfter(free(), [[3]], [["ArrowDown", SHIFT]]), ["gold"], "onto a disabled one it stays");
  assert.deepEqual(chosenAfter(free(), [[1]], [["ArrowDown", CTRL], ["ArrowDown", CTRL], " ", " "]), ["beta", "gold"]);
  assert.deepEqual(chosenAfter(several(), [[0]], [["ArrowDown", SHIFT]]), ["alpha"]);
  assert.deepEqual(chosenAfter(several(), [[0]], [["End", SHIFT]]), ["alpha", "epsilon"]);
  assert.deepEqual(chosenAfter(several(), [[0]], [["ArrowDown", CTRL], " "]), ["alpha"], "a non-sibling is not added");
});

test("typing finds an item shown by its text, capitals told apart, and opens none (5)", () => {
  assert.equal(chosenAfter(tree(), [[0]], ["G", "o"]), "gold");
  assert.equal(chosenAfter(tree(), [[0]], ["g"]), "alpha");
  assert.equal(chosenAfter(tree({ closed: ["alpha"] }), [[0]], ["G"]), "alpha");
});

test("opening and closing leaves as many rows above as there were (8)", () => {
  const long = [...ITEMS, ...Array.from({ length: 14 }, (_, n) => item(`N${n}`))];
  const p = after(tree({ "top-item": ["gamma", 0] }, { items: long }), [[2]], ["-"]);
  assert.equal(texts(p)[0], "Gamma");
  const above = click(tree({ "top-item": ["delta", 0] }, { items: long }), cell(2, 0, { symbol: true }));
  assert.equal(texts(above)[0], "Epsilon", "the fifth row still");
});

test("what a program writes shows: its items, the closed ones and the first one shown", () => {
  const wrote = (p, property, value) => P.inicial(PP.writeProperty(p.g, PP.emptyRunState(), only(p).id, property, value).graph);
  assert.deepEqual(texts(wrote(tree(), "Items", storedTreeItems([item("One")]))), ["One"]);
  assert.deepEqual(texts(wrote(tree(), "Closed Items", ["gamma"])), ["Alpha", "Beta", "Gamma", "Delta", "Epsilon"]);
  assert.equal(texts(wrote(tree(), "Top Left Visible Cell", ["gamma", 0]))[0], "Gamma");
});
