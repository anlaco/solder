// The heap of a Run, for several threads (DT-042, DT-148). Each thread keeps free blocks of its own, by size class, and takes
// and gives them back with no lock and no atomic; when it has none, or two batches, it exchanges a whole batch with a store
// that all share, and only that takes the heap's lock. The design is tcmalloc's per-thread caches, reduced to what a Run needs.
//
// A block carries 4 bytes before it with its class c: it holds 2^c bytes. A free block keeps in its first word the next one of
// its chain, and the first block of a batch in the shared store keeps in its second word the next batch: a block holds at least 16
// bytes, so both fit.
//
// What a thread keeps is in its *table*, in the memory and not in the instance: an OVI that stays loaded keeps its memory from
// one Run to the next (DT-045), with new instances, and what only an instance knew would be lost at every Run. `prepare_run`
// makes sure there is a table for each thread and `run_thread` takes its own; until then, and always in the coordinator of a pool,
// an instance uses the coordinator's.

import type { Instruction, ValueType } from "./wasm-encoder.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import { ins } from "./instructions.ts";

// ——— The words of the memory map that are the heap's (linear-memory.ts) ———
/** Where the heap ends. */
export const HEAP_END = 4;
/** The first batch of each size class in the shared store: 32 words, one a class. */
export const SHARED_BATCHES = 8;
/** The lock of the shared store and of the heap's end. */
export const HEAP_LOCK = SHARED_BATCHES + 32 * 4;
// No block is under 16 bytes, so the words of classes 0 to 3 are never a batch's.
/** The address of the pool threads' tables, one after another. */
const THREAD_TABLES = SHARED_BATCHES;
const THREAD_TABLE_COUNT = SHARED_BATCHES + 4;
/** The address of the coordinator's table. */
const COORDINATOR_TABLE = SHARED_BATCHES + 8;
/** Not 0 once the memory could not grow: why the Run then failed (read by both hosts). */
export const MEMORY_FULL = SHARED_BATCHES + 12;

// ——— Sizes ———
const SMALLEST_CLASS = 4;
const SMALLEST_BLOCK_BYTES = 1 << SMALLEST_CLASS;
const LARGEST_CLASS = 31;
/** The largest class a thread keeps, of 16 kB: above, a copy costs more than the lock, and a thread would keep too much. */
const LARGEST_KEPT_CLASS = 14;
/** A batch is as many blocks as make 16 kB, and no more than these. */
const MOST_BLOCKS_IN_A_BATCH = 64;
const CLASS_OF_A_FULL_BATCH = 8; // 64 blocks of 256 bytes are 16 kB
const BLOCK_HEADER_BYTES = 4;
const NEXT_BATCH = 4;
const PAGE_BYTES_LOG2 = 16;

// ——— A thread's table: for each class it keeps, its first free block and how many it has; then its library stack ———
const ENTRY_BYTES_LOG2 = 3;
const ENTRY = { first: 0, count: 4 };
const LIBRARY_STACK = (LARGEST_KEPT_CLASS - SMALLEST_CLASS + 1) << ENTRY_BYTES_LOG2;
/** Two lines of cache, so that a thread's table shares none with another's. */
const TABLE_BYTES = 128;

const get = (local: number): Instruction => ins("local.get", local);
const set = (local: number): Instruction => ins("local.set", local);
const tee = (local: number): Instruction => ins("local.tee", local);
const k = (value: number): Instruction => ins("i32.const", value);
const add = ins("i32.add");
const ifThen = (condition: Instruction[], then: Instruction[]): Instruction[] => [...condition, ins("if"), ...then, ins("end")];

/** What the heap's functions need of the module: the others by name, and the global with the address of the thread's table. */
export interface HeapContext {
  call(name: string): Instruction;
  threadTable: number;
}

const heapFunction = (nombre: string, params: ValueType[], results: ValueType[], locales: ValueType[], cuerpo: Instruction[]): RuntimeFunction => ({ nombre, params, results, locales, cuerpo });

const locked = ({ call }: HeapContext, body: Instruction[]): Instruction[] => [k(HEAP_LOCK), call("lock"), ...body, k(HEAP_LOCK), call("unlock")];

