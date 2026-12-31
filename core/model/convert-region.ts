// Convert to SubOVI (DT-164 §3.2): what belongs to a Context Region becomes an OVI of its own, and the region, a call to it. The work is Create SubOVI's; what is a region's own is here: the names of its outputs, a cycle that is
// refused, and the warning that a value will leave later than it did.

import { boundaryOf, hasCycle } from "./create-subovi-boundary.ts";
import { subOviOfBoundary } from "./create-subovi.ts";
import { conContenido, conectado } from "./graph.ts";
import type { Catalog } from "./catalog-shapes.ts";
import type { Box, BoxOf } from "./context-region.ts";
import type { Boundary, Output } from "./create-subovi-boundary.ts";
import type { CreatedSubOvi } from "./create-subovi.ts";
import type { DiagramNode, Graph, NodeId } from "./graph-shapes.ts";

/** A converted region: as Create SubOVI's, with the outputs whose value leaves today while something inside still runs. */
export interface ConvertedRegion extends CreatedSubOvi {
  leavesLater: Output[];
}

export type ConvertResult = ConvertedRegion | { refused: string };

const NOTHING_TO_CONVERT = "The Context Region has no code to make a SubOVI of.";
const WAITS_FOR_ITSELF = "Something outside the region uses what it gives and gives back what it needs, so the SubOVI would wait for itself. Put that in the region too, or take out what it depends on.";

/** The blocks that may take their time: a value beside them leaves a region without waiting for them. A loop and an Event Structure may never end. */
const TAKES_ITS_TIME = new Set(["while-loop", "for-loop", "event-structure", "wait-ms", "wait-until-next-ms-multiple", "time-delay", "high-resolution-polling-wait", "dequeue-element", "enqueue-element", "preview-queue-element", "wait-on-notification", "wait-on-notification-with-notifier-history", "wait-on-notification-from-multiple", "wait-on-notification-from-multiple-with-notifier-history", "wait-on-occurrence", "visa-read", "visa-write", "tcp-open", "tcp-read", "tcp-write", "file-dialog"]);

export function convertRegion(g: Graph, cat: Catalog, regionId: NodeId, boxOf: BoxOf): ConvertResult {
  const region = g.nodos.find((node) => node.id === regionId)!;
  const members = g.nodos.filter((node) => node.region === regionId).map((node) => node.id);
  // The region goes: what stays in the caller, the terminals of the panel, is of the region it was in.
  const without = {
    ...g,
    nodos: g.nodos.filter((node) => node.id !== regionId).map((node) => {
      if (node.region !== regionId) return node;
      const { region: _region, ...rest } = node;
      return { ...rest, ...(region.region !== undefined && { region: region.region }) } as DiagramNode;
    }),
  };
  const boundary = boundaryOf(without, cat, members);
  if ("refused" in boundary) return { refused: NOTHING_TO_CONVERT };
  if (hasCycle(without, boundary)) return { refused: WAITS_FOR_ITSELF };
  const named = { ...boundary, outputs: boundary.outputs.map((output) => namedByIndicator(without, cat, output, boxOf)) };
  const created = subOviOfBoundary(without, cat, named, (node): Box => boxOf(node, without));
  if ("nothing" in created) return { refused: NOTHING_TO_CONVERT };
  return "refused" in created ? created : { ...created, leavesLater: outputsThatWait(without, boundary) };
}

/** An output takes the name of the indicator it goes to, the highest if there are several *(the developer, DT-164 §3.2)*. */
function namedByIndicator(g: Graph, cat: Catalog, output: Output, boxOf: BoxOf): Output {
  if (output.indicator) return output;
  const [indicator] = output.sinks
    .map((sink) => g.nodos.find((node) => node.id === sink.nodo)!)
    .filter((node) => cat.bloque(node.tipo).panel && node.label?.text)
    .sort((one, other) => boxOf(one, g).y - boxOf(other, g).y);
  return indicator ? { ...output, indicator } : output;
}

/**
 * The outputs whose value does not wait, today, for something inside that takes its time and that is not what gives it: from a SubOVI it leaves when all has ended. What the program does may change, so it is warned of.
 */
export function outputsThatWait(g: Graph, { roots, taken, outputs }: Boundary): Output[] {
  const byId = new Map(g.nodos.map((node) => [node.id, node]));
  const rootIds = new Set(roots.map((node) => node.id));
  /** What `id` is or is in, of what is directly in the region. Only for what is taken out, which always is in one. */
  const rootOf = (id: NodeId): NodeId => (rootIds.has(id) ? id : rootOf(byId.get(id)!.dentro!));
  const slow = roots.filter((root) => [...conContenido(g, [root.id])].some((id) => TAKES_ITS_TIME.has(byId.get(id)!.tipo))).map((root) => root.id);
  const sourcesOf = new Map<NodeId, NodeId[]>();
  for (const { de, a } of g.cables.filter(conectado)) {
    if (!taken.has(de.nodo) || !taken.has(a.nodo)) continue;
    const to = rootOf(a.nodo);
    sourcesOf.set(to, [...(sourcesOf.get(to) ?? []), rootOf(de.nodo)]);
  }
  const waitsFor = (id: NodeId, seen = new Set<NodeId>()): Set<NodeId> => {
    if (seen.has(id)) return seen;
    seen.add(id);
    for (const source of sourcesOf.get(id) ?? []) waitsFor(source, seen);
    return seen;
  };
  return outputs.filter(({ source, sinks }) => {
    if (!sinks.length) return false;
    // A value that only goes through waits for nothing of the region.
    const awaited = taken.has(source.nodo) ? waitsFor(rootOf(source.nodo)) : new Set<NodeId>();
    return slow.some((id) => !awaited.has(id));
  });
}
