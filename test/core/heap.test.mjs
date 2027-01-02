// The Run's heap for several threads (DT-148, core/compiler/heap.ts): each thread keeps free blocks of its own and exchanges
// them in batches with a store that all share.

import assert from "node:assert/strict";
import { test } from "node:test";

import { HEAP_LOCK } from "../../core/compiler/memory-map.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { CAT, buildOVI } from "../helpers.mjs";
import { emptyHeap, heapEnd, heapInstance, onThreads, prepareHeap } from "./heap-module.mjs";
import { compilar } from "../../core/compiler/compiler.ts";

const BATCH_BYTES = 16 * 1024;
const MOST_BLOCKS_IN_A_BATCH = 64;
const BLOCK_HEADER_BYTES = 4;
const OUT_OF_MEMORY = /out of memory/;

/**
 * Takes blocks of every size from 1 byte to 100 kB, keeps 50 at a time with this thread's number at both ends, and gives each
 * back after checking that both are still its own; how many were not.
 */
function churnEverySize(heap, memory, thread, { turns }) {
  const KEPT = 50;
  const mine = thread + 1;
  const kept = [];
  let random = mine * 7919;
  let foreign = 0;
  const words = () => new Int32Array(memory.buffer);
  const give = ({ address, last }) => {
    const seen = words();
    if (seen[address / 4] !== mine || seen[last / 4] !== mine) foreign++;
    heap.liberar(address);
  };
  for (let turn = 0; turn < turns; turn++) {
    random = (Math.imul(random, 1103515245) + 12345) & 0x7fffffff;
    // As many small blocks as large ones: the size is a random power of two, and something less.
    const bytes = Math.max(1, Math.min(100_000, (1 << (random >> 8) % 18) - ((random >> 4) % 3)));
    const address = heap.asignar(bytes);
    const last = address + (Math.max(bytes, 4) & ~3) - 4;
    words()[address / 4] = mine;
    words()[last / 4] = mine;
    kept.push({ address, last });
    if (kept.length > KEPT) give(kept.splice(random % kept.length, 1)[0]);
  }
  kept.forEach(give);
  return foreign;
}

test("no block is in the hands of two threads, whatever its size", async () => {
  const THREADS = 4;
  const memory = emptyHeap();
  prepareHeap(memory, THREADS);
  const foreign = await onThreads(memory, Array(THREADS).fill(churnEverySize), { turns: 60_000 });
  assert.deepEqual(foreign, Array(THREADS).fill(0));
});

/** Takes `count` blocks and hands each to the other thread through a ring of `data.ring`; -1 when it is done. */
function produce(heap, memory, thread, { ring, count, bytes }) {
  const SLOTS = ring.length - 2;
  for (let index = 0; index < count; index++) {
    while (index - Atomics.load(ring, 1) >= SLOTS) Atomics.wait(ring, 1, index - SLOTS, 1);
    ring[2 + (index % SLOTS)] = heap.asignar(bytes);
    Atomics.store(ring, 0, index + 1);
    Atomics.notify(ring, 0);
  }
}
/** Gives back each block the other thread took. */
function consume(heap, memory, thread, { ring, count }) {
  const SLOTS = ring.length - 2;
  for (let index = 0; index < count; index++) {
    while (Atomics.load(ring, 0) <= index) Atomics.wait(ring, 0, index, 1);
    heap.liberar(ring[2 + (index % SLOTS)]);
    Atomics.store(ring, 1, index + 1);
    Atomics.notify(ring, 1);
  }
}

test("memory taken by one thread and given back by another goes round without growing", async () => {
  const BYTES = 1000;
  const SLOTS = 100;
  const COUNT = 60_000;
  const memory = emptyHeap();
  prepareHeap(memory, 2);
  const before = heapEnd(memory);
  await onThreads(memory, [produce, consume], { ring: new Int32Array(new SharedArrayBuffer(4 * (SLOTS + 2))), count: COUNT, bytes: BYTES });
  // The blocks in the ring, and two batches at most in the hands of each thread and one on its way.
  const most = SLOTS * (1024 + BLOCK_HEADER_BYTES) + 6 * (BATCH_BYTES + MOST_BLOCKS_IN_A_BATCH * BLOCK_HEADER_BYTES);
  assert.ok(heapEnd(memory) - before <= most, `it grew by ${heapEnd(memory) - before} bytes, over ${most}`);
});

