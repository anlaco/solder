// The Event Structure (DT-146): who handles what, written as tables before anything is emitted, and the structure
// itself, a Case whose selector is the wait for its next event. Part of compileOVI (compile-ovi.ts): `ovi` is the state
// of the OVI being compiled, shared by its parts.
//
// The wait is a queue's (queue-waits.ts): the runtime library (native/solder-library/src/event_run.rs) gives the next
// event at once or registers the clump, which parks, and the event or its timeout wakes it once.

import { EVENT_DATA_NODE, EVENT_STRUCTURE, EVENT_TIMEOUT_TERMINAL, TIMEOUT_EVENT, VALUE_CHANGE_EVENT, dataRowPort, eventFrames, eventSourceNode, handledEvents, shownItems } from "../model/event-structure.ts";
import { panelObjectType } from "../model/graph.ts";
import { esCluster, inMemory } from "../model/types.ts";
import { constantOf } from "./constants.ts";
import { EVENT_RECORD, EVENT_RECORD_BYTES, NO_CASE, handlerTableBytes, handlerTableData } from "./event-layout.ts";
import { unflattenFrom } from "./flat-values.ts";
import { ins } from "./instructions.ts";
import { i32 } from "./linear-memory.ts";
import { isByReference } from "./memory-ops.ts";
import { PANEL_CONTROLS } from "./node-kinds.ts";
import { callRuntimeLibrary, callScheduler } from "./runtime-functions.ts";
import { clusterLayout, valueTypeOf, wasmTypeOf } from "./wasm-types.ts";
import type { DiagramNode, NodeId } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { FunctionBody } from "./compiler-shapes.ts";
import type { EventHandler } from "./event-layout.ts";
import type { EventCells } from "./event-raising.ts";
import type { OviCompilation } from "./ovi-compilation.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** What createEventStructures adds to the OVI being compiled. */
export interface EventStructures {
  /** Writes who handles each event, before any node is emitted. */
  prepareEvents(): void;
  emitEventStructure(structure: NodeId, k: FunctionBody): void;
  /** The table of who handles Value Change of a panel object, and the module's cells for it; null when nobody does. */
  valueChangeOf(object: NodeId): { handlers: number; cells: EventCells } | null;
}

/** A handler whose refnum is asked for once the tables have their places. */
type PendingHandler = Omit<EventHandler, "reference"> & { asksReference: boolean };

