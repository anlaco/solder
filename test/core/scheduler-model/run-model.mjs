// A Run as the search sees it: the tables the compiler writes (`schedulerData`), the scheduler's own functions, and clumps that do one
// thing after another (wait, yield, enter a subOVI, start a subplan, ask outside, take from a queue), each written with the calls the
// compiler emits for it. What only the host or the runtime library does is a few instructions of the model's own: the clock, the
// mutex, the heap's `asignar`, and the table of a queue, which calls the scheduler as native/solder-library/src/queue_table.rs does.

import { SCHEDULER as SCHEDULER_BASE, HEAP_END } from "../../../core/compiler/memory-map.ts";
import { ins } from "../../../core/compiler/instructions.ts";
import { CLUMP_TYPE, SCHEDULER, THREAD_GLOBALS, runtimeFunctionIndex } from "../../../core/compiler/runtime-functions.ts";
import { CLONE_CLASS } from "../../../core/compiler/clone-functions.ts";
import { CLUMP, CLUMP_BYTES, DEQUE, DEQUE_BYTES, GROUP, GROUP_BYTES, HEADER, HEADER_BYTES, LOCK, LOCK_BYTES, RUN_STATUS, STATE, TIMER, TIMER_BYTES, schedulerData } from "../../../core/compiler/scheduler-layout.ts";
import { HELD, HELD_BYTES, HELD_KIND, SCOPE, SCOPE_BYTES } from "../../../core/compiler/scheduler-scopes.ts";
import { QUEUE_WAKE } from "../../../core/compiler/queue-waits.ts";
import { ENDED, GUARDED, STEP_TAKEN, Violation, WORD, createMachine, flatten } from "./machine.mjs";

const MEMORY_BYTES = 3072;
const TABLES_START = SCHEDULER_BASE + HEADER_BYTES + 8;
const HEAP_BYTES = 640;
/** A code of the model's functions, apart from every index of the module's. */
const FIRST_MODEL_FUNCTION = 100000;
const REAL_CLOCK = 1000; // more than a loop's 8 ms after the last yield, which is put at 0 before each yield
const NO_TIMEOUT = -1;
const EXTERNAL_ANSWER = 40;
const k = (value) => ins("i32.const", value);
const model = (run) => ({ op: "model", arg: run });
const headerAt = (field) => SCHEDULER_BASE + HEADER[field];
/** The phase of a clump's state word, without why it is parked. */
const PHASE = 0xff;

/**
 * Makes the machine of `program`: `{ threads, groups: [[{ deps, does }]], locks, queues, coordinator }`. Group 0 is the top-level OVI; `does` is
 * what each clump does, `["yield"]`, `["wait", ms]`, `["enter", lock]`, `["leave", lock]`, `["join", group]`, `["ask"]`, `["get", queue, timeout]`,
 * `["put", queue]`, `["start", group, holdsTheRun]`, `["hold", lock]` and `["letGo", lock]` round what it does with a subOVI in a run that can be stopped,
 * `["run", group]` and then `["endRun", group]`, which make such a run (DT-189); `coordinator` the same for the thread outside the pool: `["answer", clump]`, `["put", queue]`, `["abort"]`, `["stop", group]`.
 * `mutate(name, body)` gives another body to a function of the scheduler, to see a fault found.
 */
