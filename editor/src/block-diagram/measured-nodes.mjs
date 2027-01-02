// The nodes whose size and terminals were measured one by one, on the diagram: those of Programming ▸ Array that came with DT-154 (labview-captures/reports/2026-12-25-array-rest.md
// §A) and those of String, Comparison and Timing (string-node-places.mjs, time-node-places.mjs), and how those of variable rows grow. LabVIEW 2026 Q3 for Linux.

import { canAddRow, canRemoveRow, growingRows, rowCount, rowOfPort, withRowAdded, withRowCount, withRowRemoved } from "../../../core/model/growing-rows.ts";
import { COLLECTION_NODES } from "./collection-node-places.ts";
import * as CS from "./cluster-size-dialog.mjs";
import { DIALOG_NODES } from "./dialog-node-places.ts";
import { ERROR_NODES } from "./error-node-places.mjs";
import { EVENT_NODES, REGISTER_NODE, registerPlaces } from "./event-node-places.ts";
import { errorRingPlaces, isErrorRing } from "./error-ring-node.mjs";
import { REFERENCE_FUNCTION_NODES } from "./ovi-reference-nodes.ts";
import { PRIMITIVE_NODES } from "./primitive-places.ts";
import { STRING_NODES } from "./string-node-places.mjs";
import { TIME_NODES } from "./time-node-places.mjs";

/** The nodes whose terminals were measured one by one, each a rectangle. */
const PLACED_NODES = { ...PRIMITIVE_NODES, ...STRING_NODES, ...TIME_NODES, ...ERROR_NODES, ...DIALOG_NODES, ...EVENT_NODES, ...COLLECTION_NODES, ...REFERENCE_FUNCTION_NODES };

const WIDTH = 32;
const HALF = WIDTH / 2;
const QUARTER = WIDTH / 4;
/** The height of a row of the nodes that grow, and of a cell of the panes of four rows. */
export const ROW_HEIGHT = 8;
const HANDLE_SIZE = 6;

/** A column of terminals: how wide it is and how high each one, from `top` down; the last one takes what is left of the node. */
const column = (width, ...heights) => ({ width, heights, top: 0 });
const whole = (width = HALF) => column(width, null);
/** The cells of a pane of four rows that a function uses, the rest empty: their rows. */
const cells = (...rows) => ({ width: QUARTER, rows });

/** The nodes of one size: the size and the columns of inputs and outputs. */
const FIXED = {
  "transpose-2d-array": { size: [32, 25], in: whole(), out: whole() },
  "interpolate-1d-array": { size: [32, 32], in: column(HALF, 16, 16), out: whole() },
  "threshold-1d-array": { size: [32, 32], in: column(HALF, 11, 10, 11), out: whole() },
  "array-to-cluster": { size: [25, 11], in: whole(12), out: whole(13) },
  "cluster-to-array": { size: [25, 11], in: whole(12), out: whole(13) },
  "sort-2d-array": { size: [32, 32], in: cells(0, 1, 2), out: cells(0, 2) },
  "shuffle-1d-array": { size: [32, 32], in: { ...column(HALF, 10), top: 11 }, out: { ...column(HALF, 10), top: 11 } },
  "shuffle-2d-array": { size: [32, 32], in: { ...column(HALF, 10), top: 11 }, out: { ...column(HALF, 10), top: 11 } },
  "remove-duplicates-from-1d-array": { size: [32, 32], in: cells(0), out: cells(0) },
  "search-unsorted-1d-array": { size: [32, 32], in: cells(0, 1, 2), out: cells(1) },
  "search-sorted-1d-array": { size: [32, 32], in: cells(0, 1), out: cells(0, 1) },
  "insert-into-sorted-array": { size: [32, 32], in: cells(0, 1), out: cells(0) },
};

/** The nodes that grow: the height over the rows, that of a row where it is not one terminal, the width where it is not 32, and which side has them, or the `places` of its terminals; the first row of Reshape Array is under its array. */
const GROWING = {
  "reshape-array": { over: 19, columns: (count) => ({ in: column(HALF, 18, ...Array(count).fill(ROW_HEIGHT)), out: whole() }) },
  "interleave-1d-arrays": { over: 1, columns: (count) => ({ in: column(HALF, ...Array(count).fill(ROW_HEIGHT)), out: whole() }) },
  "decimate-1d-array": { over: 1, columns: (count) => ({ in: whole(), out: column(HALF, ...Array(count).fill(ROW_HEIGHT)) }) },
  // A row of Build Map is a key and its value (labview-captures/reports/2026-12-31-collections.md).
  "build-map": { over: 1, row: 2 * ROW_HEIGHT, columns: (count) => ({ in: column(HALF, ...Array(2 * count).fill(ROW_HEIGHT)), out: whole() }) },
  "build-set": { over: 1, columns: (count) => ({ in: column(HALF, ...Array(count).fill(ROW_HEIGHT)), out: whole() }) },
  "register-for-events": { over: REGISTER_NODE.sourceTop + 1, row: REGISTER_NODE.sourceRow, width: REGISTER_NODE.width, places: registerPlaces, hasHeader: true },
  "match-regular-expression": { over: STRING_NODES["match-regular-expression"].size[1] },
};
/** The terminal of a submatch: its left side and its width; the first is under error out. */
const SUBMATCH = { x: 23, width: 9, top: 40 };

