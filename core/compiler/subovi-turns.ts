// The turns at a subOVI that serves one call at a time (DT-061 §2, DT-063 §2), part of the scheduler (pool-scheduler.ts): a lock with the line of the
// clumps that wait for it, the oldest first. The lock of every line is one, `subOVILockLock`.

import { ins } from "./instructions.ts";
import { CLUMP, LOCK, PARK_KIND, PARK_KIND_SHIFT, STATE } from "./scheduler-layout.ts";
import { NONE, get, header, ifThen, k, set, tee } from "./scheduler-code.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { SchedulerTools } from "./scheduler-code.ts";
import type { Instruction } from "./wasm-encoder.ts";

interface TurnTools extends SchedulerTools {
  currentClump: Instruction[];
  currentThread: Instruction[];
  /** Parks the calling clump until it has its turn. */
  park(): Instruction[];
}

export const subOVITurnFunctions = (tools: TurnTools): RuntimeFunction[] => [enterSubOVI(tools), leaveSubOVI(tools), waitForSubOVI(tools)];

/** enter_subvi(lock) → 0 once the calling clump holds the subOVI instance of that lock. */
const enterSubOVI = ({ fn, call, currentClump, park }: TurnTools): RuntimeFunction =>
  fn("enter_subvi", ["i32"], ["i32"], ["i32"], [
    k(header("subOVILockLock")), call("lock"),
    get(0), call("lock_record"), set(1),
    ...ifThen([get(1), ins("i32.load", LOCK.held), ins("i32.eqz")], [get(1), k(1), ins("i32.store", LOCK.held), k(header("subOVILockLock")), call("unlock"), k(0), ins("return")]),
    k(header("subOVILockLock")), call("unlock"),
    ...currentClump, call("clump_record"), get(0), ins("i32.store", CLUMP.lock),
    ...park(),
  ]);

/** leave_subvi(lock): the subOVI goes to the oldest call waiting for it, or is free. */
const leaveSubOVI = ({ fn, call, currentThread }: TurnTools): RuntimeFunction =>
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
  ]);

/** wait_for_subvi(thread, clump, its record) → 1 when the parked clump is behind the others that wait for the subOVI; 0 when it need not wait. */
const waitForSubOVI = ({ fn, call }: TurnTools): RuntimeFunction =>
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
  ]);
