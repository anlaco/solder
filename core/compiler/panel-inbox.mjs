// The panel's inbox (DT-126 §6, DT-127 §5 and its amendment of 2026-12-09): what the viewers wrote to the top-level
// OVI's controls reaches the module as one block of its memory, and the module itself checks and applies it. A host
// only carries the bytes, so a remote viewer's bytes meet the same checks as the editor's.
//
// The block holds, for each entry, the control's index in the table of controls (I32), the byte count of its value
// (I32) and the value in its flat form (flat-values.mjs). An entry is refused, and skipped by its byte count, when the
// index is not a control's (an indicator is not in the table), the control is disabled (Disabled 1 or 2 stops the user,
// measured in DT-072), or the value does not fill exactly its byte count. A byte count that runs past the block ends the
// walk, as nothing after it can be found. A viewer's write leaves the record's write count alone: that count is the
// diagram's, and the outbox would otherwise send the viewer its own write back.

import { ins } from "./instructions.mjs";
import { checkFlatValue } from "./flat-value-check.mjs";
import { unflattenAt } from "./flat-values.mjs";
import { atomicStore, isByReference } from "./memory-ops.mjs";
import { PANEL_RECORD } from "./panel-memory.mjs";
import { callMemory } from "./runtime-functions.mjs";
import { wasmTypeOf } from "./wasm-types.mjs";

const WORD_BYTES = 4;
/** An entry's index and byte count. */
const ENTRY_HEADER_BYTES = 8;
/** A string block's first 4 bytes hold its byte count. */
const BLOCK_HEADER_BYTES = 4;

const get = (local) => ins("local.get", local);
const set = (local) => ins("local.set", local);

/** Reserves the inbox's cell with `reserve(bytes, alignment)` of the data space and gives `{ cell }`. */
export function reservePanelInbox(reserve) {
  return { cell: reserve(WORD_BYTES, WORD_BYTES) };
}

/**
 * The exported function `panel_inbox`, which applies the block of the inbox's cell to the controls, empties it and
 * answers how many entries it refused.
 */
export function panelInboxFunction(controls, { cell }) {
  const locales = [];
  const temporal = (wasmType) => locales.push(wasmType) - 1;
  const [block, at, end, refused] = Array.from({ length: 4 }, () => temporal("i32"));
  const countRefused = [get(refused), ins("i32.const", 1), ins("i32.add"), set(refused)];
  const cuerpo = [
    ins("i32.const", 0), set(refused),
    ins("i32.const", cell), ins("i32.load"), ins("local.tee", block),
    ins("if"),
    get(block), ins("i32.const", BLOCK_HEADER_BYTES), ins("i32.add"), set(at),
    get(at), get(block), ins("i32.load"), ins("i32.add"), set(end),
    ...walkEntries(controls, { at, end, temporal }, countRefused),
    // Bytes left over that cannot hold an entry are one refused entry; the block is emptied, so it is applied once.
    get(at), get(end), ins("i32.lt_u"), ins("if"), ...countRefused, ins("end"),
    get(block), ins("i32.const", 0), ins("i32.store"),
    ins("end"),
    get(refused),
  ];
  return { nombre: "panel_inbox", params: [], results: ["i32"], locales, cuerpo };
}

/**
 * Walks the entries from `at` to `end`, applying each to the control its index names and running `countRefused` for
 * each refused; stops at an entry whose byte count runs past `end`, leaving `at` before what was not walked.
 */
function walkEntries(controls, { at, end, temporal }, countRefused) {
  const [index, length, entryEnd, ok] = Array.from({ length: 4 }, () => temporal("i32"));
  const locals = { at, entryEnd, ok, temporal };
  return [
    ins("block"), ins("loop"),
    get(end), get(at), ins("i32.sub"), ins("i32.const", ENTRY_HEADER_BYTES), ins("i32.lt_u"), ins("br_if", 1),
    get(at), ins("i32.load"), set(index), get(at), ins("i32.load", WORD_BYTES), set(length),
    get(at), ins("i32.const", ENTRY_HEADER_BYTES), ins("i32.add"), set(at),
    get(end), get(at), ins("i32.sub"), get(length), ins("i32.lt_u"), ins("if"), ...countRefused, get(end), set(at), ins("br", 2), ins("end"),
    get(at), get(length), ins("i32.add"), set(entryEnd),
    ins("i32.const", 0), set(ok),
    ...controls.flatMap((control, controlIndex) => [get(index), ins("i32.const", controlIndex), ins("i32.eq"), ins("if"), ...applyEntry(control, locals), ins("end")]),
    get(ok), ins("i32.eqz"), ins("if"), ...countRefused, ins("end"),
    get(entryEnd), set(at), ins("br", 0),
    ins("end"), ins("end"),
  ];
}

/** One entry for `control`: checked from `at` to `entryEnd`, then written into its record; `ok` says whether it was. */
function applyEntry(control, { at, entryEnd, ok, temporal }) {
  const { record, tipo } = control;
  const cursor = temporal("i32");
  const enabled = [ins("i32.const", record + PANEL_RECORD.disabled), ins("i32.atomic.load"), ins("i32.eqz"), set(ok)];
  const fillsItsBytes = [get(ok), ins("if"), get(cursor), get(entryEnd), ins("i32.ne"), ins("if"), ins("i32.const", 0), set(ok), ins("end"), ins("end")];
  return [
    ...enabled,
    get(at), set(cursor),
    get(ok), ins("if"), ...checkFlatValue(tipo, cursor, entryEnd, ok, temporal), ins("end"),
    ...fillsItsBytes,
    get(ok), ins("if"), ...writeRecord(record, tipo, at, temporal), ins("end"),
  ];
}

/**
 * The checked flat value at `at` into the record: a scalar in one atomic store, as the diagram reads it without a lock
 * (panel-io.mjs); a string, array or cluster under the record's write lock, so the diagram never reads it half-written.
 */
function writeRecord(record, type, at, temporal) {
  const valueAddress = record + PANEL_RECORD.value;
  if (!isByReference(type)) {
    const wasmType = wasmTypeOf(type);
    return [ins("i32.const", valueAddress), get(at), ins(`${wasmType}.load`), ...atomicStore(wasmType)];
  }
  const [place, from] = [temporal("i32"), temporal("i32")];
  const lock = (name) => [ins("i32.const", record + PANEL_RECORD.lock), callMemory(name)];
  return [...lock("write_lock"), ins("i32.const", valueAddress), set(place), get(at), set(from), ...unflattenAt(type, place, from, temporal), ...lock("write_unlock")];
}
