// The panel's records read and written by the runtime library (DT-143): Rust built for wasm32 without the threads
// feature has no atomic instructions, so the module gives it these, which do what the diagram's own accesses do
// (panel-io.ts): a scalar in one atomic access, and each write counted for the outbox.

import { ins } from "./instructions.ts";
import { PANEL_RECORD } from "./panel-memory.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { Instruction } from "./wasm-encoder.ts";

const get = (local: number): Instruction => ins("local.get", local);

/** load_panel_scalar(record, is64) → the bits of the record's scalar. */
const loadPanelScalar: RuntimeFunction = {
  nombre: "load_panel_scalar",
  params: ["i32", "i32"],
  results: ["i64"],
  locales: ["i64"],
  cuerpo: [
    get(1),
    ins("if"), get(0), ins("i64.atomic.load", PANEL_RECORD.value), ins("local.set", 2),
    ins("else"), get(0), ins("i32.atomic.load", PANEL_RECORD.value), ins("i64.extend_i32_u"), ins("local.set", 2),
    ins("end"),
    get(2),
  ],
};

/** store_panel_scalar(record, bits, is64): the record's scalar. */
const storePanelScalar: RuntimeFunction = {
  nombre: "store_panel_scalar",
  params: ["i32", "i64", "i32"],
  results: [],
  locales: [],
  cuerpo: [
    get(2),
    ins("if"), get(0), get(1), ins("i64.atomic.store", PANEL_RECORD.value),
    ins("else"), get(0), get(1), ins("i32.wrap_i64"), ins("i32.atomic.store", PANEL_RECORD.value),
    ins("end"),
  ],
};

/** count_panel_write(record): the diagram wrote the record, which the next walk of the outbox reports. */
const countPanelWrite: RuntimeFunction = {
  nombre: "count_panel_write",
  params: ["i32"],
  results: [],
  locales: [],
  cuerpo: [get(0), ins("i32.const", 1), ins("i32.atomic.rmw.add", PANEL_RECORD.version), ins("drop")],
};

/** move_flat_panel_value(object, cell, writes): each module has a body of its own for it (flat-panel-values.ts). */
const moveFlatPanelValue: RuntimeFunction = { nombre: "move_flat_panel_value", params: ["i32", "i32", "i32"], results: [], locales: [], cuerpo: [] };

export const PANEL_FUNCTIONS: RuntimeFunction[] = [loadPanelScalar, storePanelScalar, countPanelWrite, moveFlatPanelValue];
export const PANEL_FUNCTION_NAMES = PANEL_FUNCTIONS.map((panelFunction) => panelFunction.nombre);
