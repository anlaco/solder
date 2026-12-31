// A cluster made by the user (DT-095): a panel object (`cluster-control`, `cluster-indicator`) or a diagram constant
// (`cluster-constant`) that holds other panel objects or constants, its elements, in cluster order. Its type and value
// are derived from them and never stored by hand. The error clusters, which have a style and no elements, keep the
// type stored in their configuration.
//
// An element is `{ tipo, label?, config?, x, y }`: the block it is, its label, its own configuration (representation,
// value, style, mechanical action…) and its place, relative to the cluster's interior.

import { panelObjectType } from "./graph.ts";
import type { Catalog } from "./catalog-shapes.ts";
import type { ClusterElement, DiagramNode, Graph, NodeConfig, NodeId, Value } from "./graph-shapes.ts";
import type { ClusterType, DataType } from "./types.ts";

/** Does this node hold elements, as a user's cluster does? */
export const hasElements = (node: DiagramNode | ClusterElement | undefined): boolean => Array.isArray(node?.config?.elements);

/** An element's name in the cluster's type: its label's text, as LabVIEW names an element after its label. */
const elementName = (element: ClusterElement): string => element.label?.text ?? "";

/** An element's own type: the one its block takes from its configuration or gives on its terminal. */
export const elementType = (catalog: Catalog, element: ClusterElement): DataType | undefined => panelObjectType(catalog, { tipo: element.tipo, config: element.config });

/** The cluster type of a list of elements, in their order (the cluster order, DT-095 §1). */
// An element's block always gives it a type.
export const clusterTypeOf = (catalog: Catalog, elements: ClusterElement[]): ClusterType => ({ cluster: elements.map((element) => ({ name: elementName(element), type: elementType(catalog, element)! })) });

/** The cluster's value: each element's value, in cluster order (cluster-values.ts); an element with no value of its own gives none. */
export const clusterValueOf = (elements: ClusterElement[]): Value[] => elements.map((element) => element.config?.value);

/** The node with its type and value derived from its elements; a node with no elements as it is. */
export function withDerivedCluster<Holder extends DiagramNode | ClusterElement>(catalog: Catalog, node: Holder): Holder {
  if (!hasElements(node)) return node;
  const elements = node.config!.elements!;
  return { ...node, config: { ...node.config, type: clusterTypeOf(catalog, elements), value: clusterValueOf(elements) } };
}

/** The configuration a user's cluster stores: its elements; its type and value are derived when it is read (DT-095 §2). */
export function storedClusterConfig(config: NodeConfig | undefined): NodeConfig | undefined {
  if (!Array.isArray(config?.elements)) return config;
  const { type: _derivedType, value: _derivedValue, ...stored } = config;
  return stored;
}

/** The graph with node `id`'s elements set to `elements` and its type and value derived from them. */
export function setClusterElements(g: Graph, catalog: Catalog, id: NodeId, elements: ClusterElement[]): Graph {
  return { ...g, nodos: g.nodos.map((node) => (node.id === id ? withDerivedCluster(catalog, { ...node, config: { ...node.config, elements } }) : node)) };
}
