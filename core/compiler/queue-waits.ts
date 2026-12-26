// The waits of a queue (DT-130 §3), and of a notifier, an occurrence and an Event Structure, which are the same (DT-170, DT-146): functions
// of the scheduler (pool-scheduler.ts) that the runtime library (native/solder-library/src/queue_table.rs,
// notifier_table.rs, occurrence_table.rs) calls. A Dequeue that finds its queue empty, an Enqueue that finds it full or a Wait on Notification
// with nothing new registers its clump as a waiter under the tables' lock and parks; whoever comes first wakes it, the
// other side or its timeout, and only one of them can. A wait on several notifiers is one ticket, registered in each.
//
// Exactly once: a waiting clump holds a ticket in its record, never 0. The other side claims it by exchanging the
// ticket for 0 (`claim_wait`); a timeout claims it when its timer is taken out of the heap (`claim_timed_out`). Both
// happen under the timers' lock, and a claim takes the clump's timer out of the heap, so a timer that is still in the
// heap belongs to a wait nobody has claimed, and a ticket that is gone was claimed by the other.

import { ins, localGet } from "./instructions.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { LoopBudgetTools } from "./loop-budget.ts";
import type { CLUMP, HeaderField } from "./scheduler-layout.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** What the queue waits need of the scheduler (see queueWaitFunctions). */
export interface QueueWaitTools {
  fn: LoopBudgetTools["fn"];
  call(name: string): Instruction;
  clump: typeof CLUMP;
  timer: { deadline: number; sequence: number; clump: number };
  timerBytes: number;
  header(field: HeaderField): number;
  currentClump: Instruction[];
  currentThread: Instruction[];
  park(kind: number): Instruction[];
  parkKind: number;
}

/** The scheduler's pieces with the code the functions below share. */
interface QueueWaitContext extends QueueWaitTools {
  timersLocked(body: Instruction[]): Instruction[];
  addToHeader(field: HeaderField, delta: number): Instruction[];
  record(clumpCode: Instruction[]): Instruction[];
  timerCount: Instruction[];
  timerClump(index: Instruction[]): Instruction[];
}

/** What a parked queue wait resumes with (its park primitive's answer). */
export const QUEUE_WAKE = Object.freeze({ delivered: 1, timedOut: 2, released: 3 });

const set = (local: number) => ins("local.set", local);
const tee = (local: number) => ins("local.tee", local);
const k = (n: number) => ins("i32.const", n);
const NO_TICKET = 0;
const NO_TIMEOUT = -1;

/**
 * `begin_wait`, `current_clump`, `claim_wait`, `wake_wait`, `park_queue`, `claim_timed_out` and the timers' heap's
 * removal. `fn` makes a function and `call` calls one by name; `clump` are the offsets of a clump's record and `timer`
 * of a timer's entry, `timerBytes` its size; `header(f)` is the address of a field of the header; `currentClump` and
 * `currentThread` leave the caller's; `park(kind)` parks the calling clump; `parkKind` is a queue wait's.
 */
export function queueWaitFunctions(scheduler: QueueWaitTools): RuntimeFunction[] {
  const context = withHelpers(scheduler);
  return [beginWait, currentClump, claimWait, wakeWait, parkQueue, claimTimedOut, timerRemove, timerSiftUp, timerSiftDown].map((build) => build(context));
}

/** The scheduler's pieces and the code the functions below share. */
function withHelpers(scheduler: QueueWaitTools): QueueWaitContext {
  const { call, header, timer } = scheduler;
  return {
    ...scheduler,
    timersLocked: (body) => [k(header("timerLock")), call("lock"), ...body, k(header("timerLock")), call("unlock")],
    addToHeader: (field, delta) => [k(header(field)), k(delta), ins("i32.atomic.rmw.add"), ins("drop")],
    record: (clumpCode) => [...clumpCode, call("clump_record")],
    timerCount: [k(header("timerCount")), ins("i32.load")],
    timerClump: (index) => [...index, call("timer_entry"), ins("i32.load", timer.clump)],
  };
}

/** The next ticket of the header's counter into `local`, skipping 0 when it wraps. */
const nextTicket = ({ header }: QueueWaitContext, local: number): Instruction[] => [
  k(header("waitTicket")), k(1), ins("i32.atomic.rmw.add"), k(1), ins("i32.add"), tee(local),
  ins("i32.eqz"), ins("if"), k(header("waitTicket")), k(1), ins("i32.atomic.rmw.add"), k(1), ins("i32.add"), set(local), ins("end"),
];

/** begin_wait(timeout) → the ticket of the calling clump's wait; with a timeout (not -1) its timer is in the heap. */
const beginWait = (context: QueueWaitContext): RuntimeFunction => {
  const { fn, call, clump, record, addToHeader, currentClump: clumpCode } = context;
  return fn("begin_wait", ["i32"], ["i32"], ["i32"], [
    ...nextTicket(context, 1),
    ...record(clumpCode), localGet(1), ins("i32.atomic.store", clump.ticket),
    ...addToHeader("queueWaits", 1),
    localGet(0), k(NO_TIMEOUT), ins("i32.ne"), ins("if"),
    ...record(clumpCode), call("ahora"), localGet(0), ins("f64.convert_i32_s"), ins("f64.add"), ins("f64.store", clump.deadline),
    ...clumpCode, call("timer_insert"),
    ins("end"),
    localGet(1),
  ]);
};

