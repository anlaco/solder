// The memory of a Run's scheduler (DT-063 §9, pool-scheduler.ts): the header at SCHEDULER, the records of the clumps,
// groups, subOVI locks, timers and deques, and the tables the compiler writes for each module. The runtime reads the
// same offsets (runtime.mjs, run-clock.mjs) and so does the runtime library (native/solder-library).

import { SCHEDULER } from "./memory-map.ts";
import type { DataSegment } from "./wasm-encoder.ts";

// ——— The header (offsets from SCHEDULER) ———
export const HEADER = {
  clumps: 0, // address of the clump records
  clumpCount: 4,
  groups: 8, // address of the group records: group 0 is the top-level OVI, group p + 1 is plan p
  groupCount: 12,
  dependents: 16, // address of the I32 ids of every clump's dependents, clump after clump
  threads: 20, // how many threads run clumps
  deques: 24, // address of the first deque, 8-aligned
  dequeMask: 28, // a deque's first slots hold a power of two of clump ids, at least the number of static clumps
  dynamicGroups: 32, // the last group a clone made (DT-180), 0 for none; each links the one before it
  dequesAllocated: 36,
  abort: 40,
  runState: 44,
  ableToGoOn: 48, // how many clumps can still go on without another clump's help; with none left the Run is stuck (DT-183)
  workEpoch: 56, // raised whenever there is new work or a new earliest deadline; threads sleep on it
  idleThreads: 60,
  timerLock: 64, timerCount: 68,
  timerHeap: 72,
  timerSequence: 76,
  subOVILockLock: 80, // guards every subOVI lock's waiters
  subOVILocks: 84, // address of the lock records, one for each subOVI instance that serves one call at a time
  oneClumpAtATime: 88,
  lockCount: 96, pathRules: 100, decimalSeparator: 120, // for the runtime library (DT-120 §3): Windows' path rules 1, POSIX's 0; a code point
  clockOrigin: 104, virtualNow: 112, // F64s: the clock of Rust's `tiempo` (DT-116 §10, run-clock.mjs, clocks.rs)
  callChain: 124, // the call chain's table, for the sources of errors raised inside the module (call-chain.ts)
  randomState: 128, // I64: Random Number's state, seeded by the host (DT-120 §3, numeric-functions.ts)
  // The Run's queues, notifiers and occurrences (DT-130, DT-170, synchronization_run.rs, queue-waits.ts): their lock and tables, the Run's number, tickets.
  synchronizationLock: 136, synchronizationTables: 140, runGeneration: 144, waitTicket: 148,
  // The Run's events (DT-146, event_run.rs): their lock and table, whether a change of a control raises them yet (not while
  // the Run is being prepared), and the word of the panel's lock:
  // how many events hold it in its low bits (PANEL_LOCKS_HELD), whether the window may close (PANEL_MAY_CLOSE), and how
  // many ever took it in its high half.
  eventLock: 160, eventTable: 164, eventsOpen: 168, panelLocks: 172,
  panelState: 156, // the panel's state block, 0 when the module links no panel object (panel-state.ts, panel_state.rs)
};
/** A field of the scheduler's header. */
export type HeaderField = keyof typeof HEADER;

/** The header's bytes: from SCHEDULER up to the runtime library's static data (library-join.ts, LIBRARY_BASE). */
export const HEADER_BYTES = 176;


// ——— A clump's record ———
export const CLUMP_BYTES = 112;
export const CLUMP = {
  waitingFor: 0, // the wires it still waits for
  state: 4, // its phase (STATE) and, over it, why it parked (PARK_KIND): one word, so that nobody sees one without the other (DT-183)
  nextWaiter: 8, // the clump behind it in a subOVI lock's queue, or -1
  wakeValue: 12, // what it resumes with
  deadline: 16, // F64, while it waits for a timer
  group: 24,
  initialDependencies: 28,
  dependentsStart: 32,
  dependentsCount: 36,
  lastBudgetCall: 40, // F64: the budget of iterations of a loop (DT-041)
  lastYield: 48, // F64
  iterations: 56,
  lock: 60, // the index of the subOVI lock it waits for
  started: 64,
  ticket: 68, // the ticket of the wait on a queue, a notifier, an occurrence or an event it is parked in, 0 when none (queue-waits.ts)
  code: 72, // its function's place in the module's table
  dataBase: 76, // where its clone's data begins (DT-180), 0 for a clump of the module's own data space
  // While it is parked in a run that Abort OVI can stop (DT-189, scheduler-scopes.ts): the scope whose list it is in, 0 for none, why it is parked and who is beside it there.
  listedIn: 80, listedFor: 84, listedNext: 88, listedBefore: 92,
  scopeBegun: 96, // the scope whose group it waits for, 0 when that is a subplan of its own scope
  held: 100, // what it would have to give back if it were stopped now, 0 for nothing
  asking: 104, // the record of the question to the user it waits an answer to, 0 when it waits for anything else from outside
  ownerBegun: 108, // the run it makes now, which owns what is obtained in it (DT-190); 0 for none of its own
};

