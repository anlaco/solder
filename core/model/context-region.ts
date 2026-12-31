// Context Regions (DT-131): Solder's own named frames that group part of a block diagram into a chapter, free or of a
// fixed size, listed in an index. A region is a decoration: a node with a place and a size (`tam`), no ports, that the
// compiler never sees. It sits in one scope (`dentro`, `marco`) and its members, objects of that same scope, carry
// `region` = its id. This module is pure: every operation returns a new graph.

import { cambiarNodo, conContenido, crearNodo } from "./graph.ts";
import type { Catalog } from "./catalog-shapes.ts";
import type { Created, DiagramNode, Graph, NodeId } from "./graph-shapes.ts";

export const CONTEXT_REGION = "context-region";

export const isContextRegion = (node: DiagramNode | undefined): boolean => node?.tipo === CONTEXT_REGION;

/** The size modes of DT-131 §5: a free region grows to hold its members, a fixed one keeps its size. */
export const SIZE_MODE = Object.freeze({ FREE: "free", FIXED: "fixed" });

/** A region's size mode, `{ mode }`, as its configuration keeps it. */
export interface SizeMode {
  mode: (typeof SIZE_MODE)[keyof typeof SIZE_MODE];
}

/** A rectangle of the diagram, in the graph's words. */
export interface Box {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

/** A point of the diagram: where the pointer is. */
export interface Point {
  x: number;
  y: number;
}

/** The box of a node as the editor draws it. */
export type BoxOf = (node: DiagramNode, g: Graph) => Box;

/** A region of the index: its id, its label and the regions inside it. */
export interface RegionTreeEntry {
  id: NodeId;
  label: string;
  children: RegionTreeEntry[];
}

export const isFixed = (region: DiagramNode): boolean => sizeModeOf(region).mode === SIZE_MODE.FIXED;

/** The label a new region shows, as a structure's label is its kind's name. */
export const DEFAULT_REGION_LABEL = "Context Region";

/** The smallest region: the minimum of a structure placed with one click (structures/minimo-while.png). */
export const REGION_MINIMUM = 48;

/** The space a free region leaves between its border and a member it grows to hold: Solder's choice, nothing measured. */
export const REGION_PADDING = 8;

/** The height of the bar with a region's name: what is wrapped leaves it free. */
export const REGION_TITLE_HEIGHT = 17;

/** A region's size mode, `{ mode }`: free when it says nothing. */
export const sizeModeOf = (region: DiagramNode): SizeMode => (region.config?.size as SizeMode | undefined) ?? { mode: SIZE_MODE.FREE };

/** Puts a free region in the rectangle (x, y, width, height), labelled "Context Region", in the OVI's diagram. */
export function createContextRegion(g: Graph, cat: Catalog, x: number, y: number, width: number, height: number): Created {
  const created = crearNodo(g, cat, CONTEXT_REGION, x, y);
  const size = { ancho: Math.max(REGION_MINIMUM, width), alto: Math.max(REGION_MINIMUM, height) };
  const g2 = cambiarNodo(created.g, created.id, (node) => ({ ...node, tam: size, label: { text: DEFAULT_REGION_LABEL }, config: { size: { mode: SIZE_MODE.FREE } } }));
  return { g: g2, id: created.id };
}

/** Gives the region `id` the size mode `size`, `{ mode }`, keeping the size it has. */
export const setSizeMode = (g: Graph, id: NodeId, size: SizeMode): Graph => cambiarNodo(g, id, (region) => ({ ...region, config: { ...region.config, size } }));

/** Renames a region: the text its title bar shows and the index lists. */
export const setRegionLabel = (g: Graph, id: NodeId, text: string): Graph => cambiarNodo(g, id, (region) => ({ ...region, label: { ...region.label, text } }));

/** A rectangle `{ x, y, ancho, alto }` of a region. */
// A region always has a place and a size.
export const rectOf = (region: DiagramNode): Box => ({ x: region.x!, y: region.y!, ancho: region.tam!.ancho, alto: region.tam!.alto });

const holdsPoint = (rect: Box, px: number, py: number): boolean => px > rect.x && px < rect.x + rect.ancho && py > rect.y && py < rect.y + rect.alto;

const holdsRect = (outer: Box, inner: Box): boolean => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.ancho <= outer.x + outer.ancho && inner.y + inner.alto <= outer.y + outer.alto;

/** Are the two of one structure and one frame of it? */
export const sameScope = (a: DiagramNode, b: DiagramNode): boolean => a.dentro === b.dentro && a.marco === b.marco;

/** The smallest rectangle around `rects`, or undefined when there are none. */
export function extentOf(rects: Box[]): Box | undefined {
  if (!rects.length) return undefined;
  const left = Math.min(...rects.map((r) => r.x));
  const top = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.ancho));
  const bottom = Math.max(...rects.map((r) => r.y + r.alto));
  return { x: left, y: top, ancho: right - left, alto: bottom - top };
}

