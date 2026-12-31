// Maps and sets on the Block Diagram (DT-179): their wire, their constants and the terminals of their controls and indicators. Sizes, places and
// colours measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-31-collections-look.md §3 to §5); the drawings are ours.

import { aspecto, elementoPorDefecto, isMap } from "../../../core/model/types.ts";
import type { DataType, MapType, SetType } from "../../../core/model/types.ts";
import { escapeHtml } from "../common/escape-html.ts";
import { terminalPanelCompacto, terminalPanelIcono } from "../common/glyphs.mjs";
import { valueText } from "../common/value-text.ts";

type CollectionType = SetType | MapType;
interface Rectangle { x: number; y: number; width: number; height: number }

const WHITE = "#ffffff";
const INK = "#000000";

// ——— The wire ———

/** The three rows of the wire, `####.#.#`, `...#...#` and `.#.#####`: the dashes of each and how far into them it begins. An array's has the middle one twice. */
const OUTER_TOP = { dashes: "4 1 1 1 1 0", offset: 0 };
const MIDDLE = { dashes: "1 3", offset: 1 };
const OUTER_BOTTOM = { dashes: "1 1 5 1", offset: 7 };

/** The strokes of a wire along `points`, as SVG has them. Where the pattern begins on LabVIEW's wire is not known. */
export function wireStrokes(points: string, color: string, isArray: boolean): string {
  const rows = isArray ? [OUTER_TOP, MIDDLE, MIDDLE, OUTER_BOTTOM] : [OUTER_TOP, MIDDLE, OUTER_BOTTOM];
  const stroke = (attributes: string) => `<polyline points="${points}" ${attributes} shape-rendering="crispEdges"/>`;
  return stroke(`stroke="${WHITE}" stroke-width="${rows.length}"`) + rows.map(({ dashes, offset }, row) => {
    const shift = row - (rows.length - 1) / 2;
    return stroke(`transform="translate(${shift} ${shift})" stroke="${color}" stroke-width="1" stroke-dasharray="${dashes}" stroke-dashoffset="${offset}"`);
  }).join("");
}

// ——— The constants ———

const MAP_SIZE = { ancho: 51, alto: 66 };
const SET_SIZE = { ancho: 42, alto: 66 };
/** What they show: the first element, or the first key and its value. */
const ELEMENT_PLACE: Rectangle = { x: 6, y: 25, width: 15, height: 20 };
const KEY_PLACE: Rectangle = { x: 6, y: 25, width: 16, height: 21 };
const VALUE_PLACE: Rectangle = { x: 31, y: 25, width: 15, height: 21 };
/** The box of the elements begins here, under the count. */
const ELEMENTS_TOP = 22;
const COUNT_BASELINE = 12;
const TEXT_SIZE = 10;
const COUNT_SIZE = 9;
const SCROLLBAR = { y: 46, height: 15, button: 10 };
/** The grey arrow between a key and its value. */
const ARROW = { x: 23, y: 32, width: 6, height: 6 };
const GREY = { text: "#a0a0a0", arrow: "#808080", face: "#d9d9d9", shadow: "#595959", trough: "#eeeeee" };

export const constantSize = (type: CollectionType) => (isMap(type) ? MAP_SIZE : SET_SIZE);

/** The places of a constant or a panel object that hold a type each. */
export type Place = "element" | "key" | "value";
const placesOf = (type: CollectionType): [Place, DataType, Rectangle][] =>
  isMap(type) ? [["key", type.map.key, KEY_PLACE], ["value", type.map.value, VALUE_PLACE]] : [["element", type.set, ELEMENT_PLACE]];

/** The place at (x, y) from the constant's corner, or undefined. */
export function placeAt(type: CollectionType, x: number, y: number): Place | undefined {
  return placesOf(type).find(([, , place]) => x >= place.x && x < place.x + place.width && y >= place.y && y < place.y + place.height)?.[0];
}

const rectangle = ({ x, y, width, height }: Rectangle, fill: string, color: string) => `<rect x="${x + 0.5}" y="${y + 0.5}" width="${width - 1}" height="${height - 1}" fill="${fill}" stroke="${color}"/>`;
/** Two lines with a white one between them. */
const doubleFrame = (width: number, top: number, bottom: number, color: string) => [0, 2].map((inset) => rectangle({ x: inset, y: top + inset, width: width - 2 * inset, height: bottom - top - 2 * inset }, WHITE, color)).join("");

function scrollbar(width: number): string {
  const { y, height, button } = SCROLLBAR;
  const [left, right] = [6, width - 6 - button];
  const middle = y + height / 2;
  const arrow = (tip: number, back: number) => `<path d="M${tip} ${middle}L${back} ${middle - 3}V${middle + 3}Z" fill="${GREY.shadow}"/>`;
  return rectangle({ x: left, y, width: width - 12, height }, GREY.trough, GREY.face) +
    [left, right].map((x) => rectangle({ x, y, width: button, height }, GREY.face, GREY.shadow)).join("") + arrow(left + 3, left + 7) + arrow(right + 7, right + 3);
}

