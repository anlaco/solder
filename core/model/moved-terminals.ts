// What becomes of the wires of a node whose terminals change under them, as a Call By Reference's do with another connector (DT-181) and an
// Invoke Node's with another method (DT-184). It was not measured in LabVIEW: a wire follows its terminal, or is left broken with a loose
// end, as the wire of a subOVI that lost a terminal is (DT-046): nothing the user drew goes away.

import type { DiagramNode, Graph, Wire, WireEnd } from "./graph-shapes.ts";

/** Where a terminal of a node is on the canvas. */
export type PlaceOf = (node: DiagramNode, port: string) => [number, number];

export const cornerOf: PlaceOf = (node) => [node.x ?? 0, node.y ?? 0];
const isLoose = (end: WireEnd): boolean => end.nodo === undefined;

/** The wires of `g`, those of `node` on the port that `portAfter` gives for theirs, or with a loose end where it gives none. */
export function movedWires(g: Graph, node: DiagramNode, portAfter: (port: string) => string | undefined, placeOf: PlaceOf = cornerOf): Wire[] {
  const moved = (end: WireEnd): WireEnd => {
    if (end.nodo !== node.id || !end.puerto) return end;
    const port = portAfter(end.puerto);
    return port === undefined ? { suelto: placeOf(node, end.puerto) } : { ...end, puerto: port };
  };
  return g.cables.map((wire): Wire => ({ ...wire, de: moved(wire.de), a: moved(wire.a) })).filter(({ de, a }) => !(isLoose(de) && isLoose(a)));
}
