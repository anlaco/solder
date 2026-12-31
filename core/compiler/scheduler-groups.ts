// The clumps and the groups of a Run's scheduler (pool-scheduler.ts): the static ones, in the tables the compiler writes, and
// a clone's (DT-180), which are made while the Run goes on.

import { ins } from "./instructions.ts";
import { CLUMP, CLUMP_BYTES, DYNAMIC_ID_BYTES, GROUP, GROUP_BYTES, LOCK_BYTES, RUN_STATUS } from "./scheduler-layout.ts";
import { forEach, get, header, ifThen, k, loadHeader, readHeader, set, storeHeader, tee } from "./scheduler-code.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { SchedulerTools } from "./scheduler-code.ts";
import type { HeaderField } from "./scheduler-layout.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** From the id of a clump of a clone's group to the next one's. */
const MEMBER_STRIDE = CLUMP_BYTES / DYNAMIC_ID_BYTES;
const idOf = (address: Instruction[]): Instruction[] => [...address, k(DYNAMIC_ID_BYTES), ins("i32.div_u")];

/** The record of an id, and the ids of a group's clumps. */
function recordFunctions({ fn, call }: SchedulerTools): RuntimeFunction[] {
  const isStatic = (id: number, count: HeaderField): Instruction[] => [get(id), ...readHeader(count), ins("i32.lt_u")];
  const recordIn = (table: HeaderField, count: HeaderField, bytes: number): Instruction[] => [
    ...readHeader(table), get(0), k(bytes), ins("i32.mul"), ins("i32.add"), get(0), k(DYNAMIC_ID_BYTES), ins("i32.mul"), ...isStatic(0, count), ins("select"),
  ];
  return [
    fn("clump_record", ["i32"], ["i32"], [], recordIn("clumps", "clumpCount", CLUMP_BYTES)),
    fn("group_record", ["i32"], ["i32"], [], recordIn("groups", "groupCount", GROUP_BYTES)),
    // A subOVI's lock, or the one of a reference (DT-181), which is made while the Run goes on.
    fn("lock_record", ["i32"], ["i32"], [], recordIn("subOVILocks", "lockCount", LOCK_BYTES)),
    // group_member(group record, index) → the id of its clump `index`.
    fn("group_member", ["i32", "i32"], ["i32"], ["i32"], [
      get(0), ins("i32.load", GROUP.first), tee(2), get(1), k(1), k(MEMBER_STRIDE), ...isStatic(2, "clumpCount"), ins("select"), ins("i32.mul"), ins("i32.add"),
    ]),
    // dependent_id(id in the plan, record of the clump that ended) → the id of that dependent in its own group.
    fn("dependent_id", ["i32", "i32"], ["i32"], ["i32"], [
      ...ifThen([get(1), ins("i32.load", CLUMP.group), tee(2), ...readHeader("groupCount"), ins("i32.lt_u")], [get(0), ins("return")]),
      get(2), call("group_record"), tee(2), get(0), get(2), ins("i32.load", GROUP.templateFirst), ins("i32.sub"), call("group_member"),
    ]),
    // aligned_block(bytes) → a block of the heap on 8 bytes, never freed.
    fn("aligned_block", ["i32"], ["i32"], [], [get(0), k(8), ins("i32.add"), call("asignar"), k(7), ins("i32.add"), k(-8), ins("i32.and")]),
  ];
}

