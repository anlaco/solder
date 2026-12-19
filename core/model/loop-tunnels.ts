// The modes of a loop's output tunnel (DT-119), as LabVIEW 2026 Q3 has them
// (labview-captures/reports/2026-12-03-tunnel-modes-run.md, local evidence never committed): Last Value, Indexing or
// Concatenating, and, on top of any of the three, Conditional, which adds a Boolean terminal inside the loop next to
// the tunnel. LabVIEW keeps it the same way: one IndexMode and a separate IsConditional on the tunnel.
//
// The node keeps them in its config: `indexado` (the key Indexing has always had in the graph), `concatenating` and
// `conditional`. The condition is an input port of the tunnel itself, `condition`, so it moves with it: in LabVIEW it is
// the lower half of the same 9 × 18 object (look report L2, L6).

import { aflojarCablesHuerfanos, fijarConfig } from "./graph.ts";
import type { Catalog, Port } from "./catalog-shapes.ts";
import type { DiagramNode, Direction, Graph, NodeId, Point } from "./graph-shapes.ts";

export const TUNNEL_MODES = Object.freeze({ lastValue: "last-value", indexing: "indexing", concatenating: "concatenating" });

/** A mode of an output tunnel. */
export type TunnelMode = (typeof TUNNEL_MODES)[keyof typeof TUNNEL_MODES];

/** The name of the conditional terminal's port on an output tunnel. */
export const CONDITION_PORT = "condition";

/** The mode of an output tunnel: one of TUNNEL_MODES. */
export function tunnelModeOf(node: DiagramNode): TunnelMode {
  if (node.config?.concatenating) return TUNNEL_MODES.concatenating;
  return node.config?.indexado ? TUNNEL_MODES.indexing : TUNNEL_MODES.lastValue;
}

/** Whether an output tunnel has a conditional terminal. */
export const isConditionalTunnel = (node: DiagramNode): boolean => node.tipo === "tunnel-out" && !!node.config?.conditional;

/** Sets the mode of the output tunnel `id`; its conditional terminal, if it has one, stays (run report R5–R7). */
export function setTunnelMode(g: Graph, id: NodeId, mode: TunnelMode): Graph {
  return fijarConfig(g, id, { indexado: mode === TUNNEL_MODES.indexing, concatenating: mode === TUNNEL_MODES.concatenating });
}

/**
 * Adds or removes the conditional terminal of the output tunnel `id`. Removing it leaves its wire broken, with a loose end
 * where the terminal was, as LabVIEW does (look report L3); `placeOf(node, port)` gives that point, the node's by default.
 */
export function setConditionalTunnel(g: Graph, cat: Catalog, id: NodeId, on: boolean, placeOf?: (node: DiagramNode, port?: string) => Point): Graph {
  const withConfig = fijarConfig(g, id, { conditional: on });
  return on ? withConfig : aflojarCablesHuerfanos(withConfig, cat, placeOf);
}

/** The port of an output tunnel's conditional terminal: a Boolean inside the loop. */
export const conditionPort = (dir: Direction): Port => ({ name: CONDITION_PORT, label: "", type: "boolean", lado: "dentro", dir });
