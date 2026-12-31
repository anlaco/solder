// A machine that runs the scheduler's own instructions (core/compiler/pool-scheduler.ts), those the compiler puts in every module, on
// several threads whose steps are chosen from outside one by one, so that a search (explore.mjs) can take every order. There is no
// second description of the protocol to keep up to date: change the emitted code and what is checked has changed.
//
// A step is one access to memory that other threads may see, and what the thread does by itself after it. Two threads can only
// notice each other's order at such an access, so the steps between them need not be told apart. The memory is sequentially
// consistent, which holds for WebAssembly's atomics, and for the other accesses if no two of them race: the machine checks it.

/** How a word of the memory may be used; anything else can be reached by every thread at any moment. */
export const WORD = {
  shared: 0, // each access is a step (one without an atomic, if `plainSteps`)
  fixed: 1, // written before the threads start and never again
  model: 2, // the model's own, no part of the scheduler
};
/** From here on, a word that only the holder of the lock `kind - GUARDED` (an index in `locks`) touches without an atomic. */
export const GUARDED = 16;

export const RUNS = 0;
export const SLEEPS = 1;
export const ENDED = 2;

export class Violation extends Error {}

const SIGNED_BYTES = { "i32": 4, "i64": 8, "f64": 8, "f32": 4 };
const TWO_OPERANDS = {
  "i32.add": (a, b) => (a + b) | 0, "i32.sub": (a, b) => (a - b) | 0, "i32.mul": Math.imul,
  "i32.div_u": (a, b) => ((a >>> 0) / (b >>> 0)) | 0, "i32.rem_u": (a, b) => (a >>> 0) % (b >>> 0) | 0,
  "i32.and": (a, b) => a & b, "i32.or": (a, b) => a | b, "i32.xor": (a, b) => a ^ b,
  "i32.shl": (a, b) => a << b, "i32.shr_u": (a, b) => (a >>> b) | 0, "i32.shr_s": (a, b) => a >> b,
  "i32.eq": (a, b) => +(a === b), "i32.ne": (a, b) => +(a !== b), "i32.lt_s": (a, b) => +(a < b), "i32.ge_s": (a, b) => +(a >= b), "i32.gt_s": (a, b) => +(a > b), "i32.le_s": (a, b) => +(a <= b),
  "i32.lt_u": (a, b) => +(a >>> 0 < b >>> 0), "i32.ge_u": (a, b) => +(a >>> 0 >= b >>> 0),
  // An I64 is a place in a deque or a time, both far below 2^53: a number holds it.
  "i64.add": (a, b) => a + b, "i64.sub": (a, b) => a - b, "i64.eq": (a, b) => +(a === b), "i64.ne": (a, b) => +(a !== b),
  "i64.lt_s": (a, b) => +(a < b), "i64.ge_s": (a, b) => +(a >= b), "i64.gt_s": (a, b) => +(a > b),
  "f64.add": (a, b) => a + b, "f64.sub": (a, b) => a - b, "f64.mul": (a, b) => a * b, "f64.div": (a, b) => a / b,
  "f64.lt": (a, b) => +(a < b), "f64.gt": (a, b) => +(a > b), "f64.eq": (a, b) => +(a === b), "f64.ne": (a, b) => +(a !== b), "f64.max": Math.max, "f64.min": Math.min,
};
const ONE_OPERAND = {
  "i32.eqz": (a) => +(a === 0), "i32.wrap_i64": (a) => a | 0, "i64.extend_i32_u": (a) => a >>> 0,
  "f64.convert_i32_s": (a) => a, "f64.convert_i32_u": (a) => a >>> 0, "f64.trunc": Math.trunc, "f64.floor": Math.floor,
  "i64.trunc_sat_f64_s": (a) => Math.trunc(a), "i32.trunc_sat_f64_s": (a) => Math.max(-(2 ** 31), Math.min(2 ** 31 - 1, Math.trunc(a))) | 0,
};
const UPDATES = { add: (old, by) => (old + by) | 0, sub: (old, by) => (old - by) | 0, xchg: (_old, value) => value };

