// The Event Structure (DT-146): the names of its events, what each carries, what its frames handle and what breaks it.
// Measured in LabVIEW 2026 Q3: labview-captures/reports/2026-12-22-event-structure-*.md. A pure module, shared by the
// editor, the compiler and the tests.
//
// A frame holds `eventos`, the events it handles, each by its name (never by a number of NI's) and its source: a control
// by its node name, as a Local Variable links its object, or the OVI, a pane or the application. Its event data node is
// a node of the frame whose `config.items` are the rows it shows.

import { USER_EVENT, USER_EVENT_REFNUM_ITEM, USER_EVENT_TYPE_NUMBER, dataElementOf, dynamicSource, itemLabel, registeredSource, userEventItems, valueTypeOfSource } from "./dynamic-events.ts";
import { MODS, modsType, operatorFieldType } from "./operator-events.ts";
import { VARIANT, esEnum, strictRefnum } from "./types.ts";
import type { PortType, PortWithoutDirection } from "./catalog-shapes.ts";
import type { DiagramNode, EventSource, Frame, Graph, HandledEvent, NodeId } from "./graph-shapes.ts";
import type { DataType, RefnumType, RegisteredSource } from "./types.ts";

export const EVENT_STRUCTURE = "event-structure";
export const EVENT_TIMEOUT_TERMINAL = "event-timeout";
export const EVENT_DATA_NODE = "event-data-node";
/** Where a case that handles filter events answers them: its rows are inputs. */
export const EVENT_FILTER_NODE = "event-filter-node";

/**
 * The items of the data node's Type, in the order LabVIEW's own enumeration has them (measured, U32 there): an event's
 * place in it is the number its Type carries.
 */
export const EVENT_TYPE_ITEMS: readonly string[] = Object.freeze([
  "Null", "Timeout", "Annotation Menu Selection", "Annotation Menu Selection?", "App Instance Close", "App Instance Close?", "Autoscale Range Change", "Bookmark Info Change",
  "Cell Edit", "Cell Edit?", "Cursor Grab", "Cursor Grab?", "Cursor Menu Selection", "Cursor Menu Selection?", "Cursor Move", "Cursor Release", "Data Change", "Direction Change",
  "Display State Change", "Drag Ended", "Drag Enter", "Drag Leave", "Drag Over", "Drag Source Update", "Drag Starting", "Drag Starting?", "Drop", "Exec State Change", "Key Down",
  "Key Down?", "Key Repeat", "Key Repeat?", "Key Up", "Listbox Double Click", "Menu Activation?", "Menu Selection (App)", "Menu Selection? (App)", "Menu Selection (User)",
  "Mouse Down", "Mouse Down?", "Mouse Enter", "Mouse Leave", "Mouse Move", "Mouse Up", "Mouse Wheel", "NI Security User Change (App)", "Pane Size", "Panel Close", "Panel Close?",
  "Panel Resize", "Plot Attribute Change", "Scale Range Change", "Shortcut Menu Activation?", "Shortcut Menu Selection (App)", "Shortcut Menu Selection? (App)",
  "Shortcut Menu Selection (User)", "Tree Double Click", "Tree Drag", "Tree Drag?", "Tree Drop", "Tree Drop?", "Tree Item Close", "Tree Item Close?", "Tree Item Open",
  "Tree Item Open?", "URL Change?", "User Event", "Value Change",
]);

/** Where an event may come from. */
export type EventScope = "none" | "control" | "this-ovi" | "pane" | "application" | "dynamic";

/** An event Solder handles: its name in the file, LabVIEW's words for it, where it comes from and what it carries. */
export interface EventDefinition {
  name: string;
  label: string;
  scopes: readonly EventScope[];
  /** The rows its event data node offers after Source, Type and Time. */
  items: readonly string[];
  /** The operator's mouse or keyboard makes it: a viewer sends it with its fields (operator-events.ts). */
  operator?: true;
  /** The names of its Mods. */
  mods?: readonly string[];
  /** A filter event: the program may discard it before it happens. Its case has an event filter node, with these rows. */
  filterItems?: readonly string[];
}