export function createEventStructures(ovi: OviCompilation): EventStructures {
  const { g, module, nodeOf, llegaA, valor, ids, cat, asSubOVI, datosFijos } = ovi;
  const structureNumbers = new Map<NodeId, number>();
  const handlersOf = new Map<NodeId, { address: number; pending: PendingHandler[] }>();

  /** The event data node of case `frame` of `structure`, if it is shown. */
  const dataNodeOf = (structure: NodeId, frame: number): DiagramNode | undefined => g.nodos.find((node) => node.tipo === EVENT_DATA_NODE && node.dentro === structure && node.marco === frame);

  function prepareEvents(): void {
    const structures = g.nodos.filter((node) => node.tipo === EVENT_STRUCTURE);
    for (const structure of structures) structureNumbers.set(structure.id, module.eventStructureCount++);
    // A subOVI's panel has no viewer that operates it, and its Value (Signaling) is not built: only its timeouts come.
    if (asSubOVI) return;
    const pendingOf = new Map<NodeId, PendingHandler[]>();
    for (const structure of structures) {
      eventFrames(structure).forEach((frame, index) => {
        const asksReference = shownItems(dataNodeOf(structure.id, index) ?? structure).includes("CtlRef");
        for (const event of handledEvents(frame)) {
          const source = event.event === VALUE_CHANGE_EVENT ? eventSourceNode(g, event) : undefined;
          if (!source) continue;
          const handler = { structure: numberOf(structure.id), case: index, locks: !!event.lock, limit: event.limit ?? 0, asksReference };
          pendingOf.set(source.id, [...(pendingOf.get(source.id) ?? []), handler]);
        }
      });
    }
    if (pendingOf.size) module.eventCells ??= { old: module.bufer(4, 4), new: module.bufer(4, 4) };
    // Every table has its place before a control is registered, since what registers it may ask for it.
    for (const [object, pending] of pendingOf) handlersOf.set(object, { address: module.bufer(handlerTableBytes(pending.length), 4), pending });
    for (const [object, { address, pending }] of handlersOf) writeHandlers(object, address, pending);
  }

  /** The table of who handles the events of panel object `id`, which is listed for the host as any control on the diagram. */
  function writeHandlers(id: NodeId, address: number, pending: PendingHandler[]): void {
    const object = nodeOf(id);
    const logicalType = panelObjectType(cat, object);
    const locks = pending.some((handler) => handler.locks);
    if (PANEL_CONTROLS.includes(object.tipo)) ovi.registerControl(id, inMemory(logicalType), logicalType, { locksPanel: locks });
    else ovi.registerIndicator(id, inMemory(logicalType), logicalType);
    // One refnum for all the cases that show it: it names the control, not the event.
    const reference = pending.some((handler) => handler.asksReference) ? ovi.registerControlReference(object.name) : 0;
    datosFijos.push(handlerTableData(address, pending.map(({ asksReference: _, ...handler }) => ({ ...handler, reference }))));
    if (locks) module.eventsLockPanel = true;
  }

  function numberOf(structure: NodeId): number {
    const number = structureNumbers.get(structure);
    if (number === undefined) throw new Error(`The Event Structure ${structure} has no number.`);
    return number;
  }

  function valueChangeOf(object: NodeId): { handlers: number; cells: EventCells } | null {
    const table = handlersOf.get(object);
    return table && module.eventCells ? { handlers: table.address, cells: module.eventCells } : null;
  }

  function emitEventStructure(sid: NodeId, k: FunctionBody): void {
    const members = ids.filter((id) => nodeOf(id).dentro === sid);
    readInputTunnels(members, k);
    const record = newRecord(sid);
    k.cuerpo.push(...ovi.frameHook(sid, "start"), ...waitForEvent(sid, record, timeoutOf(members, k), k.locales.push("i32") - 1));
    const outputs = outputTunnels(members, k);
    const chosen = k.locales.push("i32") - 1;
    k.cuerpo.push(ins("i32.const", record), ins("i32.load", EVENT_RECORD.case), ins("local.set", chosen));
    eventFrames(nodeOf(sid)).forEach((_, index) => {
      k.cuerpo.push(ins("local.get", chosen), ins("i32.const", index), ins("i32.eq"), ins("if"));
      emitCase(sid, index, record, members, k);
      for (const { id, tunnel, value } of outputs) if (llegaA.has(`${id}.x-${index}`)) k.cuerpo.push(...tunnel.entrada(index), ins("local.set", value));
      k.cuerpo.push(ins("end"));
    });
    k.cuerpo.push(ins("i32.const", numberOf(sid)), callRuntimeLibrary("event_end"), ...ovi.frameHook(sid, "end"));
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

  /** The structure's next event into its record, the clump parked until there is one or its time runs out. */
  function waitForEvent(sid: NodeId, record: number, timeout: Instruction[], how: number): Instruction[] {
    return [
      ins("i32.const", record), ins("i32.const", numberOf(sid)), ...timeout, callScheduler("reloj"), callRuntimeLibrary("event_begin"),
      // A park point takes its own statement, nothing under it on the stack (stackless.ts).
      ins("if"), callScheduler("park_queue"), ins("local.set", how),
      ins("i32.const", record), ins("local.get", how), callScheduler("reloj"), callRuntimeLibrary("event_step"), ins("end"),
    ];
  }

  /** A case: what its event data node gives, then its diagram. */
  function emitCase(sid: NodeId, index: number, record: number, members: NodeId[], k: FunctionBody): void {
    const dataNode = dataNodeOf(sid, index);
    if (dataNode) emitDataNode(dataNode, record, k);
    ovi.emitirCuerpo(members.filter((id) => nodeOf(id).marco === index && nodeOf(id).tipo !== EVENT_DATA_NODE), sid, k);
  }

  /** The wired rows of an event data node, each a value of its own read from the event's record. */
  function emitDataNode(node: DiagramNode, record: number, k: FunctionBody): void {
    const context = ovi.contexto(node.id, k);
    shownItems(node).forEach((item, row) => {
      const port = dataRowPort(row);
      if (!g.cables.some((wire) => wire.de.nodo === node.id && wire.de.puerto === port)) return;
      const type = context.tOut(row);
      const value = k.locales.push(valueTypeOf(type)) - 1;
      k.cuerpo.push(...readItem(item, type, record, (wasmType) => k.locales.push(wasmType) - 1), ins("local.set", value));
      ovi.dejar(k, node.id, port, value, wasmTypeOf(type));
    });
  }

  function readItem(item: string, type: DataType, record: number, temporal: (type: ValueType) => number): Instruction[] {
    const word = WORD_OF_ITEM[item];
    if (word !== undefined) return [ins("i32.const", record), ins("i32.load", word)];
    const cell = item === "OldVal" ? EVENT_RECORD.old : EVENT_RECORD.new;
    const place = !isByReference(type) ? null : esCluster(type) ? module.bufer(clusterLayout(type).tam) : module.bufer(4, 4);
    return unflattenFrom(type, record + cell, place, temporal);
  }

  return { prepareEvents, emitEventStructure, valueChangeOf };
}

/** The word of the record each of these rows gives. */
const WORD_OF_ITEM: Readonly<Record<string, number>> = Object.freeze({ Source: EVENT_RECORD.source, Type: EVENT_RECORD.kind, Time: EVENT_RECORD.time, CtlRef: EVENT_RECORD.reference });
