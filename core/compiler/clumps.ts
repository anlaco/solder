// How a scope of the diagram is ordered and split into clumps (DT-040, DT-041). A structure, with all it holds, counts
// as one node of its scope (`representativeOf`), and it takes time. `extraEdges` are the dependencies that are not
// wires, as the order of the error chain.

import { feedbackOrderEdges } from "../model/feedback-node.ts";
import type { Graph } from "../model/graph-shapes.ts";
import type { Clump } from "./compiler-shapes.ts";
import type { ScopeItem } from "./ovi-compilation.ts";

/** The representative, in a scope, of a node: itself, the structure of the scope that holds it, or a Flat's frame. */
type RepresentativeOf = (id: string) => ScopeItem | undefined;

/** An edge of a scope, from one of its items to another. */
type Edge = [ScopeItem | undefined, ScopeItem | undefined];

/**
 * The edges of a scope between the representatives of its wires' ends, then those that are not wires: each Feedback
 * Node's store half after its first half (DT-109), and the extra ones.
 */
const scopeEdges = (graph: Graph, representativeOf: RepresentativeOf, extraEdges: Edge[]): Edge[] => [
  ...[...graph.cables.map((wire) => [wire.de.nodo ?? "", wire.a.nodo ?? ""]), ...feedbackOrderEdges(graph)].map(([from, to]): Edge => [representativeOf(from), representativeOf(to)]),
  ...extraEdges,
];

/**
 * A topological order (Kahn's) of the nodes of a scope, `scopeIds`, joining each node to its representative in it (the
 * node itself, or the structure of the scope that holds it). What is not of the scope —its structure's border— is
 * already there.
 */
export function topologicalOrder(graph: Graph, scopeIds: ScopeItem[], representativeOf: RepresentativeOf, extraEdges: Edge[] = []): ScopeItem[] {
  const incomingCount = new Map(scopeIds.map((id) => [id, 0]));
  const outgoing = new Map(scopeIds.map((id) => [id, new Set<ScopeItem>()]));
  for (const [from, to] of scopeEdges(graph, representativeOf, extraEdges)) {
    const fromOutgoing = from === undefined ? undefined : outgoing.get(from);
    if (from === to || to === undefined || !fromOutgoing || !outgoing.has(to) || fromOutgoing.has(to)) continue;
    fromOutgoing.add(to);
    incomingCount.set(to, (incomingCount.get(to) ?? 0) + 1);
  }
  const ready = scopeIds.filter((id) => incomingCount.get(id) === 0);
  const order: ScopeItem[] = [];
  for (let id = ready.shift(); id !== undefined; id = ready.shift()) {
    order.push(id);
    for (const next of outgoing.get(id) ?? []) if (incomingCount.set(next, (incomingCount.get(next) ?? 0) - 1).get(next) === 0) ready.push(next);
  }
  return order;
}

/**
 * Splits an OVI's diagram into clumps. A node that takes time (`takesTime`) goes alone in its own; an instant one goes
 * with the other instant ones that depend on the same time-taking nodes (directly or not). So an instant node runs as
 * soon as the last time-taking node it depends on ends, which is when its data arrive: what the panel shows (when an
 * indicator is written, when a control is read) is the same as if each node ran on its own. Each clump carries the
 * indices of the clumps it receives something from (`deps`). The clump's keys (`largo`, `locales`, `cuerpo`) are read
 * by compile-ovi.ts and the assembler.
 */
export function splitIntoClumps(graph: Graph, orderedIds: ScopeItem[], representativeOf: RepresentativeOf, takesTime: (item: ScopeItem) => boolean, extraEdges: Edge[] = []): { clumpDe: Map<ScopeItem, number>; clumps: Clump[] } {
  const edges = scopeEdges(graph, representativeOf, extraEdges);
  const incoming = new Map(orderedIds.map((id): [ScopeItem, ScopeItem[]] => [id, []]));
  for (const [from, to] of edges) if (from !== undefined && to !== undefined && from !== to && incoming.has(from)) incoming.get(to)?.push(from);
  const timeTakersBehind = new Map<ScopeItem, Set<ScopeItem>>();
  const clumpOf = new Map<ScopeItem, number>();
  const clumpByKey = new Map<string, number>();
  const clumps: Clump[] = [];
  for (const id of orderedIds) {
    const behind = new Set<ScopeItem>();
    for (const predecessor of incoming.get(id) ?? []) {
      for (const timeTaker of timeTakersBehind.get(predecessor) ?? []) behind.add(timeTaker);
      if (takesTime(predecessor)) behind.add(predecessor);
    }
    timeTakersBehind.set(id, behind);
    const key = takesTime(id) ? `largo:${id}` : [...behind].sort().join(",");
    if (!clumpByKey.has(key)) clumpByKey.set(key, clumps.push({ largo: takesTime(id), deps: new Set(), locales: [], cuerpo: [] }) - 1);
    clumpOf.set(id, clumpByKey.get(key) ?? 0);
  }
  for (const [fromNode, toNode] of edges) {
    const [from, to] = [fromNode === undefined ? undefined : clumpOf.get(fromNode), toNode === undefined ? undefined : clumpOf.get(toNode)];
    if (from !== undefined && to !== undefined && from !== to) clumps[to].deps.add(from);
  }
  return { clumpDe: clumpOf, clumps };
}