export const TIMEOUT_EVENT = "timeout";
export const VALUE_CHANGE_EVENT = "value-change";
/** The operator asks to close the window, which waits for the answer. */
export const PANEL_CLOSE_QUESTION = "panel-close?";
/** The row of an event filter node that says whether the event is discarded. */
export const DISCARD_ITEM = "Discard?";

/** The rows every event carries. */
export const COMMON_ITEMS: readonly string[] = Object.freeze(["Source", "Type", "Time"]);

const CLICK_ITEMS = ["CtlRef", "Coords", "Button", "Mods", "PlatMods"];
const KEY_ITEMS = ["CtlRef", "Char", "VKey", "ScanCode", "Mods", "PlatMods"];
const ON_CONTROLS_AND_PANE: readonly EventScope[] = ["control", "pane"];
const ON_CONTROLS_AND_OVI: readonly EventScope[] = ["control", "this-ovi"];
const operatorEvent = (name: string, label: string, scopes: readonly EventScope[], items: string[], mods?: readonly string[]): EventDefinition => ({ name, label, scopes, items, operator: true, ...(mods && { mods }) });

export const EVENTS: readonly EventDefinition[] = Object.freeze([
  { name: TIMEOUT_EVENT, label: "Timeout", scopes: ["none"], items: [] },
  { name: VALUE_CHANGE_EVENT, label: "Value Change", scopes: ["control", "dynamic"], items: ["CtlRef", "OldVal", "NewVal"] },
  operatorEvent("mouse-down", "Mouse Down", ON_CONTROLS_AND_PANE, CLICK_ITEMS, MODS.click),
  operatorEvent("mouse-up", "Mouse Up", ON_CONTROLS_AND_PANE, CLICK_ITEMS, MODS.click),
  operatorEvent("mouse-move", "Mouse Move", ON_CONTROLS_AND_PANE, ["CtlRef", "Coords"]),
  operatorEvent("mouse-enter", "Mouse Enter", ["control", "pane", "this-ovi"], ["CtlRef"]),
  operatorEvent("mouse-leave", "Mouse Leave", ["control", "pane", "this-ovi"], ["CtlRef"]),
  operatorEvent("mouse-wheel", "Mouse Wheel", ON_CONTROLS_AND_PANE, ["CtlRef", "Coords", "Delta", "Orientation", "ButtonMods", "Mods", "PlatMods"], MODS.wheel),
  operatorEvent("key-down", "Key Down", ON_CONTROLS_AND_OVI, KEY_ITEMS, MODS.key),
  operatorEvent("key-repeat", "Key Repeat", ON_CONTROLS_AND_OVI, KEY_ITEMS, MODS.key),
  operatorEvent("key-up", "Key Up", ON_CONTROLS_AND_OVI, ["CtlRef", "ScanCode", "Mods", "PlatMods"], MODS.key),
  { name: PANEL_CLOSE_QUESTION, label: "Panel Close?", scopes: ["this-ovi"], items: [], filterItems: [DISCARD_ITEM] },
  { name: USER_EVENT, label: "User Event", scopes: ["dynamic"], items: [] },
]);

const EVENTS_BY_NAME = new Map(EVENTS.map((event) => [event.name, event]));

export const eventNamed = (name: string): EventDefinition | undefined => EVENTS_BY_NAME.get(name);

/** Whether an event is a filter event. */
export const isFilterEvent = (event: EventDefinition | undefined): boolean => event?.filterItems !== undefined;

/** Whether an event locks the panel until its case ends: a filter event always does (measured). */
export const locksPanel = (event: HandledEvent): boolean => !!event.lock || isFilterEvent(eventNamed(event.event));

/** The number an event's Type carries. */
export const eventTypeNumber = (event: EventDefinition): number => (event.name === USER_EVENT ? USER_EVENT_TYPE_NUMBER : EVENT_TYPE_ITEMS.indexOf(event.label));

/** The events a frame handles. */
export const handledEvents = (frame: Frame | undefined): HandledEvent[] => frame?.eventos ?? [];

/** The frames of the Event Structure `structure`. */
export const eventFrames = (structure: DiagramNode | undefined): Frame[] => (Array.isArray(structure?.config?.marcos) ? structure.config.marcos : []);

