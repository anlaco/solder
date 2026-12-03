// The Global Variable (DT-116) as a node of the Block Diagram: its size, its text, its state and its one terminal. Pure
// numbers, no DOM; the picture is global-variable-view.mjs.
//
// Measured at 1:1 in LabVIEW 2026 Q3 (labview-captures/reports/2026-11-30-global-variable-look.md, local evidence never
// committed):
//   - 16 px tall, always (Q2). Its width is the advance of its text plus 27 px, writing or reading, never cut and with
//     no floor seen (Q4): the local's rule plus 3, for the globe is 2 px wider than the house and has more room.
//   - With no item it says "?" and is 32 x 16 (Q2).
//   - An item that is no longer in its global, and a global whose file is missing, keep the item's text and width (Q7):
//     unlike a local, which turns to "?".
//   - One terminal, the whole node; the wire attaches at the left edge, row y + 8, when it writes, at the right edge when
//     it reads (Q3).
//
// The font and the rounding of the text's width are the local's (local-variable-geometry.mjs, DT-111 §7).

import { GLOBAL_VARIABLE, itemObject } from "../../../core/model/global-variable.mjs";
import { resolveRelative } from "../common/ovi-paths.mjs";
import { textWidth } from "../common/liberation-sans-width.mjs";
import { FONT_SIZE, NODE_HEIGHT, VALUE_PORT, WIRE_ROW, localVariableTerminals } from "./local-variable-geometry.mjs";

export { FONT_SIZE, NODE_HEIGHT, VALUE_PORT, WIRE_ROW };

export const isGlobalVariable = (node) => node?.tipo === GLOBAL_VARIABLE;

/** What the width adds to the text's advance: arrow, globe, borders and padding (Q4). */
export const WIDTH_BEYOND_TEXT = 27;
/** Width of a node with no item (Q2). */
export const UNBOUND_WIDTH = 32;
export const UNBOUND_TEXT = "?";
/** The id of its right-click menu in the inventory (docs/schema/inventario-labview.json). */
export const MENU_ROOT = "context.global-variable";

/** What the node shows: an item found in its global, an item not found, a global not found, or no item at all (Q2, Q7). */
export const GLOBAL_STATES = Object.freeze({ BOUND: "bound", NO_ITEM: "no-item", MISSING: "missing", UNBOUND: "unbound" });

/** The global a node links, as `{ g, cat }`, or null when it has none or its file is not found. */
export const globalOfNode = (cat, node) => (node?.config?.global == null ? null : (cat?.findGlobal?.(node.config.global) ?? null));

/** The state of the node with the catalog `cat`, which finds its global. */
export function globalState(cat, node) {
  if (node.config?.item == null) return GLOBAL_STATES.UNBOUND;
  const global = globalOfNode(cat, node);
  if (!global) return GLOBAL_STATES.MISSING;
  return itemObject(global, node.config.item) ? GLOBAL_STATES.BOUND : GLOBAL_STATES.NO_ITEM;
}

/** The text of the node: its item's label, kept when the item or the global is gone, or "?" with no item (Q2, Q7). */
export const globalText = (node) => (node.config?.item == null ? UNBOUND_TEXT : String(node.config.item));

/** The node's size. It needs no catalog: the text is the item's label as the node stores it. */
export function globalVariableSize(node) {
  const width = node.config?.item == null ? UNBOUND_WIDTH : Math.floor(textWidth(globalText(node), FONT_SIZE)) + WIDTH_BEYOND_TEXT;
  return { ancho: width, alto: NODE_HEIGHT };
}

/** The node hangs from the cursor by its middle, as a local does (unverified); one from the palette has no item yet. */
export function globalVariableGrabPoint(node) {
  const { ancho, alto } = globalVariableSize(node);
  return { x: Math.round(ancho / 2), y: Math.round(alto / 2) };
}

/** The node's only terminal, its whole box, as a local's: the wire reaches its left edge when it writes, its right when it reads. */
export const globalVariableTerminals = (node, box) => localVariableTerminals(node, box);

/**
 * `after` with each Global Variable whose width differs from what it was in `before` moved by half the difference, so that
 * its centre stays where it was, as a local's does when it is relinked (measured on locals; for globals unverified).
 */
export function keepGlobalsCentred(before, after) {
  const shiftOf = (node) => {
    const previous = before.nodos.find((candidate) => candidate.id === node.id);
    return previous ? Math.round((globalVariableSize(node).ancho - globalVariableSize(previous).ancho) / 2) : 0;
  };
  return { ...after, nodos: after.nodos.map((node) => (isGlobalVariable(node) ? { ...node, x: node.x - shiftOf(node) } : node)) };
}

/**
 * Where its own label sits when shown, from the node's top-left corner: above its left edge (look report Q6, an unbound
 * node: ink from x + 1, ending 3 px above the node). The box's offset from the ink is the local's, unverified.
 */
export const LABEL_OFFSET = Object.freeze({ x: 0, y: -15 });

/** The keys of the globals `g`'s Global Variables link that are not among `knownKeys` (a node just placed or pasted). */
export function unknownGlobalKeys(g, knownKeys, oviKey, oviLibRoot) {
  const known = new Set(knownKeys);
  const keys = g.nodos.filter((node) => isGlobalVariable(node) && typeof node.config?.global === "string").map((node) => resolveRelative(oviKey, node.config.global, oviLibRoot));
  return [...new Set(keys.filter((key) => !known.has(key)))];
}
