// What the editor does to an Event Structure (DT-146): its cases with their events, and the event data node of each case.
// Pure functions over the graph. What each does was measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-22-event-structure-look-dialog.md) unless it says "unverified".

import { EVENT_DATA_NODE, EVENT_FILTER_NODE, dataRowPort, eventFrames, offeredFilterItems, offeredItems, shownItems } from "./event-structure.ts";
import { aflojarCablesHuerfanos, borrar, cambiarNodo, crearNodo, fijarConfig, fijarMarcos, registeredSourcesIn, registrationTerminalOf, tipos } from "./graph.ts";
import { EVENT_REGISTRATION_TERMINAL } from "./dynamic-events.ts";
import type { Catalog } from "./catalog-shapes.ts";
import type { DiagramNode, Frame, Graph, HandledEvent, NodeId, WireEnd } from "./graph-shapes.ts";
import type { RegisteredSource } from "./types.ts";

/** Where an event data node is born, from its structure's corner: on the frame's inner line, under the selector. */
export const DATA_NODE_OFFSET = Object.freeze({ x: 8, y: 60 });

/** A case as Edit Events leaves it: its events, and the case it was, by its index; a new one has none. */
export interface EditedCase {
  eventos: HandledEvent[];
  de?: number | undefined;
}

const nodeOf = (g: Graph, id: NodeId): DiagramNode => {
  const node = g.nodos.find((candidate) => candidate.id === id);
  if (!node) throw new Error(`The diagram has no node ${id}.`);
  return node;
};

/** What the registration wired to the Event Structure `structure` is registered for: what its dynamic events carry (DT-185). */
const sourcesAt = (g: Graph, cat: Catalog, structure: NodeId | undefined): RegisteredSource[] => registeredSourcesIn(g, structure, tipos(g, cat).entradas);

/** The event data node of case `frame` of `structure`, or undefined while it is hidden. */
export const dataNodeOf = (g: Graph, structure: NodeId, frame: number): DiagramNode | undefined => g.nodos.find((node) => node.tipo === EVENT_DATA_NODE && node.dentro === structure && node.marco === frame);

/** The event filter node of case `frame` of `structure`, or undefined: only a case of filter events has one. */
export const filterNodeOf = (g: Graph, structure: NodeId, frame: number): DiagramNode | undefined => g.nodos.find((node) => node.tipo === EVENT_FILTER_NODE && node.dentro === structure && node.marco === frame);

/** The graph with the event filter node case `frame` of `structure` has to have: a new one, the same, or none when its events are not filter events. */
function withFilterNodeInPlace(g: Graph, cat: Catalog, structure: NodeId, frame: number, eventos: HandledEvent[]): Graph {
  const items = offeredFilterItems({ eventos });
  const existing = filterNodeOf(g, structure, frame);
  if (!items.length) return existing ? borrar(g, [existing.id]) : g;
  if (existing) return g;
  const { x = 0, y = 0, tam } = nodeOf(g, structure);
  // Its x is its right edge, on the frame's inner line; the editor keeps it there.
  const created = crearNodo(g, cat, EVENT_FILTER_NODE, x + (tam?.ancho ?? 0) - DATA_NODE_OFFSET.x, y + DATA_NODE_OFFSET.y);
  return cambiarNodo(created.g, created.id, (node) => ({ ...node, dentro: structure, marco: frame, config: { ...node.config, items } }));
}

/** The graph with an event data node in case `frame` of `structure`, a row for each thing its events carry. */
export function withDataNode(g: Graph, cat: Catalog, structure: NodeId, frame: number): Graph {
  if (dataNodeOf(g, structure, frame)) return g;
  const { x = 0, y = 0, config } = nodeOf(g, structure);
  const created = crearNodo(g, cat, EVENT_DATA_NODE, x + DATA_NODE_OFFSET.x, y + DATA_NODE_OFFSET.y);
  const items = offeredItems((config?.marcos as Frame[] | undefined)?.[frame], sourcesAt(g, cat, structure));
  return cambiarNodo(created.g, created.id, (node) => ({ ...node, dentro: structure, marco: frame, config: { ...node.config, items } }));
}

/** How far under the structure's top its dynamic event terminals are (measured). */
export const DYNAMIC_TERMINAL_TOP = 20;

/** Show Dynamic Event Terminals: the structure with the terminal of a registration refnum, if it had none (DT-185). */
export function withRegistrationTerminal(g: Graph, cat: Catalog, structure: NodeId): Graph {
  if (registrationTerminalOf(g, structure)) return g;
  const { x = 0, y = 0 } = nodeOf(g, structure);
  const created = crearNodo(g, cat, EVENT_REGISTRATION_TERMINAL, x, y + DYNAMIC_TERMINAL_TOP);
  return cambiarNodo(created.g, created.id, (node) => ({ ...node, dentro: structure }));
}

/** Visible Items ▸ Dynamic Event Terminals: shown, or taken away. With a wire on it the row is greyed (measured). */
export function toggleRegistrationTerminal(g: Graph, cat: Catalog, structure: NodeId): Graph {
  const shown = registrationTerminalOf(g, structure);
  return shown ? borrar(g, [shown.id]) : withRegistrationTerminal(g, cat, structure);
}