/** Leaves how many blocks a batch of the class in the local `sizeClass` has; one, for a class that no thread keeps. */
const blocksInABatch = (sizeClass: number): Instruction[] => [
  k(MOST_BLOCKS_IN_A_BATCH), k(1), k(LARGEST_KEPT_CLASS), get(sizeClass), ins("i32.sub"), ins("i32.shl"), get(sizeClass), k(CLASS_OF_A_FULL_BATCH), ins("i32.le_u"), ins("select"),
  k(1), get(sizeClass), k(LARGEST_KEPT_CLASS), ins("i32.le_u"), ins("select"),
];

/** Leaves the address of the word of the shared store for the class in the local `sizeClass`. */
const sharedBatches = (sizeClass: number): Instruction[] => [get(sizeClass), k(2), ins("i32.shl"), k(SHARED_BATCHES), add];

/** Leaves the address of this thread's entry for the class in the local `sizeClass`. */
const entryOf = ({ call }: HeapContext, sizeClass: number): Instruction[] => [call("thread_table"), get(sizeClass), k(SMALLEST_CLASS), ins("i32.sub"), k(ENTRY_BYTES_LOG2), ins("i32.shl"), add];

/** memory_full(): the memory cannot grow. The Run fails, and the word says why. */
const memoryFull = (): RuntimeFunction => heapFunction("memory_full", [], [], [], [k(MEMORY_FULL), k(1), ins("i32.atomic.store"), ins("unreachable")]);

/** fresh_bytes(bytes) → the address of that many bytes past the heap's end, never used before, so all zero. */
function freshBytes(context: HeapContext): RuntimeFunction {
  const [BYTES, ADDRESS, END, MISSING, FULL] = [0, 1, 2, 3, 4];
  const pastTheAddresses = [get(END), ins("i64.const", 32n), ins("i64.shr_u"), ins("i64.eqz"), ins("i32.eqz")];
  const cannotGrow = [get(MISSING), ins("i64.const", 0xffffn), ins("i64.add"), ins("i64.const", BigInt(PAGE_BYTES_LOG2)), ins("i64.shr_u"), ins("i32.wrap_i64"), ins("memory.grow"), k(-1), ins("i32.eq")];
  return heapFunction("fresh_bytes", ["i32"], ["i32"], ["i32", "i64", "i64", "i32"], [
    ...locked(context, [
      k(HEAP_END), ins("i32.load"), tee(ADDRESS), ins("i64.extend_i32_u"), get(BYTES), ins("i64.extend_i32_u"), ins("i64.add"), set(END),
      get(END), ins("memory.size"), ins("i64.extend_i32_u"), ins("i64.const", BigInt(PAGE_BYTES_LOG2)), ins("i64.shl"), ins("i64.sub"), set(MISSING),
      ...pastTheAddresses, set(FULL),
      ...ifThen([get(FULL), ins("i32.eqz"), get(MISSING), ins("i64.const", 0n), ins("i64.gt_s"), ins("i32.and")], [...cannotGrow, set(FULL)]),
      ...ifThen([get(FULL), ins("i32.eqz")], [k(HEAP_END), get(END), ins("i32.wrap_i64"), ins("i32.store")]),
    ]),
    // Only now that the lock is let go: the other threads have to be able to end.
    ...ifThen([get(FULL)], [context.call("memory_full")]),
    get(ADDRESS),
  ]);
}

/** take_batch(class) → the first block of a chain of one batch: one of the shared store, or cut from the heap's end. */
function takeBatch(context: HeapContext): RuntimeFunction {
  const [CLASS, FIRST, LEFT, STEP, BLOCK] = [0, 1, 2, 3, 4];
  return heapFunction("take_batch", ["i32"], ["i32"], ["i32", "i32", "i32", "i32"], [
    ...locked(context, ifThen([...sharedBatches(CLASS), ins("i32.load"), tee(FIRST)], [...sharedBatches(CLASS), get(FIRST), ins("i32.load", NEXT_BATCH), ins("i32.store")])),
    ...ifThen([get(FIRST)], [get(FIRST), ins("return")]),
    ...blocksInABatch(CLASS), set(LEFT),
    k(1), get(CLASS), ins("i32.shl"), k(BLOCK_HEADER_BYTES), add, set(STEP),
    get(LEFT), get(STEP), ins("i32.mul"), context.call("fresh_bytes"), k(BLOCK_HEADER_BYTES), add, tee(FIRST), set(BLOCK),
    // Each block's class, and the next one in its first word; the last one's stays at zero.
    ins("loop"),
    get(BLOCK), k(BLOCK_HEADER_BYTES), ins("i32.sub"), get(CLASS), ins("i32.store"),
    ...ifThen([get(LEFT), k(1), ins("i32.sub"), tee(LEFT)], [get(BLOCK), get(BLOCK), get(STEP), add, tee(BLOCK), ins("i32.store"), ins("br", 1)]),
    ins("end"),
    get(FIRST),
  ]);
}

