// The picture of the Local Variable (DT-111), drawn as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-11-28-local-variable-look.md Q2, Q4, Q6; the shapes are drawn anew):
//   - the inside is white; the border is the type's colour, 1 px when the local writes and 2 px when it reads;
//   - an arrow in the type's colour, 7 x 7, pointing right: on the left (columns 4 to 10, rows 5 to 11) when it writes, on the right
//     ending 2 px inside the border when it reads (columns 57 to 63 of a 66 px node; its tip stops half a pixel short of the border);
//   - a black house, 8 x 8: a 2 px peak, a body 6 wide and a 2 px door in its bottom 3 rows; at columns 11 to 18 when it writes and
//     5 to 12 when it reads;
//   - the linked object's label, one pixel after the house, capitals on rows 4 to 11, in the type's colour;
//   - black everywhere (arrow, border, text) while there is no item.
//
// Not measured, and decided here: the door is a hole in the house (the inside's white), and the arrow's shape is a plain triangle.
//
// Pure drawing, like feedback-node-view.mjs: no DOM.

import { aspecto } from "../../../core/model/types.mjs";
import { localVariableType } from "../../../core/model/graph.mjs";
import { writesItsObject } from "../../../core/model/local-variable.mjs";
import { escapeText } from "./control-references.mjs";
import { FONT_SIZE, NODE_HEIGHT, UNBOUND_TEXT, localText } from "./local-variable-geometry.mjs";

/** The colour of everything the type paints while there is no item (measured: black). */
export const UNBOUND_COLOR = "#000000";
const INTERIOR_COLOR = "#ffffff";
const HOUSE_COLOR = "#000000";

export const WRITE_BORDER = 1;
export const READ_BORDER = 2;
/** The arrow: 7 px square from row 5, with its tip on the middle row 8.5 (Q2). */
export const ARROW = Object.freeze({ side: 7, top: 5, writeLeft: 4 });
/** The house: 8 x 8 from row 4, 1 px before the text; its left edge is at 11 when it writes and 5 when it reads (Q2). */
export const HOUSE = Object.freeze({ side: 8, top: 4, writeLeft: 11, readLeft: 5 });
const TEXT_GAP = 1;
/** The baseline of the text: the bottom of row 11, under the capitals' 8 rows from row 4. */
const TEXT_BASELINE = 12;

const f2 = (value) => Number(value.toFixed(2));
const rect = (x, y, width, height, fill) => `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(width)}" height="${f2(height)}" fill="${fill}"/>`;
const polygon = (points, fill) => `<polygon points="${points.map(([x, y]) => `${f2(x)},${f2(y)}`).join(" ")}" fill="${fill}"/>`;

/** The colour of the node's type (the wire's, as the editor draws the wire), or black while there is no item. */
export function localVariableColor(graph, cat, node) {
  const type = localText(graph, node) === undefined ? undefined : localVariableType(graph, cat, node);
  return type === undefined ? UNBOUND_COLOR : aspecto(type).color;
}

/** The arrow's left edge: on the left when the local writes, 2 px inside the right border when it reads. */
const arrowLeft = (writes, width) => (writes ? ARROW.writeLeft : width - READ_BORDER - ARROW.side);

/**
 * A reading arrow's tip stops half a pixel short of the border: the tip at the border's own edge was rasterised one column into it
 * (tried in the editor: columns 58 to 65 of a 67 px node, where LabVIEW's 66 px one has 57 to 63 and the border at 64 and 65).
 */
const READ_TIP_INSET = 0.5;

const arrow = (writes, width, color) => {
  const left = arrowLeft(writes, width);
  const tipX = left + ARROW.side - (writes ? 0 : READ_TIP_INSET);
  return polygon([[left, ARROW.top], [left, ARROW.top + ARROW.side], [tipX, ARROW.top + ARROW.side / 2]], color);
};

/** The house: roof from a 2 px peak to the full 8 px, body 6 wide below it, and the door cut out of the bottom 3 rows. */
function house(left) {
  const [top, side] = [HOUSE.top, HOUSE.side];
  const [roofRows, bodyInset, doorWidth, doorRows] = [3, 1, 2, 3];
  const [middle, right, bottom] = [left + side / 2, left + side, top + side];
  const outline = polygon([[middle - 1, top], [middle + 1, top], [right, top + roofRows], [right - bodyInset, top + roofRows], [right - bodyInset, bottom], [left + bodyInset, bottom], [left + bodyInset, top + roofRows], [left, top + roofRows]], HOUSE_COLOR);
  return outline + rect(middle - doorWidth / 2, bottom - doorRows, doorWidth, doorRows, INTERIOR_COLOR);
}

const frame = (width, border, color) => rect(0, 0, width, NODE_HEIGHT, color) + rect(border, border, width - 2 * border, NODE_HEIGHT - 2 * border, INTERIOR_COLOR);

const label = (text, left, color) =>
  `<text class="local-variable-text" x="${f2(left)}" y="${TEXT_BASELINE}" font-size="${FONT_SIZE}" fill="${color}">${escapeText(text)}</text>`;

/** The node's picture: `box` is its box and `graph` the diagram it is on, which holds the object whose label and type it shows. */
export function localVariableBody(node, box, graph, cat) {
  const writes = writesItsObject(node);
  const color = localVariableColor(graph, cat, node);
  const houseLeft = writes ? HOUSE.writeLeft : HOUSE.readLeft;
  const text = localText(graph, node) ?? UNBOUND_TEXT;
  const drawn = frame(box.ancho, writes ? WRITE_BORDER : READ_BORDER, color) + arrow(writes, box.ancho, color) + house(houseLeft) + label(text, houseLeft + HOUSE.side + TEXT_GAP, color);
  return `<svg class="formato local-variable" viewBox="0 0 ${f2(box.ancho)} ${f2(box.alto)}" shape-rendering="crispEdges">${drawn}</svg>`;
}