test("after a burst a thread keeps less than two batches, and the rest serves the others", () => {
  const BYTES = 100;
  const BLOCKS = 10_000;
  const BLOCK_BYTES = 128 + BLOCK_HEADER_BYTES;
  const memory = emptyHeap();
  prepareHeap(memory, 2);
  const [first, second] = [heapInstance(memory), heapInstance(memory)];
  first.use_thread_table(0);
  second.use_thread_table(1);
  const burst = (heap, count) => Array.from({ length: count }, () => heap.asignar(BYTES));
  burst(first, BLOCKS).forEach((address) => first.liberar(address));
  const after = heapEnd(memory);
  assert.ok(after > BLOCKS * BLOCK_BYTES);
  assert.equal(new Set(burst(second, BLOCKS)).size, BLOCKS);
  const grown = (heapEnd(memory) - after) / BLOCK_BYTES;
  assert.ok(grown <= 2 * MOST_BLOCKS_IN_A_BATCH, `${grown} blocks were kept from it`);
});

test("a thread with blocks of its own waits for no other", async () => {
  // The lock is held by nobody who will let it go: whoever asks for it sleeps for ever.
  const LOCKED = 1;
  const memory = emptyHeap();
  prepareHeap(memory, 1);
  const work = (heap, memory, thread, { lock, locked }) => {
    heap.liberar(heap.asignar(100));
    Atomics.store(new Int32Array(memory.buffer), lock / 4, locked);
    for (let turn = 0; turn < 10_000; turn++) heap.liberar(heap.asignar(100));
    return "done";
  };
  assert.deepEqual(await onThreads(memory, [work], { lock: HEAP_LOCK, locked: LOCKED }), ["done"]);
});

test("the next Run over the same memory uses the blocks the last one's threads kept", () => {
  const THREADS = 3;
  const run = (memory, threads) => {
    // What the coordinator takes before the Run starts, and what each thread takes; every block given back.
    const coordinator = heapInstance(memory);
    coordinator.liberar(coordinator.asignar(500));
    coordinator.prepare_thread_tables(threads);
    coordinator.liberar(coordinator.asignar(500));
    for (let thread = 0; thread < threads; thread++) {
      const heap = heapInstance(memory);
      heap.use_thread_table(thread);
      const taken = [10, 100, 1000, 10_000, 100_000].map((bytes) => heap.asignar(bytes));
      taken.forEach((address) => heap.liberar(address));
    }
  };
  const memory = emptyHeap();
  run(memory, THREADS);
  const after = heapEnd(memory);
  for (let again = 0; again < 100; again++) run(memory, THREADS);
  assert.equal(heapEnd(memory), after);
  // With more threads the former ones keep what they had: it ends where a memory that had them all from the first Run does.
  const withAllFromTheStart = emptyHeap();
  run(withAllFromTheStart, THREADS + 2);
  run(memory, THREADS + 2);
  assert.equal(heapEnd(memory), heapEnd(withAllFromTheStart));
  for (let again = 0; again < 100; again++) run(memory, again % 2 ? THREADS : THREADS + 2);
  assert.equal(heapEnd(memory), heapEnd(withAllFromTheStart));
});

test("a memory that cannot grow is said, and the lock is let go", () => {
  const PAGES = 16;
  const memory = emptyHeap(PAGES);
  const heap = prepareHeap(memory, 1);
  assert.throws(() => heap.asignar(PAGES * 65536), WebAssembly.RuntimeError);
  assert.equal(new DataView(memory.buffer).getInt32(HEAP_LOCK, true), 0);
  assert.ok(heap.asignar(1000) > 0, "what fits is still given");
  assert.throws(() => heap.asignar(0x80000001), WebAssembly.RuntimeError, "more than any block holds");
});

test("an array whose bytes do not fit in 32 bits is not given a small block", () => {
  const CELL = 1024;
  const ELEMENTS = 2 ** 29; // of 8 bytes each: 4 GB, 0 in 32 bits
  const memory = emptyHeap(16);
  const heap = prepareHeap(memory, 1);
  assert.throws(() => heap.nuevo_array(CELL, ELEMENTS, 8, 0), WebAssembly.RuntimeError);
  assert.throws(() => heap.nuevo_array(CELL, -1, 1, 0), WebAssembly.RuntimeError, "a count that wrapped");
  assert.equal(new DataView(memory.buffer).getInt32(CELL, true), 0, "the cell is as it was");
});