export const GROUP_BYTES = 40;
export const GROUP = {
  remaining: 0, parent: 4, first: 8, count: 12,
  templateFirst: 16, // the first clump of the plan a clone's group was made from: its dependents are told as that plan's
  previous: 20, // the dynamic group made before it, 0 for none
  // Of one that runs on its own (DT-182): the class of the clone it runs on, which it gives back when it ends (0 for a group that a clump waits for),
  // and whether the Run waits for it. In group 0, which is the Run's, how many groups the Run waits for, itself included.
  detachedClass: 24, runHolds: 28,
  scope: 32, // the run it is part of, which Abort OVI can stop (DT-189); 0 for the program's own
  owner: 36, // the run whose end releases what its clumps obtain (DT-190), 0 for the program's own
};

/**
 * The clumps and groups of a clone are made while the Run goes on (DT-180), so they have no place in the tables: the id of one is its
 * record's address over DYNAMIC_ID_BYTES. It is never a static one's, since the static records are below it and wider than that.
 */
export const DYNAMIC_ID_BYTES = 8;

// A non-reentrant subOVI's lock: held, and a FIFO of the clumps waiting for it (DT-061 §2).
export const LOCK_BYTES = 12;
export const LOCK = { held: 0, head: 4, tail: 8 };

export const TIMER_BYTES = 16;
export const TIMER = { deadline: 0, sequence: 8, clump: 12 };
/** A deque's record, a cache line of its own; its clump ids are in a block apart, [mask][ids], which its owner changes for a bigger one when it is full. */
export const DEQUE_BYTES = 64;
export const DEQUE = {
  top: 0, bottom: 8, slots: 16,
  // Its owner's alone: how many clumps it still takes before it looks at who has waited longest, and at which thread it looks first (DT-183).
  takesLeft: 20, nextLook: 24,
};
/** A thread takes this many clumps between two looks at who has waited longest: Go's 61, a prime (runtime/proc.go, `schedtick%61`). */
export const TAKES_BETWEEN_LOOKS = 61;
export const DEQUE_SLOTS_HEADER_BYTES = 8;
/** The word before the timers' heap: how many entries it has room for. */
export const TIMER_HEAP_HEADER_BYTES = 8;

export const STATE = { idle: 0, ready: 1, running: 2, parked: 3, wakePending: 4, ended: 5 };
export const PARK_KIND = { none: 0, yield: 1, timer: 2, lock: 3, join: 4, external: 5, queue: 6 };
/** A clump's state word: its phase in the low byte, why it parked over it. */
export const PARK_KIND_SHIFT = 8;
export const PHASE_MASK = (1 << PARK_KIND_SHIFT) - 1;
export const parkedFor = (kind: number): number => STATE.parked | (kind << PARK_KIND_SHIFT);
/** What `run_thread` returns: the state of the Run when it is over, or how the call ended. */
export const RUN_STATUS = { running: 0, done: 1, aborted: 2, deadlock: 3, stepped: 4, idle: 5 };

/** The number of clump ids a deque holds at first for `clumpCount` clumps: a power of two, never less. */
export const dequeCapacity = (clumpCount: number): number => 2 ** Math.max(1, Math.ceil(Math.log2(Math.max(clumpCount, 2))));

/** One clump as the scheduler's tables hold it: its group and the ids of the clumps it waits for. */
export interface SchedulerClump {
  group: number;
  deps: number[];
}

