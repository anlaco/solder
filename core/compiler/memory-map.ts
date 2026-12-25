// The memory map's numbers that a host needs to run a module, apart from the code that emits one: a run thread loads this and not the compiler (each thread of each open OVI's
// pool did, 60 MB a thread, until the engine ran out of memory at the fifth OVI). It imports nothing that runs. linear-memory.ts tells the whole map.

/** Where the heap ends. */
export const HEAP_END = 4;
/** The first batch of each size class in the heap's shared store: 32 words, one a class (heap.ts). */
export const SHARED_BATCHES = 8;
/** The lock of the shared store and of the heap's end. */
export const HEAP_LOCK = SHARED_BATCHES + 32 * 4;
/** Not 0 once the memory could not grow: why the Run then failed (read by both hosts). It is a word of a class that never has a batch. */
export const MEMORY_FULL = SHARED_BATCHES + 12;
/** The header of the Run's scheduler (scheduler-layout.ts). */
export const SCHEDULER = HEAP_LOCK + 8;
export const READ_WRITE_LOCK_BYTES = 16;

// The memory of a Run, created by the host and shared by its threads (DT-063 §1). A shared memory
// must declare a maximum; this is wasm32's whole address space, the limit an OVI already had, and it
// costs only address space until the OVI grows into it.
export const SHARED_MEMORY_IMPORT = { modulo: "env", nombre: "memory" };
export const MAXIMUM_PAGES = 65536;

/** What `global_read` answers when the store holds no value for the item yet: the module then gives it the default. */
export const GLOBAL_ABSENT = 1;