test("the elements of a 2D array and those of joined arrays are counted without wrapping (issue #2)", () => {
  const heap = prepareHeap(emptyHeap(16), 1);
  const MOST_ELEMENTS = 2 ** 31 - 1;
  assert.equal(heap.count_of_sizes(3, 4), 12);
  assert.equal(heap.count_of_sizes(MOST_ELEMENTS, 1), MOST_ELEMENTS);
  assert.equal(heap.count_of_sizes(0, MOST_ELEMENTS), 0);
  assert.throws(() => heap.count_of_sizes(65536, 65536), WebAssembly.RuntimeError, "0 in 32 bits");
  assert.throws(() => heap.count_of_sizes(65536, 32768), WebAssembly.RuntimeError, "negative in 32 bits");
  assert.throws(() => heap.count_of_sizes(-1, 0), WebAssembly.RuntimeError, "a size that already wrapped");
  assert.equal(heap.add_counts(MOST_ELEMENTS, 0), MOST_ELEMENTS);
  assert.throws(() => heap.add_counts(2 ** 30, 2 ** 30), WebAssembly.RuntimeError, "negative in 32 bits");
});

/** An OVI that makes a U8 array with `sizes` by Initialize Array, then what `body` adds; its indicator is an I32. */
const initializedArray = (sizes, body) => compilar(buildOVI(CAT, (b) => {
  b.node("element", "num-const", { type: "u8", value: 7 });
  b.node("array", "initialize-array", { dims: sizes.length });
  b.wire("element.result", "array.element");
  sizes.forEach((size, dimension) => {
    b.node(`size${dimension}`, "num-const", { type: "i32", value: size });
    b.wire(`size${dimension}.result`, dimension === 0 ? "array.size" : `array.size-${dimension}`);
  });
  b.node("out", "indicator", { type: "i32" });
  body(b);
}).g, CAT);

/** Runs it with at most 64 MB: enough for the arrays that go in, and no more taken from the computer. */
const runInLittleMemory = (compiled) => ejecutar(compiled, {}, { maximumPages: 1024 });

test("Initialize Array of 65536 x 65536 is out of memory, never an array with no elements behind it (issue #2)", async () => {
  const compiled = initializedArray([65536, 65536], (b) => {
    b.node("sizes", "array-size");
    b.wire("array.result", "sizes.array");
    b.node("first", "index-array");
    b.wire("sizes.size", "first.array");
    b.wire("first.element", "out.value");
  });
  await assert.rejects(runInLittleMemory(compiled), OUT_OF_MEMORY);
});

test("Build Array of so many copies of an array that their count wraps is out of memory (issue #2)", async () => {
  const COPIES = 256; // of 2^24 elements each: 2^32, 0 in 32 bits
  const compiled = initializedArray([2 ** 24], (b) => {
    b.node("joined", "build-array", { inputs: COPIES, concatenate: true });
    for (let input = 0; input < COPIES; input++) b.wire("array.result", `joined.element-${input}`);
    b.node("size", "array-size");
    b.wire("joined.result", "size.array");
    b.wire("size.size", "out.value");
  });
  await assert.rejects(runInLittleMemory(compiled), OUT_OF_MEMORY);
});

/** Keeps and lets go of one block again and again, then lets go of the one it was given: how many times it was the last. */
function keepAndLetGo(heap, memory, thread, { address, times }) {
  let last = 0;
  for (let turn = 0; turn < times; turn++) {
    heap.retain(address);
    last += heap.release(address);
  }
  return last + heap.release(address);
}

test("of the threads that share a counted block, exactly one is the last to let it go", async () => {
  const [THREADS, TIMES, ADDRESS] = [4, 200_000, 1024];
  const memory = emptyHeap();
  const heap = prepareHeap(memory, THREADS);
  new DataView(memory.buffer).setInt32(ADDRESS, THREADS, true);
  const last = await onThreads(memory, Array(THREADS).fill(keepAndLetGo), { address: ADDRESS, times: TIMES });
  assert.equal(last.reduce((sum, times) => sum + times, 0), 1);
  assert.equal(heap.count_of(ADDRESS), 0);
});