/** The node name of the control an event comes from, or null when it comes from elsewhere. */
export const eventControl = (event: HandledEvent): string | null => (typeof event.source === "string" ? event.source : null);

/** Where an event comes from. */
export function eventScope(source: EventSource | undefined): EventScope {
  if (source === undefined) return "none";
  if (typeof source === "string") return "control";
  return "scope" in source ? source.scope : "dynamic";
}

/** The ids of the controls whose changes lock the panel until their case ends. */
export function lockingControls(g: Graph): Set<NodeId> {
  const events = handledIn(g).filter((event) => event.lock && event.event === VALUE_CHANGE_EVENT);
  return new Set(events.flatMap((event) => eventSourceNode(g, event)?.id ?? []));
}

/** The events of the mouse and the keyboard some structure of `g` handles, as a viewer that runs it has to know them. */
export function handledOperatorEvents(g: Graph): { event: string; scope: EventScope; nodo?: NodeId; locksPanel?: true }[] {
  const events = handledIn(g).filter(({ event }) => eventNamed(event)?.operator);
  const locking = new Set(events.filter((event) => event.lock).map(eventKey));
  return [...new Map(events.map((event) => [eventKey(event), event])).values()].map((event) => {
    const nodo = eventSourceNode(g, event)?.id;
    return { event: event.event, scope: eventScope(event.source), ...(nodo !== undefined && { nodo }), ...(locking.has(eventKey(event)) && { locksPanel: true as const }) };
  });
}

const handledIn = (g: Graph): HandledEvent[] => g.nodos.filter((node) => node.tipo === EVENT_STRUCTURE).flatMap(eventFrames).flatMap(handledEvents);

/**
 * Whether the window of `g` has to ask its Run before it closes: some case handles Panel Close?, or some event locks the
 * panel, and then the window waits too (measured).
 */
export const asksBeforeClosing = (g: Graph): boolean => handledIn(g).some(locksPanel);

/** Whether some case of `g` handles Panel Close?, and so answers for the window. */
export const handlesPanelClose = (g: Graph): boolean => handledIn(g).some(({ event }) => event === PANEL_CLOSE_QUESTION);

/** What makes two events the same: their name and their source. */
export const eventKey = ({ event, source }: HandledEvent): string => JSON.stringify([event, source ?? null]);

const panelNodeNamed = (g: Graph, name: string | null): DiagramNode | undefined => (name === null ? undefined : g.nodos.find((node) => node.name === name && node.panel !== undefined) ?? g.nodos.find((node) => node.name === name));

/** The control or indicator an event comes from, or undefined when it comes from elsewhere or is not on the panel. */
export const eventSourceNode = (g: Graph, event: HandledEvent): DiagramNode | undefined => panelNodeNamed(g, eventControl(event));

/**
 * `g` without the events of the controls named `gone`, deleted from the panel: their cases stay, and one left with no
 * event breaks the OVI (measured).
 */
export function withoutEventsOf(g: Graph, gone: ReadonlySet<string>): Graph {
  const isGone = (event: HandledEvent) => gone.has(eventControl(event) ?? "");
  if (!gone.size || !g.nodos.some((node) => node.tipo === EVENT_STRUCTURE && eventFrames(node).some((frame) => handledEvents(frame).some(isGone)))) return g;
  const kept = (frame: Frame): Frame => ({ ...frame, eventos: handledEvents(frame).filter((event) => !isGone(event)) });
  return { ...g, nodos: g.nodos.map((node) => (node.tipo === EVENT_STRUCTURE ? { ...node, config: { ...node.config, marcos: eventFrames(node).map(kept) } } : node)) };
}

/**
 * The name of each case of `structure`, as its selector and the Edit Events dialog say it (measured): the controls of one
 * event in quotes and after them the event, `"a", "b": Value Change`; several events apart by a semicolon, those of the OVI
 * itself, which name no source, first: `Key Down;  "Pane": Mouse Down`; empty with none. One of the registration wired, whose
 * sources are `sources`, is named in angle brackets: `<myData>: User Event` (measured, DT-185).
 */
