// What Abort OVI stops (DT-189): a scope is one run of an OVI by Run OVI, with every clump that runs for it, and stopping it leaves the rest
// of the program going. Part of the scheduler (pool-scheduler.ts).
//
// A clump of a scope is stopped only between two of its steps: `run_one` looks at the scope before it calls the clump, and ends it instead. So a
// scope ends from inside out, as a program does: a clump that waits for its subplan goes on when the clumps of it have been ended, and is ended in
// its turn, up to who ran the OVI, which is outside the scope and goes on as after any run.
//
// A parked clump has to be woken for that. It is in the list of its scope from before it is parked until it runs again, so Abort finds it, and nobody
// else's clump: the list and `aborted` are the scope's lock's. To wake it, Abort has to win what it waits for from whoever else could wake it: its timer,
// its ticket, its place in the line of a subOVI; or has the host take back the question it asked the user. What it waits for may not be there yet when Abort looks, so whoever parks a clump looks at `aborted`
// once more when everything is in its place: one of the two sees the other (Dekker), and only one can win.

import { ins } from "./instructions.ts";
import { CLUMP, GROUP, LOCK, PARK_KIND } from "./scheduler-layout.ts";
import { NONE, addHeader, get, header, ifThen, k, set, tee } from "./scheduler-code.ts";
import { ownerFunctions } from "./scheduler-owners.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { SchedulerTools } from "./scheduler-code.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** The record of a run that can be stopped. `head`: the first of its parked clumps, NONE with none. */
export const SCOPE = { lock: 0, aborted: 4, head: 8 };
export const SCOPE_BYTES = 16;
/** No scope: the clump belongs to the program alone. */
export const NO_SCOPE = 0;
/** What a clump resumes with when Abort wakes it; one that waited for a subOVI with any other value has it. */
export const WOKEN_TO_END = -1;

/**
 * What a clump has taken and gives back when it is done with it, if it is not stopped before: one record for each place of the program that takes it,
 * since a clump is there once at a time. They hang from CLUMP.held, the last one first.
 */
export const HELD = { next: 0, kind: 4, first: 8, second: 12, third: 16 };
export const HELD_BYTES = 24;
/** A subOVI's turn (its lock); a clone (its class, its data); and, for `give_back_held`, a call by reference (the reference, its kind, the clone) the event of a case (its structure) and what a run owns (its owner, DT-190). */
export const HELD_KIND = { lock: 1, clone: 2, call: 3, event: 4, owner: 5 };

export interface ScopeTools extends SchedulerTools {
  currentClump: Instruction[];
  currentThread: Instruction[];
}

/** The functions of a run, of this file and of scheduler-owners.ts, in the order they go in the module. */
export const scopeFunctions = (tools: ScopeTools): RuntimeFunction[] => [...listFunctions(tools), leaveLine(tools), claimListed(tools), lookAtScope(tools), abortScope(tools), ...questionFunctions(tools), ...heldFunctions(tools), ...ownerFunctions(tools)];

/** `scope_of(record of a clump)`, and the list of a scope's parked clumps. */
function listFunctions({ fn, call }: ScopeTools): RuntimeFunction[] {
  const [CLUMP_ID, KIND, RECORD, SCOPE_AT, NEXT] = [0, 1, 2, 3, 4];
  const scopeOf = [ins("i32.load", CLUMP.group), call("group_record"), ins("i32.load", GROUP.scope)];
  const recordOf = (clump: Instruction[]) => [...clump, call("clump_record")];
  return [
    fn("scope_of", ["i32"], ["i32"], [], [get(0), ...scopeOf]),
    // list_in_scope(clump, kind): the calling clump, which is about to be parked for `kind`, goes to the head of its scope's list; nothing outside of any.
    fn("list_in_scope", ["i32", "i32"], [], ["i32", "i32", "i32"], [
      ...recordOf([get(CLUMP_ID)]), tee(RECORD), call("scope_of"), tee(SCOPE_AT), ins("i32.eqz"), ins("if"), ins("return"), ins("end"),
      get(SCOPE_AT), call("lock"),
      get(RECORD), get(SCOPE_AT), ins("i32.store", CLUMP.listedIn), get(RECORD), get(KIND), ins("i32.store", CLUMP.listedFor),
      get(RECORD), get(SCOPE_AT), ins("i32.load", SCOPE.head), tee(NEXT), ins("i32.store", CLUMP.listedNext),
      get(RECORD), k(NONE), ins("i32.store", CLUMP.listedBefore),
      ...ifThen([get(NEXT), k(NONE), ins("i32.ne")], [...recordOf([get(NEXT)]), get(CLUMP_ID), ins("i32.store", CLUMP.listedBefore)]),
      get(SCOPE_AT), get(CLUMP_ID), ins("i32.store", SCOPE.head),
      get(SCOPE_AT), call("unlock"),
    ]),
    // leave_scope_list(record): the clump runs again. Nobody else changes where it is listed, so it is read without the lock.
    fn("leave_scope_list", ["i32"], [], ["i32", "i32", "i32"], [
      get(0), ins("i32.load", CLUMP.listedIn), tee(1), ins("i32.eqz"), ins("if"), ins("return"), ins("end"),
      get(1), call("lock"),
      get(0), ins("i32.load", CLUMP.listedNext), set(2), get(0), ins("i32.load", CLUMP.listedBefore), set(3),
      ...ifThen([get(2), k(NONE), ins("i32.ne")], [...recordOf([get(2)]), get(3), ins("i32.store", CLUMP.listedBefore)]),
      ...ifThen([get(3), k(NONE), ins("i32.ne")], [...recordOf([get(3)]), get(2), ins("i32.store", CLUMP.listedNext)], [get(1), get(2), ins("i32.store", SCOPE.head)]),
      get(0), k(NO_SCOPE), ins("i32.store", CLUMP.listedIn),
      get(1), call("unlock"),
    ]),
  ];
}

