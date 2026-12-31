// Time stamps and dates (DT-097, DT-158): a time stamp is the address of its 16 bytes, and all that is done with one is the runtime library's (native/solder-library/src/time_exports.rs).

import { ERROR, TIME_STAMP, TIME_STAMP_LAYOUT } from "../../model/types.ts";
import { i32Const, ins, opcode } from "../instructions.ts";
import { callRuntimeLibrary, callScheduler } from "../runtime-functions.ts";
import { clusterLayout, coercion } from "../wasm-types.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

const get = (local: number): Instruction => ins("local.get", local);
const set = (local: number): Instruction => ins("local.set", local);
const newStamp = (node: NodeEmission): Instruction => i32Const(node.bufer(clusterLayout(TIME_STAMP_LAYOUT).tam));
const isStamp = (node: NodeEmission, input: number): boolean => node.logicalTIn(input) === TIME_STAMP;
const seconds = (node: NodeEmission, input: number): Instruction[] => [...node.entrada(input), ...coercion(node.tIn(input), "number")];

/** A function of the library that writes a time stamp, whose place goes first. */
const stampFrom = (name: string, inputs: (node: NodeEmission) => Instruction[]): NodeEmitter => (node) => {
  const out = newStamp(node);
  return [out, ...inputs(node), callRuntimeLibrary(name), out];
};

/** Leaves the time stamp of an input that takes a number of seconds too: with no wire, now. */
function stampOrSeconds(node: NodeEmission, input: number): Instruction[] {
  if (node.cableada(input) && isStamp(node, input)) return node.entrada(input);
  const out = newStamp(node);
  return node.cableada(input) ? [out, ...seconds(node, input), callRuntimeLibrary("stamp_from_seconds"), out] : [out, callRuntimeLibrary("stamp_now"), out];
}

// ——— The functions of numbers that take a time stamp too ———

function add(node: NodeEmission): Instruction[] {
  const [stamp, number] = isStamp(node, 0) ? [0, 1] : [1, 0];
  return stampFrom("stamp_plus", () => [...node.entrada(stamp), ...seconds(node, number)])(node);
}

const subtract: NodeEmitter = (node) =>
  isStamp(node, 1) ? [...node.entrada(0), ...node.entrada(1), callRuntimeLibrary("stamp_since")] : stampFrom("stamp_plus", () => [...node.entrada(0), ...seconds(node, 1), ins("f64.neg")])(node);

/** Leaves -1, 0 or 1 of the time stamps in two locals. */
const order = (one: number, other: number): Instruction[] => [get(one), get(other), callRuntimeLibrary("stamp_order")];

const comparison = (operation: "eq" | "ne" | "gt_s" | "lt_s" | "ge_s" | "le_s"): NodeEmitter => (node) =>
  [...node.entrada(0), ...node.entrada(1), callRuntimeLibrary("stamp_order"), i32Const(0), ins(opcode(`i32.${operation}`))];

/** The inputs of the node in locals, and the instructions that put them there. */
function inLocals(node: NodeEmission, count: number): { locals: number[]; code: Instruction[] } {
  const locals = Array.from({ length: count }, () => node.temporal("i32"));
  return { locals, code: locals.flatMap((local, input) => [...node.entrada(input), set(local)]) };
}

/** Leaves the later (`side` 1) or the earlier (-1) time stamp of two locals. */
const extreme = (side: 1 | -1, one: number, other: number): Instruction[] => [get(one), get(other), ...order(one, other), i32Const(side), ins("i32.eq"), ins("select")];

const maxAndMin: NodeEmitter = (node) => {
  const { locals: [x, y], code } = inLocals(node, 2);
  return [...code, ...extreme(1, x, y), ...extreme(-1, x, y)];
};

/** In Range and Coerce, by the rules of numbers: inputs upper limit, x, lower limit. */
const inRange: NodeEmitter = (node) => {
  const { locals: [upper, x, lower], code } = inLocals(node, 3);
  const [low, high, raised] = Array.from({ length: 3 }, () => node.temporal("i32"));
  const { "include-lower-limit": includesLower = true, "include-upper-limit": includesUpper = false } = (node.nodo.config ?? {}) as Record<string, boolean>;
  return [
    ...code, ...extreme(-1, lower, upper), set(low), ...extreme(1, lower, upper), set(high), ...extreme(1, x, low), set(raised), ...extreme(-1, raised, high),
    ...order(x, lower), i32Const(0), ins(includesLower ? "i32.ge_s" : "i32.gt_s"), ...order(x, upper), i32Const(0), ins(includesUpper ? "i32.le_s" : "i32.lt_s"), ins("i32.and"),
  ];
};

/** What these functions do when a time stamp is wired to them (time-stamp-functions.ts gives their types). */
const WITH_TIME_STAMPS: Readonly<Record<string, NodeEmitter>> = Object.freeze({
  "add": add,
  "sub": subtract,
  "increment": stampFrom("stamp_plus", (node) => [...node.entrada(0), ins("f64.const", 1)]),
  "round-to-nearest": stampFrom("stamp_rounded", (node) => node.entrada(0)),
  "equal": comparison("eq"),
  "not-equal": comparison("ne"),
  "greater": comparison("gt_s"),
  "less": comparison("lt_s"),
  "greater-or-equal": comparison("ge_s"),
  "less-or-equal": comparison("le_s"),
  // 1904-01-01, both integers 0.
  "equal-to-0": (node) => [...node.entrada(0), callRuntimeLibrary("stamp_to_seconds"), ins("f64.const", 0), ins("f64.eq")],
  "max-and-min": maxAndMin,
  "in-range-and-coerce": inRange,
  "to-double-precision-float": (node) => [...node.entrada(0), callRuntimeLibrary("stamp_to_seconds")],
  // The whole seconds, which the split by floor leaves in the first field.
  "to-quad-integer": (node) => [...node.entrada(0), ins("i64.load")],
});

