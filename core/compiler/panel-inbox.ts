// The panel's inbox (DT-126 §6, DT-127 §5 and its amendment of 2026-12-09): what the viewers wrote to the top-level
// OVI's controls reaches the module as one block of its memory, and the module itself checks and applies it. A host
// only carries the bytes, so a remote viewer's bytes meet the same checks as the editor's.
//
// The block holds, for each entry, the control's index in the table of controls (I32), the byte count of its value
// (I32) and the value in its flat form (flat-values.ts). An entry is refused, and skipped by its byte count, when the
// index is not a control's (an indicator is not in the table), the control is disabled (Disabled 1 or 2 stops the user,
// measured in DT-072), or the value does not fill exactly its byte count. A byte count that runs past the block ends the
// walk, as nothing after it can be found. A viewer's write leaves the record's write count alone: that count is the
// diagram's, and the outbox would otherwise send the viewer its own write back.
//
// The entries are what the operator did, in order, and none is merged with another (DT-146 §1): a control whose Value
// Change an Event Structure handles changes with its event. While an event holds the panel locked the walk stops, and
// the entries not applied stay in the block for the next call; a host hands no other block until this one is empty.
// An index past the controls' is an event of the mouse or the keyboard, and its value the cluster of its fields. After
// the events come what the operator does to a list besides selecting (DT-186): the row at the top, the one double-clicked.

import { ins, opcode } from "./instructions.ts";
import { changeRaisingEvent, raiseOperatorEvent } from "./event-raising.ts";
import { OPERATOR_EVENT } from "../model/operator-events.ts";
import { SCHEDULER } from "./memory-map.ts";
import { PANEL_LOCKS_HELD, PANEL_STATE } from "./panel-layout.ts";
import { HEADER } from "./scheduler-layout.ts";
import { checkFlatValue } from "./flat-value-check.ts";
import { defaultFlatBytes, unflattenAt } from "./flat-values.ts";
import { atomicStore, isByReference } from "./memory-ops.ts";
import { PANEL_RECORD, startingIndicators } from "./panel-memory.ts";
import { callMemory, callRuntimeLibrary, callScheduler } from "./runtime-functions.ts";
import { valueTypeOf } from "./wasm-types.ts";
import type { DataType } from "../model/types.ts";
import type { Reserve, RuntimeFunction, Temporal } from "./compiler-shapes.ts";
import type { EventCells, OperatorEventEntry } from "./event-raising.ts";
import type { HeaderField } from "./scheduler-layout.ts";
import type { PanelObjectEntry } from "./panel-registry.ts";
import type { OperatedSlot } from "./panel-state.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** The inbox's cell, which holds the handle of its block. */
export interface PanelInbox {
  cell: number;
}

/** The module's events, as the inbox needs them: the cells of OldVal and NewVal, whether some event locks the panel, and the operator's. */
export interface InboxEvents {
  cells: EventCells | null;
  lockPanel: boolean;
  operatorEvents: OperatorEventEntry[];
}

/** What the operator changes of the panel's lists (panel-state.ts), and the address of the panel's state, whose lock holds them. */
export interface InboxLists {
  slots: OperatedSlot[];
  state: number;
}
const NO_LISTS: InboxLists = { slots: [], state: 0 };
const NO_EVENTS: InboxEvents = { cells: null, lockPanel: false, operatorEvents: [] };

/** The locals the walk of the entries keeps. */
interface EntryLocals {
  at: number;
  entryEnd: number;
  ok: number;
  temporal: Temporal;
}

const WORD_BYTES = 4;
/** An entry's index and byte count. */
const ENTRY_HEADER_BYTES = 8;
/** A string block's first 4 bytes hold its byte count. */
const BLOCK_HEADER_BYTES = 4;

const get = (local: number) => ins("local.get", local);
const set = (local: number) => ins("local.set", local);

