// The Event Structure (DT-146): who handles what, written as tables before anything is emitted, and the structure
// itself, a Case whose selector is the wait for its next event. Part of compileOVI (compile-ovi.ts): `ovi` is the state
// of the OVI being compiled, shared by its parts.
//
// The wait is a queue's (queue-waits.ts): the runtime library (native/solder-library/src/event_run.rs) gives the next
// event at once or registers the clump, which parks, and the event or its timeout wakes it once.

import { holding } from "./held-resources.ts";
import { HELD_KIND } from "./scheduler-scopes.ts";
import { DISCARD_ITEM, EVENT_DATA_NODE, EVENT_FILTER_NODE, EVENT_STRUCTURE, EVENT_TIMEOUT_TERMINAL, PANEL_CLOSE_QUESTION, TIMEOUT_EVENT, VALUE_CHANGE_EVENT, dataRowPort, eventFrames, eventNamed, eventScope, eventSourceNode, eventTypeNumber, eventValuesDiffer, handledEvents, isFilterEvent, locksPanel, shownItems } from "../model/event-structure.ts";
import { OPERATOR_EVENT, operatorFieldType } from "../model/operator-events.ts";
import { panelObjectType } from "../model/graph.ts";
import { esCluster, inMemory } from "../model/types.ts";
import { variantTypeBytes } from "../model/variant-type.ts";
import { constantOf } from "./constants.ts";
import { EVENT_REGISTRATION_TERMINAL, REGISTRATION_PORT, dataElementOf, dynamicSource, isUserEventRefnum, registeredSource, sourcesOf, USER_EVENT_REFNUM_ITEM } from "../model/dynamic-events.ts";
import { registrationTerminalOf } from "../model/graph.ts";
import { EVENT_RECORD, EVENT_RECORD_BYTES, NOT_REGISTERED_FOR, NO_CASE, dynamicCaseTableBytes, handlerTableBytes, handlerTableData } from "./event-layout.ts";
import { isFlattenable, unflattenFrom } from "./flat-values.ts";
import { ins, opcode } from "./instructions.ts";
import { i32 } from "./linear-memory.ts";
import { isByReference } from "./memory-ops.ts";
import { PANEL_CONTROLS, labelTextOf } from "./node-kinds.ts";
import { callRuntimeLibrary, callScheduler } from "./runtime-functions.ts";
import { clusterLayout, valueTypeOf, wasmTypeOf } from "./wasm-types.ts";
import type { DiagramNode, HandledEvent, NodeId } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { FunctionBody } from "./compiler-shapes.ts";
import type { EventHandler } from "./event-layout.ts";
import type { EventCells, OperatorEventEntry } from "./event-raising.ts";
import type { OviCompilation } from "./ovi-compilation.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** What createEventStructures adds to the OVI being compiled. */
export interface EventStructures {
  /** Writes who handles each event, before any node is emitted. */
  prepareEvents(): void;
  emitEventStructure(structure: NodeId, k: FunctionBody): void;
  /** The record of the Event Structure that `node` is in a case of, at any depth; 0 outside of any. */
  eventStructureAround(node: NodeId): number;
  /** The table of who handles Value Change of a panel object, and the module's cells for it; null when nobody does. */
  valueChangeOf(object: NodeId): { handlers: number; cells: EventCells } | null;
}

/** A handler whose refnum is asked for once the tables have their places. */
type PendingHandler = Omit<EventHandler, "reference" | "valueType"> & { asksReference: boolean; givesVariants: boolean };

/** What raises an event: a change of a control, or the operator's mouse or keyboard on a control, the pane or the OVI. */
interface EventOrigin {
  event: string;
  object: DiagramNode | undefined;
  scope: OperatorEventEntry["scope"];
}