/** give_batch(class, first): the chain of one batch that starts at `first`, to the shared store. */
function giveBatch(context: HeapContext): RuntimeFunction {
  const [CLASS, FIRST] = [0, 1];
  return heapFunction("give_batch", ["i32", "i32"], [], [], locked(context, [get(FIRST), ...sharedBatches(CLASS), ins("i32.load"), ins("i32.store", NEXT_BATCH), ...sharedBatches(CLASS), get(FIRST), ins("i32.store")]));
}

/** give_back(class, entry): one batch of the thread's blocks, the last it was given, to the shared store. */
function giveBack(context: HeapContext): RuntimeFunction {
  const [CLASS, ENTRY_ADDRESS, FIRST, LAST, LEFT] = [0, 1, 2, 3, 4];
  return heapFunction("give_back", ["i32", "i32"], [], ["i32", "i32", "i32"], [
    get(ENTRY_ADDRESS), ins("i32.load", ENTRY.first), tee(FIRST), set(LAST),
    ...blocksInABatch(CLASS), set(LEFT),
    get(ENTRY_ADDRESS), get(ENTRY_ADDRESS), ins("i32.load", ENTRY.count), get(LEFT), ins("i32.sub"), ins("i32.store", ENTRY.count),
    ins("loop"),
    ...ifThen([get(LEFT), k(1), ins("i32.sub"), tee(LEFT)], [get(LAST), ins("i32.load"), set(LAST), ins("br", 1)]),
    ins("end"),
    get(ENTRY_ADDRESS), get(LAST), ins("i32.load"), ins("i32.store", ENTRY.first),
    get(LAST), k(0), ins("i32.store"),
    get(CLASS), get(FIRST), context.call("give_batch"),
  ]);
}

/** asignar(bytes) → a block where they fit: one of the thread's own, taking a batch when it has none of that class. */
function allocate(context: HeapContext): RuntimeFunction {
  const [BYTES, CLASS, ENTRY_ADDRESS, BLOCK] = [0, 1, 2, 3];
  return heapFunction("asignar", ["i32"], ["i32"], ["i32", "i32", "i32"], [
    // class = 32 - clz(max(bytes, 16) - 1)
    k(32), get(BYTES), k(SMALLEST_BLOCK_BYTES), get(BYTES), k(SMALLEST_BLOCK_BYTES), ins("i32.gt_u"), ins("select"), k(1), ins("i32.sub"), ins("i32.clz"), ins("i32.sub"), set(CLASS),
    ...ifThen([get(CLASS), k(LARGEST_KEPT_CLASS), ins("i32.gt_u")], [
      ...ifThen([get(CLASS), k(LARGEST_CLASS), ins("i32.gt_u")], [context.call("memory_full")]),
      get(CLASS), context.call("take_batch"), ins("return"),
    ]),
    ...ifThen([...entryOf(context, CLASS), tee(ENTRY_ADDRESS), ins("i32.load", ENTRY.first), tee(BLOCK), ins("i32.eqz")], [
      get(CLASS), context.call("take_batch"), set(BLOCK),
      get(ENTRY_ADDRESS), ...blocksInABatch(CLASS), ins("i32.store", ENTRY.count),
    ]),
    get(ENTRY_ADDRESS), get(BLOCK), ins("i32.load"), ins("i32.store", ENTRY.first),
    get(ENTRY_ADDRESS), get(ENTRY_ADDRESS), ins("i32.load", ENTRY.count), k(1), ins("i32.sub"), ins("i32.store", ENTRY.count),
    get(BLOCK),
  ]);
}