const KIND = Object.fromEntries(["const", "get", "set", "tee", "globalGet", "globalSet", "one", "two", "select", "drop", "jump", "jumpIf", "jumpUnless", "call", "indirect", "return", "load", "store", "update", "exchange", "wait", "notify", "size", "copy", "fill", "model", "acquire", "release", "trap"].map((name, index) => [name, index]));

/** What a memory instruction's name says: its type, whether it is atomic, and what it does. */
function memoryAccess(op, offset) {
  const [type, ...rest] = op.split(".");
  const atomic = rest[0] === "atomic";
  if (atomic) rest.shift();
  const base = { bytes: SIGNED_BYTES[type], float: type === "f64", offset, atomic };
  if (rest[0] === "load") return { kind: KIND.load, ...base, operands: 1, writes: false };
  if (rest[0] === "store") return { kind: KIND.store, ...base, operands: 2, writes: true };
  if (rest[0] === "rmw" && rest[1] === "cmpxchg") return { kind: KIND.exchange, ...base, operands: 3, writes: true };
  if (rest[0] === "rmw" && UPDATES[rest[1]]) return { kind: KIND.update, ...base, operands: 2, writes: true, update: UPDATES[rest[1]] };
  return null;
}

/** One instruction in the machine's own form; a branch gets its place later. */
function translate({ op, arg }) {
  if (op === "model") return { kind: KIND.model, run: arg };
  if (/^(i32|i64|f64)\.const$/.test(op)) return { kind: KIND.const, value: Number(arg) };
  const simple = { "local.get": "get", "local.set": "set", "local.tee": "tee", "global.get": "globalGet", "global.set": "globalSet", call: "call", select: "select", drop: "drop", return: "return", call_indirect: "indirect", "memory.size": "size", "memory.copy": "copy", "memory.fill": "fill", unreachable: "trap", "memory.grow": "trap" }[op];
  if (simple) return { kind: KIND[simple], index: arg };
  if (TWO_OPERANDS[op]) return { kind: KIND.two, compute: TWO_OPERANDS[op] };
  if (ONE_OPERAND[op]) return { kind: KIND.one, compute: ONE_OPERAND[op] };
  if (op === "memory.atomic.wait32") return { kind: KIND.wait, offset: arg ?? 0, operands: 3, bytes: 4, atomic: true, writes: false };
  if (op === "memory.atomic.notify") return { kind: KIND.notify, offset: arg ?? 0, operands: 2, bytes: 4, atomic: true, writes: false };
  const access = memoryAccess(op, arg ?? 0);
  if (!access) throw new Error(`The model's machine does not know ${op}.`);
  return access;
}

/** A function's body with every branch turned into a jump to its place. */
export function flatten(body) {
  const code = [];
  const open = [];
  const jump = (kind, depth) => {
    const target = open[open.length - 1 - depth];
    const instruction = { kind, to: target?.start ?? -1 };
    if (target && target.start === undefined) target.forward.push(instruction);
    if (!target && kind !== KIND.jump) throw new Error("The model's machine has no conditional branch out of a function.");
    if (!target) return void code.push({ kind: KIND.return });
    code.push(instruction);
  };
  for (const instruction of body) {
    const { op, arg } = instruction;
    if (op === "block") open.push({ forward: [] });
    else if (op === "loop") open.push({ start: code.length, forward: [] });
    else if (op === "if") {
      const otherwise = { kind: KIND.jumpUnless, to: -1 };
      code.push(otherwise);
      open.push({ forward: [], otherwise });
    } else if (op === "else") {
      const { forward, otherwise } = open.at(-1);
      const over = { kind: KIND.jump, to: -1 };
      code.push(over);
      forward.push(over);
      otherwise.to = code.length;
      open.at(-1).otherwise = null;
    } else if (op === "end") {
      const { forward, otherwise } = open.pop();
      for (const instructionBefore of forward) instructionBefore.to = code.length;
      if (otherwise) otherwise.to = code.length;
    } else if (op === "br") jump(KIND.jump, arg);
    else if (op === "br_if") jump(KIND.jumpIf, arg);
    else code.push(translate(instruction));
  }
  code.push({ kind: KIND.return });
  return code;
}

