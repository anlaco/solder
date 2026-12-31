// The memory one thread of a Run has just grown, used by another (DT-148, amendment of 2026-12-29). V8 tells the other threads that
// a shared memory has grown, and each takes note at its next pause (the start of a function, a turn of a loop); until then its atomic
// instructions, memory.copy and memory.fill, which compare with the size it knows, trap at an address that is there. A thread gets a
// block of another's only through a lock or by running a clump, so those are the places that look.

import assert from "node:assert/strict";
import { test } from "node:test";

import { ins } from "../../core/compiler/instructions.ts";
import { MEMORY_FUNCTION_NAMES } from "../../core/compiler/linear-memory.ts";
import { seeGrownMemory } from "../../core/compiler/memory-growth.ts";
import { MEMORY_FUNCTIONS, SCHEDULER } from "../../core/compiler/runtime-functions.ts";
import { emptyHeap, onThreads, prepareHeap } from "./heap-module.mjs";

/** Between the memory map and the start of the heap. */
const [LOCK, MAILBOX] = [3000, 3004];
/** So large that no thread keeps it: each comes from the heap's end, and grows the memory. */
const BLOCK_BYTES = 40_000;
const FILLED_BYTES = 64;
const TURNS = 6000;

const get = (local) => ins("local.get", local);
const set = (local) => ins("local.set", local);
const k = (value) => ins("i32.const", value);
const call = (name) => ins("call", MEMORY_FUNCTION_NAMES.indexOf(name));
const locked = (body) => [k(LOCK), call("lock"), ...body, k(LOCK), call("unlock")];

/** hand_over(turns): each turn grows the memory with a new block and leaves its address in the mailbox; at the end, -1. */
const HAND_OVER = {
  nombre: "hand_over", params: ["i32"], results: [], locales: ["i32"],
  cuerpo: [
    ins("loop"),
    ...locked([k(BLOCK_BYTES), call("asignar"), set(1), k(MAILBOX), get(1), ins("i32.store")]),
    get(0), k(1), ins("i32.sub"), ins("local.tee", 0), ins("br_if", 0),
    ins("end"),
    ...locked([k(MAILBOX), k(-1), ins("i32.store")]),
  ],
};
/** use_blocks(): fills the start of the last block handed over, again and again, until there are no more. */
const USE_BLOCKS = {
  nombre: "use_blocks", params: [], results: [], locales: ["i32"],
  cuerpo: [
    ins("loop"),
    ...locked([k(MAILBOX), ins("i32.load"), ins("local.tee", 0), k(0), ins("i32.gt_s"), ins("if"), get(0), k(7), k(FILLED_BYTES), ins("memory.fill"), ins("end")]),
    get(0), k(-1), ins("i32.ne"), ins("br_if", 0),
    ins("end"),
  ],
};

test("a thread uses at once a block of the memory another has just grown", async () => {
  const memory = emptyHeap();
  prepareHeap(memory, 2);
  const use = (heap, _, __, { lock }) => {
    try {
      heap.use_blocks();
      return "used them all";
    } catch (error) {
      // It trapped inside: the other thread has to be able to end.
      heap.unlock(lock);
      return error.message;
    }
  };
  const [, used] = await onThreads(memory, [(heap, _, __, { turns }) => heap.hand_over(turns), use], { turns: TURNS, lock: LOCK }, [HAND_OVER, USE_BLOCKS]);
  assert.equal(used, "used them all");
});

// The race above needs luck to show; this does not.
test("every way a block passes to another thread looks at how much the memory has grown", () => {
  const written = (body) => JSON.stringify(body, (_, value) => (typeof value === "bigint" ? `${value}n` : value)).slice(1, -1);
  const functionNamed = (name) => [...MEMORY_FUNCTIONS, ...SCHEDULER].find(({ nombre }) => nombre === name);
  const look = written(seeGrownMemory);
  for (const name of ["lock", "read_lock", "write_lock"]) assert.ok(written(functionNamed(name).cuerpo).endsWith(look), `${name} looks once it is in`);
  const runOne = written(functionNamed("run_one").cuerpo);
  assert.ok(runOne.includes(look) && runOne.indexOf(look) < runOne.indexOf('"call_indirect"'), "run_one looks before it runs the clump");
});