/**
 * The innermost region of `node`'s scope that holds the centre of its box `box`, leaving out `excluded` (the node
 * itself and what it holds), or undefined (DT-131 §3, as a structure's scope is chosen, DT-041).
 */
export const regionAt = (g: Graph, node: DiagramNode, box: Box, excluded: Set<NodeId>): NodeId | undefined => regionAtPoint(g, node, { x: box.x + box.ancho / 2, y: box.y + box.alto / 2 }, excluded);

/** The innermost region of `node`'s scope that holds `point`, leaving out `excluded`, or undefined. */
export function regionAtPoint(g: Graph, node: DiagramNode, point: Point, excluded: Set<NodeId>): NodeId | undefined {
  let innermost: DiagramNode | undefined;
  for (const region of g.nodos) {
    if (!isContextRegion(region) || excluded.has(region.id) || !sameScope(region, node)) continue;
    if (!holdsPoint(rectOf(region), point.x, point.y)) continue;
    if (!innermost || region.tam!.ancho * region.tam!.alto < innermost.tam!.ancho * innermost.tam!.alto) innermost = region;
  }
  return innermost?.id;
}

/** A fitted graph, or the graph as it was with the id of the fixed region that refused. */
export interface Fitted {
  g: Graph;
  refused?: NodeId;
}

/** The ids of the objects that belong to the region `id` directly. */
export const membersOf = (g: Graph, id: NodeId): NodeId[] => g.nodos.filter((node) => node.region === id).map((node) => node.id);

/** The regions `node` is in, the innermost first. */
export function regionsAround(g: Graph, node: DiagramNode): NodeId[] {
  const around: NodeId[] = [];
  for (let region = node.region; region; region = g.nodos.find((other) => other.id === region)?.region) around.push(region);
  return around;
}

/** How many regions `node` is in: a region's depth among its parents. */
const regionDepth = (g: Graph, node: DiagramNode): number => regionsAround(g, node).length;

/**
 * Decides the region of each node of `roots` (the objects just dropped, placed or pasted, without what they hold) and
 * then fits every region around its members (DT-131 §5): a free region grows to hold them with
 * `REGION_PADDING` around; a fixed region that cannot hold them refuses, and the caller keeps the graph it had.
 * `boxOf(node, g)` is the box of a node as the editor draws it. With `pointer`, where the mouse let them go, the region is the one under it
 * and not under their centres, as LabVIEW chooses a structure (measured, DT-164). Returns `{ g }` or `{ g, refused }` with the region's id.
 */
export function joinRegions(g: Graph, roots: Iterable<NodeId>, boxOf: BoxOf, pointer?: Point): Fitted {
  let joined = g;
  for (const id of roots) {
    const node = joined.nodos.find((other) => other.id === id);
    if (!node) continue;
    const own = conContenido(joined, [id]);
    const region = pointer ? regionAtPoint(joined, node, pointer, own) : regionAt(joined, node, boxOf(node, joined), own);
    if (region !== node.region) joined = cambiarNodo(joined, id, ({ region: _, ...rest }) => (region ? { ...rest, region } : rest));
  }
  const fitted = fitRegions(joined, boxOf);
  return fitted.refused ? { g, refused: fitted.refused } : fitted;
}

/** Every region fitted around its members, the innermost first so that a parent fits its grown children. */
export function fitRegions(g: Graph, boxOf: BoxOf): Fitted {
  const regions = g.nodos.filter(isContextRegion).sort((a, b) => regionDepth(g, b) - regionDepth(g, a));
  let fitted = g;
  for (const { id } of regions) {
    const region = fitted.nodos.find((node) => node.id === id)!;
    const extent = extentOf(membersOf(fitted, id).map((member) => boxOf(fitted.nodos.find((node) => node.id === member)!, fitted)));
    if (!extent || holdsRect(roomIn(region), extent)) continue;
    if (isFixed(region)) return { g, refused: id };
    fitted = cambiarNodo(fitted, id, (node) => ({ ...node, ...grownToHold(rectOf(node), extent) }));
  }
  return { g: fitted };
}