/** The emitter of a function that has a time stamp wired, or the function's own. */
export const withTimeStamps = (block: string, emit: NodeEmitter): NodeEmitter => (node) => {
  const takesStamp = block in WITH_TIME_STAMPS && node.cat.puertos(node.nodo).in.some((_, input) => isStamp(node, input));
  return (takesStamp ? WITH_TIME_STAMPS[block] : emit)(node);
};

// ——— The functions of dates ———

function getDateTimeString(node: NodeEmission): Instruction[] {
  const [date, time] = [i32Const(node.celda()), i32Const(node.celda())];
  return [date, time, ...stampOrSeconds(node, 1), ...node.entrada(0), ...node.entrada(2), callRuntimeLibrary("stamp_texts"), date, time];
}

function formatDateTimeString(node: NodeEmission): Instruction[] {
  const text = i32Const(node.celda());
  return [text, ...stampOrSeconds(node, 1), ...node.entrada(0), ...node.entrada(2), callRuntimeLibrary("format_stamp"), text];
}

function secondsToDateTime(node: NodeEmission): Instruction[] {
  const record = i32Const(node.bufer(clusterLayout(node.tOut(0)).tam));
  return [record, ...stampOrSeconds(node, 0), ...node.entrada(1), callRuntimeLibrary("stamp_to_record"), record];
}

/** High Resolution Relative Seconds: the clock that never goes back, whose origin says nothing. */
const relativeSeconds: NodeEmitter = () => [callScheduler("reloj_real"), ins("f64.const", 1000), ins("f64.div")];

/** High Resolution Polling Wait: inputs seconds to wait and error in, which passes; 0, a negative number and NaN do not wait. */
function pollingWait(node: NodeEmission): Instruction[] {
  const milliseconds = node.temporal("f64");
  return [
    ...seconds(node, 0), ins("f64.const", 1000), ins("f64.mul"), set(milliseconds),
    get(milliseconds), ins("f64.const", 0), get(milliseconds), ins("f64.const", 0), ins("f64.gt"), ins("select"), callScheduler("wait"), ins("drop"), ...node.entrada(1),
  ];
}

/** Elapsed Time's state, kept beside the node for its Run: whether it has started, and the time stamp it started at. */
function elapsedTime(node: NodeEmission): Instruction[] {
  const [TARGET, RESET, AUTO_RESET, ERROR_IN, START] = [0, 1, 2, 3, 4];
  const stateAddress = node.bufer(ELAPSED_STATE_BYTES);
  node.firstCallFlag(stateAddress + IS_STARTED);
  const state = i32Const(stateAddress);
  const outputs = i32Const(node.bufer(ELAPSED_OUTPUT_BYTES));
  const texts = [i32Const(node.celda()), i32Const(node.celda()), i32Const(node.celda())];
  const errorOut = i32Const(node.bufer(clusterLayout(ERROR).tam));
  const config = (node.nodo.config ?? {}) as { target?: number; "auto-reset"?: boolean };
  const target = node.cableada(TARGET) ? seconds(node, TARGET) : [ins("f64.const", config.target ?? 1)];
  const autoReset = node.cableada(AUTO_RESET) ? node.entrada(AUTO_RESET) : [i32Const(config["auto-reset"] ?? true ? 1 : 0)];
  const number = (offset: number): Instruction[] => [outputs, ins("f64.load", offset)];
  return [
    state, outputs, ...texts, ...target, ...node.entrada(RESET), ...autoReset, ...seconds(node, START), ...node.entrada(ERROR_IN), errorOut, callRuntimeLibrary("elapsed_time"),
    ...number(0), texts[0], ...number(8), outputs, ins("i32.load", 24), texts[1], errorOut, texts[2], ...number(16),
  ];
}
/** The start's 16 bytes and whether there is one; and present, elapsed and start in seconds and whether the time has elapsed. */
const ELAPSED_STATE_BYTES = 24;
const IS_STARTED = 16;
const ELAPSED_OUTPUT_BYTES = 32;

export const TIME_EMITTERS: Readonly<Record<string, NodeEmitter>> = Object.freeze({
  "time-stamp-constant": (node) => [i32Const(node.clusterConstante(TIME_STAMP_LAYOUT, node.nodo.config?.value ?? { seconds: 0n, fraction: 0n }))],
  "get-date-time-in-seconds": stampFrom("stamp_now", () => []),
  "to-time-stamp": stampFrom("stamp_from_seconds", (node) => seconds(node, 0)),
  "get-date-time-string": getDateTimeString,
  "format-date-time-string": formatDateTimeString,
  "seconds-to-date-time": secondsToDateTime,
  "date-time-to-seconds": stampFrom("record_to_stamp", (node) => [...node.entrada(0), ...node.entrada(1)]),
  "high-resolution-relative-seconds": relativeSeconds,
  "high-resolution-polling-wait": pollingWait,
  "elapsed-time": elapsedTime,
});