/** current_clump() → the id of the calling clump, which its waiter keeps. */
const currentClump = ({ fn, currentClump: clumpCode }: QueueWaitContext): RuntimeFunction => fn("current_clump", [], ["i32"], [], [...clumpCode]);

/** claim_wait(clump, ticket) → 1 if this caller won the wait `ticket` of `clump`, which it then must wake. */
const claimWait = ({ fn, call, clump, record, addToHeader, timersLocked }: QueueWaitContext): RuntimeFunction =>
  fn("claim_wait", ["i32", "i32"], ["i32"], ["i32"], [
    ...timersLocked([
      ...record([localGet(0)]), localGet(1), k(NO_TICKET), ins("i32.atomic.rmw.cmpxchg", clump.ticket), localGet(1), ins("i32.eq"), tee(2),
      ins("if"), localGet(0), call("timer_remove"), ...addToHeader("queueWaits", -1), ins("end"),
    ]),
    localGet(2),
  ]);

/** wake_wait(clump, how): the clump whose wait was claimed resumes with `how` (QUEUE_WAKE). */
const wakeWait = ({ fn, call, currentThread }: QueueWaitContext): RuntimeFunction => fn("wake_wait", ["i32", "i32"], [], [], [...currentThread, localGet(0), localGet(1), call("make_ready")]);

/** park_queue() → how the wait the calling clump registered ended (QUEUE_WAKE). */
const parkQueue = ({ fn, park, parkKind }: QueueWaitContext): RuntimeFunction => fn("park_queue", [], ["i32"], [], park(parkKind));

/**
 * claim_timed_out(clump), under the timers' lock: the clump's timer was taken out of the heap; if it timed a queue
 * wait, the wait is claimed and the clump will resume timed out.
 */
const claimTimedOut = ({ fn, clump, record, addToHeader }: QueueWaitContext): RuntimeFunction =>
  fn("claim_timed_out", ["i32"], [], ["i32"], [
    ...record([localGet(0)]), tee(1), ins("i32.atomic.load", clump.ticket),
    ins("if"),
    localGet(1), k(NO_TICKET), ins("i32.atomic.store", clump.ticket),
    localGet(1), k(QUEUE_WAKE.timedOut), ins("i32.store", clump.wakeValue),
    ...addToHeader("queueWaits", -1),
    ins("end"),
  ]);

/** timer_remove(clump), under the timers' lock: takes the clump's timer out of the heap, if it has one. */
const timerRemove = ({ fn, call, header, timerBytes, timerCount, timerClump }: QueueWaitContext): RuntimeFunction =>
  fn("timer_remove", ["i32"], [], ["i32", "i32"], [
    k(0), set(1),
    ins("block"), ins("loop"),
    localGet(1), ...timerCount, ins("i32.ge_s"), ins("br_if", 1),
    ...timerClump([localGet(1)]), localGet(0), ins("i32.eq"), ins("if"),
    k(header("timerCount")), ...timerCount, k(1), ins("i32.sub"), tee(2), ins("i32.atomic.store"),
    // The last entry fills the hole and moves to where the heap is in order again.
    localGet(1), localGet(2), ins("i32.ne"), ins("if"),
    localGet(1), call("timer_entry"), localGet(2), call("timer_entry"), k(timerBytes), ins("memory.copy"),
    localGet(1), call("timer_sift_up"), call("timer_sift_down"),
    ins("end"),
    ins("return"),
    ins("end"),
    localGet(1), k(1), ins("i32.add"), set(1), ins("br", 0),
    ins("end"), ins("end"),
  ]);

/** timer_sift_up(index) → where the entry moved up to, as a binary heap restores its order. */
const timerSiftUp = ({ fn, call }: QueueWaitContext): RuntimeFunction =>
  fn("timer_sift_up", ["i32"], ["i32"], ["i32"], [
    ins("block"), ins("loop"),
    localGet(0), ins("i32.eqz"), ins("br_if", 1),
    localGet(0), k(1), ins("i32.sub"), k(1), ins("i32.shr_u"), set(1),
    localGet(0), localGet(1), call("timer_before"), ins("i32.eqz"), ins("br_if", 1),
    localGet(0), localGet(1), call("timer_swap"),
    localGet(1), set(0), ins("br", 0),
    ins("end"), ins("end"),
    localGet(0),
  ]);

/** timer_sift_down(index): the entry moves down to where the heap is in order again. */
const timerSiftDown = ({ fn, call, timerCount }: QueueWaitContext): RuntimeFunction =>
  fn("timer_sift_down", ["i32"], [], ["i32", "i32", "i32", "i32"], [
    ...timerCount, set(1),
    ins("block"), ins("loop"),
    localGet(0), k(1), ins("i32.shl"), k(1), ins("i32.add"), tee(2), localGet(1), ins("i32.ge_s"), ins("br_if", 1),
    localGet(2), set(4),
    localGet(2), k(1), ins("i32.add"), tee(3), localGet(1), ins("i32.lt_s"), ins("if"),
    localGet(3), localGet(2), call("timer_before"), ins("if"), localGet(3), set(4), ins("end"),
    ins("end"),
    localGet(4), localGet(0), call("timer_before"), ins("i32.eqz"), ins("br_if", 1),
    localGet(4), localGet(0), call("timer_swap"),
    localGet(4), set(0), ins("br", 0),
    ins("end"), ins("end"),
  ]);
