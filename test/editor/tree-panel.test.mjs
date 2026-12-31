// The Tree on the Front Panel (DT-187): what it draws, the symbols that open and close, typing, its menu and its operation while its
// OVI runs. Measured in LabVIEW 2026 Q3: labview-captures/reports/2026-12-31-tree-look.md, -tree-operation.md and -tree-methods.md.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as CV from "../../core/model/control-values.ts";
import * as Gr from "../../core/model/graph.ts";
import { storedTreeItems, treeItemsFrom } from "../../core/model/tree-items.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import { listOperations } from "../../editor/src/front-panel/list-reports.ts";
import * as PO from "../../editor/src/front-panel/panel-operation.mjs";
import * as PP from "../../editor/src/front-panel/panel-properties.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ".");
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
const cell = (row, column = 0, more = {}) => ({ tipo: "celda-lista", cell: { row, column }, ...more });
const press = (p, part, point = CORNER) => P.pulsar(p, CTX, { id: only(p).id, ...part }, point);
const click = (p, part, modifiers) => PO.pressWhileRunning(p, CTX, { id: only(p).id, ...part }, CORNER, modifiers).panel;
const key = (p, pressed, more) => PO.typeInPanel(p, { key: pressed, ...more }, { isRunning: true });
const typed = (p, text) => [...text].reduce((panel, letter) => PO.typeInPanel(panel, { key: letter }), p);

test("it draws the items that no closed one hides, each as far in as it is, with a symbol beside the ones with children", () => {
  assert.deepEqual([texts(tree()).slice(0, 6), symbols(tree())], [["Alpha", "Beta", "Gamma", "Gold", "Delta", "Epsilon"], ["open", "open"]]);
  assert.deepEqual([texts(tree({ closed: ["alpha"] })), symbols(tree({ closed: ["alpha"] }))], [["Alpha", "Delta", "Epsilon"], ["closed"]]);
  assert.deepEqual([...html(tree()).matchAll(/--sd-indent:(\d)/g)].map(([, level]) => Number(level)), [0, 1, 1, 2, 0, 0]);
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

test("typing in an item changes its text and not its tag, and past the last one makes a new item at the root", () => {
  const changed = P.confirmar(typed(press(tree(), cell(1)), "!"));
  assert.deepEqual([itemsOf(changed)[1].text, itemsOf(changed)[1].tag], ["Beta!", "beta"]);
  assert.equal(outline(P.confirmar(typed(press(tree(), cell(6)), "New"))), "alpha .beta .gamma ..gold delta epsilon New");
  assert.deepEqual(itemsOf(P.confirmar(typed(press(tree(), cell(1, 2)), "x")))[1].cells, ["", "x"]);
});

test("while running, a press selects an item by its tag; a disabled one is not", () => {
  assert.equal(valueOf(click(tree(), cell(2))), "gamma");
  assert.equal(valueOf(click(click(tree(), cell(2)), cell(4))), "gamma");
  assert.equal(valueOf(click(tree({ "selects-parents": false }), cell(0))), "");
  const several = tree({ "selection-mode": 2 }, { type: { array: "string" } });
  assert.deepEqual(valueOf(click(click(several, cell(5)), cell(1), { ctrl: true })), ["beta", "epsilon"]);
  assert.deepEqual(valueOf(click(click(several, cell(1)), cell(5), { shift: true })), ["beta", "gamma", "gold", "epsilon"]);
});

test("what a program writes shows: its items, the closed ones and the first one shown", () => {
  const wrote = (p, property, value) => P.inicial(PP.writeProperty(p.g, PP.emptyRunState(), only(p).id, property, value).graph);
  assert.deepEqual(texts(wrote(tree(), "Items", storedTreeItems([item("One")]))), ["One"]);
  assert.deepEqual(texts(wrote(tree(), "Closed Items", ["gamma"])), ["Alpha", "Beta", "Gamma", "Delta", "Epsilon"]);
  assert.equal(texts(wrote(tree(), "Top Left Visible Cell", ["gamma", 0]))[0], "Gamma");
});
