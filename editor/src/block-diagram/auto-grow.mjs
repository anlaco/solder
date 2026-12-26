// Auto Grow (DT-166): a structure is never smaller than what it holds. After an edit it grows on the side that is short of room, and what was beyond that side goes further off, as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-26-auto-grow.md, local evidence never committed). Pure functions over the graph; who calls them puts the borders in place and routes the wires again.

import { fitRegions, isContextRegion, sameScope } from "../../../core/model/context-region.ts";
import { cambiarNodo, mover } from "../../../core/model/graph.ts";
import { overlaps } from "../../../core/model/make-room.ts";
import { drawnBoxes } from "./context-region-editing.mjs";
import { esEstructura, esFlat, esSecuencia, insideOfStructure, isHeldByStructure, marcosDe } from "./diagram-view.mjs";

/** A structure keeps 1 px more from the border of the one that holds it than a node does (measured: 7 and 6). */
const STRUCTURE_GAP = 1;
/** Inside a sequence what is held keeps 1 px from the border of its frame (measured: 6 from the edge at the sides and 10 above and below). */
const SEQUENCE_GAP = 1;
/** What is pushed ends 1 px beyond the new edge, and is in the way when it has less (measured). */
const PUSH_GAP = 1;

/** Does the structure grow by itself? It does unless its menu says no. */
export const growsByItself = (structure) => structure.config?.autoGrow !== false;

const nodeOf = (g, id) => g.nodos.find((node) => node.id === id);
const rectOf = ({ x, y, tam }) => ({ x, y, ancho: tam.ancho, alto: tam.alto });
const sameBox = (one, other) => one.x === other.x && one.y === other.y && one.ancho === other.ancho && one.alto === other.alto;

const membersOf = (g, id) => g.nodos.filter((node) => node.dentro === id && node.x !== undefined && !isHeldByStructure(node));

/** How far each side of the inside `inside` is from holding all of `boxes`: `{ left, right, top, bottom }`, 0 where there is room. */
function missingRoom(inside, boxes) {
  const short = (lengths) => Math.max(0, ...lengths.map(Math.ceil));
  return {
    left: short(boxes.map((box) => inside.x - box.x)),
    right: short(boxes.map((box) => box.x + box.ancho - (inside.x + inside.ancho))),
    top: short(boxes.map((box) => inside.y - box.y)),
    bottom: short(boxes.map((box) => box.y + box.alto - (inside.y + inside.alto))),
  };
}

/** The boxes a structure has to hold, each with the space it keeps round it; only those of the frame `frame` when it is given. */
function heldBoxes(g, structure, ctx, frame) {
  const { boxWithLabelOf } = drawnBoxes(ctx);
  return membersOf(g, structure.id)
    .filter((node) => frame === undefined || node.marco === frame)
    .map((node) => {
      const gap = (esEstructura(node, ctx) ? STRUCTURE_GAP : 0) + (esSecuencia(structure) ? SEQUENCE_GAP : 0);
      const { x, y, ancho, alto } = boxWithLabelOf(node, g);
      return { x: x - gap, y: y - gap, ancho: ancho + 2 * gap, alto: alto + 2 * gap };
    });
}

const framesOf = (structure) => marcosDe(structure).map((_, frame) => frame);

/** `g` with the structure `id` as large as it takes to hold what is in it. Its frames, in a Flat Sequence, each as wide as it takes. */
function withRoomForContents(g, id, ctx) {
  const structure = nodeOf(g, id);
  if (!esFlat(structure)) {
    const { left, right, top, bottom } = missingRoom(insideOfStructure(structure), heldBoxes(g, structure, ctx));
    if (!left && !right && !top && !bottom) return g;
    return cambiarNodo(g, id, (node) => ({ ...node, x: node.x - left, y: node.y - top, tam: { ancho: node.tam.ancho + left + right, alto: node.tam.alto + top + bottom } }));
  }
  return framesOf(structure).reduce((graph, frame) => withRoomInFrame(graph, id, frame, ctx), g);
}

