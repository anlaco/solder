// How a Call By Reference takes the terminals of the strict reference wired to it (DT-181), as LabVIEW's does at once when it is
// wired (labview-captures/reports/2026-12-31-ovi-references.md, part 1).
//
// What becomes of a wire when the connector changes under it was not measured in LabVIEW. A wire stays on the cell of the pane it was
// on, if the new connector has a terminal of the same direction there; if not, it is left broken with a loose end, as the wire of a
// subOVI that lost a terminal is (DT-046): nothing the user drew goes away.

import { connectorPortName, isConnectorPort, isStrictOviReference } from "./ovi-references.ts";
import type { ResolvedTypes } from "./catalog-shapes.ts";
import type { DiagramNode, Graph, Wire, WireEnd } from "./graph-shapes.ts";
import type { ConnectorOfType, RefnumType } from "./types.ts";

/** Where a terminal of a node is on the canvas. */
export type PlaceOf = (node: DiagramNode, port: string) => [number, number];

const cornerOf: PlaceOf = (node) => [node.x ?? 0, node.y ?? 0];
const isLoose = (end: WireEnd): boolean => end.nodo === undefined;

/** The strict reference that reaches the call, undefined when none does. */
function wiredReference(g: Graph, call: DiagramNode, resolved: ResolvedTypes): RefnumType | undefined {
  const wire = g.cables.find(({ a }) => a.nodo === call.id && a.puerto === "reference");
  const type = wire?.de.nodo === undefined ? undefined : resolved.salidas.get(`${wire.de.nodo}.${wire.de.puerto}`);
  return isStrictOviReference(type) ? type : undefined;
}

/** The port each terminal of `before` has on `after`, by its name; one that has none there is not in the map. */
function portsAfter(before: ConnectorOfType, after: ConnectorOfType): Map<string, string> {
  const ports = new Map<string, string>();
  const samePattern = before.pattern === after.pattern;
  before.terminals.forEach(({ cell, dir }, index) => {
    const found = after.terminals.findIndex((terminal) => samePattern && terminal.cell === cell && terminal.dir === dir);
    if (found >= 0) ports.set(connectorPortName(index), connectorPortName(found));
  });
  return ports;
}

/** `g` with `call` of the type of the strict reference wired to it; `g` itself when it has it, or none is wired. */
export function withCallAdapted(g: Graph, call: DiagramNode, resolved: ResolvedTypes, placeOf: PlaceOf = cornerOf): Graph {
  const type = wiredReference(g, call, resolved);
  const held = call.config?.type;
  if (!type || JSON.stringify(type) === JSON.stringify(held)) return g;
  const heldConnector = isStrictOviReference(held) ? held.connector : { terminals: [] };
  const kept = portsAfter(heldConnector, type.connector!);
  const moved = (end: WireEnd): WireEnd => {
    if (end.nodo !== call.id || !end.puerto || !isConnectorPort(end.puerto)) return end;
    const port = kept.get(end.puerto);
    return port === undefined ? { suelto: placeOf(call, end.puerto) } : { ...end, puerto: port };
  };
  const cables = g.cables.map((wire): Wire => ({ ...wire, de: moved(wire.de), a: moved(wire.a) })).filter(({ de, a }) => !(isLoose(de) && isLoose(a)));
  return { ...g, cables, nodos: g.nodos.map((node) => (node.id === call.id ? { ...node, config: { ...node.config, type } } : node)) };
}
