// What a map or a set holds is said by dropping something into it (DT-179): on the place of a set's element, or on a map's of the key or of
// the value (labview-captures/reports/2026-12-31-collections-look.md §4). Pure functions over the graph.

import type { DiagramNode, Graph, NodeId } from "../../../core/model/graph-shapes.ts";
import { DBL, PATH, TIME_STAMP, VARIANT, carriesUndefinedArray, isMap } from "../../../core/model/types.ts";
import type { DataType, MapType, SetType } from "../../../core/model/types.ts";

export type CollectionPlace = "element" | "key" | "value";

const COLLECTION_BLOCKS = new Set(["map-constant", "set-constant", "map-control", "map-indicator", "set-control", "set-indicator"]);
export const isCollectionObject = (node: DiagramNode | undefined): boolean => node !== undefined && COLLECTION_BLOCKS.has(node.tipo);

/** The type of what a constant or a panel object of each kind holds, where its configuration does not say it. */
const TYPE_OF_KIND: Readonly<Record<string, DataType>> = { const: DBL, str: "string", bool: "boolean", path: PATH, "time-stamp": TIME_STAMP, variant: VARIANT };
const TYPED_KINDS = new Set(["num-const", "enum-const", "ring-const", "arr-const", "cluster-constant", "map-constant", "set-constant", "control", "indicator", "arr-control", "arr-indicator", "cluster-control", "cluster-indicator", "map-control", "map-indicator", "set-control", "set-indicator"]);

/** The type that `node`, a constant, a control or an indicator, gives the place it is dropped on; undefined for what is none of them, or has no type yet. */
export function typeGivenBy(node: Pick<DiagramNode, "tipo" | "config"> | undefined): DataType | undefined {
  if (!node) return undefined;
  const written = node.config?.type as DataType | undefined;
  if (TYPED_KINDS.has(node.tipo)) return written === undefined ? defaultOf(node.tipo) : carriesUndefinedArray(written) ? undefined : written;
  return TYPE_OF_KIND[node.tipo.replace(/-(const|constant|control|indicator)$/, "")];
}

/** A numeric control with no type written is a DBL. */
const defaultOf = (kind: string): DataType | undefined => (kind === "control" || kind === "indicator" ? DBL : undefined);

export function typeWithPlace(type: SetType | MapType, place: CollectionPlace, held: DataType): SetType | MapType {
  if (!isMap(type)) return { set: held };
  return { map: { ...type.map, [place]: held } };
}

/** The map or the set `id` with `held` in `place`: it is empty again, and its wires stay, to break if they no longer fit. */
export function typedCollection(graph: Graph, id: NodeId, place: CollectionPlace, held: DataType): Graph {
  const typed = (node: DiagramNode): DiagramNode => {
    const { currentValue: _dropped, ...rest } = node;
    const { value: _empty, ...config } = node.config ?? {};
    return { ...rest, config: { ...config, type: typeWithPlace(node.config!.type as SetType | MapType, place, held) } };
  };
  return { ...graph, nodos: graph.nodos.map((node) => (node.id === id ? typed(node) : node)) };
}
