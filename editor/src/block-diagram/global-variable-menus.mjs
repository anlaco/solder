// The right-click menu of the Global Variable (DT-116 §9), its rows in LabVIEW's order
// (labview-captures/reports/2026-11-29-global-variable-behavior.md Q8; the captures are local evidence, never committed):
// Visible Items, Find, Select Item, Change To Read (Write on a reading node), Help, Examples, Description and Tip..., a
// separator, Add Breakpoint, a separator, the palette of the item's type, Create, a separator, Replace, a separator,
// Relink To SubOVI (greyed), Open Front Panel, Show OVI Hierarchy, Explore..., a separator, Remove and Rewire, a
// separator, Properties. The rows are the inventory's (`context.global-variable.*`); this module says which are greyed,
// renamed or ticked and what the done ones do.
//
// A node with no global or no item has Find and Select Item greyed and no palette row (measured: "Unbound"). Not measured,
// and taken from the Local Variable's: an unbound node's Create ▸ Constant, Control and Indicator greyed.
//
// Pure functions over the diagram state of diagram-editing.mjs, like local-variable-menus.mjs. What needs another window
// (Open Front Panel, Find ▸ Global Definition) is a `windowRequest` that the window carries out.

import * as Gr from "../../../core/model/graph.mjs";
import { itemObject, selectableItems, writesItsItem } from "../../../core/model/global-variable.mjs";
import { MENU_ROOT, globalOfNode, isGlobalVariable, keepGlobalsCentred } from "./global-variable-geometry.mjs";
import { flippedDirection, paletteLabel, removedAndRewired, toggledLabel } from "./variable-menu-edits.mjs";

const row = (name) => `${MENU_ROOT}.${name}`;
const SELECT_ITEM_ROW = row("select-item");
const nodeOf = (graph, id) => graph.nodos.find((candidate) => candidate.id === id);

export const isGlobalVariableMenu = (root) => root === MENU_ROOT;

/** The labels Select Item ▸ offers: the global's top-level objects, by character code (stage 1 Q2); none without a global. */
const selectItemRows = (global) => (global ? selectableItems(global) : []).map((label) => ({ id: `${SELECT_ITEM_ROW}.${label}`, etiqueta: label, estado: "built" }));

/** The rows an unbound node greys (measured: Find, Select Item; taken from the local's: the first four of Create). */
const UNBOUND_GREYED = ["find", "select-item", "create.constant", "create.control", "create.indicator", "create.channel-writer"];

/**
 * What the menu changes by the node: Change To Write on a reading node, the type's palette row, Select Item's rows, and
 * what an unbound node greys or hides, with the separator the palette row leaves moving to Create (measured: "| Create ▸").
 */
export function menuVariants(d, ctx) {
  const node = nodeOf(d.g, d.menu.nodo);
  const global = globalOfNode(ctx.cat, node);
  const rows = selectItemRows(global);
  const variants = { rotulos: new Map(), desactivados: new Set([row("relink-to-subovi")]), ocultos: new Set(), separadores: new Map(), submenus: new Map([[SELECT_ITEM_ROW, rows]]) };
  if (!writesItsItem(node)) variants.rotulos.set(row("change-to-read"), "Change To Write");
  if (global && itemObject(global, node.config?.item)) {
    variants.rotulos.set(row("type-palette"), paletteLabel(Gr.globalVariableType(ctx.cat, node)));
    if (!rows.length) variants.desactivados.add(SELECT_ITEM_ROW);
    return variants;
  }
  for (const name of UNBOUND_GREYED) variants.desactivados.add(row(name));
  // A node whose global is there but whose item is gone can still choose another (unverified: measured only unbound, with no global).
  if (rows.length) variants.desactivados.delete(SELECT_ITEM_ROW);
  variants.ocultos.add(row("type-palette"));
  variants.separadores.set(row("create"), true);
  return variants;
}

/** The rows ticked: Label while it shows, and the item in Select Item. */
export function menuMarks(d) {
  const node = nodeOf(d.g, d.menu.nodo);
  const marks = new Set();
  if (node.label) marks.add(row("visible-items.label"));
  if (node.config?.item != null) marks.add(`${SELECT_ITEM_ROW}.${node.config.item}`);
  return marks;
}

/** The name of an untitled global that Label shows on an unbound node (look report Q6). */
const UNTITLED_GLOBAL_LABEL = "Global 1";

/** Label's text: the global's file name (look report Q6: "LG.vi"), or the untitled global's name. */
const globalFileName = (node) => (typeof node.config?.global === "string" ? node.config.global.split(/[\\/]/).pop() : UNTITLED_GLOBAL_LABEL);

/**
 * What the row `id` of the open menu does, as the new state; `null` when the row is not one of this module's. Each edit
 * changes the graph once, so each is one step of undo. `ctx.globalName(node)`, where the window gives it, names an
 * untitled global for Label.
 */
export function menuCommand(d, id, ctx) {
  const node = d.menu && nodeOf(d.g, d.menu.nodo);
  if (!isGlobalVariable(node) || !id.startsWith(`${MENU_ROOT}.`)) return null;
  const closed = (g) => ({ ...d, g, menu: null });
  if (id === row("visible-items.label")) return closed(toggledLabel(d.g, node.id, ctx.globalName?.(node) ?? globalFileName(node)));
  if (id === row("change-to-read")) return closed(flippedDirection(d.g, node.id));
  if (id === row("remove-and-rewire")) return { ...closed(removedAndRewired(d.g, node.id)), seleccion: [] };
  const item = id.startsWith(`${SELECT_ITEM_ROW}.`) ? id.slice(SELECT_ITEM_ROW.length + 1) : undefined;
  const global = globalOfNode(ctx.cat, node);
  if (item === undefined || !global || !selectableItems(global).includes(item)) return null;
  return closed(keepGlobalsCentred(d.g, Gr.fijarConfig(d.g, node.id, { item })));
}

/**
 * The commands of this menu that are not an edit of the graph: `{ kind: "open-global", node }` for Open Front Panel (the
 * global's window; for an unbound node, a new untitled global it links, stage 1 Q1), or null.
 */
export function windowRequest(d, id) {
  const node = d.menu && nodeOf(d.g, d.menu.nodo);
  if (!isGlobalVariable(node) || id !== row("open-front-panel")) return null;
  return { kind: "open-global", node: node.id };
}
