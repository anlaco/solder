// The scheduler of a Run, in the module itself and over its shared memory (DT-063 §9): every
// thread of the pool runs `run_thread`, which takes a ready clump, calls it through the table,
// reads how it returned and goes on, so passing from one clump to the next never crosses into
// JavaScript. Only the outside world stays in JavaScript (the clock, dialogs, the debugger and,
// until DT-063 §10, the panel).
//
// It keeps the rules of the reference model, `core/runtime/scheduler.mjs` (DT-061): dataflow order,
// timers by (deadline, sequence), typed park reasons, Abort and deadlock as states. With one thread
// the ready queue is FIFO and `run_thread` runs one clump per call ("a turn"), so the order of
// resumes is the model's; with more, each thread takes the newest clump of its own deque (its
// inputs are still in that core's cache) and a thread with nothing to do steals the oldest of
// another's (Chase and Lev, "Dynamic Circular Work-Stealing Deque", 2005).
//
// The protocol, whole, is in DT-183, and the tests take it through every order of two and three threads
// (test/core/scheduler-model). The state of a clump goes IDLE → READY → RUNNING → PARKED → READY … → ENDED,
// in one word with why it parked. A clump can be woken (a timer, its turn at a subOVI, the end of its
// subplan, an answer from outside) while it is still returning from the park on its thread; then it goes
// RUNNING → WAKE_PENDING, and the thread puts it back as ready as soon as it has returned, so no clump is
// resumed before its state is saved. Between READY and the next PARKED a clump's record is its thread's
// alone; from PARKED on it is whoever's wakes it, and the thread that parked it does not look at it again.
//
// `ableToGoOn` counts the clumps that need no other clump to go on: ready, running, or waiting for a timer,
// an answer, a queue. One that waits for a subOVI or for its subplan gives its place up, and whoever wakes it
// gives it back. The thread that takes the count to nothing knows that nobody can go on: a deadlock.
//
// Every address the functions use comes from the header at SCHEDULER, which the compiler fills for
// each module: the functions are the same in every module.

import { HEAP_LOCK } from "./memory-map.ts";
import { loopBudgetFunctions } from "./loop-budget.ts";
import { seeGrownMemory } from "./memory-growth.ts";
import { queueWaitFunctions } from "./queue-waits.ts";
import { ins } from "./instructions.ts";
import { NONE, addHeader, endRun, forEach, get, header, ifThen, k, loadHeader, onVirtualHost, readHeader, set, storeHeader, tee } from "./scheduler-code.ts";
import { dequeFunctions, slot, slotsOf } from "./scheduler-deques.ts";
import { cloneFunctions } from "./clone-functions.ts";
import { groupEndFunctions, groupFunctions } from "./scheduler-groups.ts";
import { NO_SCOPE, SCOPE, scopeFunctions } from "./scheduler-scopes.ts";
import { CLUMP, DEQUE, DEQUE_BYTES, GROUP, LOCK, PARK_KIND, PARK_KIND_SHIFT, PHASE_MASK, RUN_STATUS, STATE, TAKES_BETWEEN_LOOKS, TIMER, TIMER_BYTES, TIMER_HEAP_HEADER_BYTES } from "./scheduler-layout.ts";
import type { HeaderField } from "./scheduler-layout.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

const NANOSECONDS_PER_MS = 1e6;
const WAKE_EVERY_THREAD = 0x7fffffff;
/** Leaves the phase of the state word on the stack, or why it parked. */
const phase = [k(PHASE_MASK), ins("i32.and")];
const parkKind = [k(PARK_KIND_SHIFT), ins("i32.shr_u")];
/** Whether the state word in the local `state` is of a clump that needs another clump to go on: one that waits for a subOVI or its subplan. */
const needsAnother = (state: number): Instruction[] => [
  get(state), ...parkKind, k(PARK_KIND.lock), ins("i32.eq"), get(state), ...parkKind, k(PARK_KIND.join), ins("i32.eq"), ins("i32.or"),
];

/** What the scheduler's functions need of the module: function indices by name, the per-thread globals, a clump's type. */
export interface SchedulerContext {
  functionIndex(name: string): number;
  globals: { currentClump: number; currentThread: number; parking: number; rewinding: number; dataBase: number } & Record<string, number>;
  clumpType: number;
}

/**
 * The scheduler's functions, in the order they go in the module. `functionIndex(name)` gives the index
 * of a function by name (an import, a memory function or one of these); `globals` the per-thread
 * globals; `clumpType` the type index of a clump, `() → ()`.
 */
