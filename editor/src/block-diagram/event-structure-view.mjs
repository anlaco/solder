// The picture and the measures of the Event Structure (DT-146): its frame, its Event Timeout terminal, the names of its
// cases and the event data node. Measured at 1:1 in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-22-event-structure-look-dialog.md); the shapes are drawn anew. Pure, no DOM.
//
// Not measured, and decided here: the colours of the rows' texts, which are their types' (seen by eye), and how the
// width of a row's text becomes whole pixels.

import { EVENT_DATA_NODE, EVENT_FILTER_NODE, EVENT_STRUCTURE, EVENT_TIMEOUT_TERMINAL, caseNames, eventFrames, dataRowPort, offeredFilterItems, offeredItems, frameOfDataNode, shownItems } from "../../../core/model/event-structure.ts";
import { EVENT_REGISTRATION_TERMINAL, itemLabel } from "../../../core/model/dynamic-events.ts";
import { registeredSourcesIn, registrationTerminalOf } from "../../../core/model/graph.ts";
import { COLORES, aspecto } from "../../../core/model/types.ts";
import { DYNAMIC_TERMINAL_TOP } from "../../../core/model/event-structure-edits.ts";
import { bolt } from "../common/event-glyphs.ts";
import { escapeText } from "./control-references.mjs";

export const isEventStructure = (node) => node?.tipo === EVENT_STRUCTURE;
/** The terminals on its border, which stay where they are: Event Timeout and the dynamic one. */
export const isEventTerminal = (node) => [EVENT_TIMEOUT_TERMINAL, EVENT_REGISTRATION_TERMINAL].includes(node?.tipo);
export const isEventDataNode = (node) => node?.tipo === EVENT_DATA_NODE;
export const isEventFilterNode = (node) => node?.tipo === EVENT_FILTER_NODE;
/** The two nodes that hang from a case's inner line: what its events carry, and what it answers. */
export const isEventNode = (node) => isEventDataNode(node) || isEventFilterNode(node);

/** The frame: 1 px black, 7 of diagonal stripes and 1 black. */
export const FRAME_WIDTH = 9;
export const TIMEOUT_TERMINAL_SIZE = [14, 15];
/** A dynamic event terminal: one on each side. */
export const DYNAMIC_TERMINAL_SIZE = [14, 12];
export { DYNAMIC_TERMINAL_TOP };
/** The event data node hangs from the frame's inner black line. */
export const DATA_NODE_INSET = 8;

// The colours are the theme's; Old School's are the ones measured.
const LINE = "var(--structure-line)";
const STRIPES = { light: "var(--event-structure-stripe-light)", dark: "var(--event-structure-stripe-dark)", width: 9 };

const svg = (width, height, body, className) =>
  `<svg class="${className}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${body}</svg>`;
const pixels = (x, y, width) => `M${x},${y}h${width}v1h-${width}z`;

/** The dark pixels of the tile of stripes, which lean as "/": those whose x + y is in the second half of the period. */
function stripesTile() {
  const period = 2 * STRIPES.width;
  return Array.from({ length: period }, (_, y) => {
    const start = (STRIPES.width - (y % period) + period) % period;
    const first = Math.min(STRIPES.width, period - start);
    return pixels(start, y, first) + (first < STRIPES.width ? pixels(0, y, STRIPES.width - first) : "");
  }).join("");
}

/** The frame of an Event Structure of `width` x `height`. */
export function eventFrame(width, height) {
  const period = 2 * STRIPES.width;
  const tile = `<pattern id="event-structure-stripes" patternUnits="userSpaceOnUse" width="${period}" height="${period}"><rect width="${period}" height="${period}" fill="${STRIPES.light}"/><path d="${stripesTile()}" fill="${STRIPES.dark}"/></pattern>`;
  const inner = FRAME_WIDTH - 1;
  const ring = (inset) => `<rect x="${inset + 0.5}" y="${inset + 0.5}" width="${width - 2 * inset - 1}" height="${height - 2 * inset - 1}" fill="none" stroke="${LINE}"/>`;
  const band = `M1,1H${width - 1}V${height - 1}H1Z M${inner},${inner}V${height - inner}H${width - inner}V${inner}Z`;
  return svg(width, height, `<defs>${tile}</defs><path d="${band}" fill="url(#event-structure-stripes)" fill-rule="evenodd"/>${ring(0)}${ring(inner)}`, "marco-bucle");
}

