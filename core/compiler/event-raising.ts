// A control's value changed with its event (DT-146 §2): under the events' lock, the new value takes the place of the
// old one, which is OldVal, and the event goes to the queue of every Event Structure that handles it. The panel's inbox
// (what the operator did) and a Property Node's Value (Signaling) both change a value this way, so two changes from two
// threads give their events in the order in which the values changed.

import { eventNamed, eventTypeNumber, VALUE_CHANGE_EVENT } from "../model/event-structure.ts";
import { flattenInto } from "./flat-values.ts";
import { ins } from "./instructions.ts";
import { copyValueTo, isByReference } from "./memory-ops.ts";
import { PANEL_RECORD } from "./panel-memory.ts";
import { callMemory, callRuntimeLibrary, callScheduler } from "./runtime-functions.ts";
import { SCHEDULER } from "./linear-memory.ts";
import { HEADER } from "./scheduler-layout.ts";
import { valueTypeOf } from "./wasm-types.ts";
import type { NodeId } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { Temporal } from "./compiler-shapes.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** The cells the flat bytes of OldVal and NewVal are made in, one pair a module, used under the events' lock. */
export interface EventCells {
  old: number;
  new: number;
  /** One that stays empty: the values of an event that has none. */
  none: number;
}

/**
 * An event of the operator's mouse or keyboard that some Event Structure handles, as a viewer names it to the module: by
 * its place in this table, after the controls (panel-inbox.ts).
 */
export interface OperatorEventEntry {
  event: string;
  scope: "control" | "pane" | "this-ovi";
  /** The control it comes from. */
  nodo?: NodeId;
  /** Its number in the data node's Type. */
  kind: number;
  /** The table of who handles it. */
  handlers: number;
  /** It is a question to the program, whose answer the viewer waits for: it may discard what the operator asks. */
  asks?: true;
  /** It locks the panel, which a viewer expects as soon as it sends it. */
  locksPanel?: true;
}

/** A control whose changes raise events: its record, its type, the table of who handles them and the module's cells. */
export interface RaisingControl {
  record: number;
  type: DataType;
  handlers: number;
  cells: EventCells;
}

const VALUE_CHANGE_KIND = eventTypeNumber(eventNamed(VALUE_CHANGE_EVENT)!);

const eventLock = (name: "lock" | "unlock"): Instruction[] => [ins("i32.const", SCHEDULER + HEADER.eventLock), callMemory(name)];

/** The value of type `wasmType` on the stack takes the place of the one at the address under it, which is left. */
function atomicExchange(wasmType: ValueType): Instruction[] {
  if (wasmType === "f64") return [ins("i64.reinterpret_f64"), ins("i64.atomic.rmw.xchg"), ins("f64.reinterpret_i64")];
  if (wasmType === "f32") return [ins("i32.reinterpret_f32"), ins("i32.atomic.rmw.xchg"), ins("f32.reinterpret_i32")];
  return [ins(wasmType === "i64" ? "i64.atomic.rmw.xchg" : "i32.atomic.rmw.xchg")];
}

/**
 * Changes the value of `control` and raises its Value Change. A scalar is taken from the local `held`; a string, an
 * array or a cluster is written into the record by `write`, or copied from the address in `held` when it is not given.
 * `countWrite` tells the viewers of the change, which was the diagram's.
 */
export function changeRaisingEvent({ record, type, handlers, cells }: RaisingControl, held: number, { write, countWrite }: { write?: Instruction[]; countWrite: boolean }, temporal: Temporal): Instruction[] {
  const place = [ins("i32.const", record + PANEL_RECORD.value)];
  const counted = countWrite ? [ins("i32.const", record + PANEL_RECORD.version), ins("i32.const", 1), ins("i32.atomic.rmw.add"), ins("drop")] : [];
  const raise = [ins("i32.const", handlers), ins("i32.const", VALUE_CHANGE_KIND), callScheduler("reloj"), ins("i32.const", cells.old), ins("i32.const", cells.new), callRuntimeLibrary("event_raise")];
  if (isByReference(type)) {
    const recordLock = (name: string) => [ins("i32.const", record + PANEL_RECORD.lock), callMemory(name)];
    return [
      ...eventLock("lock"), ...recordLock("write_lock"),
      ...flattenInto(type, place, cells.old, temporal),
      ...(write ?? copyValueTo(type, [ins("local.get", held)], place, temporal)),
      ...flattenInto(type, place, cells.new, temporal),
      ...counted, ...recordLock("write_unlock"), ...raise, ...eventLock("unlock"),
    ];
  }
  const wasmType = valueTypeOf(type);
  const former = temporal(wasmType);
  return [
    ...eventLock("lock"),
    ...place, ins("local.get", held), ...atomicExchange(wasmType), ins("local.set", former),
    ...flattenInto(type, [ins("local.get", former)], cells.old, temporal),
    ...flattenInto(type, [ins("local.get", held)], cells.new, temporal),
    ...counted, ...raise, ...eventLock("unlock"),
  ];
}

/**
 * Raises an event of the operator's, whose fields are the `length` flat bytes at `at`; the locals `handlers` and `kind`
 * hold its table and its number in Type.
 */
export function raiseOperatorEvent({ at, length, handlers, kind }: { at: number; length: number; handlers: number; kind: number }, { new: cell, none }: EventCells, temporal: Temporal): Instruction[] {
  const BLOCK_HEADER_BYTES = 4;
  const block = temporal("i32");
  const get = (local: number) => ins("local.get", local);
  return [
    ...eventLock("lock"),
    ins("i32.const", cell), get(length), ins("i32.const", BLOCK_HEADER_BYTES), ins("i32.add"), callMemory("redimensionar"), ins("local.set", block),
    get(block), get(length), ins("i32.store"),
    get(block), ins("i32.const", BLOCK_HEADER_BYTES), ins("i32.add"), get(at), get(length), ins("memory.copy"),
    get(handlers), get(kind), callScheduler("reloj"), ins("i32.const", none), ins("i32.const", cell), callRuntimeLibrary("event_raise"),
    ...eventLock("unlock"),
  ];
}