/** `loops` loops at once that turn `turns` numbers into text and give the sum of its lengths. */
function textLoops(loops, turns) {
  const ovi = buildOVI(CAT, (b) => {
    for (let loop = 0; loop < loops; loop++) {
      const inside = `loop${loop}`;
      b.loop(inside, "for-loop");
      b.node(`turns${loop}`, "num-const", { type: "i32", value: turns });
      b.wire(`turns${loop}.result`, `${inside}:N.count`);
      b.node(`text${loop}`, "number-to-decimal-string", null, inside);
      b.wire(`${inside}:i.i`, `text${loop}.number`);
      b.node(`length${loop}`, "string-length", null, inside);
      b.wire(`text${loop}.decimal-integer-string`, `length${loop}.string`);
      b.shiftRegister(`sum${loop}`, inside);
      b.node(`zero${loop}`, "num-const", { type: "i32", value: 0 });
      b.wire(`zero${loop}.result`, `sum${loop}.left.init`);
      b.node(`add${loop}`, "add", null, inside);
      b.wire(`sum${loop}.left.value`, `add${loop}.a`);
      b.wire(`length${loop}.length`, `add${loop}.b`);
      b.wire(`add${loop}.result`, `sum${loop}.right.value`);
      b.node(`out${loop}`, "indicator", { type: "i32" });
      b.wire(`sum${loop}.right.result`, `out${loop}.value`);
    }
  });
  const compiled = compilar(ovi.g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  return { compiled, shown: Array.from({ length: loops }, (_, loop) => ovi.id[`out${loop}`]) };
}

/** The end of the heap after each of 20 Runs of an OVI that stays loaded, on `threads` threads of a pool, or on this one with none. */
async function heapEnds(threads) {
  const [LOOPS, TURNS] = [4, 3000];
  const { compiled, shown } = textLoops(LOOPS, TURNS);
  const lengths = Array.from({ length: TURNS }, (_, turn) => String(turn).length).reduce((sum, length) => sum + length, 0);
  const pool = threads ? createNodePool(threads) : null;
  const state = {};
  const ends = [];
  try {
    for (let run = 0; run < 20; run++) {
      const written = await ejecutar(compiled, {}, { estado: state, ...(pool && { poolPorts: pool.connect() }) });
      assert.deepEqual(shown.map((id) => written[id]), Array(LOOPS).fill(lengths));
      ends.push(new DataView(Uint8Array.from(state.memory instanceof Uint8Array ? state.memory : new Uint8Array(state.memory.buffer ?? state.memory)).buffer).getUint32(4, true));
    }
  } finally {
    pool?.close();
  }
  return ends;
}

test("an OVI that stays loaded takes no more memory at its twentieth Run than at its third", async () => {
  const ends = await heapEnds(0);
  assert.equal(ends.at(-1), ends[2], `it grows: ${ends}`);
});

test("on a pool it may take what each thread keeps for itself, once, and no more", async () => {
  const THREADS = 4;
  const ends = await heapEnds(THREADS);
  // Which thread runs which loop changes from Run to Run, and more so under load: each may take its first batches of these sizes late, in any Run.
  const late = ends.at(-1) - ends[2];
  assert.ok(late <= THREADS * 4 * (BATCH_BYTES + MOST_BLOCKS_IN_A_BATCH * BLOCK_HEADER_BYTES), `it grew by ${late} bytes: ${ends}`);
});

/** A loop that joins a string to itself 30 times: 16 GB at its end. */
function doublingString() {
  const ovi = buildOVI(CAT, (b) => {
    b.loop("loop", "for-loop");
    b.node("turns", "num-const", { type: "i32", value: 30 });
    b.wire("turns.result", "loop:N.count");
    b.node("start", "str-const", { value: "0123456789abcdef" });
    b.shiftRegister("kept", "loop");
    b.wire("start.result", "kept.left.init");
    b.node("join", "concatenate-strings", null, "loop");
    b.wire("kept.left.value", "join.string-0");
    b.wire("kept.left.value", "join.string-1");
    b.wire("join.concatenated-string", "kept.right.value");
    b.node("length", "string-length");
    b.wire("kept.right.result", "length.string");
    b.node("out", "indicator", { type: "i32" });
    b.wire("length.length", "out.value");
  });
  return compilar(ovi.g, CAT);
}

for (const threads of [1, 2]) {
  test(`a Run that needs more memory than there is ends saying so, on ${threads} thread(s)`, async () => {
    const MAXIMUM = 512; // 32 MB, so that the test takes no more from the computer
    const pool = threads > 1 ? createNodePool(threads) : null;
    try {
      await assert.rejects(ejecutar(doublingString(), {}, { maximumPages: MAXIMUM, ...(pool ? { poolPorts: pool.connect() } : {}) }), OUT_OF_MEMORY);
    } finally {
      pool?.close();
    }
  });
}
