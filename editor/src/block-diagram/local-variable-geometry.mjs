// The Local Variable (DT-111) as a node of the Block Diagram: its size, its text and its one terminal. Pure numbers, no DOM; the
// picture is local-variable-view.mjs.
//
// Measured at 1:1 in LabVIEW 2026 Q3 (labview-captures/reports/2026-11-28-local-variable-look.md, local evidence never committed):
//   - 16 px tall, always (Q2). Its width is the advance of its text plus 24 px, whether it writes or reads, never cut and with no
//     floor seen (Q3). The text is the linked object's label (Q2).
//   - With no item, or an item no longer on the panel, it is 29 x 16 and says "?" (Q1, Q6).
//   - One terminal, the whole node (Q2). The wire attaches at the left edge, row y + 8, when it writes, and at the right edge, row
//     y + 8, when it reads.
//
// Decided here and not measured: the font (Liberation Sans at 11.7 px, DT-111 §7: LabVIEW's is not one Windows names), how a
// fractional text width becomes whole pixels (the text's width is truncated: against the eleven texts of Q3 that is within one pixel
// of LabVIEW for all but the forty capital Ms, where Liberation is narrower), and where the node hangs from the cursor (its middle).
//
// The size reads the object's label every time it is asked; nothing is kept, so a renamed object resizes its locals at once.

import { fijarEtiqueta } from "../../../core/model/graph.mjs";
import { LOCAL_VARIABLE, linkedObject, writesItsObject } from "../../../core/model/local-variable.mjs";
import { textWidth } from "../common/liberation-sans-width.mjs";

export const isLocalVariable = (node) => node?.tipo === LOCAL_VARIABLE;

export const NODE_HEIGHT = 16;
/** What the width adds to the text's advance: house, arrow, borders and padding (Q3). */
export const WIDTH_BEYOND_TEXT = 24;
/** Width of a local with no item (Q1). */
export const UNBOUND_WIDTH = 29;
export const UNBOUND_TEXT = "?";
/** The font size that gives capitals 8 px tall in Liberation Sans (cap height 0.69 em: 8.1 px); DT-111 §7. */
export const FONT_SIZE = 11.7;
/** The row of the wire, from the node's top (Q2). */
export const WIRE_ROW = 8;
export const VALUE_PORT = "value";
/** The id of its right-click menu in the inventory (docs/schema/inventario-labview.json). */
export const MENU_ROOT = "context.local-variable";
/** Where its own label sits when shown, from the node's top-left corner: above it, 19 px in (look report Q7: "(+19, -15)"). */
export const LABEL_OFFSET = Object.freeze({ x: 19, y: -15 });

/** The text of a local: its object's label, or "?" while it has no item or the item is gone. `undefined` for the node when it is unbound. */
export function localText(graph, node) {
  const object = graph && linkedObject(graph, node);
  return object ? (object.label?.text ?? "") : undefined;
}

/** The node's size; `graph` is the diagram it is on, which holds the object (without it, or without the item, the node is unbound). */
export function localVariableSize(node, graph) {
  const text = localText(graph, node);
  const width = text === undefined ? UNBOUND_WIDTH : Math.floor(textWidth(text, FONT_SIZE)) + WIDTH_BEYOND_TEXT;
  return { ancho: width, alto: NODE_HEIGHT };
}

/** The node hangs from the cursor by its middle (unverified); a node dropped from the palette has no item yet. */
export function localVariableGrabPoint(node, graph) {
  const { ancho, alto } = localVariableSize(node, graph);
  return { x: Math.round(ancho / 2), y: Math.round(alto / 2) };
}

/** The node's only terminal, its whole box: an input where the wire arrives at the left edge when it writes, an output at the right when it reads. */
export function localVariableTerminals(node, box) {
  const writes = writesItsObject(node);
  const wire = { x: writes ? box.x : box.x + box.ancho, y: box.y + WIRE_ROW };
  return [{ puerto: VALUE_PORT, etiqueta: "", dir: writes ? "in" : "out", x: wire.x, y: wire.y, zona: { x: box.x, y: box.y, ancho: box.ancho, alto: box.alto }, centro: wire }];
}

/**
 * `after` with each local whose width differs from what it was in `before` moved by half the difference, rounded as Select Item's
 * relink is, so that its centre stays where it was (measured: renaming the object 46 to 121 px kept the centre, menus report Q9).
 */
export function keepLocalsCentred(before, after) {
  const shiftOf = (node) => {
    const previous = before.nodos.find((candidate) => candidate.id === node.id);
    if (!previous) return 0;
    return Math.round((localVariableSize(node, after).ancho - localVariableSize(previous, before).ancho) / 2);
  };
  const moved = (node) => (isLocalVariable(node) ? { ...node, x: node.x - shiftOf(node) } : node);
  return { ...after, nodos: after.nodos.map(moved) };
}

/** The graph with the label of `nodeId` set to `text`; the locals linked to it keep their centres as their text changes width. */
export const withLabelText = (graph, nodeId, text) => keepLocalsCentred(graph, fijarEtiqueta(graph, nodeId, text));