export function createEventStructures(ovi: OviCompilation): EventStructures {
  const { g, module, nodeOf, llegaA, valor, ids, cat, asSubOVI, datosFijos } = ovi;
  /** The record of each structure, which is also what the runtime library knows it by. */
  const records = new Map<NodeId, number>();
  /** The table of who handles the Value Change of each panel object. */
  const valueChanges = new Map<NodeId, number>();

  /** The event data node of case `frame` of `structure`, if it is shown. */
  const dataNodeOf = (structure: NodeId, frame: number, tipo = EVENT_DATA_NODE): DiagramNode | undefined => g.nodos.find((node) => node.tipo === tipo && node.dentro === structure && node.marco === frame);

  /** Whether the case of `dataNode` handles controls of different types: OldVal and NewVal are then variants. */
  const valuesDiffer = (dataNode: DiagramNode): boolean => eventValuesDiffer(g, dataNode, (object) => panelObjectType(cat, object), registeredSources(dataNode.dentro));

  /** The sources of the registration wired to `structure`. */
  const registeredSources = (structure: NodeId | undefined) => sourcesOf(ovi.logicalTypes.entradas.get(`${registrationTerminalOf(g, structure)?.id}.${REGISTRATION_PORT}`));

  function prepareEvents(): void {
    const structures = g.nodos.filter((node) => node.tipo === EVENT_STRUCTURE);
    for (const structure of structures) records.set(structure.id, newRecord(structure.id));
    // A subOVI's panel has no viewer that operates it, and its Value (Signaling) is not built: only its timeouts and what it is registered for come.
    if (asSubOVI) return;
    const origins = handlersByOrigin(structures);
    if (origins.size) module.eventCells ??= { old: module.bufer(4, 4), new: module.bufer(4, 4), none: module.bufer(4, 4) };
    // Every table has its place before a control is registered, since what registers it may ask for it.
    const placed = [...origins.values()].map(({ origin, pending }) => ({ origin, pending, address: module.bufer(handlerTableBytes(pending.length), 4) }));
    for (const { origin, address } of placed) if (origin.event === VALUE_CHANGE_EVENT) valueChanges.set(origin.object!.id, address);
    for (const { origin, address, pending } of placed) writeHandlers(origin, address, pending);
    // While an event locks the panel the window waits too, and closes after it: a question that nobody handles (measured).
    const question = { event: PANEL_CLOSE_QUESTION, object: undefined, scope: "this-ovi" as const };
    if (module.eventsLockPanel && !module.operatorEvents.some(({ event }) => event === PANEL_CLOSE_QUESTION)) writeHandlers(question, module.bufer(handlerTableBytes(0), 4), []);
  }

  /** What raises the events of this OVI, and the cases of `structures` that handle each. */
  function handlersByOrigin(structures: DiagramNode[]): Map<string, { origin: EventOrigin; pending: PendingHandler[] }> {
    const origins = new Map<string, { origin: EventOrigin; pending: PendingHandler[] }>();
    for (const structure of structures) {
      eventFrames(structure).forEach((frame, index) => {
        const dataNode = dataNodeOf(structure.id, index);
        const asksReference = shownItems(dataNode ?? structure).includes("CtlRef");
        const givesVariants = dataNode !== undefined && valuesDiffer(dataNode);
        for (const event of handledEvents(frame)) {
          const origin = originOf(event);
          if (!origin) continue;
          const key = JSON.stringify([origin.event, origin.object?.id ?? origin.scope]);
          const { pending } = origins.get(key) ?? origins.set(key, { origin, pending: [] }).get(key)!;
          pending.push({ structure: recordOf(structure.id), case: index, locks: locksPanel(event), limit: event.limit ?? 0, asksReference, givesVariants });
        }
      });
    }
    for (const object of referencedObjects()) {
      const key = JSON.stringify([VALUE_CHANGE_EVENT, object.id]);
      if (!origins.has(key)) origins.set(key, { origin: { event: VALUE_CHANGE_EVENT, object, scope: "control" }, pending: [] });
    }
    return origins;
  }

  /**
   * The panel objects that some reference names: any OVI of the program may register for their changes while it runs (DT-185), so
   * they raise their event even when no structure handles it here.
   */
  function referencedObjects(): DiagramNode[] {
    const links = new Set(g.nodos.filter((node) => node.tipo === "control-reference").map((node) => node.config?.link));
    return g.nodos.filter((node) => node.name !== undefined && links.has(node.name) && canBeRegisteredFor(node));
  }

  function canBeRegisteredFor(object: DiagramNode): boolean {
    const target = object.name === undefined ? null : ovi.panelValueTarget(object.name);
    return target !== null && isFlattenable(target.type);
  }

  /** What raises `event`; undefined for a Timeout, which nobody raises, and for a control that is gone. */
  function originOf(event: HandledEvent): EventOrigin | undefined {
    const scope = eventScope(event.source);
    if (scope === "none" || scope === "application" || scope === "dynamic") return undefined;
    const object = scope === "control" ? eventSourceNode(g, event) : undefined;
    return scope === "control" && !object ? undefined : { event: event.event, object, scope };
  }

  /** The table of who handles the events of `origin`, and what the host and the viewers know of it. */
  function writeHandlers({ event, object, scope }: EventOrigin, address: number, pending: PendingHandler[]): void {
    const locks = pending.some((handler) => handler.locks);
    if (event === VALUE_CHANGE_EVENT) registerChanging(object!, locks);
    else module.operatorEvents.push({ event, scope, ...(object && { nodo: object.id }), kind: eventTypeNumber(eventNamed(event)!), handlers: address, ...(isFilterEvent(eventNamed(event)) && { asks: true as const }), ...(locks && { locksPanel: true as const }) });
    // One refnum for all the cases that show it: it names the control, not the event.
    const reference = object && pending.some((handler) => handler.asksReference) ? ovi.registerControlReference(object.name) : 0;
    const type = object && panelObjectType(cat, object);
    const valueType = type && pending.some((handler) => handler.givesVariants) ? ovi.cadena(variantTypeBytes(type, labelTextOf(object))) : 0;
    datosFijos.push(handlerTableData(address, pending.map(({ asksReference: _, givesVariants, ...handler }) => ({ ...handler, reference, valueType: givesVariants ? valueType : 0 })), object && event === VALUE_CHANGE_EVENT ? raisedBy(object, reference) : NOT_REGISTERED_FOR));
    if (locks) module.eventsLockPanel = true;
  }

  /** What lets a program register for the changes of `object`, which it can only by a reference to it. */
  function raisedBy(object: DiagramNode, reference: number) {
    const isReferenced = reference !== 0 || referencedObjects().includes(object);
    if (!isReferenced || !canBeRegisteredFor(object)) return NOT_REGISTERED_FOR;
    const type = panelObjectType(cat, object)!;
    return { object: ovi.linkPanelObject(object.name, { readsValue: true, writesValue: true }), valueType: ovi.cadena(variantTypeBytes(type, labelTextOf(object))) };
  }

  /** A panel object whose Value Change is handled is listed for the host as any on the diagram. */
  function registerChanging(object: DiagramNode, locksPanel: boolean): void {
    const logicalType = panelObjectType(cat, object);
    if (PANEL_CONTROLS.includes(object.tipo)) ovi.registerControl(object.id, inMemory(logicalType), logicalType, { locksPanel });
    else ovi.registerIndicator(object.id, inMemory(logicalType), logicalType);
  }

  function recordOf(structure: NodeId): number {
    const record = records.get(structure);
    if (record === undefined) throw new Error(`The Event Structure ${structure} has no record.`);
    return record;
  }

  function eventStructureAround(node: NodeId): number {
    const around = ovi.porId.get(nodeOf(node).dentro!);
    if (!around) return 0;
    return around.tipo === EVENT_STRUCTURE ? recordOf(around.id) : eventStructureAround(around.id);
  }

  function valueChangeOf(object: NodeId): { handlers: number; cells: EventCells } | null {
    const handlers = valueChanges.get(object);
    return handlers !== undefined && module.eventCells ? { handlers, cells: module.eventCells } : null;
  }

  function emitEventStructure(sid: NodeId, k: FunctionBody): void {
    const members = ids.filter((id) => nodeOf(id).dentro === sid);
    readInputTunnels(members, k);
    const record = recordOf(sid);
    k.cuerpo.push(...ovi.frameHook(sid, "start"), ...waitForEvent(record, timeoutOf(members, k), listeningOf(sid, k), k.locales.push("i32") - 1));
    const heldEvent = holding({ bufer: module.bufer, stopsRuns: module.references.stoppable !== null }, HELD_KIND.event, [[ins("i32.const", record)]]);
    k.cuerpo.push(...heldEvent.taken);
    const outputs = outputTunnels(members, k);
    const chosen = k.locales.push("i32") - 1;
    k.cuerpo.push(ins("i32.const", record), ins("i32.load", EVENT_RECORD.case), ins("local.set", chosen));
    eventFrames(nodeOf(sid)).forEach((_, index) => {
      k.cuerpo.push(ins("local.get", chosen), ins("i32.const", index), ins("i32.eq"), ins("if"));
      emitCase(sid, index, record, members, k);
      for (const { id, tunnel, value } of outputs) if (llegaA.has(`${id}.x-${index}`)) k.cuerpo.push(...tunnel.entrada(index), ins("local.set", value));
      k.cuerpo.push(ins("end"));
    });
    k.cuerpo.push(...heldEvent.letGo, ins("i32.const", record), callRuntimeLibrary("event_end"), ...ovi.frameHook(sid, "end"));
    for (const { id, tunnel, value } of outputs) {
      ovi.dejar(k, id, "y", value, wasmTypeOf(tunnel.tOut(0)));
      k.cuerpo.push(...ovi.borderHook(id, "y", value, k));
    }
  }

  /** The value of each input tunnel into a local, read once before the wait. */
  function readInputTunnels(members: NodeId[], k: FunctionBody): void {
    for (const id of members.filter((member) => nodeOf(member).tipo === "tunnel-in")) {
      const tunnel = ovi.contexto(id, k);
      const carried = k.locales.push(valueTypeOf(tunnel.tOut(0))) - 1;
      k.cuerpo.push(...tunnel.entrada(0), ins("local.set", carried), ...ovi.borderHook(id, "y", carried, k));
      valor.set(`${id}.y`, { local: carried, clump: k });
    }
  }

  /** Each output tunnel with the local of its value: its type's default, for a case that does not wire it. */
  function outputTunnels(members: NodeId[], k: FunctionBody) {
    return members.filter((id) => nodeOf(id).tipo === "case-tunnel-out").map((id) => {
      const tunnel = ovi.contexto(id, k);
      const value = k.locales.push(valueTypeOf(tunnel.tOut(0))) - 1;
      k.cuerpo.push(...constantOf(tunnel.tOut(0), 0), ins("local.set", value));
      return { id, tunnel, value };
    });
  }

  /** The record the structure's events are written in, which says from the start the case that handles Timeout. */
  function newRecord(sid: NodeId): number {
    const record = module.bufer(EVENT_RECORD_BYTES, 4);
    const timeoutCase = eventFrames(nodeOf(sid)).findIndex((frame) => handledEvents(frame).some(({ event }) => event === TIMEOUT_EVENT));
    datosFijos.push({ desde: record + EVENT_RECORD.timeoutCase, bytes: i32(timeoutCase < 0 ? NO_CASE : timeoutCase) });
    return record;
  }

  /** The milliseconds the structure waits: what is wired to its terminal, or -1. */
  function timeoutOf(members: NodeId[], k: FunctionBody): Instruction[] {
    const terminal = members.find((id) => nodeOf(id).tipo === EVENT_TIMEOUT_TERMINAL);
    return terminal === undefined ? [ins("i32.const", -1)] : ovi.contexto(terminal, k).entrada(0);
  }

  /** The registration the structure listens to, 0 for none, and the table of the cases it has for its events. */
  function listeningOf(sid: NodeId, k: FunctionBody): Instruction[] {
    const terminal = registrationTerminalOf(g, sid);
    if (!terminal) return [ins("i32.const", 0), ins("i32.const", 0)];
    const cases = eventFrames(nodeOf(sid)).flatMap((frame, index) => handledEvents(frame).flatMap((event) => {
      const source = dynamicSource(event.source);
      return source === undefined ? [] : [{ source, kind: eventTypeNumber(eventNamed(event.event)!), case: index }];
    }));
    const bytes = dynamicCaseTableBytes(cases);
    const table = module.staticBuffer(bytes.length, 4);
    datosFijos.push({ desde: table, bytes });
    return [...ovi.contexto(terminal.id, k).entrada(0), ins("i32.const", table)];
  }

  /** The structure's next event into its record, the clump parked until there is one or its time runs out. */
  function waitForEvent(record: number, timeout: Instruction[], listening: Instruction[], how: number): Instruction[] {
    return [
      ins("i32.const", record), ...timeout, callScheduler("reloj"), ...listening, callRuntimeLibrary("event_begin"),
      // A park point takes its own statement, nothing under it on the stack (stackless.ts).
      ins("if"), callScheduler("park_queue"), ins("local.set", how),
      ins("i32.const", record), ins("local.get", how), callScheduler("reloj"), callRuntimeLibrary("event_step"), ins("end"),
    ];
  }

  /** A case: what its event data node gives, then its diagram. */
  function emitCase(sid: NodeId, index: number, record: number, members: NodeId[], k: FunctionBody): void {
    const dataNode = dataNodeOf(sid, index);
    if (dataNode) emitDataNode(dataNode, record, k);
    ovi.emitirCuerpo(members.filter((id) => nodeOf(id).marco === index && ![EVENT_DATA_NODE, EVENT_FILTER_NODE].includes(nodeOf(id).tipo)), sid, k);
    const filterNode = dataNodeOf(sid, index, EVENT_FILTER_NODE);
    if (filterNode) emitFilterNode(filterNode, sid, k);
  }

  /** What a case answers to its filter event, once its diagram has run. */
  function emitFilterNode(node: DiagramNode, sid: NodeId, k: FunctionBody): void {
    const context = ovi.contexto(node.id, k);
    shownItems(node).forEach((item, row) => {
      if (item === DISCARD_ITEM) k.cuerpo.push(ins("i32.const", recordOf(sid)), ...context.entrada(row), callRuntimeLibrary("event_discard"));
    });
  }

  /** The wired rows of an event data node, each a value of its own read from the event's record. */
  function emitDataNode(node: DiagramNode, record: number, k: FunctionBody): void {
    const context = ovi.contexto(node.id, k);
    const temporal = (wasmType: ValueType) => k.locales.push(wasmType) - 1;
    const isWired = (row: number) => g.cables.some((wire) => wire.de.nodo === node.id && wire.de.puerto === dataRowPort(row));
    const rows = shownItems(node).map((item, row) => ({ item, row })).filter(({ row }) => isWired(row));
    // The fields of a mouse's or a key's event are read together, once.
    const fields = rows.some(({ item }) => operatorFieldType(item)) ? module.bufer(clusterLayout(OPERATOR_EVENT).tam, 8) : null;
    if (fields !== null) k.cuerpo.push(...unflattenFrom(OPERATOR_EVENT, record + EVENT_RECORD.new, fields, temporal), ins("drop"));
    const userData = rows.some(({ item }) => dataElementOf(item) !== undefined) ? readUserData(node, record, k) : null;
    const givesVariants = valuesDiffer(node);
    for (const { item, row } of rows) {
      const type = context.tOut(row);
      const value = temporal(valueTypeOf(type));
      const element = dataElementOf(item);
      k.cuerpo.push(...(element !== undefined && userData !== null ? readField(element, userData, userDataType(node)) : fields !== null && operatorFieldType(item) ? readField(item, fields, OPERATOR_EVENT) : readItem(item, type, { record, givesVariants }, temporal)), ins("local.set", value));
      ovi.dejar(k, node.id, dataRowPort(row), value, wasmTypeOf(type));
    }
  }

  /** What the user events of the case of `node` carry, in memory: its rows are offered only when all carry the same (userEventItems). */
  function userDataType(node: DiagramNode): DataType | undefined {
    const [first] = handledEvents(eventFrames(nodeOf(node.dentro!))[node.marco!]);
    const refnum = first && registeredSource(first, registeredSources(node.dentro))?.type;
    return isUserEventRefnum(refnum) ? inMemory(refnum.of) : undefined;
  }

  /** The data of a user event that are a cluster, read whole and once into a place of their own, which it gives; null for any other, which its row reads. */
  function readUserData(node: DiagramNode, record: number, k: FunctionBody): number | null {
    const type = userDataType(node);
    if (!esCluster(type)) return null;
    const place = module.bufer(clusterLayout(type).tam, 8);
    k.cuerpo.push(...unflattenFrom(type, record + EVENT_RECORD.new, place, (wasmType: ValueType) => k.locales.push(wasmType) - 1), ins("drop"));
    return place;
  }

  /** The field `item` of the cluster of type `type` at `fields`: a scalar's value, or the address of what is kept by reference. */
  function readField(item: string, fields: number, type: DataType | undefined): Instruction[] {
    const field = clusterLayout(type).campos.find(({ nombre }) => nombre === item)!;
    if (isByReference(field.tipo)) return [ins("i32.const", fields + field.off)];
    return [ins("i32.const", fields), ins(opcode(`${valueTypeOf(field.tipo)}.load`), field.off)];
  }

  function readItem(item: string, type: DataType, { record, givesVariants }: { record: number; givesVariants: boolean }, temporal: (type: ValueType) => number): Instruction[] {
    const word = WORD_OF_ITEM[item];
    if (word !== undefined) return [ins("i32.const", record), ins("i32.load", word)];
    const cell = item === "OldVal" ? EVENT_RECORD.old : EVENT_RECORD.new;
    if (givesVariants) {
      const out = module.bufer(4, 4);
      return [ins("i32.const", record), ins("i32.load", EVENT_RECORD.valueType), ins("i32.const", record + cell), ins("i32.const", out), callRuntimeLibrary("variant_of_event"), ins("i32.const", out)];
    }
    const place = !isByReference(type) ? null : esCluster(type) ? module.bufer(clusterLayout(type).tam) : module.bufer(4, 4);
    return unflattenFrom(type, record + cell, place, temporal);
  }

  return { prepareEvents, emitEventStructure, eventStructureAround, valueChangeOf };
}

/** The word of the record each of these rows gives. */
const WORD_OF_ITEM: Readonly<Record<string, number>> = Object.freeze({ Source: EVENT_RECORD.source, Type: EVENT_RECORD.kind, Time: EVENT_RECORD.time, CtlRef: EVENT_RECORD.reference, [USER_EVENT_REFNUM_ITEM]: EVENT_RECORD.reference });
