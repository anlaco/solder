// The picture of the Global Variable (DT-116), drawn as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-11-30-global-variable-look.md Q2, Q3, Q5, Q7; the shapes are drawn anew):
//   - the inside is white; the border is the type's colour, 1 px when the node writes and 2 px when it reads;
//   - an arrow in the type's colour, 6 x 7, pointing right: columns 4 to 9 when it writes, w−9 to w−4 when it reads;
//   - a globe 10 x 10 from row 3, black and cyan whatever the type: columns 11 to 20 when it writes, 5 to 14 when it reads;
//   - the item's label from column 23 (writing) or 17 (reading), capitals on rows 4 to 11, in the type's colour;
//   - black (border, arrow, text) with no item and with an item its global no longer has;
//   - everything washed about 60 % toward white when the global's file is missing (Q7: border #ffcc99 for a DBL, globe
//     #999999 and #99ebff). The type of a missing global is not known here, so its border is washed black (#999999):
//     LabVIEW keeps the item's colour, which Solder does not store (a difference left).
//
// The globe is drawn pixel by pixel from the measured pattern: at 10 px no shape of our own would match it better.
// Pure drawing, like local-variable-view.mjs: no DOM.

import { aspecto } from "../../../core/model/types.mjs";
import { globalVariableType } from "../../../core/model/graph.mjs";
import { writesItsItem } from "../../../core/model/global-variable.mjs";
import { escapeText } from "./control-references.mjs";
import { FONT_SIZE, GLOBAL_STATES, NODE_HEIGHT, globalState, globalText } from "./global-variable-geometry.mjs";

const BLACK = "#000000";
const INTERIOR_COLOR = "#ffffff";
const GLOBE_LAND = "#000000";
const GLOBE_SEA = "#00ccff";
/** How far toward white a node with a missing global is washed (Q7: #ff7f00 → #ffcc99, #000000 → #999999). */
const MISSING_WASH = 0.6;

export const WRITE_BORDER = 1;
export const READ_BORDER = 2;
/** The arrow: 6 wide and 7 tall from row 5, its tip on the middle row (Q3); from column 4 writing, 9 before the right edge reading. */
export const ARROW = Object.freeze({ width: 6, height: 7, top: 5, writeLeft: 4, readFromRight: 9 });
/** The globe: 10 px square from row 3; at column 11 writing and 5 reading (Q2, Q3). */
export const GLOBE = Object.freeze({ side: 10, top: 3, writeLeft: 11, readLeft: 5 });
/** Where the text starts: 2 px after the globe (Q3: origin at column 23 writing, 17 reading). */
const TEXT_GAP = 2;
/** The baseline of the text: the bottom of row 11, under the capitals' 8 rows from row 4. */
const TEXT_BASELINE = 12;

/** The globe in the node (Q2): K land, c sea, . the white inside; the same for every type. */
const GLOBE_PATTERN = [
  "...KKKK...",
  "..KccccK..",
  ".KKKKcccK.",
  "KKKKKKccKK",
  "KKKKcKcKKK",
  "KcccKcccKK",
  "KccKKKcccK",
  ".KccKKccK.",
  "..KccKcK..",
  "...KKKK...",
];

const f2 = (value) => Number(value.toFixed(2));
const rect = (x, y, width, height, fill) => `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(width)}" height="${f2(height)}" fill="${fill}"/>`;
const polygon = (points, fill) => `<polygon points="${points.map(([x, y]) => `${f2(x)},${f2(y)}`).join(" ")}" fill="${fill}"/>`;

/** `#rrggbb` moved `amount` of the way toward white. */
export function washed(color, amount = MISSING_WASH) {
  const channels = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  return `#${channels.map((channel) => Math.round(channel + amount * (255 - channel)).toString(16).padStart(2, "0")).join("")}`;
}

/** The colour of border, arrow and text: the item's type's while it is found, black otherwise (Q5, Q7). */
export function globalVariableColor(cat, node) {
  const state = globalState(cat, node);
  if (state === GLOBAL_STATES.MISSING) return washed(BLACK);
  if (state !== GLOBAL_STATES.BOUND) return BLACK;
  const type = globalVariableType(cat, node);
  return type === undefined ? BLACK : aspecto(type).color;
}

/** The globe's pixels at `left`, each run of one colour in a row as one rectangle; washed when the global is missing. */
function globe(left, wash) {
  const colors = { K: wash ? washed(GLOBE_LAND) : GLOBE_LAND, c: wash ? washed(GLOBE_SEA) : GLOBE_SEA };
  let drawn = "";
  GLOBE_PATTERN.forEach((pattern, rowIndex) => {
    for (const run of pattern.matchAll(/K+|c+/g)) drawn += rect(left + run.index, GLOBE.top + rowIndex, run[0].length, 1, colors[run[0][0]]);
  });
  return drawn;
}

const arrow = (writes, width, color) => {
  const left = writes ? ARROW.writeLeft : width - ARROW.readFromRight;
  return polygon([[left, ARROW.top], [left, ARROW.top + ARROW.height], [left + ARROW.width, ARROW.top + ARROW.height / 2]], color);
};

const frame = (width, border, color) => rect(0, 0, width, NODE_HEIGHT, color) + rect(border, border, width - 2 * border, NODE_HEIGHT - 2 * border, INTERIOR_COLOR);

const label = (text, left, color) =>
  `<text class="global-variable-text" x="${f2(left)}" y="${TEXT_BASELINE}" font-size="${FONT_SIZE}" fill="${color}">${escapeText(text)}</text>`;

/** The node's picture: `box` is its box; `cat` finds its global, whose item gives the type. */
export function globalVariableBody(node, box, cat) {
  const writes = writesItsItem(node);
  const color = globalVariableColor(cat, node);
  const globeLeft = writes ? GLOBE.writeLeft : GLOBE.readLeft;
  const wash = globalState(cat, node) === GLOBAL_STATES.MISSING;
  const drawn = frame(box.ancho, writes ? WRITE_BORDER : READ_BORDER, color) + arrow(writes, box.ancho, color) + globe(globeLeft, wash) + label(globalText(node), globeLeft + GLOBE.side + TEXT_GAP, color);
  return `<svg class="formato global-variable" viewBox="0 0 ${f2(box.ancho)} ${f2(box.alto)}" shape-rendering="crispEdges">${drawn}</svg>`;
}