/** Reserves the inbox's cell with `reserve(bytes, alignment)` of the data space and gives `{ cell }`. */
export function reservePanelInbox(reserve: Reserve): PanelInbox {
  return { cell: reserve(WORD_BYTES, WORD_BYTES) };
}

/**
 * The exported function `panel_inbox`, which applies the block of the inbox's cell to the controls, empties it and
 * answers how many entries it refused.
 */
export const panelInboxFunction = (controls: PanelObjectEntry[], inbox: PanelInbox, events: InboxEvents = NO_EVENTS, lists: InboxLists = NO_LISTS): RuntimeFunction => applyBlockFunction("panel_inbox", controls, inbox, events, lists);

/**
 * The exported function `panel_start`: `panel_inbox` for the values the starting indicators show as a Run starts. Only the host calls
 * it, before the first clump: a viewer writes no indicator.
 */
export const panelStartFunction = (indicators: PanelObjectEntry[], inbox: PanelInbox): RuntimeFunction => applyBlockFunction("panel_start", startingIndicators(indicators), inbox);

const headerWord = (field: HeaderField): Instruction[] => [ins("i32.const", SCHEDULER + HEADER[field]), ins("i32.atomic.load")];

function applyBlockFunction(nombre: string, controls: PanelObjectEntry[], { cell }: PanelInbox, events: InboxEvents = NO_EVENTS, lists: InboxLists = NO_LISTS): RuntimeFunction {
  const locales: ValueType[] = [];
  const temporal = (wasmType: ValueType) => locales.push(wasmType) - 1;
  const [block, at, end, refused] = Array.from({ length: 4 }, () => temporal("i32"));
  const held = temporal("i32");
  const countRefused = [get(refused), ins("i32.const", 1), ins("i32.add"), set(refused)];
  // What was not applied goes to the front of the block, which keeps it.
  const keepRest = [
    get(block), ins("i32.const", BLOCK_HEADER_BYTES), ins("i32.add"), get(at), get(end), get(at), ins("i32.sub"), ins("memory.copy"),
    get(block), get(end), get(at), ins("i32.sub"), ins("i32.store"),
  ];
  const cuerpo = [
    ins("i32.const", 0), set(refused),
    ins("i32.const", cell), ins("i32.load"), ins("local.tee", block),
    ins("if"),
    get(block), ins("i32.const", BLOCK_HEADER_BYTES), ins("i32.add"), set(at),
    get(at), get(block), ins("i32.load"), ins("i32.add"), set(end),
    ins("i32.const", 0), set(held),
    ...walkEntries(controls, { at, end, held, temporal }, { events, lists }, countRefused),
    get(held), ins("if"), ...keepRest, ins("else"),
    // Bytes left over that cannot hold an entry are one refused entry; the block is emptied, so it is applied once.
    get(at), get(end), ins("i32.lt_u"), ins("if"), ...countRefused, ins("end"),
    get(block), ins("i32.const", 0), ins("i32.store"), ins("end"),
    ins("end"),
    get(refused),
  ];
  return { nombre, params: [], results: ["i32"], locales, cuerpo };
}

/**
 * Walks the entries from `at` to `end`, applying each to the control its index names and running `countRefused` for
 * each refused; stops at an entry whose byte count runs past `end`, leaving `at` before what was not walked.
 */
