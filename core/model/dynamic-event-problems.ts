// What breaks an OVI because of its user events and registrations (DT-185), in Solder's words. Measured in LabVIEW 2026 Q3
// (labview-captures/reports/2027-01-01-dynamic-events.md §2) unless it says "unverified".

import { CREATE_USER_EVENT, REGISTRATION_PORT, dynamicSource, isUserEventRefnum, registeredSource, sourcesOf } from "./dynamic-events.ts";
import { EVENT_STRUCTURE, eventFrames, handledEvents } from "./event-structure.ts";
import { registrationTerminalOf } from "./graph.ts";
import { esCluster } from "./types.ts";
import type { EventProblem } from "./event-structure.ts";
import type { ResolvedTypes } from "./catalog-shapes.ts";
import type { DiagramNode, Graph } from "./graph-shapes.ts";

/** A user event is named by the label of its data, and its data node by those of the elements: none may be missing. */
function unnamedEventProblem(node: DiagramNode, resolved: ResolvedTypes): string | undefined {
  const type = resolved.salidas.get(`${node.id}.user-event`);
  if (!isUserEventRefnum(type)) return undefined;
  if (!type.name) return "Create User Event: what is wired to user event datatype has no label, and the event would have no name.";
  if (esCluster(type.of) && !type.of.cluster.length) return "Create User Event: the cluster wired to user event datatype is empty.";
  return esCluster(type.of) && type.of.cluster.some(({ name }) => !name) ? "Create User Event: an element of the cluster wired to user event datatype has no label." : undefined;
}

function registrationProblems(g: Graph, structure: DiagramNode, resolved: ResolvedTypes): string[] {
  const terminal = registrationTerminalOf(g, structure.id);
  const sources = terminal ? sourcesOf(resolved.entradas.get(`${terminal.id}.${REGISTRATION_PORT}`)) : [];
  return eventFrames(structure).flatMap((frame, index) => handledEvents(frame)
    .filter((event) => dynamicSource(event.source) !== undefined && !registeredSource(event, sources))
    .map(() => `Event Structure: case [${index}] handles an event that the registration wired to it does not have.`));
}

export function dynamicEventProblems(g: Graph, resolved: ResolvedTypes): EventProblem[] {
  return g.nodos.flatMap((node) => {
    const unnamed = node.tipo === CREATE_USER_EVENT ? unnamedEventProblem(node, resolved) : undefined;
    const texts = node.tipo === EVENT_STRUCTURE ? registrationProblems(g, node, resolved) : unnamed === undefined ? [] : [unnamed];
    return texts.map((text) => ({ node: node.id, text }));
  });
}