/** One group of clumps (the top-level OVI, or a plan): its first clump and how many it has. */
export interface SchedulerGroup {
  first: number;
  count: number;
}

/** What schedulerData lays out. */
export interface SchedulerTables {
  clumps: SchedulerClump[];
  groups: SchedulerGroup[];
  lockCount: number;
  callChainTable: number;
  /** The panel's state block (panel-state.ts), 0 for none. */
  panelState: number;
  reserve(bytes: number): number;
}

/**
 * The scheduler's tables for one module: `clumps` in id order, each `{ group, deps: [ids] }` with
 * the ids of the clumps it waits for; `groups`, each `{ first, count }`; `lockCount`, how many subOVI instances
 * serve one call at a time. `reserve(bytes)` gives an 8-aligned address in the data space. Returns the header and the tables as data: `[{ desde, bytes }]`.
 */
export function schedulerData({ clumps, groups, lockCount, callChainTable, panelState, reserve }: SchedulerTables): DataSegment[] {
  const clumpCount = clumps.length;
  const dependents: number[][] = clumps.map(() => []);
  clumps.forEach((clump, id) => clump.deps.forEach((dependency) => dependents[dependency].push(id)));
  const records = new DataView(new ArrayBuffer(clumpCount * CLUMP_BYTES));
  const dependentIds = dependents.flat();
  const dependentsTable = new DataView(new ArrayBuffer(Math.max(dependentIds.length, 1) * 4));
  dependentIds.forEach((id, index) => dependentsTable.setInt32(index * 4, id, true));
  let start = 0;
  clumps.forEach((clump, id) => {
    const at = id * CLUMP_BYTES;
    records.setInt32(at + CLUMP.group, clump.group, true);
    records.setInt32(at + CLUMP.code, id, true);
    records.setInt32(at + CLUMP.initialDependencies, clump.deps.length, true);
    records.setInt32(at + CLUMP.dependentsStart, start, true);
    records.setInt32(at + CLUMP.dependentsCount, dependents[id].length, true);
    start += dependents[id].length;
  });
  const groupTable = new DataView(new ArrayBuffer(groups.length * GROUP_BYTES));
  groups.forEach(({ first, count }, index) => {
    groupTable.setInt32(index * GROUP_BYTES + GROUP.first, first, true);
    groupTable.setInt32(index * GROUP_BYTES + GROUP.count, count, true);
  });
  const addresses = {
    clumps: reserve(Math.max(records.byteLength, 8)),
    dependents: reserve(dependentsTable.byteLength),
    groups: reserve(groupTable.byteLength),
    timerHeap: reserve(TIMER_HEAP_HEADER_BYTES + Math.max(clumpCount, 1) * TIMER_BYTES) + TIMER_HEAP_HEADER_BYTES,
    subOVILocks: reserve(Math.max(lockCount, 1) * LOCK_BYTES),
  };
  const timerCapacity = new DataView(new ArrayBuffer(4));
  timerCapacity.setInt32(0, Math.max(clumpCount, 1), true);
  const head = new DataView(new ArrayBuffer(HEADER_BYTES));
  const fixedFields: Partial<Record<HeaderField, number>> = {
    clumps: addresses.clumps, clumpCount, groups: addresses.groups, groupCount: groups.length, dependents: addresses.dependents,
    dequeMask: dequeCapacity(clumpCount) - 1, timerHeap: addresses.timerHeap,
    subOVILocks: addresses.subOVILocks, lockCount, callChain: callChainTable, panelState,
  };
  for (const [field, value] of Object.entries(fixedFields)) head.setInt32(HEADER[field as HeaderField], value, true);
  const bytes = (view: DataView) => new Uint8Array(view.buffer);
  return [
    { desde: SCHEDULER, bytes: bytes(head) },
    { desde: addresses.clumps, bytes: bytes(records) },
    { desde: addresses.dependents, bytes: bytes(dependentsTable) },
    { desde: addresses.groups, bytes: bytes(groupTable) },
    { desde: addresses.timerHeap - TIMER_HEAP_HEADER_BYTES, bytes: bytes(timerCapacity) },
  ];
}

/** The group of plan `plan`: group 0 is the top-level OVI. */
export const groupOfPlan = (plan: number): number => plan + 1;
