// The pieces of code the scheduler's functions are written with (pool-scheduler.ts, scheduler-groups.ts, scheduler-deques.ts).

import { SCHEDULER } from "./memory-map.ts";
import { ins } from "./instructions.ts";
import { HEADER, RUN_STATUS } from "./scheduler-layout.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { HeaderField } from "./scheduler-layout.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** No clump: an empty deque, the end of a queue of waiters. */
export const NONE = -1;

/** What each part of the scheduler is given: how to make a function, and to call one by name. */
export interface SchedulerTools {
  fn(name: string, params: ValueType[], results: ValueType[], locals: ValueType[], body: Instruction[]): RuntimeFunction;
  call(name: string): Instruction;
}

export const get = (local: number) => ins("local.get", local);
export const set = (local: number) => ins("local.set", local);
export const tee = (local: number) => ins("local.tee", local);
export const k = (n: number) => ins("i32.const", n);
export const header = (field: HeaderField): number => SCHEDULER + HEADER[field];
/** A field of the header that is fixed during a Run. */
export const readHeader = (field: HeaderField): Instruction[] => [k(0), ins("i32.load", header(field))];
export const loadHeader = (field: HeaderField): Instruction[] => [k(0), ins("i32.atomic.load", header(field))];
export const storeHeader = (field: HeaderField, value: Instruction[]): Instruction[] => [k(0), ...value, ins("i32.atomic.store", header(field))];
/** Adds `delta` to a field of the header and leaves its value from before. */
export const addHeader = (field: HeaderField, delta: number): Instruction[] => [k(0), k(delta), ins("i32.atomic.rmw.add", header(field))];
/** The Run ends as `status` unless it has already ended in another way, and every thread hears of it. */
export const endRun = (status: number, call: SchedulerTools["call"]): Instruction[] => [
  k(0), k(RUN_STATUS.running), k(status), ins("i32.atomic.rmw.cmpxchg", header("runState")), ins("drop"), k(1), call("notify_work"),
];
/** 1 while the Run is on the virtual host, whose time is in `virtualNow` (NaN on the real clock, run-clock.mjs). */
export const onVirtualHost = [k(0), ins("f64.load", SCHEDULER + HEADER.virtualNow), k(0), ins("f64.load", SCHEDULER + HEADER.virtualNow), ins("f64.eq")];
export const ifThen = (condition: Instruction[], body: Instruction[], elseBody?: Instruction[]): Instruction[] => [...condition, ins("if"), ...body, ...(elseBody ? [ins("else"), ...elseBody] : []), ins("end")];
/** `for (index = from; index < to; index++) body`, with `to` re-evaluated every turn. */
export const forEach = (index: number, from: Instruction[], to: Instruction[], body: Instruction[]): Instruction[] => [
  ...from, set(index),
  ins("block"), ins("loop"),
  get(index), ...to, ins("i32.ge_s"), ins("br_if", 1),
  ...body,
  get(index), k(1), ins("i32.add"), set(index), ins("br", 0),
  ins("end"), ins("end"),
];