/** The frame `frame` of the Flat Sequence `id` as wide as what it holds: to the right it moves the frames after it, and to the left those before it (measured). All the frames are of one height. */
function withRoomInFrame(g, id, frame, ctx) {
  const sequence = nodeOf(g, id);
  const { left, right, top, bottom } = missingRoom(insideOfStructure(sequence, frame), heldBoxes(g, sequence, ctx, frame));
  if (!left && !right && !top && !bottom) return g;
  const contentsWhere = (isMoved) => membersOf(g, id).filter((node) => isMoved(node.marco)).map((node) => node.id);
  const moved = mover(mover(g, contentsWhere((other) => other > frame), right, 0), contentsWhere((other) => other < frame), -left, 0);
  const widths = framesOf(sequence).map((other) => insideOfStructure(sequence, other).ancho + (other === frame ? left + right : 0));
  return cambiarNodo(moved, id, (node) => ({
    ...node,
    x: node.x - left,
    y: node.y - top,
    tam: { ancho: node.tam.ancho + left + right, alto: node.tam.alto + top + bottom },
    config: { ...node.config, marcos: marcosDe(node).map((own, other) => ({ ...own, ancho: widths[other] })) },
  }));
}

/** The sides of a rectangle as `{ near, far }` of a box: how far along the way out it begins and ends. */
const SIDES = [
  { name: "right", near: (box) => box.x, far: (box) => box.x + box.ancho, way: [1, 0] },
  { name: "bottom", near: (box) => box.y, far: (box) => box.y + box.alto, way: [0, 1] },
  { name: "left", near: (box) => -(box.x + box.ancho), far: (box) => -box.x, way: [-1, 0] },
  { name: "top", near: (box) => -(box.y + box.alto), far: (box) => -box.y, way: [0, -1] },
];

/**
 * `g` with what is beside the structure `id`, which was `before`, out of the way of its growth: the nearest object that would be covered ends 1 px beyond the new edge, and all that is beyond it on that side moves the same, whatever its
 * height (measured). What was already over the old edge is not moved, nor what is of another Context Region (a region pushes nothing, DT-164).
 */
function withNeighboursPushed(g, id, before, ctx) {
  const { boxWithLabelOf } = drawnBoxes(ctx);
  const structure = nodeOf(g, id);
  const after = rectOf(structure);
  const reach = { x: after.x - PUSH_GAP, y: after.y - PUSH_GAP, ancho: after.ancho + 2 * PUSH_GAP, alto: after.alto + 2 * PUSH_GAP };
  let pushed = g;
  for (const { near, far, way: [wayX, wayY] } of SIDES) {
    if (far(after) === far(before)) continue;
    const beyond = pushed.nodos
      .filter((node) => node.id !== id && node.x !== undefined && sameScope(node, structure) && node.region === structure.region && !isHeldByStructure(node))
      .map((node) => ({ id: node.id, box: boxWithLabelOf(node, pushed) }))
      .filter(({ box }) => near(box) >= far(before));
    const nearest = Math.min(...beyond.filter(({ box }) => overlaps(box, reach)).map(({ box }) => near(box)));
    if (nearest === Infinity) continue;
    const shift = Math.ceil(far(after) + PUSH_GAP - nearest);
    pushed = mover(pushed, beyond.filter(({ box }) => far(box) > nearest).map((one) => one.id), wayX * shift, wayY * shift);
  }
  return pushed;
}

const depthOf = (g, id) => {
  let depth = 0;
  for (let holder = nodeOf(g, id)?.dentro; holder; holder = nodeOf(g, holder)?.dentro) depth++;
  return depth;
};

