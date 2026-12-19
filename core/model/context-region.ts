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

/** The box of a node as the editor draws it. */
export type BoxOf = (node: DiagramNode, g: Graph) => Box;

/** A region of the index: its id, its label and the regions inside it. */
export interface RegionTreeEntry {
  id: NodeId;
  label: string;
  children: RegionTreeEntry[];
}

const isFixed = (region: DiagramNode): boolean => sizeModeOf(region).mode === SIZE_MODE.FIXED;

/** The label a new region shows, as a structure's label is its kind's name. */
export const DEFAULT_REGION_LABEL = "Context Region";

/** The smallest region: the minimum of a structure placed with one click (structures/minimo-while.png). */
export const REGION_MINIMUM = 48;

/** The space a free region leaves between its border and a member it grows to hold: Solder's choice, nothing measured. */
export const REGION_PADDING = 8;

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
const rectOf = (region: DiagramNode): Box => ({ x: region.x!, y: region.y!, ancho: region.tam!.ancho, alto: region.tam!.alto });

const holdsPoint = (rect: Box, px: number, py: number): boolean => px > rect.x && px < rect.x + rect.ancho && py > rect.y && py < rect.y + rect.alto;

const holdsRect = (outer: Box, inner: Box): boolean => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.ancho <= outer.x + outer.ancho && inner.y + inner.alto <= outer.y + outer.alto;

const sameScope = (a: DiagramNode, b: DiagramNode): boolean => a.dentro === b.dentro && a.marco === b.marco;

/** The smallest rectangle around `rects`, or undefined when there are none. */
function extentOf(rects: Box[]): Box | undefined {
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
export function regionAt(g: Graph, node: DiagramNode, box: Box, excluded: Set<NodeId>): NodeId | undefined {
  const [centreX, centreY] = [box.x + box.ancho / 2, box.y + box.alto / 2];
  let innermost: DiagramNode | undefined;
  for (const region of g.nodos) {
    if (!isContextRegion(region) || excluded.has(region.id) || !sameScope(region, node)) continue;
    if (!holdsPoint(rectOf(region), centreX, centreY)) continue;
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

/** How many regions `node` sits in through `region`: a region's depth in the chain of its parents. */
function regionDepth(g: Graph, node: DiagramNode): number {
  let depth = 0;
  for (let parent: NodeId | undefined = node.region; parent; parent = g.nodos.find((other) => other.id === parent)?.region) depth++;
  return depth;
}

/**
 * Decides the region of each node of `roots` (the objects just dropped, placed or pasted, without what they hold) and
 * then fits every region around its members (DT-131 §5): a free region grows to hold them with
 * `REGION_PADDING` around; a fixed region that cannot hold them refuses, and the caller keeps the graph it had.
 * `boxOf(node, g)` is the box of a node as the editor draws it. Returns `{ g }` or `{ g, refused }` with the region's id.
 */
export function joinRegions(g: Graph, roots: Iterable<NodeId>, boxOf: BoxOf): Fitted {
  let joined = g;
  for (const id of roots) {
    const node = joined.nodos.find((other) => other.id === id);
    if (!node) continue;
    const region = regionAt(joined, node, boxOf(node, joined), conContenido(joined, [id]));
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
    if (!extent || holdsRect(rectOf(region), extent)) continue;
    if (isFixed(region)) return { g, refused: id };
    fitted = cambiarNodo(fitted, id, (node) => ({ ...node, ...grownToHold(rectOf(node), extent) }));
  }
  return { g: fitted };
}

/** The place and size of a region `rect` grown just enough to hold `extent` with `REGION_PADDING` around it. */
function grownToHold(rect: Box, extent: Box): { x: number; y: number; tam: { ancho: number; alto: number } } {
  const left = Math.min(rect.x, extent.x - REGION_PADDING);
  const top = Math.min(rect.y, extent.y - REGION_PADDING);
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