export function caseNames(g: Graph, frames: Frame[], sources: readonly RegisteredSource[] = []): string[] {
  const sourceName = (event: HandledEvent): string => {
    const place = dynamicSource(event.source);
    if (place !== undefined) return `<${sources[place]?.name ?? `#${place + 1}`}>`;
    return `"${eventScope(event.source) === "pane" ? "Pane" : eventSourceNode(g, event)?.label?.text ?? eventControl(event)}"`;
  };
  return frames.map((frame) => {
    const groups: { label: string; sources: string[] }[] = [];
    const events = handledEvents(frame);
    const namesSource = (event: HandledEvent) => ["control", "pane", "dynamic"].includes(eventScope(event.source));
    for (const event of [...events.filter((event) => !namesSource(event)), ...events.filter(namesSource)]) {
      const label = eventNamed(event.event)?.label ?? event.event;
      const source = namesSource(event) ? [sourceName(event)] : [];
      const last = groups.at(-1);
      if (last?.label === label && source.length) last.sources.push(...source);
      else groups.push({ label, sources: source });
    }
    return groups.map(({ label, sources }) => (sources.length ? `${sources.join(", ")}: ${label}` : label)).join(";  ");
  });
}

/** The frame an event data node or an event filter node is in: its structure's, or undefined when it is not in an Event Structure's. */
export function frameOfDataNode(g: Graph, node: DiagramNode): Frame | undefined {
  const structure = g.nodos.find((candidate) => candidate.id === node.dentro);
  return structure?.tipo === EVENT_STRUCTURE && node.marco !== undefined ? eventFrames(structure)[node.marco] : undefined;
}

/**
 * The rows the event data node of `frame` can show: the ones every event it handles carries (measured: a Value Change
 * and a Mouse Down in one case leave Source, Type, Time and CtlRef). A frame with no event has the common three. `sources` are
 * those of the registration wired to its structure, whose user events say what they carry.
 */
export function offeredItems(frame: Frame | undefined, sources: readonly RegisteredSource[] = []): string[] {
  const definitions = handledEvents(frame).map(({ event }) => eventNamed(event));
  const [first, ...rest] = definitions;
  if (!first || rest.some((definition) => !definition)) return [...COMMON_ITEMS];
  const areAlike = (item: string): boolean => {
    if (item === "Mods") return rest.every((definition) => definition!.mods === first.mods);
    // The pane and the OVI have no refnum yet: LabVIEW's PaneRef and VIRef.
    return item !== "CtlRef" || handledEvents(frame).every((event) => ["control", "dynamic"].includes(eventScope(event.source)));
  };
  const panelItems = first.items.filter((item) => rest.every((definition) => definition!.items.includes(item)) && areAlike(item));
  return [...COMMON_ITEMS, ...panelItems, ...userEventItems(registeredSourcesOf(frame, sources)).keys()];
}

/** The sources of the registration that `frame` handles; none when one of its events is of the panel or its source is gone. */
function registeredSourcesOf(frame: Frame | undefined, sources: readonly RegisteredSource[]): RegisteredSource[] {
  const registered = handledEvents(frame).map((event) => registeredSource(event, sources));
  return registered.includes(undefined) ? [] : (registered as RegisteredSource[]);
}

/** The rows an event data node or an event filter node shows: the ones of its configuration. */
export const shownItems = (node: DiagramNode): string[] => ((node.config?.items ?? (node.tipo === EVENT_FILTER_NODE ? [DISCARD_ITEM] : [...COMMON_ITEMS])) as string[]);

/** The rows the event filter node of `frame` can show: what every event it handles lets the program answer; none in a case of notify events. */
export function offeredFilterItems(frame: Frame | undefined): string[] {
  const [first, ...rest] = handledEvents(frame).map(({ event }) => eventNamed(event)?.filterItems ?? []);
  return (first ?? []).filter((item) => rest.every((items) => items.includes(item)));
}

const VALUE_ITEMS = new Set(["OldVal", "NewVal"]);
/** Source, Type and Time are U32 in LabVIEW (measured); Type is an enumeration, which Solder's enums hold in a U16. */
const TYPE_OF_ITEM: Readonly<Record<string, DataType>> = Object.freeze({ Source: "u32", Type: { enum: [...EVENT_TYPE_ITEMS] }, Time: "u32" });