/** A constant: it is empty, so its places are greyed, each with the default of its type (measured). */
export function constantBody(type: CollectionType, separator: string | undefined): string {
  const { ancho: width, alto: height } = constantSize(type);
  const places = placesOf(type).map(([place, held, box]) => {
    const text = held === "void" ? "" : valueText(held, elementoPorDefecto(held), { separador: separator });
    const shown = `<text x="${box.x + box.width - 3}" y="${box.y + box.height / 2}" text-anchor="end" dominant-baseline="central" font-size="${TEXT_SIZE}" fill="${GREY.text}">${escapeHtml(text)}</text>`;
    return `<svg x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" viewBox="${box.x} ${box.y} ${box.width} ${box.height}" data-place="${place}">` +
      `<g opacity="0.4">${rectangle(box, WHITE, held === "void" ? GREY.shadow : aspecto(held).color)}</g>${shown}</svg>`;
  }).join("");
  const color = aspecto(type).color;
  const arrow = isMap(type) ? `<path d="M${ARROW.x} ${ARROW.y}V${ARROW.y + ARROW.height}L${ARROW.x + ARROW.width} ${ARROW.y + ARROW.height / 2}Z" fill="${GREY.arrow}"/>` : "";
  return `<svg class="collection-constant" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">${doubleFrame(width, 0, height, color)}` +
    `<text x="5" y="${COUNT_BASELINE}" dominant-baseline="central" font-size="${COUNT_SIZE}" fill="${INK}">Size: 0</text>` +
    `<path d="M2 ${ELEMENTS_TOP + 0.5}H${width - 2}" stroke="${color}"/>${places}${arrow}${scrollbar(width)}</svg>`;
}

// ——— The terminals ———

const GLYPH_FRAME = "#444444";
const RAISED = { face: WHITE, edge: "#888888" };
const raisedBox = (x: number, y: number, width: number, height: number) => `<rect x="${x + 0.5}" y="${y + 0.5}" width="${width}" height="${height}" fill="${RAISED.face}" stroke="${RAISED.edge}"/>`;

/** What the 38 x 38 terminal has in the middle: the two boxes of a map with a triangle between them, or the one of a set in braces. */
const panelDrawing = (type: CollectionType) =>
  isMap(type)
    ? `<rect x="6.5" y="11.5" width="24" height="13" fill="${WHITE}" stroke="${GLYPH_FRAME}"/>${raisedBox(8, 14, 7, 7)}${raisedBox(21, 14, 7, 7)}<path d="M17 15V21L20 18Z" fill="${INK}"/>`
    : `<rect x="6.5" y="9.5" width="24" height="17" fill="${WHITE}" stroke="${GLYPH_FRAME}"/>${raisedBox(15, 14, 7, 7)}<path d="M12 12Q10 12 10 14V16.5L8.5 18L10 19.5V22Q10 24 12 24M25 12Q27 12 27 14V16.5L28.5 18L27 19.5V22Q27 24 25 24" fill="none" stroke="${INK}"/>`;

/** The small mark in the type's colour, 13 x 6 about (x, y): a ring that points to a box, or two dots in braces. */
function mark(type: CollectionType, x: number, y: number): string {
  const { color } = aspecto(type);
  if (isMap(type)) return `<circle cx="${x - 4}" cy="${y}" r="2" fill="none" stroke="${color}"/><path d="M${x - 1} ${y - 2}V${y + 2}L${x + 1} ${y}Z" fill="${color}"/><rect x="${x + 2.5}" y="${y - 2}" width="3.5" height="4" fill="none" stroke="${color}"/>`;
  return `<path d="M${x - 4} ${y - 3}H${x - 5.5}V${y + 3}H${x - 4}M${x + 4} ${y - 3}H${x + 5.5}V${y + 3}H${x + 4}" fill="none" stroke="${color}"/><rect x="${x - 2.5}" y="${y - 1}" width="2" height="2" fill="${color}"/><rect x="${x + 0.5}" y="${y - 1}" width="2" height="2" fill="${color}"/>`;
}

const PATCH_SHARES = { fill: 0.7, edge: 0.3 };
const lighter = (color: string, whiteShare: number) => `color-mix(in srgb, ${color}, white ${whiteShare * 100}%)`;

export function terminal(type: CollectionType, isControl: boolean, isCompact: boolean): string {
  const { color } = aspecto(type);
  const withMark = (glyph: string, x: number, y: number) => glyph.replace(/<\/svg>$/, `${mark(type, x, y)}</svg>`);
  if (!isCompact) return withMark(terminalPanelIcono(isControl, color, "", panelDrawing(type)), 19, 33);
  return withMark(terminalPanelCompacto(isControl, color, "", { fill: lighter(color, PATCH_SHARES.fill), edge: lighter(color, PATCH_SHARES.edge) }), isControl ? 13 : 19, 8);
}
