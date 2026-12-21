// The panel's outbox (DT-126 §6): the module itself walks the top-level OVI's indicators and gathers what changed since
// the last walk into one block of its memory, each value in its flat form (flat-values.ts). A host only takes the block
// in one read and hands it on; what changed, a chart's new points and the locks are decided here, once for every engine.
// It replaces the walk a host did record by record (DT-063 §10), which on wasmtime in Electron cost one call per read.
//
// The block holds, for each indicator written since the last walk, in the order of `indicadores`: its index (I32), how
// many values follow (I32: one, or each write a chart's history still holds, oldest first) and those values. A value
// written twice between two walks goes once, as LabVIEW's panel skips values. After the indicators come the controls the
// diagram changed (a Local Variable's or Value's write, a Latch's release: DT-127's amendment of 2026-12-09), each with
// its index in the table of controls counted after the last indicator, a count of one and its value. Only a control a
// Local Variable or Value writes, or a Latch, is walked; a viewer's write is not the diagram's and never comes back.
// Last come the other properties a Property Node wrote (panel-state.ts, DT-143), whose objects are counted after the
// last control.

import { ins } from "./instructions.ts";
import { appendFlatInto } from "./flat-values.ts";
import { atomicLoad, isByReference } from "./memory-ops.ts";
import { PANEL_RECORD } from "./panel-memory.ts";
import { panelStateToOutbox } from "./panel-state.ts";
import { callMemory } from "./runtime-functions.ts";
import { valueTypeOf } from "./wasm-types.ts";
import type { DataType } from "../model/types.ts";
import type { Reserve, RuntimeFunction, Temporal } from "./compiler-shapes.ts";
import type { PanelObjectEntry } from "./panel-registry.ts";
import type { PanelObjectState } from "./panel-state.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** The outbox's cell and the words of what the last walk saw, one per indicator and control. */
export interface PanelOutbox {
  cell: number;
  seen: number;
}

const WORD_BYTES = 4;
/** A string block's first 4 bytes hold its byte count. */
const BLOCK_HEADER_BYTES = 4;
/** The type the index and the count of values are written as. */
const WORD_TYPE = "i32";

const get = (local: number) => ins("local.get", local);
const set = (local: number) => ins("local.set", local);

/**
 * Reserves the outbox's cell and one word per indicator and per control for the changes the last walk saw, with
 * `reserve(bytes, alignment)` of the data space, and gives `{ cell, seen }`: what the runtime needs to read the outbox
 * and to clear `seen` when a Run starts.
 */
export function reservePanelOutbox(indicators: PanelObjectEntry[], controls: PanelObjectEntry[], reserve: Reserve): PanelOutbox {
  return { cell: reserve(WORD_BYTES, WORD_BYTES), seen: reserve(Math.max(indicators.length + controls.length, 1) * WORD_BYTES, WORD_BYTES) };
}

/** Whether the diagram can change `control`, so the outbox walks it: a Local Variable or Value writes it, or a Latch. */
const changedByDiagram = (control: PanelObjectEntry): boolean => !!control.writtenByDiagram || !!control.mecanica?.startsWith("latch");

/** The exported function `panel_outbox`, which empties the outbox and fills it with what changed. */
export function panelOutboxFunction(indicators: PanelObjectEntry[], controls: PanelObjectEntry[], panel: { state: number; objects: PanelObjectState[] }, { cell, seen }: PanelOutbox): RuntimeFunction {
  const locales: ValueType[] = [];
  const temporal = (wasmType: ValueType) => locales.push(wasmType) - 1;
  const empty = [ins("i32.const", cell), ins("i32.const", BLOCK_HEADER_BYTES), callMemory("redimensionar"), ins("i32.const", 0), ins("i32.store")];
  const loadCount = (record: number, field: number) => [ins("i32.const", record + field), ins("i32.atomic.load")];
  const walkIndicators = indicators.flatMap((indicator, index) => entryToOutbox(indicator, index, seen + index * WORD_BYTES, loadCount(indicator.record, PANEL_RECORD.version), cell, temporal));
  const walkControls = controls.flatMap((control, controlIndex) => {
    if (!changedByDiagram(control)) return [];
    const index = indicators.length + controlIndex;
    // Both counts only grow, so their sum changes whenever either does.
    const changes = [...loadCount(control.record, PANEL_RECORD.version), ...loadCount(control.record, PANEL_RECORD.released), ins("i32.add")];
    return entryToOutbox(control, index, seen + index * WORD_BYTES, changes, cell, temporal);
  });
  const walkState = panelStateToOutbox(panel.objects, panel.state, indicators.length + controls.length, cell, temporal);
  return { nombre: "panel_outbox", params: [], results: [], locales, cuerpo: [...empty, ...walkIndicators, ...walkControls, ...walkState] };
}

