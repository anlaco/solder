// The search: from the start of a Run, every order in which its threads can take their steps, each state once. A state that breaks
// a rule stops it, with the steps that lead there.
//
// What it demands: no clump is put in a deque twice, taken twice or run by two threads (run-model.mjs, as it happens); no two
// accesses race; a clump goes on only when what it waited for has happened; a Run is said to be stuck only when nobody in it can go
// on; and it never falls asleep for good in any other way than waiting for an element or an answer that nobody brings.

import { RUN_STATUS } from "../../../core/compiler/scheduler-layout.ts";
import { ENDED, RUNS, SLEEPS, Violation, copyThread } from "./machine.mjs";
import { modelOf } from "./run-model.mjs";

/** What a Set of JavaScript has room for, less a little. */
const MOST_STATES = 16_000_000;
const TIMED_OUT = 2;

/** 53 bits of a list of integers: two states of a search of millions have the same ones less than once in ten thousand searches. */
function hashOf(values, seed = 0) {
  let one = 0xdeadbeef ^ seed;
  let other = 0x41c6ce57 ^ seed;
  for (let index = 0; index < values.length; index++) {
    one = Math.imul(one ^ values[index], 2654435761);
    other = Math.imul(other ^ values[index], 1597334677);
    one ^= other >>> 15;
    other ^= one >>> 13;
  }
  one = Math.imul(one ^ (one >>> 16), 2246822507) ^ Math.imul(other ^ (other >>> 13), 3266489909);
  other = Math.imul(other ^ (other >>> 16), 2246822507) ^ Math.imul(one ^ (one >>> 13), 3266489909);
  return 4294967296 * (2097151 & other) + (one >>> 0);
}

/** What a word that holds `value` adds to the hash of the memory: with a sum, a step only pays for the words it changed. */
function hashOfWord(place, value) {
  let hash = Math.imul(value ^ Math.imul(place + 1, 0x9e3779b1), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 15), 0xc2b2ae35);
  return hash ^ (hash >>> 13);
}
/** The hash of `words`, of which `from` differs in a few; two sums of 32 bits. */
function hashOfMemory(words, from) {
  let [one, other] = from.memoryHash;
  for (let place = 0; place < words.length; place++) {
    if (words[place] === from.words[place]) continue;
    one = (one + hashOfWord(place, words[place]) - hashOfWord(place, from.words[place])) | 0;
    other = (other + hashOfWord(place + 65536, words[place]) - hashOfWord(place + 65536, from.words[place])) | 0;
  }
  return [one, other];
}

const functionNumbers = new WeakMap();
let lastFunctionNumber = 0;
const numberOf = (target) => functionNumbers.get(target) ?? (functionNumbers.set(target, ++lastFunctionNumber), lastFunctionNumber);
const asInteger = (value) => (Number.isInteger(value) ? value : Number.isFinite(value) ? Math.round(value * 1024) : 0x7ffffff1);

function hashOfThread(thread) {
  if (thread.hash !== undefined) return thread.hash;
  const values = [thread.status, thread.sleepsOn, asInteger(thread.sleepsUntil), ...thread.globals.map(asInteger)];
  for (const { target, at, locals, stack } of thread.frames) values.push(numberOf(target), at, stack.length, ...locals.map(asInteger), ...stack.map(asInteger));
  return (thread.hash = hashOf(values));
}

const overlap = (one, other) => one.at < other.at + other.bytes && other.at < one.at + one.bytes;
/** Two threads about to reach the same place, one of them to write it, and not both with an atomic: the order would not be anybody's. */
function raceOf(threads) {
  for (const [number, { pending: one }] of threads.entries()) {
    if (one?.at === undefined) continue;
    for (const { pending: other } of threads.slice(number + 1)) {
      if (other?.at !== undefined && overlap(one, other) && (one.writes || other.writes) && !(one.atomic && other.atomic)) return one.at;
    }
  }
  return null;
}

/**
 * Explores `program` (run-model.mjs) whole and gives `{ states, endings, violation }`: how many states it has, how its Runs can end ("done",
 * "aborted", "deadlock" or "asleep", waiting for others) with how many states each, and what broke a rule, with its steps, or null.
 * `most` bounds the states: a search that reaches it says so in `whole`. With `plainSteps` false an access without an atomic is no step of its
 * own: far fewer orders, and all there are as long as none of those accesses races, which only the full search looks at.
 */
