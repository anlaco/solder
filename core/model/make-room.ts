// What a new frame covers and is not in it goes out of its way (DT-164 §2): each object by the shortest way that is free, and it stays where it is when there is none. Measured in LabVIEW 2026 Q3 for a structure drawn over
// nodes (labview-captures/reports/2026-12-25-create-subvi-3-shadow-contents-wires.md, "New structure drawn by a rectangle"): what would end under it is moved until it only just touches it.

import { regionsAround, sameScope } from "./context-region.ts";
import { conContenido, mover } from "./graph.ts";
import type { Box, BoxOf } from "./context-region.ts";
import type { DiagramNode, Graph, NodeId } from "./graph-shapes.ts";

/** What is left between the frame and what goes out of it (measured: 0 or 1 px). */
const GAP = 1;

export const overlaps = (one: Box, other: Box): boolean => one.x < other.x + other.ancho && other.x < one.x + one.ancho && one.y < other.y + other.alto && other.y < one.y + one.alto;

export const contains = (outer: Box, inner: Box): boolean => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.ancho <= outer.x + outer.ancho && inner.y + inner.alto <= outer.y + outer.alto;

/** The four ways out of `frame` for `box`, the shortest first. */
function waysOut(frame: Box, box: Box): [number, number][] {
  const ways: [number, number][] = [
    [frame.x - GAP - (box.x + box.ancho), 0],
    [frame.x + frame.ancho + GAP - box.x, 0],
    [0, frame.y - GAP - (box.y + box.alto)],
    [0, frame.y + frame.alto + GAP - box.y],
  ];
  return ways.map(([dx, dy]): [number, number] => [Math.round(dx), Math.round(dy)]).sort(([dx1, dy1], [dx2, dy2]) => Math.abs(dx1 + dy1) - Math.abs(dx2 + dy2));
}

/** Where what goes out may be, and which objects are held where they are. */
export interface RoomOptions {
  /** The box of an object with its label, which takes room too. */
  boxWithLabelOf: BoxOf;
  /** The rectangle nothing may leave: the inside of the structure, or the fixed region, that all of it is in. */
  within?: Box;
  /** An object that is no part of this: what is on the border of a structure. */
  isHeld: (node: DiagramNode) => boolean;
}

/**
 * `g` with what is under the frame `frameId`, of its same structure, frame and region, moved out of it. What cannot go out without covering something else, or without leaving `within`, stays.
 */
export function withRoomFor(g: Graph, frameId: NodeId, boxOf: BoxOf, { boxWithLabelOf, within, isHeld }: RoomOptions): Graph {
  const frame = g.nodos.find((node) => node.id === frameId)!;
  // A free label of the front panel has no place on the diagram; a terminal has one on each.
  const isHere = (node: DiagramNode): boolean => node.id !== frameId && node.x !== undefined && sameScope(node, frame) && !isHeld(node);
  const frameBox = boxOf(frame, g);
  // The regions the frame is in are under it, and are in nobody's way.
  const around = new Set(regionsAround(g, frame));
  let moved = g;
  const boxNow = (id: NodeId): Box => boxWithLabelOf(moved.nodos.find((node) => node.id === id)!, moved);
  let covered = g.nodos.filter((node) => isHere(node) && node.region === frame.region && overlaps(boxWithLabelOf(node, g), frameBox)).map((node) => node.id);
  // One that goes out may leave the way free for another.
  for (let someWent = true; someWent; ) {
    someWent = false;
    for (const id of covered) {
      const own = conContenido(moved, [id]);
      const inTheWay = moved.nodos.filter((node) => isHere(node) && !own.has(node.id) && !around.has(node.id)).map((node) => boxNow(node.id));
      const box = boxNow(id);
      const way = waysOut(frameBox, box).find(([dx, dy]) => {
        const there = { ...box, x: box.x + dx, y: box.y + dy };
        return (!within || contains(within, there)) && !inTheWay.some((other) => overlaps(other, there));
      });
      if (!way) continue;
      moved = mover(moved, [id], ...way);
      covered = covered.filter((other) => other !== id);
      someWent = true;
    }
  }
  return moved;
}
