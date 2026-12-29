// The memory another thread has grown (DT-148, amendment of 2026-12-29). An engine may tell the other threads of a shared memory's
// new size a little later, V8 at each one's next pause; until then a thread's atomic instructions, memory.copy and memory.fill trap
// past the size it knows, though the memory is there. So whoever may have just been given a block of another thread looks first:
// the locks once they are in (linear-memory.ts) and a clump before it runs (pool-scheduler.ts).

import { ins } from "./instructions.ts";
import { HEAP_END } from "./memory-map.ts";
import type { Instruction } from "./wasm-encoder.ts";

const PAGE_BYTES_LOG2 = 16;

/**
 * When the heap ends past the memory this thread knows, asks for no more pages: growing by zero brings its size up to date. The
 * heap's end was written before the block was handed over, so whoever has the block sees it.
 */
export const seeGrownMemory: readonly Instruction[] = [
  ins("i32.const", HEAP_END), ins("i32.load"), ins("i32.const", 1), ins("i32.sub"), ins("i32.const", PAGE_BYTES_LOG2), ins("i32.shr_u"), ins("memory.size"), ins("i32.ge_u"),
  ins("if"), ins("i32.const", 0), ins("memory.grow"), ins("drop"), ins("end"),
];