export function schedulerFunctions({ functionIndex, globals, clumpType }: SchedulerContext): RuntimeFunction[] {
  const call = (name: string) => ins("call", functionIndex(name));
  const currentClump = [ins("global.get", globals.currentClump)];
  const currentThread = [ins("global.get", globals.currentThread)];
  const recordOf = (clump: Instruction[]) => [...clump, call("clump_record")];
  const fn = (nombre: string, params: ValueType[], results: ValueType[], locales: ValueType[], cuerpo: Instruction[]): RuntimeFunction => ({ nombre, params, results, locales, cuerpo });

  /**
   * The calling clump will park for `kind`: it sees `parking` and returns. Why is the thread's own until the clump is parked, as in Go's
   * `gopark`, whose M keeps what is left to do: in the clump's record it would be another's as soon as somebody wakes it (DT-183).
   */
  const raiseParking = (kind: number): Instruction[] => [k(kind), ins("global.set", globals.parking)];
  const park = (kind: number): Instruction[] => [...raiseParking(kind), k(0)];

  return [
    ...groupFunctions({ fn, call }),
    ...groupEndFunctions({ fn, call }, currentThread),
    ...cloneFunctions({ fn, call }),
    ...scopeFunctions({ fn, call, currentClump, currentThread }),
    ...dequeFunctions({ fn, call }),

    // notify_work(all): there is something new to do; wakes one sleeping thread, or all of them.
    fn("notify_work", ["i32"], [], [], [
      ...addHeader("workEpoch", 1), ins("drop"),
      ...ifThen(loadHeader("idleThreads"), [k(0), k(WAKE_EVERY_THREAD), k(1), get(0), ins("select"), ins("memory.atomic.notify", header("workEpoch")), ins("drop")]),
    ]),

    // is_going(clump) → whether it has started, not ended, and does not wait for its subplan.
    fn("is_going", ["i32"], ["i32"], ["i32"], [
      get(0), call("clump_record"), tee(0), ins("i32.atomic.load", CLUMP.state), set(1),
      get(0), ins("i32.load", CLUMP.started),
      get(1), ...phase, k(STATE.ended), ins("i32.ne"), ins("i32.and"),
      get(1), ...parkKind, k(PARK_KIND.join), ins("i32.ne"), ins("i32.and"),
    ]),

    // any_going() → whether a started clump has not ended and does not wait for its subplan: while
    // Highlight Execution runs clumps one at a time, a new one waits for it (DT-047).
    fn("any_going", [], ["i32"], ["i32", "i32", "i32"], [
      ...forEach(0, [k(0)], readHeader("clumpCount"), [...ifThen([get(0), call("is_going")], [k(1), ins("return")])]),
      ...readHeader("dynamicGroups"), set(1),
      ins("block"), ins("loop"),
      get(1), ins("i32.eqz"), ins("br_if", 1), get(1), call("group_record"), set(2),
      ...forEach(0, [k(0)], [get(2), ins("i32.load", GROUP.count)], [...ifThen([get(2), get(0), call("group_member"), call("is_going")], [k(1), ins("return")])]),
      get(2), ins("i32.load", GROUP.previous), set(1), ins("br", 0),
      ins("end"), ins("end"),
      k(0),
    ]),

    // take_one_at_a_time() → the oldest clump of deque 0 that may run while Highlight Execution is on
    // (one that already started, or any when nothing else is going), taken out of the deque; or -1.
    // Only with one thread.
    fn("take_one_at_a_time", [], ["i32"], ["i32", "i64", "i64", "i32", "i32", "i32"], [
      call("any_going"), set(4),
      k(0), call("deque"), set(0), ...slotsOf(0), set(5),
      get(0), ins("i64.load", DEQUE.top), set(1),
      ins("block"), ins("loop"),
      ...ifThen([get(1), get(0), ins("i64.load", DEQUE.bottom), ins("i64.ge_s")], [k(NONE), ins("return")]),
      ...slot(5, 1), ins("i32.load"), set(3),
      get(3), call("clump_record"), ins("i32.load", CLUMP.started), get(4), ins("i32.eqz"), ins("i32.or"), ins("br_if", 1),
      get(1), ins("i64.const", 1), ins("i64.add"), set(1), ins("br", 0),
      ins("end"), ins("end"),
      // The ones after it move up one place.
      get(0), ins("i64.load", DEQUE.bottom), ins("i64.const", 1), ins("i64.sub"), set(2),
      ins("block"), ins("loop"),
      get(1), get(2), ins("i64.ge_s"), ins("br_if", 1),
      ...slot(5, 1), get(1), ins("i64.const", 1), ins("i64.add"), set(1), ...slot(5, 1), ins("i32.load"), ins("i32.store"),
      ins("br", 0),
      ins("end"), ins("end"),
      get(0), get(2), ins("i64.store", DEQUE.bottom),
      get(3),
    ]),

    // take(thread) → the next clump this thread runs, or -1. One thread takes the oldest (FIFO, the
    // model's order); a thread of a pool, the newest of its own but for who has waited longest
    // (take_in_turn), and then the oldest of another's, the coordinator's deque (the last one) included.
    fn("take", ["i32"], ["i32"], ["i32", "i32", "i32"], [
      ...ifThen(loadHeader("oneClumpAtATime"), [call("take_one_at_a_time"), ins("return")]),
      ...readHeader("threads"), k(1), ins("i32.eq"),
      ins("if"), get(0), call("steal"), set(1), ins("else"), get(0), call("take_in_turn"), set(1), ins("end"),
      ...ifThen([get(1), k(0), ins("i32.ge_s")], [get(1), ins("return")]),
      ...readHeader("threads"), k(1), ins("i32.add"), set(3),
      ...forEach(2, [k(1)], [get(3)], [
        get(0), get(2), ins("i32.add"), get(3), ins("i32.rem_u"), call("steal"), tee(1),
        k(0), ins("i32.ge_s"), ins("if"), get(1), ins("return"), ins("end"),
      ]),
      k(NONE),
    ]),

    // start_ready(thread, clump): a clump whose wires have all been written becomes ready.
    fn("start_ready", ["i32", "i32"], [], [], [get(1), call("clump_record"), k(STATE.ready), ins("i32.atomic.store", CLUMP.state), ...addHeader("ableToGoOn", 1), ins("drop"), get(0), get(1), call("push")]),

    // cannot_go_on(): a clump that ran has ended, or needs another to go on. With the last one, nobody can: the Run is stuck, if it has not
    // ended (issue #1 would have ended here, not hung). It is said last, so that the count never passes by nothing on its way to somebody.
    fn("cannot_go_on", [], [], [], ifThen([...addHeader("ableToGoOn", -1), k(1), ins("i32.eq")], endRun(RUN_STATUS.deadlock, call))),

    // make_ready(thread, clump, value): a parked clump is woken with `value`; one still returning
    // from its park is marked, and its thread makes it ready once it has returned. Each wait is woken once.
    fn("make_ready", ["i32", "i32", "i32"], [], ["i32", "i32"], [
      get(1), call("clump_record"), set(3),
      get(3), get(2), ins("i32.store", CLUMP.wakeValue),
      ins("block"), ins("loop"),
      get(3), ins("i32.atomic.load", CLUMP.state), set(4),
      ...ifThen([get(4), ...phase, k(STATE.parked), ins("i32.eq")], [
        ...ifThen([get(3), get(4), get(4), k(STATE.parked - STATE.ready), ins("i32.sub"), ins("i32.atomic.rmw.cmpxchg", CLUMP.state), get(4), ins("i32.eq")], [
          ...ifThen(needsAnother(4), [...addHeader("ableToGoOn", 1), ins("drop")]),
          get(0), get(1), call("push"), ins("return"),
        ]),
        ins("br", 1),
      ]),
      ...ifThen([get(4), k(STATE.running), ins("i32.eq")], [
        ...ifThen([get(3), k(STATE.running), k(STATE.wakePending), ins("i32.atomic.rmw.cmpxchg", CLUMP.state), k(STATE.running), ins("i32.eq")], [ins("return")]),
        ins("br", 1),
      ]),
      ins("end"), ins("end"),
    ]),

    // group_start(thread, group): every clump of the group waits for its wires again, and those that
    // wait for none are ready, in order.
    fn("group_start", ["i32", "i32"], [], ["i32", "i32", "i32", "i32", "i32"], [
      get(1), call("group_record"), set(2),
      get(2), ins("i32.load", GROUP.count), set(4),
      get(2), get(4), ins("i32.atomic.store", GROUP.remaining),
      ...forEach(5, [k(0)], [get(4)], [
        get(2), get(5), call("group_member"), call("clump_record"), set(6),
        get(6), get(6), ins("i32.load", CLUMP.initialDependencies), ins("i32.atomic.store", CLUMP.waitingFor),
        get(6), k(STATE.idle), ins("i32.atomic.store", CLUMP.state),
        get(6), k(0), ins("i32.store", CLUMP.started),
        get(6), k(0), ins("i32.atomic.store", CLUMP.ticket), // of a wait the last Run was aborted in
        ...([CLUMP.listedIn, CLUMP.scopeBegun, CLUMP.held].flatMap((field) => [get(6), k(0), ins("i32.store", field)])), // and what it was in and had
      ]),
      ...ifThen([get(4), ins("i32.eqz")], [get(0), get(1), call("group_ended"), ins("return")]),
      ...forEach(5, [k(0)], [get(4)], [
        get(2), get(5), call("group_member"), set(3),
        ...ifThen([get(3), call("clump_record"), ins("i32.load", CLUMP.initialDependencies), ins("i32.eqz")], [get(0), get(3), call("start_ready")]),
      ]),
    ]),

    // clump_ended(thread, clump): its dependents may start, and its group may end.
    fn("clump_ended", ["i32", "i32"], [], ["i32", "i32", "i32", "i32"], [
      get(1), call("clump_record"), set(2),
      get(2), k(STATE.ended), ins("i32.atomic.store", CLUMP.state),
      get(2), ins("i32.load", CLUMP.dependentsStart), set(3),
      get(3), get(2), ins("i32.load", CLUMP.dependentsCount), ins("i32.add"), set(4),
      ...forEach(3, [get(3)], [get(4)], [
        ...readHeader("dependents"), get(3), k(4), ins("i32.mul"), ins("i32.add"), ins("i32.load"), get(2), call("dependent_id"), set(5),
        ...ifThen([get(5), call("clump_record"), k(1), ins("i32.atomic.rmw.sub", CLUMP.waitingFor), k(1), ins("i32.eq")], [get(0), get(5), call("start_ready")]),
      ]),
      ...ifThen([get(2), ins("i32.load", CLUMP.group), call("group_record"), k(1), ins("i32.atomic.rmw.sub", GROUP.remaining), k(1), ins("i32.eq")],
        [get(0), get(2), ins("i32.load", CLUMP.group), call("group_ended")]),
      call("cannot_go_on"),
    ]),

    // ——— Timers: a binary heap ordered by (deadline, sequence), under its lock ———
    fn("timer_entry", ["i32"], ["i32"], [], [...readHeader("timerHeap"), get(0), k(TIMER_BYTES), ins("i32.mul"), ins("i32.add")]),
    // timer_before(a, b) → whether entry a goes before entry b.
    fn("timer_before", ["i32", "i32"], ["i32"], ["f64", "f64"], [
      get(0), call("timer_entry"), ins("f64.load", TIMER.deadline), set(2),
      get(1), call("timer_entry"), ins("f64.load", TIMER.deadline), set(3),
      get(2), get(3), ins("f64.lt"),
      get(2), get(3), ins("f64.eq"),
      get(0), call("timer_entry"), ins("i32.load", TIMER.sequence), get(1), call("timer_entry"), ins("i32.load", TIMER.sequence), ins("i32.lt_s"),
      ins("i32.and"), ins("i32.or"),
    ]),
    fn("timer_swap", ["i32", "i32"], [], ["i32", "i32", "i64", "i64"], [
      get(0), call("timer_entry"), set(2),
      get(1), call("timer_entry"), set(3),
      get(2), ins("i64.load", 0), set(4), get(2), ins("i64.load", 8), set(5),
      get(2), get(3), ins("i64.load", 0), ins("i64.store", 0), get(2), get(3), ins("i64.load", 8), ins("i64.store", 8),
      get(3), get(4), ins("i64.store", 0), get(3), get(5), ins("i64.store", 8),
    ]),
    // grow_timers(): a heap twice as big, under its lock. The first one is the module's own data; every other is of the heap.
    fn("grow_timers", [], [], ["i32", "i32"], [
      ...readHeader("timerCount"), k(2 * TIMER_BYTES), ins("i32.mul"), k(TIMER_HEAP_HEADER_BYTES), ins("i32.add"), call("aligned_block"), tee(0),
      ...readHeader("timerCount"), k(1), ins("i32.shl"), ins("i32.store"),
      get(0), k(TIMER_HEAP_HEADER_BYTES), ins("i32.add"), tee(1), ...readHeader("timerHeap"), ...readHeader("timerCount"), k(TIMER_BYTES), ins("i32.mul"), ins("memory.copy"),
      k(0), get(1), ins("i32.store", header("timerHeap")),
    ]),
    // timer_insert(clump): its deadline is in its record.
    fn("timer_insert", ["i32"], [], ["i32", "i32", "i32"], [
      k(header("timerLock")), call("lock"),
      ...ifThen([...readHeader("timerCount"), ...readHeader("timerHeap"), k(TIMER_HEAP_HEADER_BYTES), ins("i32.sub"), ins("i32.load"), ins("i32.eq")], [call("grow_timers")]),
      ...readHeader("timerCount"), tee(1), call("timer_entry"), set(3),
      get(3), get(0), call("clump_record"), ins("f64.load", CLUMP.deadline), ins("f64.store", TIMER.deadline),
      get(3), ...readHeader("timerSequence"), ins("i32.store", TIMER.sequence),
      ...storeHeader("timerSequence", [...readHeader("timerSequence"), k(1), ins("i32.add")]),
      get(3), get(0), ins("i32.store", TIMER.clump),
      ...storeHeader("timerCount", [get(1), k(1), ins("i32.add")]),
      ins("block"), ins("loop"),
      get(1), ins("i32.eqz"), ins("br_if", 1),
      get(1), k(1), ins("i32.sub"), k(1), ins("i32.shr_u"), set(2),
      get(1), get(2), call("timer_before"), ins("i32.eqz"), ins("br_if", 1),
      get(1), get(2), call("timer_swap"),
      get(2), set(1), ins("br", 0),
      ins("end"), ins("end"),
      k(header("timerLock")), call("unlock"),
      k(1), call("notify_work"),
    ]),
    // timer_pop_due(now) → the clump of the earliest timer if it is due, taken out; or -1.
    fn("timer_pop_due", ["f64"], ["i32"], ["i32", "i32", "i32", "i32", "i32", "i32"], [
      ...ifThen([...loadHeader("timerCount"), ins("i32.eqz")], [k(NONE), ins("return")]),
      k(header("timerLock")), call("lock"),
      ...readHeader("timerCount"), set(2),
      ...ifThen([get(2), ins("i32.eqz"), k(0), call("timer_entry"), ins("f64.load", TIMER.deadline), get(0), ins("f64.gt"), ins("i32.or")], [k(header("timerLock")), call("unlock"), k(NONE), ins("return")]),
      k(0), call("timer_entry"), ins("i32.load", TIMER.clump), set(1),
      get(1), call("claim_timed_out"),
      get(2), k(1), ins("i32.sub"), set(2),
      ...storeHeader("timerCount", [get(2)]),
      k(0), call("timer_entry"), get(2), call("timer_entry"), k(TIMER_BYTES), ins("memory.copy"),
      // Sift the moved entry down.
      k(0), set(3),
      ins("block"), ins("loop"),
      get(3), k(1), ins("i32.shl"), k(1), ins("i32.add"), tee(4), get(2), ins("i32.ge_s"), ins("br_if", 1),
      get(4), set(6),
      get(4), k(1), ins("i32.add"), tee(5), get(2), ins("i32.lt_s"),
      ins("if"), ...ifThen([get(5), get(4), call("timer_before")], [get(5), set(6)]), ins("end"),
      get(6), get(3), call("timer_before"), ins("i32.eqz"), ins("br_if", 1),
      get(6), get(3), call("timer_swap"),
      get(6), set(3), ins("br", 0),
      ins("end"), ins("end"),
      k(header("timerLock")), call("unlock"),
      get(1),
    ]),
    // next_deadline() → the earliest deadline, or +∞.
    fn("next_deadline", [], ["f64"], ["f64"], [
      k(header("timerLock")), call("lock"),
      ins("f64.const", Infinity), set(0),
      ...ifThen(readHeader("timerCount"), [k(0), call("timer_entry"), ins("f64.load", TIMER.deadline), set(0)]),
      k(header("timerLock")), call("unlock"),
      get(0),
    ]),

    ...queueWaitFunctions({ fn, call, clump: CLUMP, timer: TIMER, timerBytes: TIMER_BYTES, header, currentClump, currentThread, park, parkKind: PARK_KIND.queue }),
    // ——— What a clump calls to park ———
    ...loopBudgetFunctions({ fn, call, clumpFields: CLUMP, currentRecord: recordOf(currentClump), abortRequested: loadHeader("abort"), onVirtualHost, parkToYield: park(PARK_KIND.yield) }),
    // wait(ms) → the millisecond timer when it resumes: Wait (ms).
    fn("wait", ["f64"], ["i32"], [], [
      ...recordOf(currentClump), call("ahora"), get(0), ins("f64.add"), ins("f64.store", CLUMP.deadline),
      ...park(PARK_KIND.timer),
    ]),
    // wait_multiple(m) → the millisecond timer when it resumes: Wait Until Next ms Multiple.
    fn("wait_multiple", ["f64"], ["i32"], ["f64"], [
      ins("f64.const", 0), set(1),
      ...ifThen([get(0), ins("f64.const", 0), ins("f64.gt")], [
        call("reloj"), ins("f64.convert_i32_u"), set(1),
        get(0), get(1), get(1), get(0), ins("f64.div"), ins("f64.trunc"), get(0), ins("f64.mul"), ins("f64.sub"), ins("f64.sub"), set(1),
      ]),
      ...recordOf(currentClump), call("ahora"), get(1), ins("f64.add"), ins("f64.store", CLUMP.deadline),
      ...park(PARK_KIND.timer),
    ]),
    // run_group(group) → 0 when every clump of the group has ended: a subplan, or a subOVI that waits.
    fn("run_group", ["i32"], ["i32"], [], [
      get(0), ...recordOf(currentClump), call("scope_of"), ...recordOf(currentClump), k(NO_SCOPE), ins("i32.store", CLUMP.scopeBegun), call("start_subplan"),
      ...park(PARK_KIND.join),
    ]),
    // run_in_scope(group, scope) → 0 when every clump of the group has ended: a run that Abort OVI can stop (DT-189), which `begin_scope` began.
    fn("run_in_scope", ["i32", "i32"], ["i32"], [], [
      get(0), get(1), ...recordOf(currentClump), get(1), ins("i32.store", CLUMP.scopeBegun), call("start_subplan"),
      ...park(PARK_KIND.join),
    ]),
    // start_subplan(group, scope): the calling clump will wait for it.
    fn("start_subplan", ["i32", "i32"], [], ["i32"], [
      get(0), call("group_record"), tee(2), ...currentClump, ins("i32.store", GROUP.parent), get(2), get(1), ins("i32.store", GROUP.scope),
      ...currentThread, get(0), call("group_start"),
    ]),
    // enter_subvi(lock) → 0 once the calling clump holds the subOVI instance of that lock.
    fn("enter_subvi", ["i32"], ["i32"], ["i32"], [
      k(header("subOVILockLock")), call("lock"),
      get(0), call("lock_record"), set(1),
      ...ifThen([get(1), ins("i32.load", LOCK.held), ins("i32.eqz")], [get(1), k(1), ins("i32.store", LOCK.held), k(header("subOVILockLock")), call("unlock"), k(0), ins("return")]),
      k(header("subOVILockLock")), call("unlock"),
      ...recordOf(currentClump), get(0), ins("i32.store", CLUMP.lock),
      ...park(PARK_KIND.lock),
    ]),
    // leave_subvi(lock): the subOVI goes to the oldest call waiting for it, or is free.
    fn("leave_subvi", ["i32"], [], ["i32", "i32"], [
      k(header("subOVILockLock")), call("lock"),
      get(0), call("lock_record"), set(1),
      ...ifThen([get(1), ins("i32.load", LOCK.head), tee(2), k(NONE), ins("i32.ne")], [
        get(1), get(2), call("clump_record"), ins("i32.load", CLUMP.nextWaiter), ins("i32.store", LOCK.head),
        k(header("subOVILockLock")), call("unlock"),
        ...currentThread, get(2), k(0), call("make_ready"), ins("return"),
      ]),
      get(1), k(0), ins("i32.store", LOCK.held),
      k(header("subOVILockLock")), call("unlock"),
    ]),
    // park_external() → the calling clump, parked until JavaScript answers with wake_external.
    fn("park_external", [], ["i32"], [], [...raiseParking(PARK_KIND.external), ...currentClump]),
    // wake_external(thread, clump, value): the answer from outside, pushed onto `thread`'s deque.
    fn("wake_external", ["i32", "i32", "i32"], [], [], [get(0), get(1), get(2), call("make_ready")]),

    // after_park(thread, clump, kind): the clump has returned to park for `kind`; it goes where that says. Once it is parked another thread
    // may wake it, run it and see it park again, so from then on nothing is read of it but what this wait alone has written and nobody can wake yet.
    fn("after_park", ["i32", "i32", "i32"], [], ["i32", "i32"], [
      get(1), call("clump_record"), set(3),
      // Nobody else knows of a clump that gives up its turn: it is ready, and the thread looks at who has waited longest.
      ...ifThen([get(2), k(PARK_KIND.yield), ins("i32.eq")], [
        get(3), k(STATE.ready | (PARK_KIND.yield << PARK_KIND_SHIFT)), ins("i32.atomic.store", CLUMP.state),
        get(0), get(1), call("push"), get(0), call("look_next"), ins("return"),
      ]),
      get(3), call("scope_of"), tee(4), ins("if"), get(1), get(2), call("list_in_scope"), ins("end"),
      ...ifThen([get(3), k(STATE.running), get(2), k(PARK_KIND_SHIFT), ins("i32.shl"), k(STATE.parked), ins("i32.or"), ins("i32.atomic.rmw.cmpxchg", CLUMP.state), k(STATE.running), ins("i32.ne")], [
        // Woken while it was returning.
        get(3), get(2), k(PARK_KIND_SHIFT), ins("i32.shl"), k(STATE.ready), ins("i32.or"), ins("i32.atomic.store", CLUMP.state), get(0), get(1), call("push"), ins("return"),
      ]),
      ...ifThen([get(2), k(PARK_KIND.timer), ins("i32.eq")], [get(1), call("timer_insert")]),
      ...ifThen([get(2), k(PARK_KIND.lock), ins("i32.eq")], [get(0), get(1), get(3), call("wait_for_subvi"), ins("i32.eqz"), ins("if"), ins("return"), ins("end")]),
      get(1), get(4), call("look_at_scope"),
      // The last, since with it the Run may end.
      ...ifThen([get(2), k(PARK_KIND.join), ins("i32.eq"), get(2), k(PARK_KIND.lock), ins("i32.eq"), ins("i32.or")], [call("cannot_go_on")]),
    ]),
    // wait_for_subvi(thread, clump, its record) → 1 when the parked clump is behind the others that wait for the subOVI; 0 when it need not wait.
    fn("wait_for_subvi", ["i32", "i32", "i32"], ["i32"], ["i32"], [
      k(header("subOVILockLock")), call("lock"),
      get(2), ins("i32.load", CLUMP.lock), call("lock_record"), set(3),
      // The subOVI may have been left after the clump found it held; the clump has not given its place up, so it only goes on.
      ...ifThen([get(3), ins("i32.load", LOCK.held), ins("i32.eqz")], [
        get(3), k(1), ins("i32.store", LOCK.held),
        k(header("subOVILockLock")), call("unlock"),
        get(2), k(0), ins("i32.store", CLUMP.wakeValue),
        get(2), k(STATE.ready | (PARK_KIND.lock << PARK_KIND_SHIFT)), ins("i32.atomic.store", CLUMP.state), get(0), get(1), call("push"), k(0), ins("return"),
      ]),
      get(2), k(NONE), ins("i32.store", CLUMP.nextWaiter),
      ...ifThen([get(3), ins("i32.load", LOCK.head), k(NONE), ins("i32.eq")],
        [get(3), get(1), ins("i32.store", LOCK.head)],
        [get(3), ins("i32.load", LOCK.tail), call("clump_record"), get(1), ins("i32.store", CLUMP.nextWaiter)]),
      get(3), get(1), ins("i32.store", LOCK.tail),
      k(header("subOVILockLock")), call("unlock"), k(1),
    ]),

    // run_one(thread, clump): resumes or starts the clump and puts it where it goes next.
    fn("run_one", ["i32", "i32"], [], ["i32", "i32", "f64", "i32"], [
      ...seeGrownMemory, get(1), ins("global.set", globals.currentClump),
      get(1), call("clump_record"), set(2),
      get(2), k(STATE.running), ins("i32.atomic.rmw.xchg", CLUMP.state), ...parkKind, set(3),
      get(2), k(1), ins("i32.store", CLUMP.started),
      get(2), call("leave_scope_list"),
      ...ifThen([get(2), call("scope_of"), tee(5)], ifThen([get(5), ins("i32.atomic.load", SCOPE.aborted)], [get(2), get(3), call("end_aborted"), get(0), get(1), call("clump_ended"), ins("return")])),
      // A clump that resumes goes back to where it parked; one that starts does not look at what another left in its frame (stackless.ts).
      get(3), k(PARK_KIND.none), ins("i32.ne"), ins("global.set", globals.rewinding),
      // What it resumes with: after a timer, the millisecond timer now; after a yield, the next budget.
      get(3), k(PARK_KIND.timer), ins("i32.eq"),
      ins("if"), call("reloj"), ins("global.set", globals.resumeValue),
      ins("else"),
      get(3), k(PARK_KIND.yield), ins("i32.eq"),
      ins("if"),
      get(2), k(0), call("budget_clock"), set(4), get(2), get(4), ins("f64.store", CLUMP.lastBudgetCall), get(2), get(4), ins("f64.store", CLUMP.lastYield),
      get(2), ins("i32.load", CLUMP.iterations), ins("global.set", globals.resumeValue),
      ins("else"), get(2), ins("i32.load", CLUMP.wakeValue), ins("global.set", globals.resumeValue), ins("end"),
      ins("end"),
      k(0), ins("global.set", globals.parking),
      get(2), ins("i32.load", CLUMP.dataBase), ins("global.set", globals.dataBase),
      get(2), ins("i32.load", CLUMP.code), ins("call_indirect", clumpType),
      ins("global.get", globals.parking),
      ins("if"), get(0), get(1), ins("global.get", globals.parking), call("after_park"), ins("else"), get(0), get(1), call("clump_ended"), ins("end"),
    ]),

    // run_thread(thread, blocking) → a RUN_STATUS. Not blocking (one thread, JavaScript drives the
    // turns): one clump, then `stepped`, or `idle` when nothing is ready. Blocking (a thread of a
    // pool): clumps until the Run is over, sleeping while there is nothing to do.
    fn("run_thread", ["i32", "i32"], ["i32"], ["i32", "i32", "f64", "i64"], [
      get(0), ins("global.set", globals.currentThread), get(0), call("use_thread_table"),
      ins("block"), ins("loop"),
      // Read before looking for work, so a push made after the look wakes this thread.
      ...loadHeader("workEpoch"), set(3),
      ...ifThen(loadHeader("runState"), [...loadHeader("runState"), ins("return")]),
      ...ifThen(loadHeader("abort"), [
        ...endRun(RUN_STATUS.aborted, call), ...loadHeader("runState"), ins("return"),
      ]),
      call("ahora"), set(4),
      ins("block"), ins("loop"),
      get(4), call("timer_pop_due"), tee(2), k(0), ins("i32.lt_s"), ins("br_if", 1),
      get(0), get(2), get(2), call("clump_record"), ins("i32.load", CLUMP.wakeValue), call("make_ready"), ins("br", 0), // a timed-out queue wait's value
      ins("end"), ins("end"),
      get(0), call("take"), tee(2), k(0), ins("i32.ge_s"),
      ins("if"),
      get(0), get(2), call("run_one"),
      ...ifThen([get(1), ins("i32.eqz")], [k(RUN_STATUS.stepped), ins("return")]),
      ins("br", 1),
      ins("end"),
      ...ifThen([get(1), ins("i32.eqz")], [k(RUN_STATUS.idle), ins("return")]),
      ...addHeader("idleThreads", 1), ins("drop"),
      // Sleep until there is work, or until the earliest deadline.
      call("next_deadline"), set(4),
      ins("i64.const", -1n), set(5),
      ...ifThen([get(4), ins("f64.const", Infinity), ins("f64.ne")], [get(4), call("ahora"), ins("f64.sub"), ins("f64.const", NANOSECONDS_PER_MS), ins("f64.mul"), ins("f64.const", 0), ins("f64.max"), ins("i64.trunc_sat_f64_s"), set(5)]),
      k(0), get(3), get(5), ins("memory.atomic.wait32", header("workEpoch")), ins("drop"),
      ...addHeader("idleThreads", -1), ins("drop"),
      ins("br", 0),
      ins("end"), ins("end"),
      k(RUN_STATUS.running),
    ]),

    // restart_budget(clump, now): a loop of its counts its turns and its time from the start of the Run.
    fn("restart_budget", ["i32", "f64"], [], [], [
      get(0), call("clump_record"), tee(0), get(1), ins("f64.store", CLUMP.lastBudgetCall),
      get(0), get(1), ins("f64.store", CLUMP.lastYield), get(0), k(1), ins("i32.store", CLUMP.iterations),
    ]),

    // prepare_run(threads, now): the Run starts afresh on `threads` threads, at real time `now` (0 on the virtual host's
    // clock of the budget, DT-124).
    fn("prepare_run", ["i32", "f64"], [], ["i32", "i32", "i32"], [
      k(0), k(0), ins("i32.store", HEAP_LOCK), get(0), call("prepare_thread_tables"),
      ...ifThen(onVirtualHost, [ins("f64.const", 0), set(1)]),
      ...(["abort", "runState", "ableToGoOn", "workEpoch", "idleThreads", "timerLock", "timerCount", "timerSequence", "subOVILockLock", "oneClumpAtATime", "synchronizationLock", "eventLock", "panelLocks"] as const).flatMap((field) => storeHeader(field, [k(0)])),
      ...storeHeader("threads", [get(0)]), ...storeHeader("eventsOpen", [k(1)]), get(0), ins("global.set", globals.currentThread), // this instance's events wake onto the coordinator's deque (DT-146 §4)
      ...addHeader("runGeneration", 1), ins("drop"),
      // One deque per thread and one for the coordinator; kept with the memory for the next Run.
      get(0), k(1), ins("i32.add"), set(2),
      ...ifThen([...readHeader("dequesAllocated"), get(2), ins("i32.lt_s")], [
        ...storeHeader("deques", [get(2), k(DEQUE_BYTES), ins("i32.mul"), call("aligned_block")]),
        ...forEach(3, [k(0)], [get(2)], [get(3), call("deque"), ...readHeader("dequeMask"), call("new_slots"), ins("i32.store", DEQUE.slots)]),
        ...storeHeader("dequesAllocated", [get(2)]),
      ]),
      ...forEach(3, [k(0)], [get(2)], [get(3), call("deque"), tee(4), ins("i64.const", 0), ins("i64.store", DEQUE.top), get(4), ins("i64.const", 0), ins("i64.store", DEQUE.bottom), get(4), k(TAKES_BETWEEN_LOOKS), ins("i32.store", DEQUE.takesLeft), get(4), k(0), ins("i32.store", DEQUE.nextLook)]),
      ...forEach(3, [k(0)], readHeader("lockCount"), [get(3), call("lock_record"), tee(4), k(0), ins("i32.store", LOCK.held), get(4), k(NONE), ins("i32.store", LOCK.head)]),
      ...forEach(3, [k(0)], readHeader("clumpCount"), [get(3), get(1), call("restart_budget")]),
      ...readHeader("dynamicGroups"), set(4),
      ins("block"), ins("loop"),
      get(4), ins("i32.eqz"), ins("br_if", 1), get(4), call("group_record"), set(4),
      ...forEach(3, [k(0)], [get(4), ins("i32.load", GROUP.count)], [get(4), get(3), call("group_member"), get(1), call("restart_budget")]),
      get(4), ins("i32.load", GROUP.previous), set(4), ins("br", 0),
      ins("end"), ins("end"),
      k(0), call("group_record"), k(1), ins("i32.store", GROUP.runHolds),
      k(0), k(0), call("group_start"),
    ]),
    fn("request_abort", [], [], [], [...storeHeader("abort", [k(1)]), k(1), call("notify_work")]),
    fn("set_one_at_a_time", ["i32"], [], [], storeHeader("oneClumpAtATime", [get(0)])),
  ];
}

/** The names of the scheduler's functions, in module order. */
export const SCHEDULER_FUNCTION_NAMES = schedulerFunctions({ functionIndex: () => 0, globals: { parking: 0, rewinding: 0, dataBase: 0, resumeValue: 0, currentClump: 0, currentThread: 0 }, clumpType: 0 }).map((f) => f.nombre);
/** The functions JavaScript calls. */
export const SCHEDULER_EXPORTS = ["prepare_run", "run_thread", "next_deadline", "park_external", "wake_external", "request_abort", "set_one_at_a_time"];
/** What a clump calls to park; each answers through `resumeValue` (stackless.ts). */
export const SCHEDULER_PARK_PRIMITIVES = ["yield_point", "wait", "wait_multiple", "run_group", "run_in_scope", "enter_subvi", "park_queue"];