/** Visible Items ▸ Event Data Node for This Case: shown, or taken away with its wires (that LabVIEW drops them is unverified). */
export function toggleDataNode(g: Graph, cat: Catalog, structure: NodeId, frame: number): Graph {
  const shown = dataNodeOf(g, structure, frame);
  return shown ? borrar(g, [shown.id]) : withDataNode(g, cat, structure, frame);
}

/**
 * The event data node `id` with the rows `items`. A wire follows its item to the row that shows it now; one whose item is
 * no longer shown stays, broken, with a loose end where the row was.
 */
export function withDataItems(g: Graph, cat: Catalog, id: NodeId, items: string[]): Graph {
  const before = shownItems(nodeOf(g, id));
  const free = items.map((item, row) => ({ item, row }));
  const newRow = before.map((item, row) => {
    // The same place first, so that a row with a copy of its item elsewhere does not move.
    const at = free.findIndex((place) => place.item === item && place.row === row);
    const found = at >= 0 ? at : free.findIndex((place) => place.item === item);
    return found < 0 ? null : free.splice(found, 1)[0].row;
  });
  const GONE = "gone";
  const moved = (end: WireEnd): WireEnd => {
    if (end.nodo !== id || end.puerto === undefined) return end;
    const row = newRow[before.findIndex((_, index) => dataRowPort(index) === end.puerto)];
    return { ...end, puerto: row === null || row === undefined ? GONE : dataRowPort(row) } as WireEnd;
  };
  const rewired = { ...g, cables: g.cables.map((wire) => ({ ...wire, de: moved(wire.de) })) };
  return aflojarCablesHuerfanos(fijarConfig(rewired, id, { items }), cat);
}

/** Select Item ▸: the row `row` shows `item`, and its wire stays on it. */
export function withRowItem(g: Graph, id: NodeId, row: number, item: string): Graph {
  return fijarConfig(g, id, { items: shownItems(nodeOf(g, id)).map((shown, index) => (index === row ? item : shown)) });
}

/** Add Element: a row above `row`, with the first item no row shows, or the row's own (which item LabVIEW takes is unverified). */
export function withRowAdded(g: Graph, cat: Catalog, id: NodeId, row: number): Graph {
  const items = shownItems(nodeOf(g, id));
  return withDataItems(g, cat, id, [...items.slice(0, row), unshownItem(g, cat, id, items) ?? items[row], ...items.slice(row)]);
}

/** Remove Element: the node keeps one row at least. */
export function withRowRemoved(g: Graph, cat: Catalog, id: NodeId, row: number): Graph {
  const items = shownItems(nodeOf(g, id));
  return items.length < 2 ? g : withDataItems(g, cat, id, items.filter((_, index) => index !== row));
}

/** The node stretched by its bottom edge to `count` rows: the new ones take the items not shown yet, then Source. */
export function withRowCount(g: Graph, cat: Catalog, id: NodeId, count: number): Graph {
  const items = shownItems(nodeOf(g, id)).slice(0, Math.max(1, count));
  while (items.length < count) items.push(unshownItem(g, cat, id, items) ?? "Source");
  return withDataItems(g, cat, id, items);
}

function unshownItem(g: Graph, cat: Catalog, id: NodeId, shown: string[]): string | undefined {
  const { dentro, marco = 0 } = nodeOf(g, id);
  return offeredItems(dentro === undefined ? undefined : eventFrames(nodeOf(g, dentro))[marco], sourcesAt(g, cat, dentro)).find((item) => !shown.includes(item));
}

/**
 * The Event Structure `structure` with the cases `cases`, the one of index `active` in view. A new case gets its event data
 * node; one whose events carry other things now keeps the rows that are still offered, or shows all of them if it showed
 * all before (what LabVIEW keeps is unverified).
 */
export function withCases(g: Graph, cat: Catalog, structure: NodeId, cases: EditedCase[], active: number): Graph {
  const before = eventFrames(nodeOf(g, structure));
  const sources = sourcesAt(g, cat, structure);
  let edited = fijarConfig(fijarMarcos(g, cat, structure, cases as Frame[]), structure, { activo: active });
  cases.forEach(({ de, eventos }, frame) => {
    edited = withFilterNodeInPlace(edited, cat, structure, frame, eventos);
    if (de === undefined) edited = withDataNode(edited, cat, structure, frame);
    const node = dataNodeOf(edited, structure, frame);
    if (de === undefined || !node) return;
    const [was, is] = [offeredItems(before[de], sources), offeredItems({ eventos }, sources)];
    if (sameItems(was, is)) return;
    const shown = shownItems(node);
    const kept = shown.filter((item) => is.includes(item));
    edited = withDataItems(edited, cat, node.id, sameItems(shown, was) || !kept.length ? is : kept);
  });
  return edited;
}

const sameItems = (one: string[], other: string[]): boolean => one.length === other.length && one.every((item, index) => item === other[index]);
