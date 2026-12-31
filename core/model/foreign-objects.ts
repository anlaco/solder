// What is over a structure or a Context Region and is not of it (DT-164 §2): the editor draws its shadow, which says so. Measured in LabVIEW 2026 Q3 for structures
// (labview-captures/reports/2026-12-25-create-subvi-3-shadow-contents-wires.md, part A).

import { regionsAround, sameScope } from "./context-region.ts";
import type { DiagramNode, Graph } from "./graph-shapes.ts";

/**
 * Can `node` be over the frame `frame` (a structure or a region) without being of it? Only what is beside the frame can. What is in it, what it is in, and what is in a region that is itself over the frame, whose shadow is
 * the region's, cannot. Whether it is over it is for who knows their boxes.
 */
export function isForeignTo(g: Graph, node: DiagramNode, frame: DiagramNode): boolean {
  if (node.id === frame.id || node.x === undefined || !sameScope(node, frame)) return false;
  const aroundFrame = regionsAround(g, frame);
  if (aroundFrame.includes(node.id) || regionsAround(g, node).includes(frame.id)) return false;
  return node.region === undefined || aroundFrame.includes(node.region);
}
