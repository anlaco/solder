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
  dequeMask: 28, // a deque holds a power of two of clump ids, at least the number of clumps
  dequeStride: 32, // bytes from one deque to the next
  dequesAllocated: 36,
  abort: 40,
  runState: 44,
  liveClumps: 48,
  externalWaits: 52, // clumps waiting for an answer from outside the Run
  workEpoch: 56, // raised whenever there is new work or a new earliest deadline; threads sleep on it
  idleThreads: 60,
  timerLock: 64, timerCount: 68,
  timerHeap: 72,
  timerSequence: 76,
  subOVILockLock: 80, // guards every subOVI lock's waiters
  subOVILocks: 84, // address of the lock records, one for each subOVI instance that serves one call at a time
  oneClumpAtATime: 88,
  runningClumps: 92,
  lockCount: 96, pathRules: 100, decimalSeparator: 120, // for the runtime library (DT-120 §3): Windows' path rules 1, POSIX's 0; a code point
  clockOrigin: 104, virtualNow: 112, // F64s: the clock of Rust's `tiempo` (DT-116 §10, run-clock.mjs, clocks.rs)
  callChain: 124, // the call chain's table, for the sources of errors raised inside the module (call-chain.ts)
  randomState: 128, // I64: Random Number's state, seeded by the host (DT-120 §3, numeric-functions.ts)
  // The Run's queues, notifiers and occurrences (DT-130, DT-170, synchronization_run.rs, queue-waits.ts): their lock and tables, the Run's number, tickets, waits.
  synchronizationLock: 136, synchronizationTables: 140, runGeneration: 144, waitTicket: 148, queueWaits: 152,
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
export const CLUMP_BYTES = 72;
export const CLUMP = {
  waitingFor: 0, // the wires it still waits for
  state: 4,
  parkKind: 8,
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
};

export const GROUP_BYTES = 16;
export const GROUP = { remaining: 0, parent: 4, first: 8, count: 12 };

// A non-reentrant subOVI's lock: held, and a FIFO of the clumps waiting for it (DT-061 §2).
export const LOCK_BYTES = 16;
export const LOCK = { held: 0, head: 4, tail: 8, waiters: 12 };

export const TIMER_BYTES = 16;
export const TIMER = { deadline: 0, sequence: 8, clump: 12 };
export const DEQUE_HEADER_BYTES = 16;
export const DEQUE = { top: 0, bottom: 8 };

export const STATE = { idle: 0, ready: 1, running: 2, parked: 3, wakePending: 4, ended: 5 };
export const PARK_KIND = { none: 0, yield: 1, timer: 2, lock: 3, join: 4, external: 5, queue: 6 };
/** What `run_thread` returns: the state of the Run when it is over, or how the call ended. */
export const RUN_STATUS = { running: 0, done: 1, aborted: 2, deadlock: 3, stepped: 4, idle: 5 };

/** The number of clump ids a deque holds for `clumpCount` clumps: a power of two, never less. */
export const dequeCapacity = (clumpCount: number): number => 2 ** Math.max(1, Math.ceil(Math.log2(Math.max(clumpCount, 2))));
export const dequeStride = (clumpCount: number): number => DEQUE_HEADER_BYTES + dequeCapacity(clumpCount) * 4;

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
    timerHeap: reserve(Math.max(clumpCount, 1) * TIMER_BYTES),
    subOVILocks: reserve(Math.max(lockCount, 1) * LOCK_BYTES),
  };
  // Each lock's waiters: at most every clump once.
  const locks = new DataView(new ArrayBuffer(Math.max(lockCount, 1) * LOCK_BYTES));
  for (let lock = 0; lock < lockCount; lock++) locks.setInt32(lock * LOCK_BYTES + LOCK.waiters, reserve(Math.max(clumpCount, 1) * 4), true);
  const head = new DataView(new ArrayBuffer(HEADER_BYTES));
  const fixedFields: Partial<Record<HeaderField, number>> = {
    clumps: addresses.clumps, clumpCount, groups: addresses.groups, groupCount: groups.length, dependents: addresses.dependents,
    dequeMask: dequeCapacity(clumpCount) - 1, dequeStride: dequeStride(clumpCount), timerHeap: addresses.timerHeap,
    subOVILocks: addresses.subOVILocks, lockCount, callChain: callChainTable, panelState,
  };
  for (const [field, value] of Object.entries(fixedFields)) head.setInt32(HEADER[field as HeaderField], value, true);
  const bytes = (view: DataView) => new Uint8Array(view.buffer);
  return [
    { desde: SCHEDULER, bytes: bytes(head) },
    { desde: addresses.clumps, bytes: bytes(records) },
    { desde: addresses.dependents, bytes: bytes(dependentsTable) },
    { desde: addresses.groups, bytes: bytes(groupTable) },
    { desde: addresses.subOVILocks, bytes: bytes(locks) },
  ];
}