export function modelOf(program, { mutate = (_name, body) => body, plainSteps = true } = {}) {
  const { threads, groups, locks = 0, queues = 0, coordinator = [] } = program;
  const clumps = groups.flatMap((members, group) => members.map((clump) => ({ deps: [], ...clump, group })));
  const firsts = groups.map((_members, group) => groups.slice(0, group).flat().length);
  let at = TABLES_START;
  const reserve = (bytes) => { const address = at; at = (at + bytes + 7) & -8; return address; };
  const data = schedulerData({
    clumps: clumps.map(({ group, deps }) => ({ group, deps: deps.map((dependency) => firsts[group] + dependency) })),
    groups: groups.map((members, group) => ({ first: firsts[group], count: members.length })),
    lockCount: locks, callChainTable: 0, panelState: 0, reserve,
  });
  const tables = Object.fromEntries(["clumps", "groups", "subOVILocks", "timerHeap", "dependents"].map((field) => [field, new DataView(data[0].bytes.buffer).getInt32(HEADER[field], true)]));
  const classRecord = reserve(48); // the class of the clones that groups on their own give back
  const cloneData = reserve(32) + 16;

  const scopes = groups.map(() => reserve(SCOPE_BYTES));
  const heldRecords = clumps.map(() => Array.from({ length: locks }, () => reserve(HELD_BYTES)));

  // The model's own words.
  const modelStart = at;
  const own = (count) => reserve(count * 4);
  const words = {
    now: reserve(8), position: own(clumps.length), running: own(clumps.length), queued: own(clumps.length), finished: own(clumps.length),
    asked: own(clumps.length), answered: own(clumps.length), waitsUntil: reserve(clumps.length * 8), given: own(clumps.length), owner: own(Math.max(locks, 1)),
    elements: own(Math.max(queues, 1)), waiters: own(Math.max(queues, 1) * (1 + 2 * clumps.length * 2)), heapAt: own(1), outside: own(1), runs: own(groups.length), runsNow: own(groups.length),
  };
  const queueLock = own(1);
  const heapStart = at;
  if (heapStart + HEAP_BYTES > MEMORY_BYTES) throw new Error("The model's memory is too small for this program.");
  const waiterPlaces = 2 * clumps.length;

  const kinds = new Uint8Array(MEMORY_BYTES / 4);
  const mark = (address, kind) => (kinds[address >> 2] = kind);
  for (let address = modelStart; address < heapStart; address += 4) mark(address, WORD.model);
  const mutexes = [headerAt("timerLock"), headerAt("subOVILockLock"), queueLock, classRecord + CLONE_CLASS.lock, ...scopes.map((scope) => scope + SCOPE.lock)];
  mark(HEAP_END, WORD.fixed);
  for (const field of ["clumps", "clumpCount", "groups", "groupCount", "dependents", "threads", "deques", "dequeMask", "dynamicGroups", "dequesAllocated", "subOVILocks", "lockCount", "virtualNow", "oneClumpAtATime", "runGeneration"]) mark(headerAt(field), WORD.fixed);
  mark(headerAt("virtualNow") + 4, WORD.fixed);
  for (const field of ["timerHeap", "timerCount", "timerSequence"]) mark(headerAt(field), GUARDED);
  for (let address = tables.timerHeap - 8; address < tables.timerHeap + clumps.length * TIMER_BYTES; address += 4) mark(address, GUARDED);
  for (let address = tables.subOVILocks; address < tables.subOVILocks + locks * LOCK_BYTES; address += 4) mark(address, GUARDED + 1);
  for (let address = tables.dependents; address < tables.dependents + clumps.flatMap(({ deps }) => deps).length * 4; address += 4) mark(address, WORD.fixed);
  clumps.forEach((_clump, clump) => {
    const record = tables.clumps + clump * CLUMP_BYTES;
    for (const field of ["group", "initialDependencies", "dependentsStart", "dependentsCount", "code", "dataBase"]) mark(record + CLUMP[field], WORD.fixed);
    mark(record + CLUMP.nextWaiter, GUARDED + 1);
  });
  groups.forEach((_members, group) => {
    for (const field of ["first", "count", "templateFirst", "previous"]) mark(tables.groups + group * GROUP_BYTES + GROUP[field], WORD.fixed);
  });
  for (let address = classRecord; address < classRecord + 40; address += 4) mark(address, GUARDED + 3);
  for (let address = cloneData - 16; address < cloneData; address += 4) mark(address, GUARDED + 3);

  // ——— What the model does itself ———
  const wordOf = (table, index) => words[table] + 4 * index;
  const read = (machine, table, index = 0) => machine.words[wordOf(table, index) >> 2];
  const put = (machine, table, index, value) => { machine.words[wordOf(table, index) >> 2] = value; };
  const now = (machine) => machine.load64(words.now);
  const demand = (truth, said) => { if (!truth) throw new Violation(said()); };
  /** A step of its own that reads the clock. */
  const readClock = (give) => model((machine, _thread, stack, mayStep) => {
    if (!mayStep) return { before: { clock: true } };
    stack.push(give(now(machine)));
    return STEP_TAKEN;
  });
  const lockCode = [ins("local.get", 0), model((machine, _thread, stack, mayStep) => {
    const address = stack.at(-1);
    if (!mayStep) return { before: { mutex: address } };
    demand(mutexes.includes(address), () => `the word at ${address} is no mutex of the model's`);
    stack.pop();
    machine.words[address >> 2] = machine.running + 1;
    return STEP_TAKEN;
  })];
  const unlockCode = [ins("local.get", 0), model((machine, _thread, stack) => {
    const address = stack.pop();
    demand(machine.words[address >> 2] === machine.running + 1, () => `thread ${machine.running} lets go of the mutex at ${address}, which it does not hold`);
    machine.words[address >> 2] = 0; // it can be moved back to the step before, so it is none of its own
  })];
  const allocateCode = [ins("local.get", 0), model((machine, _thread, stack) => {
    const bytes = (stack.pop() + 7) & -8;
    const address = heapStart + read(machine, "heapAt");
    demand(address + bytes <= heapStart + HEAP_BYTES, () => "the model's heap is full");
    put(machine, "heapAt", 0, read(machine, "heapAt") + bytes);
    stack.push(address);
  })];

  // ——— A clump: what it does, each with where it goes on ———
  const call = (name) => ins("call", runtimeFunctionIndex(name));
  const [FROM, VALUE] = [0, 1];
  const callQueue = (lockedBody) => [k(queueLock), call("lock"), ...lockedBody, k(queueLock), call("unlock")];
  const waiterWord = (queue, index) => words.waiters + 4 * (queue * (1 + 2 * waiterPlaces) + index);
  /** Puts an element in a queue as `queue_table.rs` does: to the first waiter it can claim, or in the queue. */
  const putInQueue = (queue) => {
    const TAKEN = 2; const TICKET = 3;
    const nextWaiter = model((machine, _thread, stack) => {
      const count = machine.words[waiterWord(queue, 0) >> 2];
      if (!count) return void stack.push(-1, 0);
      const first = waiterWord(queue, 1) >> 2;
      stack.push(machine.words[first], machine.words[first + 1]);
      machine.words.copyWithin(first, first + 2, first + 2 * count);
      machine.words[waiterWord(queue, 0) >> 2] = count - 1;
      machine.words[first + 2 * count - 2] = machine.words[first + 2 * count - 1] = 0;
    });
    const addElement = model((machine) => put(machine, "elements", queue, read(machine, "elements", queue) + 1));
    return callQueue([
      ins("block"), ins("loop"),
      nextWaiter, ins("local.set", TICKET), ins("local.tee", TAKEN), k(0), ins("i32.lt_s"), ins("if"), addElement, ins("br", 2), ins("end"),
      ins("local.get", TAKEN), ins("local.get", TICKET), call("claim_wait"), ins("i32.eqz"), ins("br_if", 0),
      ins("local.get", TAKEN), model((machine, _thread, stack) => put(machine, "given", stack.pop(), 1)),
      ins("local.get", TAKEN), k(QUEUE_WAKE.delivered), call("wake_wait"),
      ins("end"), ins("end"),
    ]);
  };
  const ACTIONS = {
    yield: (clump) => ({ begin: [k(tables.clumps + clump * CLUMP_BYTES), ins("f64.const", 0), ins("f64.store", CLUMP.lastYield), call("yield_point")] }),
    wait: (clump, milliseconds) => ({
      begin: [ins("f64.const", milliseconds), call("wait"), model((machine) => machine.store64(words.waitsUntil + 8 * clump, now(machine) + milliseconds))],
      // The wait began at the clock it read, no later than now: the model's bound is only that the clock moved on.
      after: (machine) => demand(milliseconds === 0 || now(machine) > 0, () => `clump ${clump} goes on before its time`),
    }),
    enter: (clump, lock) => ({
      begin: [k(lock), call("enter_subvi")],
      after: (machine) => {
        demand(read(machine, "owner", lock) === 0, () => `clumps ${read(machine, "owner", lock) - 1} and ${clump} are in the subOVI ${lock} at once`);
        put(machine, "owner", lock, clump + 1);
      },
    }),
    leave: (_clump, lock) => ({ begin: [model((machine) => put(machine, "owner", lock, 0)), k(lock), call("leave_subvi"), k(0)] }),
    join: (clump, group) => ({
      begin: [k(group), call("run_group")],
      after: (machine) => demand(membersOf(group).every((member) => read(machine, "finished", member)), () => `clump ${clump} goes on before its subplan has ended`),
    }),
    ask: (clump) => ({
      begin: [call("park_external"), ins("drop"), model((machine) => put(machine, "asked", clump, read(machine, "asked", clump) + 1)), k(0)],
      after: (machine, value) => demand(value === EXTERNAL_ANSWER && read(machine, "answered", clump) === read(machine, "asked", clump), () => `clump ${clump} goes on with ${value}, which is no answer from outside`),
    }),
    get: (clump, queue, timeout = NO_TIMEOUT) => {
      const TICKET = 2;
      return {
        begin: [
          model((machine) => put(machine, "given", clump, 0)),
          ...callQueue([
            model((machine, _thread, stack) => { const count = read(machine, "elements", queue); if (count) put(machine, "elements", queue, count - 1); stack.push(count ? 1 : 0); }), ins("local.tee", VALUE), ins("i32.eqz"), ins("if"),
            k(timeout), call("begin_wait"), ins("local.set", TICKET), ins("local.get", TICKET),
            model((machine, _thread, stack) => {
              const count = machine.words[waiterWord(queue, 0) >> 2];
              demand(count < waiterPlaces, () => "the model has no room for another waiter");
              machine.words[waiterWord(queue, 1 + 2 * count) >> 2] = clump;
              machine.words[waiterWord(queue, 2 + 2 * count) >> 2] = stack.pop();
              machine.words[waiterWord(queue, 0) >> 2] = count + 1;
            }),
            ins("end"),
          ]),
          ins("local.get", VALUE), ins("i32.eqz"), ins("if"), call("park_queue"), ins("local.set", VALUE), ins("end"), ins("local.get", VALUE),
        ],
        after: (machine, value) => demand(value === QUEUE_WAKE.delivered || (timeout !== NO_TIMEOUT && value === QUEUE_WAKE.timedOut && !read(machine, "given", clump)), () => `clump ${clump} goes on with ${value} from a queue`),
      };
    },
    put: (_clump, queue) => ({ begin: [...putInQueue(queue), k(0)] }),
    hold: (clump, lock) => {
      const held = heldRecords[clump][lock];
      return { begin: [k(held), k(HELD_KIND.lock), ins("i32.store", HELD.kind), k(held), k(lock), ins("i32.store", HELD.first), k(held), call("hold"), k(0)] };
    },
    letGo: (clump, lock) => ({ begin: [k(heldRecords[clump][lock]), call("let_go"), k(0)] }),
    // The run is known to others between two steps under the library's lock (ovi_references.rs), as `stop` looks for it.
    run: (clump, group) => ({
      begin: [k(scopes[group]), call("begin_scope"), ...callQueue([model((machine) => { put(machine, "runs", group, 1); put(machine, "runsNow", group, 1); })]), k(group), k(scopes[group]), call("run_in_scope")],
      after: (machine) => demand(membersOf(group).every((member) => read(machine, "finished", member)), () => `clump ${clump} goes on before what it runs has ended`),
    }),
    endRun: (_clump, group) => ({ begin: [...callQueue([model((machine) => put(machine, "runsNow", group, 0))]), k(0)] }),
    start: (_clump, group, holdsRun = 1) => ({ begin: [k(group), k(classRecord), k(holdsRun), call("start_detached"), k(0)] }),
  };
  const membersOf = (group) => groups[group].map((_clump, index) => firsts[group] + index);

  const leave = (clump) => model((machine) => put(machine, "running", clump, 0));
  function clumpBody({ does }, clump) {
    const position = (value) => model((machine) => put(machine, "position", clump, value));
    return [
      model((machine, thread, stack) => {
        demand(!read(machine, "running", clump), () => `clump ${clump} runs on two threads at once`);
        demand(!read(machine, "finished", clump), () => `clump ${clump} runs again after its end`);
        put(machine, "running", clump, 1);
        stack.push(read(machine, "position", clump), thread.globals[THREAD_GLOBALS.resumeValue]);
      }), ins("local.set", VALUE), ins("local.set", FROM),
      ...does.flatMap(([action, ...given], index) => {
        const { begin, after } = ACTIONS[action](clump, ...given);
        const [starts, goesOn] = [2 * index, 2 * index + 1];
        return [
          ins("local.get", FROM), k(starts), ins("i32.le_s"), ins("if"),
          ...begin, ins("local.set", VALUE), position(goesOn), ins("global.get", THREAD_GLOBALS.parking), ins("if"), leave(clump), ins("return"), ins("end"),
          ins("end"),
          ins("local.get", FROM), k(goesOn), ins("i32.le_s"), ins("if"),
          ins("local.get", VALUE), model((machine, _thread, stack) => after?.(machine, stack.at(-1))), ins("drop"), position(goesOn + 1),
          ins("end"),
        ];
      }),
      leave(clump), model((machine) => put(machine, "finished", clump, 1)),
    ];
  }
  const coordinatorActions = {
    answer: (clump, time = 1) => [
      model((machine, _thread, _stack, mayStep) => {
        const isAsked = () => read(machine, "asked", clump) >= time;
        if (!mayStep) return { before: { enabled: isAsked } };
        put(machine, "answered", clump, time);
        return STEP_TAKEN;
      }),
      k(threads), k(clump), k(EXTERNAL_ANSWER), call("wake_external"),
    ],
    put: (queue) => putInQueue(queue),
    abort: () => [call("request_abort")],
    /** Abort OVI from outside, once the run has begun: it stops it if it has not ended. */
    stop: (group) => [
      model((machine, _thread, _stack, mayStep) => (mayStep ? STEP_TAKEN : { before: { enabled: () => read(machine, "runs", group) === 1 } })),
      ...callQueue([model((machine, _thread, stack) => void stack.push(read(machine, "runsNow", group))), ins("if"), k(scopes[group]), call("abort_scope"), ins("end")]),
    ],
  };
  const coordinatorBody = coordinator.flatMap(([action, ...given], index) => [...coordinatorActions[action](...given), model((machine) => put(machine, "outside", 0, index + 1))]);

  // ——— The functions by their index in the module ———
  const functions = new Map();
  const define = (index, name, params, results, locals, body) => functions.set(index, { name, params, results, locals, code: flatten(body) });
  for (const { nombre, params, results, locales, cuerpo } of SCHEDULER) define(runtimeFunctionIndex(nombre), nombre, params.length, results.length, locales.length, mutate(nombre, cuerpo));
  define(runtimeFunctionIndex("lock"), "lock", 1, 0, 0, lockCode);
  define(runtimeFunctionIndex("unlock"), "unlock", 1, 0, 0, unlockCode);
  define(runtimeFunctionIndex("asignar"), "asignar", 1, 1, 0, allocateCode);
  define(runtimeFunctionIndex("ahora"), "ahora", 0, 1, 0, [readClock((time) => time)]);
  define(runtimeFunctionIndex("reloj"), "reloj", 0, 1, 0, [readClock((time) => Math.floor(time))]);
  define(runtimeFunctionIndex("reloj_real"), "reloj_real", 0, 1, 0, [ins("f64.const", REAL_CLOCK)]);
  for (const name of ["prepare_thread_tables", "use_thread_table"]) define(runtimeFunctionIndex(name), name, 1, 0, 0, []);
  clumps.forEach((clump, index) => define(FIRST_MODEL_FUNCTION + index, `clump ${index}`, 0, 0, 4, clumpBody(clump, index)));
  const COORDINATOR = FIRST_MODEL_FUNCTION + clumps.length;
  define(COORDINATOR, "coordinator", 0, 0, 4, coordinatorBody);

  const deques = () => machine.words[headerAt("deques") >> 2];
  const machine = createMachine({
    memoryBytes: MEMORY_BYTES, functions, kinds, locks: mutexes, plainSteps, globals: Object.values(THREAD_GLOBALS).map(() => 0), clumpCode: (code) => FIRST_MODEL_FUNCTION + code,
    onCall: {
      push: (inMachine, stack) => {
        const clump = stack.at(-1);
        demand(!read(inMachine, "queued", clump), () => `clump ${clump} is put in a deque twice`);
        put(inMachine, "queued", clump, 1);
      },
      run_one: (inMachine, stack) => {
        const clump = stack.at(-1);
        demand(read(inMachine, "queued", clump), () => `clump ${clump} is taken twice`);
        put(inMachine, "queued", clump, 0);
      },
      // A clump that is stopped has ended, and nobody is in the subOVIs it was in.
      end_aborted: (inMachine, stack) => {
        const clump = (stack.at(-2) - tables.clumps) / CLUMP_BYTES;
        demand(!read(inMachine, "running", clump), () => `clump ${clump} is ended while it runs`);
        demand(!read(inMachine, "finished", clump), () => `clump ${clump} is ended twice`);
        put(inMachine, "finished", clump, 1);
        for (let lock = 0; lock < locks; lock++) if (read(inMachine, "owner", lock) === clump + 1) put(inMachine, "owner", lock, 0);
      },
      group_start: (inMachine, stack) => {
        for (const clump of membersOf(stack.at(-1))) for (const table of ["position", "finished"]) put(inMachine, table, clump, 0);
      },
    },
  });
  machine.now = () => now(machine);

  // ——— The start, as the coordinator prepares it: nobody else is there yet, so nothing it does is a step ———
  for (const { desde, bytes } of data) new Uint8Array(machine.words.buffer).set(bytes, desde);
  machine.words[HEAP_END >> 2] = 1;
  machine.store64(headerAt("virtualNow"), NaN);
  const kindsOfTheRun = kinds.slice();
  kinds.fill(WORD.model);
  machine.start(runtimeFunctionIndex("prepare_run"), [threads, 0]);
  machine.run(0, 0, true);
  while (machine.threads[0].status !== ENDED) machine.run(0, 0, true);
  machine.threads.length = 0;
  machine.words[classRecord + CLONE_CLASS.generation >> 2] = machine.words[headerAt("runGeneration") >> 2];
  clumps.forEach(({ group }, clump) => { machine.words[(tables.clumps + clump * CLUMP_BYTES + CLUMP.dataBase) >> 2] = group && program.detached?.includes(group) ? cloneData : 0; });
  kinds.set(kindsOfTheRun);
  // A deque's record is where the heap put it.
  for (let deque = 0; deque <= threads; deque++) for (const [field, offset] of Object.entries(DEQUE)) if (!["top", "bottom", "slots"].includes(field)) mark(deques() + deque * DEQUE_BYTES + offset, WORD.model);
  for (let thread = 0; thread < threads; thread++) machine.start(runtimeFunctionIndex("run_thread"), [thread, 1]);
  machine.start(COORDINATOR, []).globals[THREAD_GLOBALS.currentThread] = threads;

  // ——— What the search asks of a state ———
  const recordWord = (clump, field) => machine.words[(tables.clumps + clump * CLUMP_BYTES + CLUMP[field]) >> 2];
  const started = (clump) => recordWord(clump, "waitingFor") === 0;
  /** What the clump is in the middle of, or null: its action once it has begun it. */
  const doing = (clump) => (read(machine, "position", clump) % 2 ? clumps[clump].does[(read(machine, "position", clump) - 1) / 2] : null);
  return {
    machine,
    program,
    runState: () => machine.words[headerAt("runState") >> 2],
    /** The next moment something waits for, or Infinity. */
    nextMoment() {
      const count = machine.words[headerAt("timerCount") >> 2];
      const heap = machine.words[headerAt("timerHeap") >> 2];
      const moments = [...Array.from({ length: count }, (_, index) => machine.load64(heap + index * TIMER_BYTES + TIMER.deadline)), ...machine.threads.map((thread) => (thread.status === 1 ? thread.sleepsUntil : Infinity))];
      return Math.min(...moments.filter((moment) => moment > now(machine)), Infinity);
    },
    setNow: (time) => machine.store64(words.now, time),
    /** Whom nobody could wake: why the clumps that have begun and not ended can go on, or null if none can. */
    whoCanGoOn() {
      const alive = clumps.keys().filter((clump) => !read(machine, "finished", clump) && isAlive(clump));
      for (const clump of alive) {
        if (!started(clump)) continue; // the clump it waits for is asked in its turn
        const action = doing(clump);
        if (!action || read(machine, "running", clump) || read(machine, "queued", clump)) return `clump ${clump} is ready or runs`;
        if ((recordWord(clump, "state") & PHASE) !== STATE.parked) return `clump ${clump} is not parked`;
        const [kind, about] = action;
        if (["yield", "wait", "ask", "get"].includes(kind)) return `clump ${clump} waits to ${kind}`;
        if (kind === "enter" && !read(machine, "owner", about)) return `clump ${clump} waits for a subOVI nobody is in`;
        if (["join", "run"].includes(kind) && membersOf(about).every((member) => read(machine, "finished", member))) return `clump ${clump} waits for a subplan that has ended`;
      }
      return null;
    },
    everyClumpEnded: () => membersOf(0).every((clump) => read(machine, "finished", clump)),
    /** How many clumps the scheduler says can go on, and, once everything is at rest, how many do: those that wait for others. */
    ableToGoOn: () => machine.words[headerAt("ableToGoOn") >> 2],
    waitingForOthers: () => clumps.filter((_clump, clump) => !read(machine, "finished", clump) && isAlive(clump) && waitsForWhatHasNotCome(clump)).length,
    /** A clump that is ready while everything is at rest: whoever made it ready woke nobody. */
    leftReady: () => clumps.findIndex((_clump, clump) => read(machine, "queued", clump) || read(machine, "running", clump)),
    everyClumpEnded: () => membersOf(0).every((clump) => read(machine, "finished", clump)),
    /** How many clumps the scheduler says can go on, and, once everything is at rest, how many do: those that wait for others. */
    ableToGoOn: () => machine.words[headerAt("ableToGoOn") >> 2],
    waitingForOthers: () => clumps.filter((_clump, clump) => !read(machine, "finished", clump) && isAlive(clump) && ["ask", "get"].includes(doing(clump)?.[0])).length,
    describe: () => clumps.map((_clump, clump) => `clump ${clump}: state ${recordWord(clump, "state")}, position ${read(machine, "position", clump)}, waits for ${recordWord(clump, "waitingFor")}`).join("; "),
  };

  function waitsForWhatHasNotCome(clump) {
    const [kind, about] = doing(clump) ?? [];
    if (kind === "ask") return read(machine, "answered", clump) < read(machine, "asked", clump);
    return kind === "get" && !read(machine, "given", clump) && !read(machine, "elements", about);
  }

  /** Whether the group of the clump has been started: the record of one that has not holds nothing. */
  function isAlive(clump) {
    const group = clumps[clump].group;
    return group === 0 || machine.words[(tables.groups + group * GROUP_BYTES + GROUP.remaining) >> 2] > 0;
  }
}
void [CLUMP_TYPE, LOCK, RUN_STATUS];
