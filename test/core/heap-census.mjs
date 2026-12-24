// Counts the blocks of a Run's heap that are in use, from its memory once it is over (DT-148): every block between the heap's
// start and its end, less the free ones, which the threads' tables and the shared store hold. A Run that keeps the same values
// has the same blocks in use whatever it did before, so one forgotten shows, and one given back twice is found in two chains.

import assert from "node:assert/strict";

// The memory map of core/compiler/heap.ts.
const [HEAP_END, SHARED_BATCHES, THREAD_TABLES, THREAD_TABLE_COUNT, COORDINATOR_TABLE] = [4, 8, 8, 12, 16];
const [SMALLEST_CLASS, LARGEST_KEPT_CLASS, LARGEST_CLASS] = [4, 14, 31];
const [BLOCK_HEADER_BYTES, NEXT_BATCH, TABLE_BYTES, ENTRY_BYTES, ENTRY_COUNT] = [4, 4, 128, 8, 4];

/** Where the heap of `compiled` starts: the end of the heap that the module's data writes. */
const heapStartOf = (compiled) => {
  const segment = compiled.modulo.datos.find(({ desde }) => desde === HEAP_END);
  return new DataView(segment.bytes.buffer, segment.bytes.byteOffset).getUint32(0, true);
};

/** The addresses of the blocks in use in `memory` (a DataView), after a Run of `compiled`. */
export function blocksInUse(compiled, memory) {
  const word = (address) => memory.getUint32(address, true);
  const blocks = new Set();
  for (let at = heapStartOf(compiled); at < word(HEAP_END); ) {
    if (at === word(COORDINATOR_TABLE)) {
      at += TABLE_BYTES;
      continue;
    }
    const sizeClass = word(at);
    assert.ok(sizeClass >= SMALLEST_CLASS && sizeClass <= LARGEST_CLASS, `the block at ${at} has no size: ${sizeClass}`);
    blocks.add(at + BLOCK_HEADER_BYTES);
    at += BLOCK_HEADER_BYTES + 2 ** sizeClass;
  }
  const takeFree = (block) => assert.ok(blocks.delete(block), `the block at ${block} was given back twice, or is none`);
  const takeChain = (first) => {
    let count = 0;
    for (let block = first; block; block = word(block), count++) takeFree(block);
    return count;
  };
  for (let sizeClass = SMALLEST_CLASS; sizeClass <= LARGEST_CLASS; sizeClass++) {
    for (let batch = word(SHARED_BATCHES + 4 * sizeClass); batch; batch = word(batch + NEXT_BATCH)) sizeClass <= LARGEST_KEPT_CLASS ? takeChain(batch) : takeFree(batch);
  }
  const tables = [word(COORDINATOR_TABLE), ...Array.from({ length: word(THREAD_TABLE_COUNT) }, (_, thread) => word(THREAD_TABLES) + thread * TABLE_BYTES)].filter(Boolean);
  for (const table of tables) {
    for (let sizeClass = SMALLEST_CLASS; sizeClass <= LARGEST_KEPT_CLASS; sizeClass++) {
      const entry = table + (sizeClass - SMALLEST_CLASS) * ENTRY_BYTES;
      assert.equal(takeChain(word(entry)), word(entry + ENTRY_COUNT), "a thread's table counts its free blocks");
    }
  }
  return blocks;
}
