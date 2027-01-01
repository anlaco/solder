// Where a Run's events are in the module's memory (DT-146): the record an Event Structure's clump reads its event from,
// and the table of who handles the events of one source. native/solder-library/src/event_run.rs reads the same offsets.

import type { DataSegment } from "./wasm-encoder.ts";

/** What a structure's clump reads of the event whose case it runs. */
export const EVENT_RECORD = {
  case: 0,
  kind: 4, // its number in the data node's Type
  source: 8,
  time: 12,
  reference: 16,
  old: 20, // the cell of OldVal's flat bytes
  new: 24,
  timeoutCase: 28, // written by the compiler: the case that handles Timeout, or NO_CASE
  valueType: 32, // the cell of the type's bytes of OldVal and NewVal, for a case that gives them as variants; 0 for none
};
export const EVENT_RECORD_BYTES = 36;
/** What the record's case holds when the time ran out and no case handles Timeout. */
export const NO_CASE = -1;

/** A structure that handles an event: the address of its record, which is the structure's own in each clone of its OVI, its case, and what the case asks of the event. */
export interface EventHandler {
  structure: number;
  case: number;
  locks: boolean;
  /** How many may wait at once; 0 for any number. */
  limit: number;
  /** The refnum CtlRef gives, 0 for none. */
  reference: number;
  /** The cell of the bytes of the value's type and label (variant-type.ts), when the case gives it as a variant; 0 for none. */
  valueType: number;
}

const WORD_BYTES = 4;
const HANDLER_WORDS = 6;

/**
 * What a table says of who raises its events, so that a program may register for them while it runs (DT-185): the state of the
 * control (panel-state.ts) and the cell of the bytes of its value's type; 0 for none.
 */
export interface RaisedBy {
  object: number;
  valueType: number;
}
export const NOT_REGISTERED_FOR: RaisedBy = { object: 0, valueType: 0 };
const HEAD_WORDS = 3;

/** The bytes of a table of `count` handlers: how many there are, who raises the event, then each. */
export const handlerTableBytes = (count: number): number => WORD_BYTES * (HEAD_WORDS + HANDLER_WORDS * count);

/** The table of `handlers` at `address`, as the module's static data. */
export function handlerTableData(address: number, handlers: EventHandler[], { object, valueType }: RaisedBy = NOT_REGISTERED_FOR): DataSegment {
  const words = [handlers.length, object, valueType, ...handlers.flatMap((handler) => [handler.structure, handler.case, handler.locks ? 1 : 0, handler.limit, handler.reference, handler.valueType])];
  return { desde: address, bytes: bytesOfWords(words) };
}

function bytesOfWords(words: number[]): Uint8Array {
  const view = new DataView(new ArrayBuffer(words.length * WORD_BYTES));
  words.forEach((word, index) => view.setInt32(index * WORD_BYTES, word, true));
  return new Uint8Array(view.buffer);
}

/** A case of a structure that handles the events of a source of its registration (DT-185): `DynamicCase` of event_table.rs. */
export interface DynamicCase {
  source: number;
  /** The event's number in Type. */
  kind: number;
  case: number;
}

/** The bytes of a structure's table of them: how many there are, then each. */
export const dynamicCaseTableBytes = (cases: DynamicCase[]): Uint8Array => bytesOfWords([cases.length, ...cases.flatMap(({ source, kind, case: frame }) => [source, kind, frame])]);