export const hasMeasuredTerminals = (node) => node.tipo in FIXED || node.tipo in GROWING || node.tipo in PLACED_NODES || isErrorRing(node);
export const isGrowing = (node) => node?.tipo in GROWING;

/** How many rows a node that grows has. */
export const rowsOf = (node, cat) => rowCount(cat, node);
const rowHeight = (node) => GROWING[node.tipo].row ?? ROW_HEIGHT;

export function growingNodeSize(node, cat) {
  if (!isGrowing(node)) return { ancho: FIXED[node.tipo].size[0], alto: FIXED[node.tipo].size[1] };
  return { ancho: GROWING[node.tipo].width ?? WIDTH, alto: GROWING[node.tipo].over + rowHeight(node) * rowCount(cat, node) };
}

/** The top and the height of each terminal of a column, in a node `height` high. */
function spans(side, height) {
  if (side.rows) return side.rows.map((row) => [row * ROW_HEIGHT, ROW_HEIGHT]);
  let top = side.top;
  return side.heights.map((own) => {
    const span = [top, own ?? height];
    top += span[1];
    return span;
  });
}

/** Where LabVIEW has the terminals of one side, [x, y, width, height] from the node's corner. */
export function terminalPlaces(node, dir, box, cat) {
  if (isErrorRing(node)) return errorRingPlaces(node, dir, box);
  if (node.tipo in PLACED_NODES) {
    const fixed = PLACED_NODES[node.tipo][dir];
    const isSubmatches = dir === "out" && isGrowing(node);
    return isSubmatches ? [...fixed, ...Array.from({ length: rowCount(cat, node) }, (_, row) => [SUBMATCH.x, SUBMATCH.top + row * ROW_HEIGHT, SUBMATCH.width, ROW_HEIGHT])] : fixed;
  }
  if (GROWING[node.tipo]?.places) return GROWING[node.tipo].places(rowCount(cat, node))[dir];
  const columns = isGrowing(node) ? GROWING[node.tipo].columns(rowCount(cat, node)) : FIXED[node.tipo];
  const { width } = columns[dir];
  return spans(columns[dir], box.alto).map(([top, height]) => [dir === "in" ? 0 : box.ancho - width, top, width, height]);
}

/**
 * Where the wire of a terminal ends: at the side of the node it touches, the top or the bottom one only when it touches no other. `nodeWidth` is the one the
 * terminals were measured in; the drawing's may be a pixel more (an Add's triangle), and the wire ends at the drawing.
 */
function wireEnd(dir, [x, y, width, height], box, nodeWidth) {
  const touchesSide = dir === "in" ? x === 0 : x + width >= nodeWidth;
  if (touchesSide) return { x: dir === "in" ? 0 : box.ancho, y: y + height / 2 };
  return y > 0 ? { x: x + width / 2, y: box.alto, side: "bottom" } : { x: x + width / 2, y: 0, side: "top" };
}

/** How much of the node's width the terminals of a side take, as in every other node (diagram-view.mjs `terminalZoneWidth`): what is left in the middle is what is grabbed to move it. */
const PRESSED_WIDTH = 0.36;
const PRESSED_HEIGHT = 8;
/** What a terminal over or under a low node leaves of its height, to grab it by. */
const FREE_HEIGHT = 3;

/** The part of a terminal that starts a wire: the one next to the edge its wire ends at, or all of a row of a node that is moved by its header. */
function pressZone([x, y, width, height], side, box, isWholeRow) {
  if (side) {
    const alto = Math.min(PRESSED_HEIGHT, (box.alto - FREE_HEIGHT) / 2);
    return { x: box.x + x, y: side === "top" ? box.y : box.y + box.alto - alto, ancho: width, alto };
  }
  const ancho = isWholeRow ? width : Math.min(width, box.ancho * PRESSED_WIDTH);
  return { x: x === 0 ? box.x : box.x + box.ancho - ancho, y: box.y + y, ancho, alto: height };
}

