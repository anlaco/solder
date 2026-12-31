// The clones of a shared-clone reentrant OVI while a Run goes on (DT-180): `acquire_clone` gives a call one that nobody is
// in, made if there is none, and `release_clone` takes it back. As in LabVIEW, a clone is kept for the next call with what
// its uninitialized shift registers hold, also in the next Run (measured on 2026-12-31).

import { ins } from "./instructions.ts";
import { forEach, get, ifThen, k, readHeader, set, tee } from "./scheduler-code.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { SchedulerTools } from "./scheduler-code.ts";
import type { Instruction } from "./wasm-encoder.ts";

export const CELL_BYTES = 4;
/** What the functions know of one shared-clone OVI: its clones, and how one is made (clone-data.ts, `cloneClassData`). */
export const CLONE_CLASS = {
  lock: 0,
  free: 4, // the last clone released, 0 for none
  all: 8, // the last clone made
  generation: 12, // the Run its clones were last made ready for
  bytes: 16, picture: 20, // the data of a new clone
  clearedOffsets: 24, clearedCount: 28, // the words that are 0 at the start of every Run
  plans: 32, planCount: 36, // each plan that runs on its data, and the offset of the cell with the clone's group for it
};
export const CLONE_CLASS_BYTES = 40;

/** Before a clone's data: the next one free, and the one made before it. */
const CLONE_HEADER_BYTES = 16;
const CLONE = { nextFree: -16, previous: -12 };

const add = ins("i32.add");
const word = (address: Instruction[], index: number): Instruction[] => [...address, get(index), k(CELL_BYTES), ins("i32.mul"), add, ins("i32.load")];

export const cloneFunctions = (tools: SchedulerTools): RuntimeFunction[] => [readyForRun(tools), makeClone(tools), acquireClone(tools), releaseClone(tools)];

/**
 * `clones_for_run(class)`: the first call of a Run finds every clone free, also those an Abort left taken, and the words
 * that start every Run at 0 cleared.
 */
function readyForRun({ fn }: SchedulerTools): RuntimeFunction {
  const [CLASS, CLONE_AT, INDEX] = [0, 1, 2];
  return fn("clones_for_run", ["i32"], [], ["i32", "i32"], [
    ...ifThen([get(CLASS), ins("i32.load", CLONE_CLASS.generation), ...readHeader("runGeneration"), ins("i32.eq")], [ins("return")]),
    get(CLASS), ...readHeader("runGeneration"), ins("i32.store", CLONE_CLASS.generation),
    get(CLASS), k(0), ins("i32.store", CLONE_CLASS.free),
    get(CLASS), ins("i32.load", CLONE_CLASS.all), set(CLONE_AT),
    ins("block"), ins("loop"),
    get(CLONE_AT), ins("i32.eqz"), ins("br_if", 1),
    ...forEach(INDEX, [k(0)], [get(CLASS), ins("i32.load", CLONE_CLASS.clearedCount)], [
      get(CLONE_AT), ...word([get(CLASS), ins("i32.load", CLONE_CLASS.clearedOffsets)], INDEX), add, k(0), ins("i32.store"),
    ]),
    get(CLONE_AT), k(CLONE_HEADER_BYTES), ins("i32.sub"), get(CLASS), ins("i32.load", CLONE_CLASS.free), ins("i32.store"),
    get(CLASS), get(CLONE_AT), ins("i32.store", CLONE_CLASS.free),
    get(CLONE_AT), k(-CLONE.previous), ins("i32.sub"), ins("i32.load"), set(CLONE_AT), ins("br", 0),
    ins("end"), ins("end"),
  ]);
}

/** `make_clone(class)` → the data of a new clone, with a group of clumps for each plan that runs on them. */
function makeClone({ fn, call }: SchedulerTools): RuntimeFunction {
  const [CLASS, CLONE_AT, INDEX, PLAN] = [0, 1, 2, 3];
  return fn("make_clone", ["i32"], ["i32"], ["i32", "i32", "i32"], [
    get(CLASS), ins("i32.load", CLONE_CLASS.bytes), k(CLONE_HEADER_BYTES), add, call("aligned_block"), k(CLONE_HEADER_BYTES), add, tee(CLONE_AT),
    get(CLASS), ins("i32.load", CLONE_CLASS.picture), get(CLASS), ins("i32.load", CLONE_CLASS.bytes), ins("memory.copy"),
    get(CLONE_AT), k(-CLONE.previous), ins("i32.sub"), get(CLASS), ins("i32.load", CLONE_CLASS.all), ins("i32.store"),
    get(CLASS), get(CLONE_AT), ins("i32.store", CLONE_CLASS.all),
    ...forEach(INDEX, [k(0)], [get(CLASS), ins("i32.load", CLONE_CLASS.planCount)], [
      get(CLASS), ins("i32.load", CLONE_CLASS.plans), get(INDEX), k(2 * CELL_BYTES), ins("i32.mul"), add, set(PLAN),
      get(CLONE_AT), get(PLAN), ins("i32.load", CELL_BYTES), add,
      get(PLAN), ins("i32.load"), get(CLONE_AT), call("create_group"), ins("i32.store"),
    ]),
    get(CLONE_AT),
  ]);
}

/** `acquire_clone(class)` → the data of a clone for one call: the last one released, or a new one. */
function acquireClone({ fn, call }: SchedulerTools): RuntimeFunction {
  const [CLASS, CLONE_AT] = [0, 1];
  return fn("acquire_clone", ["i32"], ["i32"], ["i32"], [
    get(CLASS), call("lock"), get(CLASS), call("clones_for_run"),
    get(CLASS), ins("i32.load", CLONE_CLASS.free), tee(CLONE_AT),
    ins("if"), get(CLASS), get(CLONE_AT), k(-CLONE.nextFree), ins("i32.sub"), ins("i32.load"), ins("i32.store", CLONE_CLASS.free),
    ins("else"), get(CLASS), call("make_clone"), set(CLONE_AT), ins("end"),
    get(CLASS), call("unlock"), get(CLONE_AT),
  ]);
}

/** `release_clone(class, data)`: nobody is in the clone any more. */
function releaseClone({ fn, call }: SchedulerTools): RuntimeFunction {
  const [CLASS, CLONE_AT] = [0, 1];
  return fn("release_clone", ["i32", "i32"], [], [], [
    get(CLASS), call("lock"),
    get(CLONE_AT), k(-CLONE.nextFree), ins("i32.sub"), get(CLASS), ins("i32.load", CLONE_CLASS.free), ins("i32.store"),
    get(CLASS), get(CLONE_AT), ins("i32.store", CLONE_CLASS.free),
    get(CLASS), call("unlock"),
  ]);
}