/**
 * A machine over `memoryBytes` of memory. `functions` maps an index to `{ name, params, results, locals, code }`; `clumpCode(code)` gives
 * the function a clump's `call_indirect` calls. `kinds` says how each word is used (WORD) and `locks` the addresses of the
 * mutexes, which are taken and let go in one step: that their code does it is checked by itself in scheduler-model.test.mjs.
 */
export function createMachine({ memoryBytes, functions, clumpCode, kinds, locks, onCall = {}, globals, plainSteps }) {
  const buffer = new ArrayBuffer(memoryBytes);
  const words = new Int32Array(buffer);
  const view = new DataView(buffer);
  const lockAt = new Map(locks.map((address, index) => [address, index]));
  const machine = { words, view, threads: [], running: 0, load64: (at) => view.getFloat64(at, true), store64: (at, value) => view.setFloat64(at, value, true) };

  const read = (access, at) => (access.float ? view.getFloat64(at, true) : access.bytes === 8 ? Number(view.getBigInt64(at, true)) : words[at >> 2]);
  const write = (access, at, value) => {
    if (access.float) view.setFloat64(at, value, true);
    else if (access.bytes === 8) view.setBigInt64(at, BigInt(value), true);
    else words[at >> 2] = value;
  };

  /** Whether the access is a step of its own; it is a violation if it breaks what the word is for. */
  function isStep(access, at, thread) {
    if (at <= 0 || at + access.bytes > memoryBytes || at % access.bytes) throw new Violation(`thread ${thread} reaches address ${at}, which is no place of the scheduler's`);
    const kind = kinds[at >> 2];
    if (kind === WORD.shared) return access.atomic || plainSteps;
    if (kind === WORD.model) return false;
    if (kind === WORD.fixed) {
      if (access.writes) throw new Violation(`thread ${thread} writes the word at ${at}, which is fixed during a Run`);
      return false;
    }
    if (access.atomic) return true;
    if (words[locks[kind - GUARDED] >> 2] !== thread + 1) throw new Violation(`thread ${thread} reaches the word at ${at} without the lock that guards it`);
    return false;
  }

  function enter(thread, index, stack) {
    const target = functions.get(index);
    if (!target) throw new Error(`The model has no function ${index}.`);
    onCall[target.name]?.(machine, stack);
    const locals = stack.splice(stack.length - target.params, target.params);
    for (let added = 0; added < target.locals; added++) locals.push(0);
    thread.frames.push({ target, at: 0, locals, stack: [] });
  }

  /** Runs the thread's next step: `first` is taken without asking, and it stops before the one after. `choice` is the sleeper a notify wakes. */
  function run(number, choice, first) {
    const thread = machine.threads[number];
    machine.running = number;
    let mayStep = first;
    for (;;) {
      const frame = thread.frames.at(-1);
      const { stack, locals } = frame;
      const instruction = frame.target.code[frame.at];
      if (instruction.operands) {
        const at = stack[stack.length - instruction.operands] + instruction.offset;
        const step = isStep(instruction, at, number);
        if (step && !mayStep) {
          thread.pending = { at, bytes: instruction.bytes, writes: instruction.writes, atomic: instruction.atomic, notifies: instruction.kind === KIND.notify ? stack.at(-1) : 0 };
          return;
        }
        if (step) mayStep = false;
      }
      frame.at++;
      switch (instruction.kind) {
        case KIND.const: stack.push(instruction.value); break;
        case KIND.get: stack.push(locals[instruction.index]); break;
        case KIND.set: locals[instruction.index] = stack.pop(); break;
        case KIND.tee: locals[instruction.index] = stack.at(-1); break;
        case KIND.globalGet: stack.push(thread.globals[instruction.index]); break;
        case KIND.globalSet: thread.globals[instruction.index] = stack.pop(); break;
        case KIND.one: stack.push(instruction.compute(stack.pop())); break;
        case KIND.two: { const b = stack.pop(); stack.push(instruction.compute(stack.pop(), b)); break; }
        case KIND.select: { const which = stack.pop(); const b = stack.pop(); if (!which) stack[stack.length - 1] = b; break; }
        case KIND.drop: stack.pop(); break;
        case KIND.jump: frame.at = instruction.to; break;
        case KIND.jumpIf: if (stack.pop()) frame.at = instruction.to; break;
        case KIND.jumpUnless: if (!stack.pop()) frame.at = instruction.to; break;
        case KIND.return: {
          thread.frames.pop();
          const caller = thread.frames.at(-1);
          if (!caller) { thread.status = ENDED; thread.pending = null; return; }
          for (let result = frame.target.results; result > 0; result--) caller.stack.push(stack[stack.length - result]);
          break;
        }
        case KIND.call: enter(thread, instruction.index, stack); break;
        case KIND.indirect: enter(thread, clumpCode(stack.pop()), stack); break;
        case KIND.load: stack.push(read(instruction, stack.pop() + instruction.offset)); break;
        case KIND.store: { const value = stack.pop(); write(instruction, stack.pop() + instruction.offset, value); break; }
        case KIND.update: { const by = stack.pop(); const at = stack.pop() + instruction.offset; const old = read(instruction, at); write(instruction, at, instruction.update(old, by)); stack.push(old); break; }
        case KIND.exchange: { const value = stack.pop(); const expected = stack.pop(); const at = stack.pop() + instruction.offset; const old = read(instruction, at); if (old === expected) write(instruction, at, value); stack.push(old); break; }
        case KIND.wait: {
          const timeout = stack.pop(); const expected = stack.pop(); const at = stack.pop() + instruction.offset;
          if (words[at >> 2] !== expected) { stack.push(1); break; }
          Object.assign(thread, { status: SLEEPS, pending: null, sleepsOn: at, sleepsUntil: timeout < 0 ? Infinity : machine.now() + timeout / 1e6 });
          return;
        }
        case KIND.notify: { const count = stack.pop(); stack.push(wake(stack.pop() + instruction.offset, count, choice)); break; }
        case KIND.size: stack.push(1); break;
        case KIND.copy: { const bytes = stack.pop(); const from = stack.pop(); const to = stack.pop(); words.copyWithin(to >> 2, from >> 2, (from + bytes) >> 2); break; }
        case KIND.fill: { const bytes = stack.pop(); const value = stack.pop(); const to = stack.pop(); words.fill(value, to >> 2, (to + bytes) >> 2); break; }
        case KIND.trap: throw new Violation(`thread ${number} runs an unreachable instruction in ${frame.target.name}`);
        case KIND.model: {
          // A model's own instruction may be a step too (reading the clock, taking a mutex), or have to wait.
          const answer = instruction.run(machine, thread, stack, mayStep);
          if (answer?.before) { frame.at--; thread.pending = answer.before; return; }
          if (answer === STEP_TAKEN) mayStep = false;
          break;
        }
      }
    }
  }

  /** Wakes the threads asleep on `address`: all of them, or the one `choice` says. */
  function wake(address, count, choice) {
    const sleepers = machine.sleepersOn(address);
    const woken = count >= sleepers.length ? sleepers : [sleepers[choice]];
    for (const number of woken) machine.wakeSleeper(number, 0);
    return woken.length;
  }

  machine.sleepersOn = (address) => machine.threads.flatMap((thread, number) => (thread.status === SLEEPS && thread.sleepsOn === address ? [number] : []));
  machine.wakeSleeper = (number, answer) => {
    const thread = (machine.threads[number] = copyThread(machine.threads[number]));
    Object.assign(thread, { status: RUNS, sleepsOn: 0, sleepsUntil: 0 }); // two threads that go on alike are the same state
    thread.frames.at(-1).stack.push(answer);
    thread.pending = null;
    machine.justWoken.push(number);
  };
  machine.justWoken = [];
  machine.run = run;
  machine.lockIndex = (address) => lockAt.get(address);
  machine.start = (index, args) => {
    const thread = { status: RUNS, globals: [...globals], frames: [], pending: null, sleepsOn: 0, sleepsUntil: 0 };
    enter(thread, index, [...args]);
    machine.threads.push(thread);
    return thread;
  };
  return machine;
}

/** What an instruction of the model's answers when it was a step; `{ before: pending }` when it would be one and the thread has to stop before it. */
export const STEP_TAKEN = "step taken";

export const copyThread = (thread) => ({
  ...thread,
  hash: undefined,
  globals: [...thread.globals],
  frames: thread.frames.map(({ target, at, locals, stack }) => ({ target, at, locals: [...locals], stack: [...stack] })),
});