/** The terminals as the editor wants them (see `terminales` in diagram-view.mjs). */
export function measuredTerminals(node, box, cat) {
  const ports = cat.puertos(node);
  const nodeWidth = (!isGrowing(node) && PLACED_NODES[node.tipo]?.size[0]) || box.ancho;
  return ["in", "out"].flatMap((dir) =>
    terminalPlaces(node, dir, box, cat).map((zone, index) => {
      const { name, label } = ports[dir][index];
      const [x, y, ancho, alto] = zone;
      const { side, ...end } = wireEnd(dir, zone, box, nodeWidth);
      const pressed = pressZone(zone, side, box, !!GROWING[node.tipo]?.hasHeader && ancho === box.ancho);
      return { puerto: name, etiqueta: label, dir, ...(side ? { lado: side } : {}), x: box.x + end.x, y: box.y + end.y, zona: pressed, zonas: [pressed], centro: { x: box.x + x + ancho / 2, y: box.y + y + alto / 2 } };
    }),
  );
}

// ——— Growing ———

/** The handles of a node that grows: Reshape Array's under it, where its sizes are, and the others' above too. */
export function growthHandles(node, box) {
  const middle = box.ancho / 2 - HANDLE_SIZE / 2;
  const below = { side: "abajo", x: middle, y: box.alto - HANDLE_SIZE / 2 };
  return node.tipo === "reshape-array" ? [below] : [{ side: "arriba", x: middle, y: -HANDLE_SIZE / 2 }, below];
}

/** The diagram with the node stretched by `side` over `dy` from how it was in `g`; stretched from above it keeps its bottom where it was. */
export function stretchedNode(g, cat, id, side, dy) {
  const node = g.nodos.find((candidate) => candidate.id === id);
  const fromAbove = side === "arriba";
  const steps = Math.round(dy / rowHeight(node)) * (fromAbove ? -1 : 1);
  const grown = withRowCount(g, cat, id, rowCount(cat, node) + steps, fromAbove);
  if (!fromAbove) return grown;
  const added = rowCount(cat, grown.nodos.find((candidate) => candidate.id === id)) - rowCount(cat, node);
  return { ...grown, nodos: grown.nodos.map((candidate) => (candidate.id === id ? { ...candidate, y: candidate.y - added * rowHeight(node) } : candidate)) };
}

// ——— Menus ———

export const ROWS_MENU = { "reshape-array": "context.reshape-array-size", "interleave-1d-arrays": "context.interleave-1d-arrays-input", "decimate-1d-array": "context.decimate-1d-array-output", "register-for-events": "context.register-for-events-source" };
export const ARRAY_TO_CLUSTER_MENU = "context.array-to-cluster";
const [ADD_ROWS, REMOVE_ROWS] = [["add-dimension", "add-input", "add-output", "add-element"], ["remove-dimension", "remove-input", "remove-output", "remove-element"]];
const CLUSTER_SIZE_ROW = `${ARRAY_TO_CLUSTER_MENU}.cluster-size`;

/** The menu of the node right-clicked on `port`, or none when it is that of any function. */
export function menuRoot(node, port, cat) {
  if (node.tipo === "array-to-cluster") return ARRAY_TO_CLUSTER_MENU;
  return node.tipo in ROWS_MENU && rowOfPort(growingRows(cat, node), port) !== undefined ? ROWS_MENU[node.tipo] : null;
}

const endsIn = (id, names) => names.some((name) => id.endsWith(`.${name}`));
const isRowsMenu = (d) => Object.values(ROWS_MENU).includes(d.menu?.raiz);

/** What a row of these menus does, as the new state; null when it is not one of them. */
export function menuCommand(d, id, cat) {
  if (id === CLUSTER_SIZE_ROW) return { ...d, menu: null, clusterSizeDialog: CS.open(d.g.nodos.find((node) => node.id === d.menu.nodo)) };
  if (!isRowsMenu(d)) return null;
  const change = endsIn(id, ADD_ROWS) ? withRowAdded : endsIn(id, REMOVE_ROWS) ? withRowRemoved : null;
  return change && { ...d, menu: null, g: change(d.g, cat, d.menu.nodo, d.menu.puerto) };
}

/** The rows that do nothing now: Remove on the only row, greyed, and Add Dimension on a shape of as many as Solder has, which says so. */
export function menuVariants(d, cat) {
  if (!isRowsMenu(d)) return {};
  const node = d.g.nodos.find((candidate) => candidate.id === d.menu.nodo);
  const ofMenu = (rows) => rows.map((row) => `${d.menu.raiz}.${row}`);
  return {
    desactivados: new Set(canRemoveRow(cat, node) ? [] : ofMenu(REMOVE_ROWS)),
    redirigidos: new Map(canAddRow(cat, node) ? [] : ofMenu(ADD_ROWS).map((row) => [row, "context.array-dimensions-limit"])),
  };
}
