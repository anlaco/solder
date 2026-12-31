// The stacked elements of a shift register on the diagram (DT-149): size, handles, menu rows and stretching. Measured in LabVIEW
// 2026 Q3 (labview-captures/reports/2026-12-24-stacked-shift-registers.md, local evidence never committed). Pure functions of a
// graph, like the other editing modules.

import * as Gr from "../../../core/model/graph.ts";
import { insertElements, isElementWired, removeElement } from "../../../core/model/shift-register-elements.ts";
import { SHIFT_REGISTER_LEFT, SHIFT_REGISTER_RIGHT, registerElements } from "../../../core/model/shift-register.ts";

/** Each element is a box of its own, with its border and its arrow (Q8). */
export const ELEMENT_SIZE = [16, 12];
const [ELEMENT_WIDTH, ELEMENT_HEIGHT] = ELEMENT_SIZE;
const HANDLE_SIZE = 6;
const MENU_ROOT = "context.shift-register";
const row = (name) => `${MENU_ROOT}.${name}`;

const nodeOf = (g, id) => g.nodos.find((node) => node.id === id);
export const isLeftRegister = (node) => node?.tipo === SHIFT_REGISTER_LEFT;
const isRegister = (node) => isLeftRegister(node) || node?.tipo === SHIFT_REGISTER_RIGHT;

/** The left terminal of the pair that `node`, either of the two, belongs to. */
const leftOfPair = (g, node) => (isLeftRegister(node) ? node : nodeOf(g, node.config.par));

/** The size of a left terminal, or undefined for any other node. */
export const registerSize = (node) => (isLeftRegister(node) ? [ELEMENT_WIDTH, ELEMENT_HEIGHT * registerElements(node)] : undefined);

/** The handles, centred on the top and the bottom edges (Q6), in the coordinates of the terminal's box. */
export const registerHandles = (node) => {
  const x = (ELEMENT_WIDTH - HANDLE_SIZE) / 2;
  return [{ side: "arriba", x, y: -HANDLE_SIZE / 2 }, { side: "abajo", x, y: registerSize(node)[1] - HANDLE_SIZE / 2 }];
};

/** Both terminals of the pair moved down by `dy`: the right one stays beside the first element (Q8). */
const movedPair = (g, left, dy) => ({ ...g, nodos: g.nodos.map((node) => (node.id === left.id || node.id === left.config.par ? { ...node, y: node.y + dy } : node)) });

/** The element under a click at height `y`; on the right terminal, the last (Q5: its rows act on the bottom of the stack). */
function elementAt(node, left, y) {
  const last = registerElements(left) - 1;
  if (!isLeftRegister(node) || y === undefined) return last;
  return Math.max(0, Math.min(last, Math.floor((y - node.y) / ELEMENT_HEIGHT)));
}

/** The rows greyed by how many elements there are: Remove Element with one, Replace with Feedback Node with more (Q5, Q7). */
export function menuVariants(d) {
  const left = leftOfPair(d.g, nodeOf(d.g, d.menu.nodo));
  return { desactivados: new Set([row(registerElements(left) === 1 ? "remove-element" : "replace-with-feedback-node")]) };
}

/** Remove All takes the whole register off, the right terminal too, and leaves every wire broken (measured, reports/2026-12-24-elementary-math.md §6). */
const withoutRegister = (g, left, placeOf) => Gr.borrarDejandoCables(g, [left.id, left.config.par], placeOf);

/** What Add Element, Remove Element and Remove All do, as the new state; null when `id` is another row. `placeOf` gives a terminal's place for a wire that loses it. */
export function menuCommand(d, id, placeOf) {
  const node = d.menu && nodeOf(d.g, d.menu.nodo);
  if (!isRegister(node) || ![row("add-element"), row("remove-element"), row("remove-all")].includes(id)) return null;
  const left = leftOfPair(d.g, node);
  if (id === row("remove-all")) return { ...d, menu: null, seleccion: [], g: withoutRegister(d.g, left, placeOf) };
  const element = elementAt(node, left, d.menu.en?.y);
  if (id === row("add-element")) return { ...d, menu: null, g: insertElements(d.g, left.id, element + 1) };
  if (registerElements(left) === 1) return null;
  const removed = removeElement(d.g, left.id, element, placeOf);
  // The elements below the first do not move when it goes: the pair starts one lower.
  return { ...d, menu: null, g: element === 0 ? movedPair(removed, left, ELEMENT_HEIGHT) : removed };
}

/**
 * The graph of a stretch of the terminal `leftId` by its `side` over `dy` pixels: one element more for each whole height, or
 * fewer, but never one that is wired nor the only one (Q6). By the top, the new ones are the most recent; taking them off by the top
 * was not measured and does the same as the bottom.
 */
export function stretched(g, leftId, side, dy) {
  const byTop = side === "arriba";
  const wanted = Math.round((byTop ? -dy : dy) / ELEMENT_HEIGHT);
  if (wanted > 0) {
    const grown = insertElements(g, leftId, byTop ? 0 : registerElements(nodeOf(g, leftId)), wanted);
    return byTop ? movedPair(grown, nodeOf(g, leftId), -wanted * ELEMENT_HEIGHT) : grown;
  }
  let shrunk = g;
  for (let removed = 0; removed < -wanted; removed++) {
    const left = nodeOf(shrunk, leftId);
    const end = byTop ? 0 : registerElements(left) - 1;
    if (registerElements(left) === 1 || isElementWired(shrunk, leftId, end)) break;
    shrunk = removeElement(shrunk, leftId, end);
    if (byTop) shrunk = movedPair(shrunk, left, ELEMENT_HEIGHT);
  }
  return shrunk;
}