export function explore(program, { mutate, most = MOST_STATES, plainSteps = true } = {}) {
  const model = modelOf(program, { mutate, plainSteps });
  const { machine } = model;
  const seen = new Set();
  const endings = {};
  const search = [];
  let states = 0;
  const settle = () => {
    // What a thread just woken or started does by itself is no step.
    for (const number of machine.justWoken.splice(0)) machine.run(number, 0, false);
  };
  machine.justWoken.push(...machine.threads.keys());

  /** Keeps the machine's state to go on from it, unless it was seen; `trail` is the step that led to it. */
  const keep = (from, label) => {
    const memoryHash = hashOfMemory(machine.words, from ?? { words: new Int32Array(machine.words.length), memoryHash: [0, 0] });
    const hash = hashOf([...memoryHash, ...machine.threads.map(hashOfThread).flatMap((value) => [value | 0, Math.floor(value / 4294967296)])]);
    if (seen.has(hash)) return;
    seen.add(hash);
    states++;
    const race = raceOf(machine.threads);
    if (race !== null) throw new Violation(`two threads race for the word at ${race}`);
    search.push({ words: machine.words.slice(), threads: [...machine.threads], memoryHash, from, label });
  };
  const load = (state) => {
    machine.words.set(state.words);
    machine.threads.length = 0;
    machine.threads.push(...state.threads);
  };

  let current = null;
  let step = null;
  try {
    settle();
    keep(null, "start");
    while (search.length && states < most) {
      current = search.pop();
      load(current);
      const steps = stepsOf(model);
      if (!steps.length) {
        step = null;
        const ending = endingOf(model);
        endings[ending] = (endings[ending] ?? 0) + 1;
        continue;
      }
      for (step of steps) {
        load(current);
        const before = model.runState();
        take(model, step);
        settle();
        if (before === RUN_STATUS.running && model.runState() === RUN_STATUS.deadlock) demandStuck(model);
        keep(current, step);
      }
    }
  } catch (error) {
    if (!(error instanceof Violation)) throw error;
    return { states, endings, whole: false, violation: { message: error.message, trail: trailOf(current, step), describe: model.describe() } };
  }
  return { states, endings, whole: search.length === 0, violation: null };
}

const trailOf = (state, last) => {
  const steps = last ? [last] : [];
  for (let at = state; at?.from; at = at.from) steps.unshift(at.label);
  return steps;
};

/** Every step that can come next: a thread's (and whom it wakes), a sleeper whose time has come, or the clock's. */
function stepsOf({ machine, nextMoment }) {
  const steps = [];
  machine.threads.forEach((thread, number) => {
    if (thread.status === SLEEPS && thread.sleepsUntil <= machine.now()) steps.push({ thread: number, wakes: true });
    if (thread.status !== RUNS) return;
    const { pending } = thread;
    if (pending.mutex !== undefined && machine.words[pending.mutex >> 2] !== 0) return;
    if (pending.enabled && !pending.enabled()) return;
    const sleepers = pending.notifies ? machine.sleepersOn(pending.at).length : 0;
    const choices = sleepers > pending.notifies ? sleepers : 1;
    for (let choice = 0; choice < choices; choice++) steps.push({ thread: number, choice });
  });
  const moment = nextMoment();
  if (moment !== Infinity && machine.threads.some(({ status }) => status !== ENDED)) steps.push({ clock: moment });
  return steps;
}

function take({ machine, setNow }, { thread, choice, wakes, clock }) {
  if (clock !== undefined) return setNow(clock);
  if (wakes) return machine.wakeSleeper(thread, TIMED_OUT);
  machine.threads[thread] = copyThread(machine.threads[thread]);
  machine.run(thread, choice, true);
}

function demandStuck(model) {
  const canGoOn = model.whoCanGoOn();
  if (canGoOn) throw new Violation(`the Run is said to be stuck, but ${canGoOn}`);
}

/** How a Run in which nothing more can happen has ended. */
function endingOf(model) {
  const status = model.runState();
  const asleep = model.machine.threads.slice(0, model.program.threads).some(({ status: threadStatus }) => threadStatus !== ENDED);
  if (status !== RUN_STATUS.running) {
    if (asleep) throw new Violation("the Run is over and a thread sleeps on");
    if (status === RUN_STATUS.done && !model.everyClumpEnded()) throw new Violation("the Run ends before its clumps");
    if (status !== RUN_STATUS.aborted && model.ableToGoOn() !== 0) throw new Violation(`the Run is over and the scheduler counts ${model.ableToGoOn()} clumps able to go on`);
    return { [RUN_STATUS.done]: "done", [RUN_STATUS.aborted]: "aborted", [RUN_STATUS.deadlock]: "deadlock" }[status];
  }
  if (model.leftReady() >= 0) throw new Violation(`every thread sleeps, and clump ${model.leftReady()} is ready`);
  if (!model.waitingForOthers()) throw new Violation("every thread sleeps for good, and the Run has not ended");
  if (model.ableToGoOn() !== model.waitingForOthers()) throw new Violation(`${model.waitingForOthers()} clumps wait for others and the scheduler counts ${model.ableToGoOn()} able to go on`);
  return "asleep";
}