function walkEntries(controls: PanelObjectEntry[], { at, end, held, temporal }: { at: number; end: number; held: number; temporal: Temporal }, { events, lists }: { events: InboxEvents; lists: InboxLists }, countRefused: Instruction[]): Instruction[] {
  // The last Run's count is still there until this one opens its events.
  const stopWhileLocked = events.lockPanel ? [...headerWord("eventsOpen"), ...headerWord("panelLocks"), ins("i32.const", PANEL_LOCKS_HELD), ins("i32.and"), ins("i32.const", 0), ins("i32.ne"), ins("i32.and"), ins("local.tee", held), ins("br_if", 1)] : [];
  const [index, length, entryEnd, ok, handlers, kind] = Array.from({ length: 6 }, () => temporal("i32"));
  const locals: EntryLocals = { at, entryEnd, ok, temporal };
  return [
    ins("block"), ins("loop"),
    get(end), get(at), ins("i32.sub"), ins("i32.const", ENTRY_HEADER_BYTES), ins("i32.lt_u"), ins("br_if", 1),
    ...stopWhileLocked,
    get(at), ins("i32.load"), set(index), get(at), ins("i32.load", WORD_BYTES), set(length),
    get(at), ins("i32.const", ENTRY_HEADER_BYTES), ins("i32.add"), set(at),
    get(end), get(at), ins("i32.sub"), get(length), ins("i32.lt_u"), ins("if"), ...countRefused, get(end), set(at), ins("br", 2), ins("end"),
    get(at), get(length), ins("i32.add"), set(entryEnd),
    ins("i32.const", 0), set(ok), ins("i32.const", 0), set(handlers),
    ...controls.flatMap((control, controlIndex) => [get(index), ins("i32.const", controlIndex), ins("i32.eq"), ins("if"), ...applyEntry(control, locals, events), ins("end")]),
    ...events.operatorEvents.flatMap((entry, place) => (entry.asks ? [get(index), ins("i32.const", controls.length + place), ins("i32.eq"), ins("if"), ...askProgram(entry), ins("i32.const", 1), set(ok), ins("end")] : [get(index), ins("i32.const", controls.length + place), ins("i32.eq"), ins("if"), ins("i32.const", entry.handlers), set(handlers), ins("i32.const", entry.kind), set(kind), ins("end")])),
    ...(events.operatorEvents.length ? [get(handlers), ins("if"), ...applyOperatorEvent({ handlers, kind, length }, locals, events), ins("end")] : []),
    ...lists.slots.flatMap((slot, place) => [get(index), ins("i32.const", controls.length + events.operatorEvents.length + place), ins("i32.eq"), ins("if"), ...applyListEntry(slot, lists.state, { at, length, ok }, temporal), ins("end")]),
    get(ok), ins("i32.eqz"), ins("if"), ...countRefused, ins("end"),
    get(entryEnd), set(at), ins("br", 0),
    ins("end"), ins("end"),
  ];
}

/** One entry that is a list's: its flat bytes, all numbers, are kept as they come once they are as many as its type's. */
function applyListEntry({ tipo, cell }: OperatedSlot, state: number, { at, length, ok }: { at: number; length: number; ok: number }, temporal: Temporal): Instruction[] {
  const block = temporal("i32");
  const lock = (name: string) => [ins("i32.const", state + PANEL_STATE.lock), callMemory(name)];
  const bytes = defaultFlatBytes(tipo).length;
  return [
    get(length), ins("i32.const", bytes), ins("i32.eq"), ins("local.tee", ok),
    ins("if"), ...lock("lock"),
    ins("i32.const", cell), ins("i32.const", BLOCK_HEADER_BYTES + bytes), callMemory("redimensionar"), set(block),
    get(block), ins("i32.const", bytes), ins("i32.store"),
    get(block), ins("i32.const", BLOCK_HEADER_BYTES), ins("i32.add"), get(at), ins("i32.const", bytes), ins("memory.copy"),
    ...lock("unlock"), ins("end"),
  ];
}

/** The operator asks for what the program may discard: a question carries nothing of its own. */
const askProgram = ({ handlers, kind }: OperatorEventEntry): Instruction[] => [ins("i32.const", handlers), ins("i32.const", kind), callScheduler("reloj"), callRuntimeLibrary("event_ask")];

