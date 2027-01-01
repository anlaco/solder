// The array nodes that grow by rows, one terminal each (DT-154): Reshape Array by sizes, Interleave 1D Arrays by inputs and Decimate 1D Array by outputs. The
// catalog says which (`growing` in blocks.json); the count is in the node's configuration and a wire names its row by the port, so a row that comes
// or goes in the middle renumbers those after it.

import type { Block, Catalog } from "./catalog-shapes.ts";
import type { DiagramNode, Direction, Graph, NodeId, WireEnd } from "./graph-shapes.ts";
import type { Port, PortType } from "./catalog-shapes.ts";

/** What blocks.json says of a node that grows. */
export interface GrowingRows {
  dir: Direction;
  /** The key of the configuration that counts the rows. */
  config: "inputs" | "outputs" | "dims";
  prefix: string;
  label: string;
  type: PortType;
  least: number;
  most?: number;
  default?: number;
  /** Whether a label says its row, as "dimension size 1". */
  numbered?: boolean;
  /** The number of the first row in its label, 0 if it does not say. */
  first?: number;
  /** A second terminal of each row, under the first: the value of Build Map's key. */
  partner?: { prefix: string; label: string; type: PortType };
}

const rowsOf = (block: Block): GrowingRows | undefined => block.growing as GrowingRows | undefined;
export const growingRows = (cat: Catalog, node: DiagramNode | undefined): GrowingRows | undefined => (node ? rowsOf(cat.bloque(node.tipo)) : undefined);

const countIn = (block: Block, node: DiagramNode): number => {
  const key = rowsOf(block)!.config;
  return (node.config?.[key] as number | undefined) ?? (block.config![key].value as number);
};
export const rowCount = (cat: Catalog, node: DiagramNode): number => countIn(cat.bloque(node.tipo), node);

/** The rows as ports. */
export function growingPorts(block: Block, node: DiagramNode): Port[] {
  const { dir, prefix, label, type, numbered, first = 0, partner } = rowsOf(block)!;
  return Array.from({ length: countIn(block, node) }, (_, row): Port[] => [
    { name: `${prefix}${row}`, label: numbered ? `${label} ${row + first}` : label, type, dir },
    ...(partner ? [{ name: `${partner.prefix}${row}`, label: partner.label, type: partner.type, dir }] : []),
  ]).flat();
}

/** What the name of a port of a row begins with; none for one of the fixed ones. */
const prefixOf = (rows: GrowingRows, port: string | null | undefined): string | undefined => [rows.prefix, rows.partner?.prefix].find((prefix) => prefix !== undefined && port?.startsWith(prefix));

/** The row a port is, or none for one of the fixed ones. */
export function rowOfPort(rows: GrowingRows, port: string | null | undefined): number | undefined {
  const prefix = prefixOf(rows, port);
  const row = prefix === undefined ? NaN : Number(port!.slice(prefix.length));
  return Number.isInteger(row) ? row : undefined;
}

const isAllowed = (rows: GrowingRows, count: number): boolean => count >= rows.least && count <= (rows.most ?? Infinity);

/** The node with `count` rows, each old one where `newRow` says, or gone with its wire where it gives none; as it was with a count it cannot have. */
function withRows(g: Graph, cat: Catalog, id: NodeId, count: number, newRow: (row: number) => number | undefined): Graph {
  const node = g.nodos.find((candidate) => candidate.id === id)!;
  const rows = growingRows(cat, node)!;
  if (!isAllowed(rows, count)) return g;
  const moved = (end: WireEnd): WireEnd | undefined => {
    const row = end.nodo === id ? rowOfPort(rows, end.puerto) : undefined;
    if (row === undefined) return end;
    const place = newRow(row);
    return place === undefined ? undefined : ({ ...end, puerto: `${prefixOf(rows, end.puerto)}${place}` } as WireEnd);
  };
  const cables = g.cables.flatMap((wire) => {
    const [de, a] = rows.dir === "out" ? [moved(wire.de), wire.a] : [wire.de, moved(wire.a)];
    return de && a ? [{ ...wire, de, a }] : [];
  });
  return { ...g, cables, nodos: g.nodos.map((candidate) => (candidate.id === id ? { ...candidate, config: { ...candidate.config, [rows.config]: count } } : candidate)) };
}

/** Stretched from below, or from above with `fromAbove`, to `count` rows, no fewer nor more than it can have. */
export function withRowCount(g: Graph, cat: Catalog, id: NodeId, count: number, fromAbove = false): Graph {
  const node = g.nodos.find((candidate) => candidate.id === id)!;
  const rows = growingRows(cat, node)!;
  const allowed = Math.min(rows.most ?? Infinity, Math.max(rows.least, count));
  const shift = fromAbove ? allowed - rowCount(cat, node) : 0;
  return withRows(g, cat, id, allowed, (row) => (row + shift >= 0 && row + shift < allowed ? row + shift : undefined));
}

/** Add Input, Add Output or Add Dimension on a row: the new one goes under it. */
export function withRowAdded(g: Graph, cat: Catalog, id: NodeId, port: string): Graph {
  const node = g.nodos.find((candidate) => candidate.id === id)!;
  const at = rowOfPort(growingRows(cat, node)!, port) ?? rowCount(cat, node) - 1;
  return withRows(g, cat, id, rowCount(cat, node) + 1, (row) => (row > at ? row + 1 : row));
}

/** Remove Input, Remove Output or Remove Dimension: the row goes with its wire. */
export function withRowRemoved(g: Graph, cat: Catalog, id: NodeId, port: string): Graph {
  const node = g.nodos.find((candidate) => candidate.id === id)!;
  const at = rowOfPort(growingRows(cat, node)!, port) ?? rowCount(cat, node) - 1;
  return withRows(g, cat, id, rowCount(cat, node) - 1, (row) => (row === at ? undefined : row > at ? row - 1 : row));
}

export const canAddRow = (cat: Catalog, node: DiagramNode): boolean => isAllowed(growingRows(cat, node)!, rowCount(cat, node) + 1);
export const canRemoveRow = (cat: Catalog, node: DiagramNode): boolean => isAllowed(growingRows(cat, node)!, rowCount(cat, node) - 1);