/** `leave_line(clump, its record)` → whether it was in the line of the subOVI it waits for, which it leaves. */
const leaveLine = ({ fn, call }: ScopeTools): RuntimeFunction =>
  fn("leave_line", ["i32", "i32"], ["i32"], ["i32", "i32", "i32"], [
    k(header("subOVILockLock")), call("lock"),
    get(1), ins("i32.load", CLUMP.lock), call("lock_record"), set(2),
    k(NONE), set(4), get(2), ins("i32.load", LOCK.head), set(3),
    ins("block"), ins("loop"),
    ...ifThen([get(3), k(NONE), ins("i32.eq")], [k(header("subOVILockLock")), call("unlock"), k(0), ins("return")]),
    get(3), get(0), ins("i32.eq"), ins("br_if", 1),
    get(3), set(4), get(3), call("clump_record"), ins("i32.load", CLUMP.nextWaiter), set(3), ins("br", 0),
    ins("end"), ins("end"),
    ...ifThen([get(4), k(NONE), ins("i32.eq")], [get(2), get(1), ins("i32.load", CLUMP.nextWaiter), ins("i32.store", LOCK.head)], [get(4), call("clump_record"), get(1), ins("i32.load", CLUMP.nextWaiter), ins("i32.store", CLUMP.nextWaiter)]),
    ...ifThen([get(2), ins("i32.load", LOCK.tail), get(0), ins("i32.eq")], [get(2), get(4), ins("i32.store", LOCK.tail)]),
    k(header("subOVILockLock")), call("unlock"), k(1),
  ]);

/** `claim_listed(clump, its record)`, under its scope's lock: wakes it to be ended, if nobody else is waking it. */
function claimListed({ fn, call, currentThread }: ScopeTools): RuntimeFunction {
  const wake = (clump: Instruction[]) => [...currentThread, ...clump, k(WOKEN_TO_END), call("make_ready")];
  const isListedFor = (kind: number) => [get(1), ins("i32.load", CLUMP.listedFor), k(kind), ins("i32.eq")];
  return fn("claim_listed", ["i32", "i32"], [], ["i32"], [
    ...ifThen(isListedFor(PARK_KIND.timer), [
      k(header("timerLock")), call("lock"), get(0), call("timer_remove"), set(2), k(header("timerLock")), call("unlock"),
      ...ifThen([get(2)], wake([get(0)])), ins("return"),
    ]),
    ...ifThen(isListedFor(PARK_KIND.queue), [
      get(1), ins("i32.atomic.load", CLUMP.ticket), tee(2), ins("if"), ...ifThen([get(0), get(2), call("claim_wait")], wake([get(0)])), ins("end"), ins("return"),
    ]),
    ...ifThen(isListedFor(PARK_KIND.lock), [...ifThen([get(0), get(1), call("leave_line")], wake([get(0)])), ins("return")]),
    // A question to the user is taken back, and its answer wakes the clump as any other would. What else comes from outside, a file's or an instrument's, is let come.
    ...ifThen(isListedFor(PARK_KIND.external), [...ifThen([get(1), ins("i32.load", CLUMP.asking), tee(2)], [get(2), call("dialog_cancel")]), ins("return")]),
    // It waits for its subplan, which ends by itself when it is of this scope, and by being aborted when it is a scope of its own.
    ...ifThen([get(1), ins("i32.load", CLUMP.scopeBegun), tee(2)], [get(2), call("abort_scope")]),
  ]);
}

/**
 * `look_at_scope(clump, scope)`: who parked the clump looks again whether its scope is aborted. The clump may be running again by now, so it is
 * looked for in the list of `scope`, where it is only while it is parked.
 */
const lookAtScope = ({ fn, call }: ScopeTools): RuntimeFunction =>
  fn("look_at_scope", ["i32", "i32"], [], ["i32"], [
    ...ifThen([get(1), ins("i32.eqz")], [ins("return")]),
    ...ifThen([get(1), ins("i32.atomic.load", SCOPE.aborted), ins("i32.eqz")], [ins("return")]),
    get(1), call("lock"),
    ...ifThen([get(0), call("clump_record"), tee(2), ins("i32.load", CLUMP.listedIn), get(1), ins("i32.eq")], [get(0), get(2), call("claim_listed")]),
    get(1), call("unlock"),
  ]);