/** One entry that is an event of the operator's: its fields checked from `at` to `entryEnd`, then raised. */
function applyOperatorEvent({ handlers, kind, length }: { handlers: number; kind: number; length: number }, { at, entryEnd, ok, temporal }: EntryLocals, { cells }: InboxEvents): Instruction[] {
  if (!cells) throw new Error("The module has events and no cells for them.");
  const cursor = temporal("i32");
  return [
    ins("i32.const", 1), set(ok), get(at), set(cursor),
    ...checkFlatValue(OPERATOR_EVENT, cursor, entryEnd, ok, temporal),
    get(ok), get(cursor), get(entryEnd), ins("i32.eq"), ins("i32.and"), ins("local.tee", ok),
    ins("if"), ...raiseOperatorEvent({ at, length, handlers, kind }, cells, temporal), ins("end"),
  ];
}

/** One entry for `control`: checked from `at` to `entryEnd`, then written into its record; `ok` says whether it was. */
function applyEntry(control: PanelObjectEntry, { at, entryEnd, ok, temporal }: EntryLocals, { cells }: InboxEvents): Instruction[] {
  const { record, tipo } = control;
  if (tipo === undefined) throw new Error(`The control ${control.nodo} has no type: a viewer cannot write it.`);
  const cursor = temporal("i32");
  const enabled = [ins("i32.const", record + PANEL_RECORD.disabled), ins("i32.atomic.load"), ins("i32.eqz"), set(ok)];
  const fillsItsBytes = [get(ok), ins("if"), get(cursor), get(entryEnd), ins("i32.ne"), ins("if"), ins("i32.const", 0), set(ok), ins("end"), ins("end")];
  return [
    ...enabled,
    get(at), set(cursor),
    get(ok), ins("if"), ...checkFlatValue(tipo, cursor, entryEnd, ok, temporal), ins("end"),
    ...fillsItsBytes,
    get(ok), ins("if"), ...changeControl(control, tipo, at, cells, temporal), ins("end"),
  ];
}

/** The checked value at `at` into the control, with its event once the Run raises them: its first values raise none. */
function changeControl({ record, handlers }: PanelObjectEntry, type: DataType, at: number, cells: EventCells | null, temporal: Temporal): Instruction[] {
  const plain = writeRecord(record, type, at, temporal);
  if (!handlers || !cells) return plain;
  const control = { record, type, handlers, cells };
  const held = temporal(isByReference(type) ? "i32" : valueTypeOf(type));
  if (isByReference(type)) {
    const [place, from] = [temporal("i32"), temporal("i32")];
    const write = [ins("i32.const", record + PANEL_RECORD.value), set(place), get(at), set(from), ...unflattenAt(type, place, from, temporal)];
    return [...headerWord("eventsOpen"), ins("if"), ...changeRaisingEvent(control, held, { write, countWrite: false }, temporal), ins("else"), ...plain, ins("end")];
  }
  const load = [get(at), ins(opcode(`${valueTypeOf(type)}.load`)), set(held)];
  return [...headerWord("eventsOpen"), ins("if"), ...load, ...changeRaisingEvent(control, held, { countWrite: false }, temporal), ins("else"), ...plain, ins("end")];
}

/**
 * The checked flat value at `at` into the record: a scalar in one atomic store, as the diagram reads it without a lock
 * (panel-io.ts); a string, array or cluster under the record's write lock, so the diagram never reads it half-written.
 */
function writeRecord(record: number, type: DataType, at: number, temporal: Temporal): Instruction[] {
  const valueAddress = record + PANEL_RECORD.value;
  if (!isByReference(type)) {
    const wasmType = valueTypeOf(type);
    return [ins("i32.const", valueAddress), get(at), ins(opcode(`${wasmType}.load`)), ...atomicStore(wasmType)];
  }
  const [place, from] = [temporal("i32"), temporal("i32")];
  const lock = (name: string) => [ins("i32.const", record + PANEL_RECORD.lock), callMemory(name)];
  return [...lock("write_lock"), ins("i32.const", valueAddress), set(place), get(at), set(from), ...unflattenAt(type, place, from, temporal), ...lock("write_unlock")];
}