/** The structures whose contents may no longer fit after an edit: those that hold an object that is new, has moved or has changed its size, and those told to grow again. */
function structuresTouched(before, after, ctx) {
  const { boxWithLabelOf } = drawnBoxes(ctx);
  const were = new Map(before.nodos.map((node) => [node.id, node]));
  const touched = new Set();
  for (const node of after.nodos) {
    const was = were.get(node.id);
    if (was === node) continue;
    if (esEstructura(node, ctx) && was && !growsByItself(was) && growsByItself(node)) touched.add(node.id);
    if (!node.dentro || node.x === undefined || isHeldByStructure(node)) continue;
    if (!was || was.dentro !== node.dentro || was.marco !== node.marco || !sameBox(boxWithLabelOf(was, before), boxWithLabelOf(node, after))) touched.add(node.dentro);
  }
  return touched;
}

/**
 * `after`, an edit of `before`, with each structure grown to hold what was put, moved or made larger in it, and so on outwards: the innermost first, since one that grows, or pushes what is beside it, may no longer fit in its own. The same graph
 * when nothing has to grow.
 */
export function withStructuresGrown(before, after, ctx) {
  const waiting = structuresTouched(before, after, ctx);
  let g = after;
  while (waiting.size) {
    const id = [...waiting].reduce((deepest, other) => (depthOf(g, other) > depthOf(g, deepest) ? other : deepest));
    waiting.delete(id);
    const structure = nodeOf(g, id);
    if (!structure || !growsByItself(structure)) continue;
    const grown = withRoomForContents(g, id, ctx);
    if (grown === g) continue;
    const pushed = withNeighboursPushed(grown, id, rectOf(structure), ctx);
    // A free region grows with what it holds. In a fixed one the structure is left sticking out: it cannot grow, and what was typed or dropped is not taken back.
    const fitted = fitRegions(pushed, drawnBoxes(ctx).boxOf);
    g = fitted.refused ? pushed : fitted.g;
    if (structure.dentro) waiting.add(structure.dentro);
  }
  return g;
}

/**
 * The structure `stretched`, as the handle `side` asks for it, no smaller on that side than what it holds in `g`: that is what stops the handle while the structure grows by itself (measured). In a Flat Sequence the sides are those of its
 * first and its last frame.
 */
export function heldAtLeast(g, stretched, side, ctx) {
  if (!growsByItself(stretched)) return stretched;
  const frames = esFlat(stretched) ? framesOf(stretched) : [undefined];
  const missingIn = (frame) => missingRoom(insideOfStructure(stretched, frame), heldBoxes(g, stretched, ctx, frame));
  const all = frames.map(missingIn);
  const short = {
    w: all[0].left,
    e: all.at(-1).right,
    n: Math.max(...all.map(({ top }) => top)),
    s: Math.max(...all.map(({ bottom }) => bottom)),
  };
  const [west, east, north, south] = ["w", "e", "n", "s"].map((letter) => (side.includes(letter) ? short[letter] : 0));
  const { x, y, tam, config } = stretched;
  const widened = (frame) => (frame === 0 ? west : 0) + (frame === frames.length - 1 ? east : 0);
  return {
    ...stretched,
    x: x - west,
    y: y - north,
    tam: { ancho: tam.ancho + west + east, alto: tam.alto + north + south },
    ...(esFlat(stretched) && { config: { ...config, marcos: marcosDe(stretched).map((own, frame) => ({ ...own, ancho: own.ancho + widened(frame) })) } }),
  };
}

/** The box a member of a structure that does not grow is seen in: its inside, which cuts what sticks out of it (measured). Nothing when it is all seen, or the structure grows. */
export function clippedTo(g, node, box, ctx) {
  const structure = node.dentro && !isHeldByStructure(node) && !isContextRegion(node) ? nodeOf(g, node.dentro) : undefined;
  if (!structure || growsByItself(structure)) return undefined;
  const inside = insideOfStructure(structure, node.marco);
  const isWhole = box.x >= inside.x && box.y >= inside.y && box.x + box.ancho <= inside.x + inside.ancho && box.y + box.alto <= inside.y + inside.alto;
  return isWhole ? undefined : inside;
}
