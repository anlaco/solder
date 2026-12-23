// The functions every compiled module carries before its OVIs' (DT-042, DT-063): the linear memory's (linear-memory.ts)
// and the scheduler's (pool-scheduler.ts), after the host imports, and how the compiler names and calls them. The
// shared memory itself is imported from the host.

import { MEMORY_FUNCTION_NAMES, funcionesMemoria } from "./linear-memory.ts";
import { NUMERIC_FUNCTIONS, NUMERIC_FUNCTION_NAMES } from "./numeric-functions.ts";
import { PANEL_FUNCTIONS, PANEL_FUNCTION_NAMES } from "./panel-functions.ts";
import { ARRAY_FUNCTION_NAMES, arrayFunctions } from "./array-functions.ts";
import { SCHEDULER_FUNCTION_NAMES, SCHEDULER_PARK_PRIMITIVES, schedulerFunctions } from "./pool-scheduler.ts";
import { HOST_IMPORTS, PARKING_IMPORT_INDICES, importIndex } from "./host-imports.ts";
import { ins } from "./instructions.ts";
import type { Instruction } from "./wasm-encoder.ts";
import { RUNTIME_LIBRARY } from "./library/runtime-library.ts";

// The memory of a Run, created by the host and shared by its threads (DT-063 §1). A shared memory
// must declare a maximum; this is wasm32's whole address space, the limit an OVI already had, and it
// costs only address space until the OVI grows into it.
export const SHARED_MEMORY_IMPORT = { modulo: "env", nombre: "memory" };
export const MAXIMUM_PAGES = 65536;
export const PAGE_BYTES = 65536;
export const pagesFor = (bytes: number): number => Math.max(1, Math.ceil(bytes / PAGE_BYTES));

// The globals of each thread (each instance of the module has its own): whether its clump is
// parking, the answer it resumes with (stackless.ts), the clump and thread it runs, and the address of
// its table of free blocks (heap.ts).
export const THREAD_GLOBALS = { parking: 0, resumeValue: 1, currentClump: 2, currentThread: 3, threadTable: 4 };
export const MEMORY_FUNCTIONS = funcionesMemoria((n: string) => HOST_IMPORTS.length + MEMORY_FUNCTION_NAMES.indexOf(n), THREAD_GLOBALS.threadTable);

// A clump takes nothing and gives nothing: its type is the first of every module.
export const CLUMP_TYPE = 0;
export const FIRST_SCHEDULER_FUNCTION = HOST_IMPORTS.length + MEMORY_FUNCTIONS.length;
const FIRST_NUMERIC_FUNCTION = FIRST_SCHEDULER_FUNCTION + SCHEDULER_FUNCTION_NAMES.length;
const FIRST_ARRAY_FUNCTION = FIRST_NUMERIC_FUNCTION + NUMERIC_FUNCTION_NAMES.length;
const FIRST_PANEL_FUNCTION = FIRST_ARRAY_FUNCTION + ARRAY_FUNCTION_NAMES.length;
/** The index of a function by name: an import, a memory function, one of the scheduler's, a numeric, an array or a panel one. */
export const runtimeFunctionIndex = (name: string): number => {
  if (MEMORY_FUNCTION_NAMES.includes(name)) return HOST_IMPORTS.length + MEMORY_FUNCTION_NAMES.indexOf(name);
  if (SCHEDULER_FUNCTION_NAMES.includes(name)) return FIRST_SCHEDULER_FUNCTION + SCHEDULER_FUNCTION_NAMES.indexOf(name);
  if (NUMERIC_FUNCTION_NAMES.includes(name)) return FIRST_NUMERIC_FUNCTION + NUMERIC_FUNCTION_NAMES.indexOf(name);
  if (ARRAY_FUNCTION_NAMES.includes(name)) return FIRST_ARRAY_FUNCTION + ARRAY_FUNCTION_NAMES.indexOf(name);
  if (PANEL_FUNCTION_NAMES.includes(name)) return FIRST_PANEL_FUNCTION + PANEL_FUNCTION_NAMES.indexOf(name);
  const index = importIndex(name);
  if (index < 0) throw new Error(`No runtime function is called "${name}".`);
  return index;
};
export const SCHEDULER = schedulerFunctions({ functionIndex: runtimeFunctionIndex, globals: THREAD_GLOBALS, clumpType: CLUMP_TYPE });
/** The functions every module has before its OVIs': the memory's, the scheduler's, the numeric, the array and the panel ones. */
export const RUNTIME_FUNCTIONS = [...MEMORY_FUNCTIONS, ...SCHEDULER, ...NUMERIC_FUNCTIONS, ...arrayFunctions(runtimeFunctionIndex), ...PANEL_FUNCTIONS];
/** The call that turns the NaN on the stack into +∞ (numeric-functions.ts). */
export const NOT_A_NUMBER_TO_INFINITY = ins("call", FIRST_NUMERIC_FUNCTION + NUMERIC_FUNCTION_NAMES.indexOf("not_a_number_to_infinity"));
export const FIRST_COMPILED_FUNCTION = HOST_IMPORTS.length + RUNTIME_FUNCTIONS.length;
export const callScheduler = (name: string): Instruction => ins("call", runtimeFunctionIndex(name));
/**
 * A call to the runtime library's function `name` (DT-121): its index is known only when the module is assembled,
 * after the OVI's own functions, so the call names it and compiler.ts resolves it.
 */
export const callRuntimeLibrary = (name: string): Instruction => ({ op: "call", arg: { library: name } });
/** A call to the function `name`: the runtime library's when it has one (DT-121), else the host's import. */
export const callByName = (name: string): Instruction => (RUNTIME_LIBRARY.exports.has(name) ? callRuntimeLibrary(name) : ins("call", importIndex(name)));
/** What may park a clump: the imports that wait for the outside and the scheduler's park primitives. */
export const PARK_PRIMITIVES = new Set([...PARKING_IMPORT_INDICES, ...SCHEDULER_PARK_PRIMITIVES.map(runtimeFunctionIndex)]);
export const callMemory = (name: string): Instruction => ins("call", HOST_IMPORTS.length + MEMORY_FUNCTION_NAMES.indexOf(name));