/** One panel object into the outbox as `index`, when the count `changes` leaves differs from the one its word `seenAt` holds. */
/** A panel object's type, which every object the outbox walks has: an unwired chart is never registered. */
function typeOf(entry: PanelObjectEntry): DataType {
  if (entry.tipo === undefined) throw new Error(`The panel object ${entry.nodo} has no type to send to its viewers.`);
  return entry.tipo;
}

function entryToOutbox(entry: PanelObjectEntry, index: number, seenAt: number, changes: Instruction[], cell: number, temporal: Temporal): Instruction[] {
  const { record, historyLength } = entry;
  const tipo = typeOf(entry);
  const writes = temporal("i32");
  const lock = (name: string) => [ins("i32.const", record + PANEL_RECORD.lock), callMemory(name)];
  // A scalar that is not a chart is one atomic load and needs no lock, as the diagram writes it without one (panel-io.ts).
  const locked = historyLength || isByReference(tipo);
  const values = historyLength ? chartWrites(entry, writes, seenAt, cell, temporal) : [...appendWord([ins("i32.const", 1)], cell, temporal), ...appendValue(tipo, record + PANEL_RECORD.value, cell, temporal)];
  return [
    ...changes, ins("local.tee", writes), ins("i32.const", seenAt), ins("i32.load"), ins("i32.ne"),
    ins("if"),
    ...(locked ? lock("read_lock") : []),
    ...appendWord([ins("i32.const", index)], cell, temporal),
    ...values,
    ...(locked ? lock("read_unlock") : []),
    ins("i32.const", seenAt), get(writes), ins("i32.store"),
    ins("end"),
  ];
}

/** A chart's count of new points and the points, from the first its history still holds up to the last write. */
function chartWrites(entry: PanelObjectEntry, writes: number, seenAt: number, cell: number, temporal: Temporal): Instruction[] {
  const { record, historyLength = 0, slot = 0 } = entry;
  const tipo = typeOf(entry);
  const [write, oldest] = [temporal("i32"), temporal("i32")];
  // The first write to send: the first not seen, or the oldest the ring still holds. The counts are compared signed,
  // as the walk in JavaScript compared them.
  const firstToSend = [
    ins("i32.const", seenAt), ins("i32.load"), get(writes), ins("i32.const", historyLength), ins("i32.sub"), ins("local.tee", oldest),
    ins("i32.const", seenAt), ins("i32.load"), get(oldest), ins("i32.gt_s"), ins("select"), set(write),
  ];
  const slotAddress = [get(write), ins("i32.const", historyLength), ins("i32.rem_u"), ins("i32.const", slot), ins("i32.mul"), ins("i32.const", record + PANEL_RECORD.value), ins("i32.add")];
  return [
    ...firstToSend,
    ...appendWord([get(writes), get(write), ins("i32.sub")], cell, temporal),
    ins("block"), ins("loop"), get(write), get(writes), ins("i32.ge_s"), ins("br_if", 1),
    ...appendValueAt(tipo, slotAddress, cell, temporal),
    get(write), ins("i32.const", 1), ins("i32.add"), set(write), ins("br", 0),
    ins("end"), ins("end"),
  ];
}

const appendWord = (word: Instruction[], cell: number, temporal: Temporal) => appendFlatInto(WORD_TYPE, word, cell, temporal);

const appendValue = (type: DataType, address: number, cell: number, temporal: Temporal) => appendValueAt(type, [ins("i32.const", address)], cell, temporal);

/** The value of `type` at the address `address` leaves on the stack: a scalar loaded atomically, else its place. */
function appendValueAt(type: DataType, address: Instruction[], cell: number, temporal: Temporal): Instruction[] {
  const value = isByReference(type) ? address : [...address, ...atomicLoad(valueTypeOf(type))];
  return appendFlatInto(type, value, cell, temporal);
}