const REGISTRATION_COLOR = COLORES.path;
const TIMEOUT_COLOR = aspecto("i32").color;
const TERMINAL_FILL = "var(--structure-terminal-fill)";
/** An hourglass of our own in the 10 x 11 px inside the terminal: the width of each of its rows. */
const HOURGLASS_ROWS = [8, 6, 6, 4, 2, 2, 4, 6, 8];

/** The Event Timeout terminal: a 2 px blue border and an hourglass, the same wired or not. */
export function timeoutTerminal() {
  const [width, height] = TIMEOUT_TERMINAL_SIZE;
  const glass = HOURGLASS_ROWS.map((row, index) => pixels((width - row) / 2, 3 + index, row)).join("");
  return svg(width, height, `<rect width="${width}" height="${height}" fill="${TIMEOUT_COLOR}"/><rect x="2" y="2" width="${width - 4}" height="${height - 4}" fill="${TERMINAL_FILL}"/><path d="${glass}" fill="${TIMEOUT_COLOR}"/>`, "terminal-selector");
}

/** The dynamic event terminal, of a registration's teal: an event and a plus, the same wired or not and on both sides (measured). */
export function dynamicTerminal() {
  const [width, height] = DYNAMIC_TERMINAL_SIZE;
  const plus = `<path d="M7.5,5.5h4M9.5,3.5v4" stroke="${REGISTRATION_COLOR}" fill="none"/>`;
  return svg(width, height, `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="${TERMINAL_FILL}" stroke="${REGISTRATION_COLOR}"/>${bolt(2, 2, 8, REGISTRATION_COLOR)}${plus}`, "terminal-selector");
}

/** The dynamic terminal of the right side, drawn with its structure while the left one is shown: it takes no wire yet (DT-185). */
export function rightDynamicTerminal(graph, structure) {
  if (!registrationTerminalOf(graph, structure.id)) return "";
  const [width] = DYNAMIC_TERMINAL_SIZE;
  return `<div class="right-dynamic-terminal" style="position:absolute;left:${structure.tam.ancho - width}px;top:${DYNAMIC_TERMINAL_TOP}px">${dynamicTerminal()}</div>`;
}

/** What the registration wired to the Event Structure `id` is registered for, by the diagram's resolved types; none while they are not known. */
export const sourcesIn = (graph, id, types) => (types ? registeredSourcesIn(graph, id, types.entradas) : []);

/** The text of each case in the selector and its list: `[1] "a": Value Change`. */
export const caseTexts = (graph, structure, types) => caseNames(graph, eventFrames(structure), sourcesIn(graph, structure.id, types)).map((name, index) => `[${index}] ${name}`);

// ——— The event data node ———

export const ROW_HEIGHT = 16;
const GRIP_WIDTH = 9;
const TEXT_LEFT = GRIP_WIDTH + 3;
const TEXT_RIGHT = 3;
const TEXT_BASELINE = 12;
const NODE_LINE = "var(--event-data-node-line)";
const GRIP = { light: "var(--event-data-node-grip-light)", dark: "var(--event-data-node-grip-dark)" };
const PAPER = "var(--paper)";
/** The rows of a case with no event, or whose control is gone, are black (measured). */
const NO_TYPE_COLOR = "var(--structure-line)";
export const HANDLE_SIZE = 6;

export const rowOfPort = (port) => (/^row-\d+$/.test(port ?? "") ? Number(port.slice("row-".length)) : -1);

/** As wide as its longest item, a row of 16 px each and the line that closes the last one. */
export function dataNodeSize(node, measure) {
  const items = shownItems(node);
  return { ancho: Math.ceil(Math.max(...items.map((item) => measure(itemLabel(item))))) + TEXT_LEFT + TEXT_RIGHT, alto: items.length * ROW_HEIGHT + 1 };
}