/**
 * `abort_scope(scope)`: every clump of it ends at its next step, and those that are parked are woken to end. Whoever stops it counts meanwhile as one that
 * can go on: a clump that it has won, and not counted again yet, would leave the count at nothing (found by the search of scheduler-model).
 */
function abortScope({ fn, call }: ScopeTools): RuntimeFunction {
  return fn("abort_scope", ["i32"], [], ["i32", "i32"], [
    ...addHeader("ableToGoOn", 1), ins("drop"),
    get(0), call("lock"), get(0), k(1), ins("i32.atomic.store", SCOPE.aborted),
    get(0), ins("i32.load", SCOPE.head), set(1),
    ins("block"), ins("loop"),
    get(1), k(NONE), ins("i32.eq"), ins("br_if", 1),
    get(1), get(1), call("clump_record"), tee(2), call("claim_listed"),
    get(2), ins("i32.load", CLUMP.listedNext), set(1), ins("br", 0),
    ins("end"), ins("end"),
    get(0), call("unlock"), call("cannot_go_on"),
  ]);
}

/** The questions to the user that the clumps of a run wait for. */
const questionFunctions = ({ fn, call, currentClump }: ScopeTools): RuntimeFunction[] => [
  // is_stopped(clump): whether its run is being stopped, for a host that hears of a question and of its taking back by two ways, in any order.
  fn("is_stopped", ["i32"], ["i32"], ["i32"], [get(0), call("clump_record"), call("scope_of"), set(1), ...ifThen([get(1), ins("i32.eqz")], [k(0), ins("return")]), get(1), ins("i32.atomic.load", SCOPE.aborted)]),
  // ask_user(record): the calling clump is about to ask the question of `record`, or 0 once it is answered.
  fn("ask_user", ["i32"], [], [], [...currentClump, call("clump_record"), get(0), ins("i32.store", CLUMP.asking)]),
];

/** What the calling clump takes and gives back, and all that a clump that is ended had. */
function heldFunctions({ fn, call, currentClump }: ScopeTools): RuntimeFunction[] {
  const isKind = (kind: number) => [get(3), k(kind), ins("i32.eq")];
  return [
    // begin_scope(scope): a run is about to begin, and can be stopped from now on. Nobody knows of the record before.
    fn("begin_scope", ["i32"], [], [], [get(0), k(0), ins("i32.store", SCOPE.lock), get(0), k(0), ins("i32.atomic.store", SCOPE.aborted), get(0), k(NONE), ins("i32.store", SCOPE.head)]),
    // hold(record), let_go(record): the calling clump has something to give back, and has given it back.
    fn("hold", ["i32"], [], ["i32"], [...currentClump, call("clump_record"), set(1), get(0), get(1), ins("i32.load", CLUMP.held), ins("i32.store", HELD.next), get(1), get(0), ins("i32.store", CLUMP.held)]),
    fn("let_go", ["i32"], [], [], [...currentClump, call("clump_record"), get(0), ins("i32.load", HELD.next), ins("i32.store", CLUMP.held)]),
    // give_back_held(kind, its three words): of what is not the scheduler's; each module has a body of its own for it (compiler.ts).
    fn("give_back_held", ["i32", "i32", "i32", "i32"], [], [], []),
    // end_aborted(record of the calling clump, why it parked): it gives back what it had, the last taken first. Parked for a subOVI, it may have been given its turn.
    fn("end_aborted", ["i32", "i32"], [], ["i32", "i32", "i32", "i32", "i32"], [
      ...ifThen([get(1), k(PARK_KIND.lock), ins("i32.eq"), get(0), ins("i32.load", CLUMP.wakeValue), k(WOKEN_TO_END), ins("i32.ne"), ins("i32.and")], [get(0), ins("i32.load", CLUMP.lock), call("leave_subvi")]),
      get(0), ins("i32.load", CLUMP.held), set(2),
      get(0), k(0), ins("i32.store", CLUMP.held),
      ins("block"), ins("loop"),
      get(2), ins("i32.eqz"), ins("br_if", 1),
      // What is given back may be taken again at once, with its record: all of it is read before.
      ...[HELD.kind, HELD.first, HELD.second, HELD.third].flatMap((field, index) => [get(2), ins("i32.load", field), set(3 + index)]),
      get(2), ins("i32.load", HELD.next), set(2),
      ...ifThen(isKind(HELD_KIND.lock), [get(4), call("leave_subvi")]),
      ...ifThen(isKind(HELD_KIND.clone), [get(4), get(5), call("release_clone")]),
      ...ifThen([get(3), k(HELD_KIND.clone), ins("i32.gt_s")], [get(3), get(4), get(5), get(6), call("give_back_held")]),
      ins("br", 0),
      ins("end"), ins("end"),
    ]),
  ];
}