/** liberar(address): the block goes to the thread's own, whoever took it; two batches of a class are one too many. */
function free(context: HeapContext): RuntimeFunction {
  const [BLOCK, CLASS, ENTRY_ADDRESS, COUNT] = [0, 1, 2, 3];
  return heapFunction("liberar", ["i32"], [], ["i32", "i32", "i32"], [
    ...ifThen([get(BLOCK), ins("i32.eqz")], [ins("return")]),
    ...ifThen([get(BLOCK), k(BLOCK_HEADER_BYTES), ins("i32.sub"), ins("i32.load"), tee(CLASS), k(LARGEST_KEPT_CLASS), ins("i32.gt_u")], [get(CLASS), get(BLOCK), context.call("give_batch"), ins("return")]),
    get(BLOCK), ...entryOf(context, CLASS), tee(ENTRY_ADDRESS), ins("i32.load", ENTRY.first), ins("i32.store"),
    get(ENTRY_ADDRESS), get(BLOCK), ins("i32.store", ENTRY.first),
    get(ENTRY_ADDRESS), get(ENTRY_ADDRESS), ins("i32.load", ENTRY.count), k(1), add, tee(COUNT), ins("i32.store", ENTRY.count),
    ...ifThen([get(COUNT), ...blocksInABatch(CLASS), k(1), ins("i32.shl"), ins("i32.ge_u")], [get(CLASS), get(ENTRY_ADDRESS), context.call("give_back")]),
  ]);
}

/** thread_table() → this thread's table; the coordinator's, made the first time, when it is no thread of the pool. */
const threadTable = ({ call, threadTable: table }: HeapContext): RuntimeFunction => heapFunction("thread_table", [], ["i32"], [], [
  ...ifThen([ins("global.get", table)], [ins("global.get", table), ins("return")]),
  // One instance at a time is the coordinator, so nobody else makes it.
  ...ifThen([k(COORDINATOR_TABLE), ins("i32.load"), ins("i32.eqz")], [k(COORDINATOR_TABLE), k(TABLE_BYTES), call("fresh_bytes"), ins("i32.store")]),
  k(COORDINATOR_TABLE), ins("i32.load"),
]);

/** prepare_thread_tables(threads): a table for each thread of the Run that starts, those of former Runs with what they had. */
function prepareThreadTables({ call }: HeapContext): RuntimeFunction {
  const [THREADS, TABLES, BYTES_KEPT] = [0, 1, 2];
  return heapFunction("prepare_thread_tables", ["i32"], [], ["i32", "i32"], [
    k(MEMORY_FULL), k(0), ins("i32.store"),
    k(THREAD_TABLE_COUNT), ins("i32.load"), k(TABLE_BYTES), ins("i32.mul"), set(BYTES_KEPT),
    ...ifThen([get(THREADS), k(THREAD_TABLE_COUNT), ins("i32.load"), ins("i32.gt_u")], [
      get(THREADS), k(TABLE_BYTES), ins("i32.mul"), call("asignar"), set(TABLES),
      get(TABLES), k(0), get(THREADS), k(TABLE_BYTES), ins("i32.mul"), ins("memory.fill"),
      get(TABLES), k(THREAD_TABLES), ins("i32.load"), get(BYTES_KEPT), ins("memory.copy"),
      k(THREAD_TABLES), ins("i32.load"), call("liberar"),
      k(THREAD_TABLES), get(TABLES), ins("i32.store"),
      k(THREAD_TABLE_COUNT), get(THREADS), ins("i32.store"),
    ]),
  ]);
}

/** use_thread_table(thread): this instance is that thread of the pool from now on. */
const useThreadTable = ({ threadTable: table }: HeapContext): RuntimeFunction =>
  heapFunction("use_thread_table", ["i32"], [], [], [k(THREAD_TABLES), ins("i32.load"), get(0), k(TABLE_BYTES), ins("i32.mul"), add, ins("global.set", table)]);

/** library_stack(bytes) → the runtime library's stack of this thread, taken once and kept in its table for the next Runs. */
function libraryStack({ call }: HeapContext): RuntimeFunction {
  const [BYTES, TABLE] = [0, 1];
  return heapFunction("library_stack", ["i32"], ["i32"], ["i32"], [
    ...ifThen([call("thread_table"), tee(TABLE), ins("i32.load", LIBRARY_STACK), ins("i32.eqz")], [get(TABLE), get(BYTES), call("asignar"), ins("i32.store", LIBRARY_STACK)]),
    get(TABLE), ins("i32.load", LIBRARY_STACK),
  ]);
}

/** The heap's functions, in their order in the module. */
export const heapFunctions = (context: HeapContext): RuntimeFunction[] =>
  [allocate, free, takeBatch, giveBatch, giveBack, freshBytes, memoryFull, threadTable, prepareThreadTables, useThreadTable, libraryStack].map((make) => make(context));