/** One output a row, on the right edge: the row starts a wire, and the grip at its left moves the node. */
export function dataNodeTerminals(node, box) {
  return shownItems(node).map((item, row) => {
    const top = box.y + row * ROW_HEIGHT;
    const wire = { x: box.x + box.ancho, y: top + ROW_HEIGHT / 2 };
    return { puerto: dataRowPort(row), etiqueta: itemLabel(item), dir: "out", ...wire, zona: { x: box.x + GRIP_WIDTH, y: top, ancho: box.ancho - GRIP_WIDTH, alto: ROW_HEIGHT }, centro: wire };
  });
}

// ——— The event filter node: the same, mirrored on the right inner line (measured) ———

/** Its box: `x` in the graph is its right edge, so that it stays on the line whatever its text measures. */
export function filterNodeBox(node, measure) {
  const { ancho, alto } = dataNodeSize(node, measure);
  return { x: node.x - ancho, y: node.y, ancho, alto };
}

/** One input a row, on the left edge. */
export function filterNodeTerminals(node, box) {
  return shownItems(node).map((item, row) => {
    const top = box.y + row * ROW_HEIGHT;
    const wire = { x: box.x, y: top + ROW_HEIGHT / 2 };
    return { puerto: dataRowPort(row), etiqueta: item, dir: "in", ...wire, zona: { x: box.x, y: top, ancho: box.ancho - GRIP_WIDTH, alto: ROW_HEIGHT }, centro: wire };
  });
}

export function filterNodeBody(node, box, graph) {
  const offered = offeredFilterItems(frameOfDataNode(graph, node));
  return eventNodeBody(shownItems(node).map((item) => ({ item, type: offered.includes(item) ? "boolean" : undefined })), box, { gripAtRight: true });
}

export const dataNodeHandle = (box) => ({ x: box.ancho / 2 - HANDLE_SIZE / 2, y: box.alto - HANDLE_SIZE / 2 });

/** The picture of the node: `types` are the resolved types of the diagram, which colour each row. */
export function dataNodeBody(node, box, types, graph) {
  const offered = offeredItems(frameOfDataNode(graph, node), sourcesIn(graph, node.dentro, types));
  return eventNodeBody(shownItems(node).map((item, row) => ({ item, type: offered.includes(item) ? types?.salidas.get(`${node.id}.${dataRowPort(row)}`) : undefined })), box, { gripAtRight: false });
}

/** The rows `{ item, type }` with their grip at one side. */
function eventNodeBody(shown, { ancho: width, alto: height }, { gripAtRight }) {
  const [gripLeft, rowLeft] = gripAtRight ? [width - GRIP_WIDTH, 0] : [0, GRIP_WIDTH];
  const rows = shown.map(({ item, type }, row) => {
    const top = row * ROW_HEIGHT;
    return `<path d="${pixels(rowLeft, top, width - GRIP_WIDTH)}" fill="${NODE_LINE}"/><text class="local-variable-text" x="${rowLeft + TEXT_LEFT - GRIP_WIDTH}" y="${top + TEXT_BASELINE}" fill="${type === undefined ? NO_TYPE_COLOR : aspecto(type).color}">${escapeText(itemLabel(item))}</text>`;
  }).join("");
  // The grip: black at both sides and a darker bar in the middle, 2 px short of its ends (measured).
  const bar = (x, y, wide, tall, fill) => `<rect x="${x}" y="${y}" width="${wide}" height="${tall}" fill="${fill}"/>`;
  const grip = bar(gripLeft, 0, GRIP_WIDTH, height, LINE) + bar(gripLeft + 1, 1, GRIP_WIDTH - 2, height - 2, GRIP.light) + bar(gripLeft + 3, 2, 3, height - 4, GRIP.dark);
  const outline = `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="none" stroke="${NODE_LINE}"/>`;
  return `<svg class="formato event-data-node" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges"><rect width="${width}" height="${height}" fill="${PAPER}"/>${rows}${outline}${grip}</svg>`;
}