/** Where the members of a region may be: a free one keeps them off its title, growing if it has to; a fixed one, which cannot grow, takes them anywhere. */
const roomIn = (region: DiagramNode): Box => (isFixed(region) ? rectOf(region) : belowTitle(rectOf(region)));

const belowTitle = (rect: Box): Box => ({ ...rect, y: rect.y + REGION_TITLE_HEIGHT, alto: rect.alto - REGION_TITLE_HEIGHT });

/** The place and size of a region `rect` grown just enough to hold `extent` with `REGION_PADDING` around it, below its title. */
function grownToHold(rect: Box, extent: Box): { x: number; y: number; tam: { ancho: number; alto: number } } {
  const left = Math.min(rect.x, extent.x - REGION_PADDING);
  // Upwards only when the title would be covered: a stretch of another side leaves the top where it is.
  const top = extent.y >= belowTitle(rect).y ? rect.y : extent.y - REGION_PADDING - REGION_TITLE_HEIGHT;
  const right = Math.max(rect.x + rect.ancho, extent.x + extent.ancho + REGION_PADDING);
  const bottom = Math.max(rect.y + rect.alto, extent.y + extent.alto + REGION_PADDING);
  return { x: left, y: top, tam: { ancho: right - left, alto: bottom - top } };
}

/**
 * The rectangle a region may take when it is stretched to `wanted` (DT-131 §5): none for a fixed region (undefined, the
 * stretch is refused); otherwise `wanted`, no smaller than `REGION_MINIMUM` and than its members' extent `extent` with
 * padding.
 */
export function stretchedRect(region: DiagramNode, wanted: Box, extent: Box | undefined): Box | undefined {
  if (isFixed(region)) return undefined;
  let rect = { ...wanted, ancho: Math.max(REGION_MINIMUM, wanted.ancho), alto: Math.max(REGION_MINIMUM, wanted.alto) };
  if (extent) {
    const grown = grownToHold(rect, extent);
    rect = { x: grown.x, y: grown.y, ...grown.tam };
  }
  return rect;
}

/**
 * Fit to Visible Area (DT-131 §5): the region `id` takes the size `size` (what the Block Diagram's canvas shows), keeping
 * its top-left corner and its mode. Refused, `{ g, refused }`, when its members would not fit, or when a fixed region
 * around it could not hold it.
 */
export function fitToSize(g: Graph, id: NodeId, size: { ancho: number; alto: number }, boxOf: BoxOf): Fitted {
  const resized = cambiarNodo(g, id, (region) => ({ ...region, tam: { ancho: Math.max(REGION_MINIMUM, Math.round(size.ancho)), alto: Math.max(REGION_MINIMUM, Math.round(size.alto)) } }));
  const extent = extentOf(membersOf(resized, id).map((member) => boxOf(resized.nodos.find((node) => node.id === member)!, resized)));
  if (extent && !holdsRect(rectOf(resized.nodos.find((node) => node.id === id)!), extent)) return { g, refused: id };
  const fitted = fitRegions(resized, boxOf);
  return fitted.refused ? { g, refused: fitted.refused } : fitted;
}

/** The region `node` belongs to, through its own `region` or through the structures that hold it, or undefined. */
export function enclosingRegion(g: Graph, node: DiagramNode): NodeId | undefined {
  for (let current: DiagramNode | undefined = node; current; current = g.nodos.find((other) => other.id === current!.dentro)) {
    if (current.region) return current.region;
  }
  return undefined;
}

/**
 * The regions of the OVI as the index shows them (DT-131 §6): a tree of `{ id, label, children }`, each level in
 * reading order, top to bottom and then left to right.
 */
export function regionTree(g: Graph): RegionTreeEntry[] {
  const regions = g.nodos.filter(isContextRegion);
  const readingOrder = (a: DiagramNode, b: DiagramNode): number => a.y! - b.y! || a.x! - b.x!;
  const childrenOf = (parent: NodeId | undefined): RegionTreeEntry[] =>
    regions
      .filter((region) => enclosingRegion(g, region) === parent)
      .sort(readingOrder)
      .map((region) => ({ id: region.id, label: region.label?.text ?? "", children: childrenOf(region.id) }));
  return childrenOf(undefined);
}
