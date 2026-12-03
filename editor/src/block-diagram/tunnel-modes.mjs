// The modes of a loop's output tunnel in the editor (DT-119), as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-03-tunnel-modes-look.md, local evidence never committed): the Tunnel Mode submenu's
// rows and ticks, and the size of a tunnel that has the conditional terminal. The model is core/model/loop-tunnels.mjs.

import { TUNNEL_MODES, isConditionalTunnel, setConditionalTunnel, setTunnelMode, tunnelModeOf } from "../../../core/model/loop-tunnels.mjs";

const MENU_ROOT = "context.loop-tunnel-output.tunnel-mode";
const CONDITIONAL_ROW = `${MENU_ROOT}.conditional`;
const MODE_ROWS = Object.freeze(Object.values(TUNNEL_MODES));

/** A tunnel is 9 × 9; with the conditional terminal it is 9 × 18, the terminal being its lower half (look report L2, L6). */
export const TUNNEL_SIDE = 9;
export const CONDITIONAL_TUNNEL_HEIGHT = 18;

/** A conditional tunnel's terminals are spread over two bands: the data in the upper half, the condition in the lower one. */
export const TERMINAL_BANDS = 2;

/** The size `[width, height]` of an output tunnel that has the conditional terminal, or undefined for any other node. */
export const conditionalTunnelSize = (node) => (isConditionalTunnel(node) ? [TUNNEL_SIDE, CONDITIONAL_TUNNEL_HEIGHT] : undefined);

/** Whether the menu row `id` is one of the Tunnel Mode submenu's. */
export const isModeRow = (id) => id.startsWith(`${MENU_ROOT}.`);

/**
 * The graph after picking the Tunnel Mode row `id` on the output tunnel `nodeId`, or null when it is not a row of that
 * submenu. Conditional is a toggle: picking it again removes the terminal and leaves its wire broken where the terminal
 * was, which `placeOf(node, port)` says; the three modes are radio rows.
 */
export function pickedRow(g, cat, nodeId, id, placeOf) {
  if (!isModeRow(id)) return null;
  const node = g.nodos.find((candidate) => candidate.id === nodeId);
  if (id === CONDITIONAL_ROW) {
    const placeAsItWas = (current, port) => placeOf(current.id === nodeId ? node : current, port);
    return setConditionalTunnel(g, cat, nodeId, !isConditionalTunnel(node), placeAsItWas);
  }
  const mode = id.slice(MENU_ROOT.length + 1);
  if (!MODE_ROWS.includes(mode)) return null;
  // Picking the mode it already has changes nothing, so it is no undo step.
  return mode === tunnelModeOf(node) ? g : setTunnelMode(g, nodeId, mode);
}

/** The rows of the Tunnel Mode submenu that carry a tick: the mode, and Conditional when the tunnel has its terminal. */
export function menuMarks(node) {
  const marks = [`${MENU_ROOT}.${tunnelModeOf(node)}`];
  if (isConditionalTunnel(node)) marks.push(CONDITIONAL_ROW);
  return marks;
}
