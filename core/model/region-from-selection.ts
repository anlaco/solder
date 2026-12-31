// Create Context Region (DT-164 §2): a frame round what is selected, which does not move. What is under the frame and was not selected goes out of it where there is room, and stays under its shadow where there is none.

import { REGION_PADDING, REGION_TITLE_HEIGHT, createContextRegion, extentOf, fitRegions, isFixed, rectOf, sameScope } from "./context-region.ts";
import { cambiarNodo } from "./graph.ts";
import { contains, withRoomFor } from "./make-room.ts";
import type { Box, BoxOf } from "./context-region.ts";
import type { Catalog } from "./catalog-shapes.ts";
import type { DiagramNode, Graph, NodeId } from "./graph-shapes.ts";

export interface WrapOptions {
  /** The box of a node as it is drawn. */
  boxOf: BoxOf;
  /** The same with its label, which the frame goes round too. */
  boxWithLabelOf: BoxOf;
  /** What is on the border of a structure, or hangs from it: it is of the structure and of no region. */
  isHeld: (node: DiagramNode) => boolean;
  /** The inside of a structure, in the frame `marco` where it has several side by side. */
  insideOf: (structure: DiagramNode, marco: number | undefined) => Box;
}

export type Wrapped = { g: Graph; id: NodeId } | { refused: string } | { nothing: true };

const SEVERAL_SCOPES = "Part of what is selected is inside a structure and part is outside it. A Context Region holds code that is all in one place: select one or the other.";
const SEVERAL_REGIONS = "Part of what is selected belongs to a Context Region and part does not. Select what is in one region, or the whole region.";
const doesNotFit = (label: string): string => `The Context Region "${label}" has a fixed size, and one round what is selected does not fit in it.`;

/** `g` with a region round the nodes `selected`, or why there cannot be one. */
export function wrapInRegion(g: Graph, cat: Catalog, selected: Iterable<NodeId>, { boxOf, boxWithLabelOf, isHeld, insideOf }: WrapOptions): Wrapped {
  const roots = rootsOf(g, selected, isHeld);
  if (!roots.length) return { nothing: true };
  const [first] = roots;
  if (roots.some((node) => !sameScope(node, first))) return { refused: SEVERAL_SCOPES };
  if (roots.some((node) => node.region !== first.region)) return { refused: SEVERAL_REGIONS };
  const rect = frameRound(extentOf(roots.map((node) => boxWithLabelOf(node, g)))!);
  const created = createContextRegion(g, cat, rect.x, rect.y, rect.ancho, rect.alto);
  const { dentro, marco, region } = first;
  const place = { ...(dentro !== undefined && { dentro }), ...(marco !== undefined && { marco }), ...(region !== undefined && { region }) };
  const members = new Set(roots.map((node) => node.id));
  let wrapped = cambiarNodo(created.g, created.id, (node) => ({ ...node, ...place }));
  wrapped = { ...wrapped, nodos: wrapped.nodos.map((node) => (members.has(node.id) ? { ...node, region: created.id } : node)) };
  const parent = g.nodos.find((node) => node.id === region);
  if (parent && isFixed(parent) && !contains(rectOf(parent), rect)) return { refused: doesNotFit(parent.label?.text ?? "") };
  const structure = g.nodos.find((node) => node.id === dentro);
  const within = parent && isFixed(parent) ? rectOf(parent) : structure && insideOf(structure, marco);
  const cleared = withRoomFor(wrapped, created.id, boxOf, { boxWithLabelOf, within, isHeld });
  const fitted = fitRegions(cleared, boxOf);
  if (fitted.refused) return { refused: doesNotFit(g.nodos.find((node) => node.id === fitted.refused)?.label?.text ?? "") };
  return { g: fitted.g, id: created.id };
}

/** What is selected and in nothing else that is: neither what a structure holds nor the members of a region. */
function rootsOf(g: Graph, selected: Iterable<NodeId>, isHeld: (node: DiagramNode) => boolean): DiagramNode[] {
  const chosen = new Set(selected);
  const byId = new Map(g.nodos.map((node) => [node.id, node]));
  const isCarried = (node: DiagramNode | undefined): boolean => [node?.dentro, node?.region].some((holder) => holder !== undefined && (chosen.has(holder) || isCarried(byId.get(holder))));
  return g.nodos.filter((node) => chosen.has(node.id) && node.x !== undefined && !isHeld(node) && !isCarried(node));
}

/** The frame that leaves `extent` below its title and a space round it. */
const frameRound = ({ x, y, ancho, alto }: Box): Box => ({ x: Math.floor(x - REGION_PADDING), y: Math.floor(y - REGION_PADDING - REGION_TITLE_HEIGHT), ancho: Math.ceil(ancho + 2 * REGION_PADDING), alto: Math.ceil(alto + 2 * REGION_PADDING + REGION_TITLE_HEIGHT) });
