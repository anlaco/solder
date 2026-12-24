// The right-click menus of an Event Structure and of its event data node (DT-146), as measured in LabVIEW 2026 Q3 for
// Linux (labview-captures/reports/2026-12-22-event-structure-look-dialog.md, "Menus"). The rows are the inventory's
// (`context.event-structure.*`, `context.event-data-node.*`); this module says which are ticked, greyed or listed, and
// what the ones that are done do. Pure functions over the diagram's state.

import { eventControl, eventFrames, frameOfDataNode, handledEvents, offeredItems, shownItems } from "../../../core/model/event-structure.ts";
import { dataNodeOf, toggleDataNode, withRowAdded, withRowItem, withRowRemoved } from "../../../core/model/event-structure-edits.ts";
import * as EE from "./edit-events-dialog.mjs";
import { isEventDataNode, isEventStructure, rowOfPort } from "./event-structure-view.mjs";

export const MENU_ROOT = "context.event-structure";
export const DATA_NODE_MENU_ROOT = "context.event-data-node";
export const TIMEOUT_MENU_ROOT = "context.event-timeout";
const DATA_NODE_ROW = `${MENU_ROOT}.visible-items.event-data-node`;

const menuNode = (d) => d.menu && d.g.nodos.find((node) => node.id === d.menu.nodo);
const activeCase = (structure) => Math.min(structure.config?.activo ?? 0, eventFrames(structure).length - 1);

/** The rows with a tick. */
export function menuMarks(d) {
  const node = menuNode(d);
  if (isEventStructure(node)) return [`${MENU_ROOT}.auto-grow`, ...(dataNodeOf(d.g, node.id, activeCase(node)) ? [DATA_NODE_ROW] : [])];
  if (!isEventDataNode(node)) return [];
  const item = shownItems(node)[rowOfPort(d.menu.puerto)];
  const index = offeredItems(frameOfDataNode(d.g, node)).indexOf(item);
  return index < 0 ? [] : [`${DATA_NODE_MENU_ROOT}.select-item.${index}`];
}

/** What changes of the menus with what they are opened on: with one case, Delete is greyed and there is none to show or to order. */
export function menuVariants(d) {
  const node = menuNode(d);
  if (isEventStructure(node)) {
    const frames = eventFrames(node);
    const row = (name) => `${MENU_ROOT}.${name}`;
    const ofAControl = handledEvents(frames[activeCase(node)]).some((event) => eventControl(event) !== null);
    return {
      desactivados: new Set(frames.length < 2 ? [row("delete-this-event-case")] : []),
      ocultos: new Set([...(frames.length < 2 ? [row("show-case"), row("rearrange-cases")] : []), ...(ofAControl ? [] : [row("find-control")])]),
    };
  }
  const row = rowOfPort(d.menu.puerto);
  const root = DATA_NODE_MENU_ROOT;
  const onRow = row >= 0;
  return {
    desactivados: new Set([...(shownItems(node).length < 2 || !onRow ? [`${root}.remove-element`] : []), ...(onRow ? [] : [`${root}.add-element`, `${root}.select-item`])]),
    // The names of Select Item ▸ are the diagram's, not the inventory's.
    submenus: new Map([[`${root}.select-item`, offeredItems(frameOfDataNode(d.g, node)).map((item, index) => ({ id: `${root}.select-item.${index}`, etiqueta: item, estado: "built" }))]]),
  };
}

/** What a row that is done does to the diagram, or null when it is not one of these. */
export function menuCommand(d, id, ctx) {
  const node = menuNode(d);
  const closed = (g) => ({ ...d, g, menu: null });
  if (isEventStructure(node) && id.startsWith(`${MENU_ROOT}.`)) {
    if (id === DATA_NODE_ROW) return closed(toggleDataNode(d.g, ctx.cat, node.id, activeCase(node)));
    const opened = OPENING_ROWS[id.slice(MENU_ROOT.length + 1)];
    return opened ? { ...d, menu: null, editEventsDialog: EE.open(d.g, ctx.cat, node, opened) } : null;
  }
  if (!isEventDataNode(node) || !id.startsWith(`${DATA_NODE_MENU_ROOT}.`)) return null;
  const row = rowOfPort(d.menu.puerto);
  if (row < 0) return null;
  const choice = /\.select-item\.(\d+)$/.exec(id)?.[1];
  if (choice !== undefined) return closed(withRowItem(d.g, node.id, row, offeredItems(frameOfDataNode(d.g, node))[Number(choice)]));
  if (id.endsWith(".add-element")) return closed(withRowAdded(d.g, ctx.cat, node.id, row));
  if (id.endsWith(".remove-element")) return closed(withRowRemoved(d.g, ctx.cat, node.id, row));
  return null;
}

/** The rows that open Edit Events, and on what: the case in view, or a new one with no event (Duplicate too, measured). */
const OPENING_ROWS = { "edit-events-handled-by-this-case": "this", "add-event-case": "new", "duplicate-event-case": "copy" };
