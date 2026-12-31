// The calls of a module's own functions into Solder's runtime library (DT-121), resolved when the module is assembled:
// a call names the library function (`callRuntimeLibrary`, runtime-functions.ts), and here the functions called are joined
// after the module's own, each call given its index.

import { joinLibrary } from "./library-join.ts";
import { RUNTIME_LIBRARY } from "./library/runtime-library.ts";
import { runtimeFunctionIndex } from "./runtime-functions.ts";
import type { WasmFunction } from "./compiler-shapes.ts";
import type { DataSegment, Instruction, LibraryCallTarget, ValueType } from "./wasm-encoder.ts";

/** A call to the runtime library not resolved yet. */
type LibraryCall = Instruction & { arg: LibraryCallTarget };

/** A function body whose calls into the library are resolved here. */
type Body = Pick<WasmFunction, "cuerpo">;

/** The library functions joined, their data, and the signature of a call by its function index. */
export interface LibraryCalls {
  functions: WasmFunction[];
  data: DataSegment[];
  /** The library's own table, when it needs one (library-join.ts). */
  table: (number | undefined)[] | null;
  typeAt(index: number): WasmFunction | undefined;
}

const isLibraryCall = (instruction: Instruction): instruction is LibraryCall => instruction.op === "call" && typeof instruction.arg === "object";

/** The names of the library functions the bodies call, each once, in the order first called. */
function calledNames(bodies: Body[]): string[] {
  const names = new Set<string>();
  for (const body of bodies) for (const instruction of body.cuerpo) if (isLibraryCall(instruction)) names.add(instruction.arg.library);
  return [...names];
}

/**
 * Joins the library functions `bodies` call, the first at function index `firstIndex`, and rewrites those calls to
 * their indices. `globals` gets the library's stack pointer when a joined function uses it; `typeIndex(params,
 * results)` gives a type of the module. Gives the joined functions, their data and the type of a call by its index.
 */
export function joinLibraryCalls(bodies: Body[], { firstIndex, globals, typeIndex }: { firstIndex: number; globals: ValueType[]; typeIndex: (params: ValueType[], results: ValueType[]) => number }): LibraryCalls {
  const names = calledNames(bodies);
  if (!names.length) return { functions: [], data: [], table: null, typeAt: () => undefined };
  const stackPointerGlobal = globals.push("i32") - 1;
  const joined = joinLibrary(RUNTIME_LIBRARY, names, { firstIndex, runtimeFunctionIndex, stackPointerGlobal, typeIndex });
  for (const body of bodies) {
    body.cuerpo = body.cuerpo.map((instruction): Instruction => (isLibraryCall(instruction) ? { op: "call", arg: joined.indexOf(instruction.arg.library) } : instruction));
  }
  return { functions: joined.functions, data: joined.data, table: joined.table, typeAt: (index) => joined.functions[index - firstIndex] };
}