/** The port of a row, by its place: two rows may show the same item. */
export const dataRowPort = (row: number): string => `row-${row}`;

/** The type of a row of an event data node. `V` is the value of the control its events come from (eventValueType); what a user event carries has a variable called as its row. */
function dataItemType(item: string): PortType {
  if (item === USER_EVENT_REFNUM_ITEM || dataElementOf(item) !== undefined) return { var: item };
  if (item === "Type") return { var: item, defecto: TYPE_OF_ITEM[item] };
  if (item === "CtlRef") return { var: "R" };
  if (item === "Mods") return { var: "M" };
  return TYPE_OF_ITEM[item] ?? operatorFieldType(item) ?? { var: "V" };
}

/** The outputs of an event data node, one a row. */
export const eventDataPorts = (node: DiagramNode): PortWithoutDirection[] => shownItems(node).map((item, row) => ({ name: dataRowPort(row), label: itemLabel(item), type: dataItemType(item) }));

/** What the rows of the event data node `node` that only a user event has are of: its refnum, its data, and Type, a plain number with 1000 in it (measured). */
export function userEventVariables(g: Graph, node: DiagramNode, sources: readonly RegisteredSource[]): Record<string, DataType> {
  const frame = frameOfDataNode(g, node);
  const hasUserEvent = handledEvents(frame).some(({ event }) => event === USER_EVENT);
  return { ...(hasUserEvent && { Type: "u32" }), ...Object.fromEntries(userEventItems(registeredSourcesOf(frame, sources))) };
}

/** The inputs of an event filter node, one a row; one left unwired does not discard the event (measured). */
export const eventFilterPorts = (node: DiagramNode): PortWithoutDirection[] => shownItems(node).map((item, row) => ({ name: dataRowPort(row), label: item, type: "boolean", default: 0 }));

/** The types of the controls whose events the frame of `node` handles; undefined for one that is gone. */
function eventSourceTypes(g: Graph, node: DiagramNode, typeOf: (panelObject: DiagramNode) => DataType | undefined, sources: readonly RegisteredSource[]): (DataType | undefined)[] {
  return handledEvents(frameOfDataNode(g, node)).map((event) => {
    const registered = registeredSource(event, sources);
    if (registered) return valueTypeOfSource(registered);
    const source = eventSourceNode(g, event);
    return source && typeOf(source);
  });
}

/**
 * Whether the controls of the frame of `node` hold different types, in whatever: a DBL and an I32, two enums with other items. OldVal
 * and NewVal are then variants, each event's with the type and the label of its own control (measured, DT-147). So they are with a
 * control registered by a reference that does not say its type (measured, DT-185).
 */
export function eventValuesDiffer(g: Graph, node: DiagramNode, typeOf: (panelObject: DiagramNode) => DataType | undefined, sources: readonly RegisteredSource[] = []): boolean {
  const types = eventSourceTypes(g, node, typeOf, sources);
  const isUntyped = (event: HandledEvent) => (registeredSource(event, sources)?.type as RefnumType | undefined)?.of === undefined;
  if (handledEvents(frameOfDataNode(g, node)).some((event) => dynamicSource(event.source) !== undefined && isUntyped(event))) return true;
  return !types.includes(undefined) && types.some((type) => !sameType(type, types[0]));
}

/** The one type OldVal and NewVal have in the frame of `node`: its controls', when all hold the same, or a variant; undefined when one is gone. */
export function eventValueType(g: Graph, node: DiagramNode, typeOf: (panelObject: DiagramNode) => DataType | undefined, sources: readonly RegisteredSource[] = []): DataType | undefined {
  const [first, ...rest] = eventSourceTypes(g, node, typeOf, sources);
  if (first === undefined || rest.includes(undefined)) return undefined;
  return rest.every((type) => sameType(type, first)) ? first : VARIANT;
}

/** The type of Mods in the frame of `node`: its events' names, when they have the same. */
export function eventModsType(g: Graph, node: DiagramNode): DataType | undefined {
  const [first, ...rest] = handledEvents(frameOfDataNode(g, node)).map(({ event }) => eventNamed(event)?.mods);
  return first && rest.every((names) => names === first) ? modsType(first) : undefined;
}

