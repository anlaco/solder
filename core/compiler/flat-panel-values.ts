// The Value of an array or a cluster of the panel, for the runtime library's Property Node (DT-143): only the module knows
// those types, so it moves them between the object's record and the flat bytes of a cell, and the library moves the bytes.
// One way for every row that reaches one: of a linked node or by a reference, Value or Value (Signaling).

import { flattenIntoCellAt, unflattenAt } from "./flat-values.ts";
import { i32Const, ins } from "./instructions.ts";
import { PANEL_RECORD } from "./panel-memory.ts";
import { callMemory, callScheduler } from "./runtime-functions.ts";
import type { PanelObjectState } from "./panel-state.ts";
import type { DataType } from "../model/types.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** The parameters of move_flat_panel_value(object, cell, writes). */
const PARAMETERS = { object: 0, cell: 1, writes: 2 };
const PARAMETER_COUNT = Object.keys(PARAMETERS).length;
/** A string block's first 4 bytes hold its byte count. */
const BLOCK_HEADER_BYTES = 4;

/** The body of `move_flat_panel_value` for the panel objects of a module, or null when none of them needs it. */
export function flatPanelValuesBody(objects: PanelObjectState[]): { locales: ValueType[]; cuerpo: Instruction[] } | null {
  const locales: ValueType[] = [];
  const temporal = (type: ValueType): number => PARAMETER_COUNT + locales.push(type) - 1;
  const cuerpo = objects.flatMap(({ address, record, flatType }) => (flatType === undefined ? [] : [
    ins("local.get", PARAMETERS.object), i32Const(address), ins("i32.eq"),
    ins("if"), ins("local.get", PARAMETERS.writes),
    ins("if"), ...writeFromFlat(record, flatType, temporal), ins("else"), ...readIntoFlat(record, flatType, temporal), ins("end"),
    ins("return"), ins("end"),
  ]));
  return cuerpo.length ? { locales, cuerpo } : null;
}

const recordLock = (record: number, name: string): Instruction[] => [i32Const(record + PANEL_RECORD.lock), callMemory(name)];
const valuePlace = (record: number): Instruction => i32Const(record + PANEL_RECORD.value);

/** The value takes what the flat bytes say, and the write is counted for the viewers. */
function writeFromFlat(record: number, type: DataType, temporal: (type: ValueType) => number): Instruction[] {
  const [place, at] = [temporal("i32"), temporal("i32")];
  return [
    valuePlace(record), ins("local.set", place),
    ins("local.get", PARAMETERS.cell), ins("i32.load"), i32Const(BLOCK_HEADER_BYTES), ins("i32.add"), ins("local.set", at),
    ...recordLock(record, "write_lock"), ...unflattenAt(type, place, at, temporal),
    i32Const(record), callScheduler("count_panel_write"), ...recordLock(record, "write_unlock"),
  ];
}

const readIntoFlat = (record: number, type: DataType, temporal: (type: ValueType) => number): Instruction[] => [
  ...recordLock(record, "read_lock"), ...flattenIntoCellAt(type, [valuePlace(record)], ins("local.get", PARAMETERS.cell), temporal), ...recordLock(record, "read_unlock"),
];
