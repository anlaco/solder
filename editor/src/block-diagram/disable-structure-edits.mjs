// The changes a Disable structure's border menu makes to the diagram (DT-150), as measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-24-disable-structures.md, Q2 and Q6). Pure functions of a graph.

import * as Gr from "../../../core/model/graph.ts";
import { CONDITIONAL_DISABLE, DIAGRAM_DISABLE, disableFrames } from "../../../core/model/disable-structure.ts";

const nodeOf = (g, id) => g.nodos.find((node) => node.id === id);
/** The frame a Disable structure shows. */
export const shownFrame = (structure) => Math.min(structure.config?.activo ?? 0, disableFrames(structure).length - 1);

/** Each frame with where it was, so that Gr.fijarMarcos keeps its contents with it. */
const withOrigins = (structure) => disableFrames(structure).map((frame, index) => ({ ...frame, de: index }));

/** The structure with a frame more beside the one shown, which it then shows. A Diagram Disable's is Disabled (Q2). */
export function withFrameAdded(g, id, isAfter, frame = {}) {
  const structure = nodeOf(g, id);
  const position = shownFrame(structure) + (isAfter ? 1 : 0);
  const frames = withOrigins(structure);
  frames.splice(position, 0, frame);
  return Gr.fijarConfig(Gr.fijarMarcos(g, undefined, id, frames), id, { activo: position });
}

export function withoutShownFrame(g, id) {
  const structure = nodeOf(g, id);
  if (disableFrames(structure).length < 2) return g;
  return Gr.fijarMarcos(g, undefined, id, withOrigins(structure).filter((frame) => frame.de !== shownFrame(structure)));
}

/** The frames with the flag `key` on the one shown alone, or on none: only one is enabled, or the Default. */
export function withOnlyShown(g, id, key, isOn) {
  const structure = nodeOf(g, id);
  const marcos = disableFrames(structure).map(({ [key]: _flag, ...frame }, index) => (isOn && index === shownFrame(structure) ? { ...frame, [key]: true } : frame));
  return Gr.fijarConfig(g, id, { marcos });
}

/**
 * The diagram without the structure and with what the frame shown holds in its place, its wires joined through where the tunnels were. The other frames
 * go, the one that runs too when it is not the one shown (measured, Q2). `repair` gives what comes out the tunnels of the structures it is now in.
 */
export function withoutStructure(g, cat, id, repair) {
  const structure = nodeOf(g, id);
  const frame = shownFrame(structure);
  const tunnels = new Map(g.nodos.filter((node) => node.dentro === id && node.marco === undefined).map((node) => [node.id, node]));
  const intoTunnel = (tunnel) => g.cables.find((wire) => wire.a.nodo === tunnel.id && wire.a.puerto === (tunnel.tipo === "tunnel-in" ? "x" : `x-${frame}`));
  /** The end that feeds a wire, back through the tunnels: null when one of them has no wire. */
  const sourceOf = (end) => {
    let source = end;
    while (source && tunnels.has(source.nodo)) source = intoTunnel(tunnels.get(source.nodo))?.de;
    return source;
  };
  const cables = g.cables.filter((wire) => !tunnels.has(wire.a.nodo)).flatMap((wire) => {
    if (!tunnels.has(wire.de.nodo)) return [wire];
    const { codos: _bends, ...joined } = wire;
    const source = sourceOf(wire.de);
    return [{ ...joined, de: source ?? { suelto: [tunnels.get(wire.de.nodo).x, tunnels.get(wire.de.nodo).y] } }];
  });
  const kept = g.nodos.filter((node) => node.dentro === id && node.marco === frame).map((node) => node.id);
  const joinedGraph = Gr.meter({ ...g, cables }, cat, kept, structure.dentro, structure.marco);
  return repair(Gr.borrar(joinedGraph, [id]));
}

/** Replace with the other Disable structure: a frame that was enabled is the Default, and the other way round; conditions do not fit a Diagram Disable. */
export function replacedStructure(g, id) {
  const structure = nodeOf(g, id);
  const isDiagram = structure.tipo === DIAGRAM_DISABLE;
  const marcos = disableFrames(structure).map((frame) => (isDiagram ? (frame.enabled ? { default: true } : {}) : frame.default ? { enabled: true } : {}));
  return { ...g, nodos: g.nodos.map((node) => (node.id === id ? { ...node, tipo: isDiagram ? CONDITIONAL_DISABLE : DIAGRAM_DISABLE, config: { ...node.config, marcos } } : node)) };
}