/**
 * The refnum CtlRef gives in the frame of `node`: of its controls' class, when they are all of one, and strict when their values
 * have one type, `valueType`; undefined otherwise (LabVIEW's refnum of a class they share is not built).
 */
export function eventReferenceType(g: Graph, node: DiagramNode, valueType: DataType | undefined, classOf: (blockType: string) => string | undefined, sources: readonly RegisteredSource[] = []): DataType | undefined {
  const classes = new Set(handledEvents(frameOfDataNode(g, node)).map((event) => {
    const registered = registeredSource(event, sources);
    if (registered) return (registered.type as RefnumType).refnum;
    const source = eventSourceNode(g, event);
    return source && classOf(source.tipo);
  }));
  const [first] = classes;
  return classes.size === 1 && first !== undefined ? strictRefnum(first, valueType) : undefined;
}

const sameType = (one: DataType | undefined, other: DataType | undefined): boolean => (esEnum(one) && esEnum(other) ? JSON.stringify(one.enum) === JSON.stringify(other.enum) : JSON.stringify(one) === JSON.stringify(other));

/** What breaks an OVI because of an Event Structure: the node, and the reason in Solder's words. */
export interface EventProblem {
  node: NodeId;
  text: string;
}

/**
 * What breaks the Event Structures of `g`, as measured: a case with no event, or whose control is gone; an event in two
 * cases; a filter event beside a notify event; a timeout wired that no case handles. And what Solder cannot do yet: an event it does not know.
 */
export function eventStructureProblems(g: Graph): EventProblem[] {
  const structures = g.nodos.filter((node) => node.tipo === EVENT_STRUCTURE);
  const problems = structures.flatMap((structure) => structureProblems(g, structure));
  for (const node of g.nodos) {
    if (node.tipo === EVENT_DATA_NODE && !frameOfDataNode(g, node)) problems.push({ node: node.id, text: "Event Data Node: it is not in a case of an Event Structure." });
    if (node.tipo === EVENT_FILTER_NODE && !offeredFilterItems(frameOfDataNode(g, node)).length) problems.push({ node: node.id, text: "Event Filter Node: it is not in a case that handles filter events." });
  }
  return problems;
}

/** Whether something is wired to the Event Timeout terminal of `structure`. */
function isTimeoutWired(g: Graph, structure: DiagramNode): boolean {
  const terminal = g.nodos.find((node) => node.tipo === EVENT_TIMEOUT_TERMINAL && node.dentro === structure.id);
  return !!terminal && g.cables.some((wire) => wire.a.nodo === terminal.id);
}

function structureProblems(g: Graph, structure: DiagramNode): EventProblem[] {
  const problems: string[] = [];
  const caseOf = new Map<string, number>();
  eventFrames(structure).forEach((frame, index) => {
    const events = handledEvents(frame);
    if (!events.length) problems.push(`case [${index}] has no event.`);
    const definitions = events.map(({ event }) => eventNamed(event));
    events.forEach((event, position) => {
      const definition = definitions[position];
      if (!definition) problems.push(`case [${index}] handles "${event.event}", an event this version of Solder does not have.`);
      else if (!definition.scopes.includes(eventScope(event.source))) problems.push(`case [${index}] takes "${definition.label}" from a source that does not give it.`);
      else if (eventControl(event) !== null && !eventSourceNode(g, event)) problems.push(`case [${index}] handles an event of a control that is not on the panel.`);
      const key = eventKey(event);
      const other = caseOf.get(key);
      if (other !== undefined) problems.push(`the event "${definition?.label ?? event.event}" is handled by cases [${other}] and [${index}].`);
      else caseOf.set(key, index);
    });
    const known = definitions.filter((definition) => definition !== undefined);
    if (known.some(isFilterEvent) && !known.every(isFilterEvent)) problems.push(`case [${index}] handles a filter event together with one that is not.`);
  });
  // Measured: a structure needs no Timeout case, unless something is wired to its terminal.
  if (!caseOf.has(eventKey({ event: TIMEOUT_EVENT })) && isTimeoutWired(g, structure)) problems.push("its Event Timeout terminal is wired, and no case handles Timeout.");
  return problems.map((text) => ({ node: structure.id, text: `Event Structure: ${text}` }));
}