/** `create_group(plan, data base)` → the id of a new group with the clumps of the plan, whose data begin at that base. */
function createGroup({ fn, call }: SchedulerTools): RuntimeFunction {
  const [PLAN, BASE, TEMPLATE, GROUP_AT, MEMBER, RECORD, COUNT] = [0, 1, 2, 3, 4, 5, 6];
  return fn("create_group", ["i32", "i32"], ["i32"], ["i32", "i32", "i32", "i32", "i32"], [
    get(PLAN), k(1), ins("i32.add"), call("group_record"), tee(TEMPLATE), ins("i32.load", GROUP.count), set(COUNT),
    get(COUNT), k(CLUMP_BYTES), ins("i32.mul"), k(GROUP_BYTES), ins("i32.add"), call("aligned_block"), set(GROUP_AT),
    get(GROUP_AT), k(0), k(GROUP_BYTES), ins("memory.fill"), // the block may have been another's before
    get(GROUP_AT), get(COUNT), ins("i32.store", GROUP.count),
    get(GROUP_AT), get(TEMPLATE), ins("i32.load", GROUP.first), ins("i32.store", GROUP.templateFirst),
    get(GROUP_AT), ...idOf([get(GROUP_AT), k(GROUP_BYTES), ins("i32.add")]), ins("i32.store", GROUP.first),
    ...forEach(MEMBER, [k(0)], [get(COUNT)], [
      get(GROUP_AT), get(MEMBER), call("group_member"), call("clump_record"), tee(RECORD), get(TEMPLATE), get(MEMBER), call("group_member"), call("clump_record"), k(CLUMP_BYTES), ins("memory.copy"),
      get(RECORD), ...idOf([get(GROUP_AT)]), ins("i32.store", CLUMP.group), get(RECORD), get(BASE), ins("i32.store", CLUMP.dataBase),
    ]),
    // Onto the list of all of them, with an exchange that another thread may win.
    ins("block"), ins("loop"),
    get(GROUP_AT), ...loadHeader("dynamicGroups"), tee(MEMBER), ins("i32.store", GROUP.previous),
    k(0), get(MEMBER), ...idOf([get(GROUP_AT)]), ins("i32.atomic.rmw.cmpxchg", header("dynamicGroups")), get(MEMBER), ins("i32.eq"), ins("br_if", 1), ins("br", 0),
    ins("end"), ins("end"),
    ...idOf([get(GROUP_AT)]),
  ]);
}

/**
 * The records of the clumps and the groups, the static ones in their tables and a clone's (DT-180) anywhere in the heap,
 * and `create_group`, which makes a clone's.
 */
export const groupFunctions = (tools: SchedulerTools): RuntimeFunction[] => [...recordFunctions(tools), createGroup(tools)];

/** How a group ends, and a group that nobody waits for (DT-182); `currentThread` leaves the thread that runs. */
export function groupEndFunctions({ fn, call }: SchedulerTools, currentThread: Instruction[]): RuntimeFunction[] {
  return [
    // let_run_end(): one of what the Run waits for has ended; with the last one, the Run has.
    fn("let_run_end", [], [], [], ifThen([k(0), call("group_record"), k(1), ins("i32.atomic.rmw.sub", GROUP.runHolds), k(1), ins("i32.eq")], [...storeHeader("runState", [k(RUN_STATUS.done)]), k(1), call("notify_work")])),
    // group_ended(thread, group): the top-level OVI lets the Run end; a subplan wakes the clump that started it; one that runs on its own gives its clone back.
    fn("group_ended", ["i32", "i32"], [], ["i32", "i32"], [
      ...ifThen([get(1), ins("i32.eqz")], [call("let_run_end"), ins("return")]),
      get(1), call("group_record"), tee(2), ins("i32.load", GROUP.detachedClass), set(3),
      ...ifThen([get(3), ins("i32.eqz")], [get(0), get(2), ins("i32.load", GROUP.parent), k(0), call("make_ready"), ins("return")]),
      // Read before the clone is free, since the next call takes its group with it.
      get(2), ins("i32.load", GROUP.runHolds), set(1),
      get(3), get(2), ins("i32.load", GROUP.first), call("clump_record"), ins("i32.load", CLUMP.dataBase), call("release_clone"),
      ...ifThen([get(1)], [call("let_run_end")]),
    ]),
    // start_detached(group, class, holds the Run): the group of a clone of that class goes on by itself (DT-182), and nobody waits for it.
    fn("start_detached", ["i32", "i32", "i32"], [], ["i32"], [
      get(0), call("group_record"), tee(3), get(1), ins("i32.store", GROUP.detachedClass),
      get(3), get(2), ins("i32.store", GROUP.runHolds),
      ...ifThen([get(2)], [k(0), call("group_record"), k(1), ins("i32.atomic.rmw.add", GROUP.runHolds), ins("drop")]),
      ...currentThread, get(0), call("group_start"),
    ]),
  ];
}
