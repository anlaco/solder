// Joins Solder's runtime library into a module (DT-121): the library is a WebAssembly module built from Rust
// (native/solder-library), decoded here once; the functions an OVI calls, and every function they reach, are copied
// into the module after its own, their calls, globals and types renumbered into the module's. The library's static data
// sits at a fixed address of the memory map (LIBRARY_BASE, reserved in every module), copied by the module's passive
// data only when a function is joined. Its stack pointer is a global of the module's, one per thread (each instance
// has its own), given a stack from the heap by the first call of a thread into the library.
//
// The bodies are copied as bytes: only the immediates that name a function, a global or a type are rewritten, so the
// decoder needs to know every instruction's immediates but not what it does.

import type { DataSegment, FunctionType, ValueType } from "./wasm-encoder.ts";
import type { WasmFunction } from "./compiler-shapes.ts";
import type { ByteReader, DecodedLibrary, LibraryBody, LibraryGlobal, LibraryImport, LibraryReference } from "./library-shapes.ts";

/** The library functions joined into a module: their raw bodies, the index of each name, and the data they need. */
export interface JoinedLibrary {
  functions: WasmFunction[];
  indexOf(name: string): number | undefined;
  data: DataSegment[];
  /** The library's own table, when a joined function calls through a pointer: the module's index of the function at each address, none where it is not joined. */
  table: (number | undefined)[] | null;
}

/** The library's table in the module: its addresses are numbers inside its code, so it cannot share the clumps' (table 0). */
export const LIBRARY_TABLE = 1;

/** Where the library's static data starts: right after the scheduler's header (linear-memory.ts), built in. */
export const LIBRARY_BASE = 320;
/** The stack each thread gets for the library the first time it calls into it. */
export const LIBRARY_STACK_BYTES = 64 * 1024;
/** What compiled code counts on its stack pointer being a multiple of (the WebAssembly C ABI). */
const STACK_ALIGNMENT = 16;

const SECTION = { type: 1, import: 2, function: 3, table: 4, global: 6, export: 7, element: 9, code: 10, data: 11 };
const IMPORT_KIND = { function: 0x00, table: 0x01, memory: 0x02, global: 0x03 };
const VALUE_TYPES: Record<number, ValueType> = { 0x7f: "i32", 0x7e: "i64", 0x7d: "f32", 0x7c: "f64" };

/** A reader of the library's bytes. */
function reader(bytes: Uint8Array, start = 0): ByteReader {
  let at = start;
  const uleb = () => {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = bytes[at++];
      result += (byte & 0x7f) * 2 ** shift;
      shift += 7;
    } while (byte & 0x80);
    return result;
  };
  const skipLeb = () => {
    while (bytes[at++] & 0x80);
  };
  return { uleb, skipLeb, byte: () => bytes[at++], skip: (count: number) => (at += count), get at() { return at; }, set at(value: number) { at = value; } };
}

/** Each function's type, from the type section. */
function readTypes(r: ByteReader, end: number): FunctionType[] {
  const types: FunctionType[] = [];
  for (let count = r.uleb(); count > 0; count--) {
    if (r.byte() !== 0x60) throw new Error("the runtime library has a type that is not a function's");
    const params = Array.from({ length: r.uleb() }, () => VALUE_TYPES[r.byte()]);
    const results = Array.from({ length: r.uleb() }, () => VALUE_TYPES[r.byte()]);
    types.push({ params, results });
  }
  r.at = end;
  return types;
}

const readName = (r: ByteReader, bytes: Uint8Array): string => {
  const length = r.uleb();
  const name = new TextDecoder().decode(bytes.subarray(r.at, r.at + length));
  r.skip(length);
  return name;
};

/** The library's imported functions (what it calls of the module) and its memory, which it must import. */
function readImports(r: ByteReader, bytes: Uint8Array): LibraryImport[] {
  const functions: LibraryImport[] = [];
  for (let count = r.uleb(); count > 0; count--) {
    const [module, name, kind] = [readName(r, bytes), readName(r, bytes), r.byte()];
    if (kind === IMPORT_KIND.function) functions.push({ module, name, type: r.uleb() });
    else if (kind === IMPORT_KIND.memory) skipLimits(r);
    else throw new Error(`the runtime library imports ${module}.${name}, which is neither a function nor its memory`);
  }
  return functions;
}

/** A memory's limits: its flags, its minimum and, when the flags say so, its maximum. */
function skipLimits(r: ByteReader): void {
  const HAS_MAXIMUM = 0x01;
  const flags = r.byte();
  r.skipLeb();
  if (flags & HAS_MAXIMUM) r.skipLeb();
}

/**
 * The library's globals: its stack pointer, the one mutable i32, and constants the linker exports (`__heap_base`, where
 * its static data ends), each with its value.
 */
function readGlobals(r: ByteReader): LibraryGlobal[] {
  const globals: LibraryGlobal[] = [];
  for (let count = r.uleb(); count > 0; count--) {
    const type = VALUE_TYPES[r.byte()];
    const mutable = r.byte() === 0x01;
    if (r.byte() !== 0x41) throw new Error("a global of the runtime library does not start at an i32 constant");
    const value = r.uleb();
    r.byte();
    globals.push({ type, mutable, value });
  }
  if (globals.some((global) => global.type !== "i32") || globals.filter((global) => global.mutable).length > 1) throw new Error("the runtime library may have one mutable global, its stack pointer, and i32 constants");
  return globals;
}

/** Exports by name: the function index of each. */
function readExports(r: ByteReader, bytes: Uint8Array, globalExports: Map<string, number>): Map<string, number> {
  const EXPORT_FUNCTION = 0x00;
  const EXPORT_GLOBAL = 0x03;
  const exports = new Map<string, number>();
  for (let count = r.uleb(); count > 0; count--) {
    const name = readName(r, bytes);
    const kind = r.byte();
    const index = r.uleb();
    if (kind === EXPORT_FUNCTION) exports.set(name, index);
    else if (kind === EXPORT_GLOBAL) globalExports.set(name, index);
  }
  return exports;
}

/** The table: the functions whose address is taken, from the one active segment the linker makes. */
function readElements(r: ByteReader): (number | undefined)[] {
  const table: (number | undefined)[] = [];
  for (let count = r.uleb(); count > 0; count--) {
    if (r.uleb() !== 0 || r.byte() !== 0x41) throw new Error("the runtime library's table is not filled from a constant address");
    const address = r.uleb();
    r.byte();
    for (let length = r.uleb(), place = 0; place < length; place++) table[address + place] = r.uleb();
  }
  return table;
}

/** The active data segments, at their fixed addresses. */
function readData(r: ByteReader, bytes: Uint8Array): DataSegment[] {
  const segments: DataSegment[] = [];
  for (let count = r.uleb(); count > 0; count--) {
    if (r.uleb() !== 0) throw new Error("a data segment of the runtime library is not active in memory 0");
    if (r.byte() !== 0x41) throw new Error("a data segment of the runtime library is not at a constant address");
    const address = r.uleb();
    r.byte();
    const length = r.uleb();
    segments.push({ desde: address, bytes: bytes.slice(r.at, r.at + length) });
    r.skip(length);
  }
  return segments;
}

/** Decodes the runtime library once: its types, imports, functions with their bodies, globals, exports and data. */
export function decodeLibrary(bytes: Uint8Array): DecodedLibrary {
  const r = reader(bytes, 8);
  const library: Omit<DecodedLibrary, "dataEnd" | "stackPointer"> = { types: [], imports: [], functionTypes: [], bodies: [], table: [], globals: [], exports: new Map(), globalExports: new Map(), data: [] };
  while (r.at < bytes.length) {
    const id = r.byte();
    const size = r.uleb();
    const end = r.at + size;
    if (id === SECTION.type) library.types = readTypes(r, end);
    else if (id === SECTION.import) library.imports = readImports(r, bytes);
    else if (id === SECTION.function) library.functionTypes = Array.from({ length: r.uleb() }, () => r.uleb());
    else if (id === SECTION.global) library.globals = readGlobals(r);
    else if (id === SECTION.export) library.exports = readExports(r, bytes, library.globalExports);
    else if (id === SECTION.element) library.table = readElements(r);
    else if (id === SECTION.code) library.bodies = readBodies(r, bytes);
    else if (id === SECTION.data) library.data = readData(r, bytes);
    r.at = end;
  }
  const heapBase = library.globalExports.get("__heap_base");
  if (heapBase === undefined) throw new Error("the runtime library does not export __heap_base");
  return { ...library, dataEnd: library.globals[heapBase].value, stackPointer: library.globals.findIndex((global) => global.mutable) };
}

/** Each body's bytes (its locals and code) and where its function, global and type immediates are. */
function readBodies(r: ByteReader, bytes: Uint8Array): LibraryBody[] {
  return Array.from({ length: r.uleb() }, () => {
    const size = r.uleb();
    const start = r.at;
    const end = start + size;
    for (let groups = r.uleb(); groups > 0; groups--) {
      r.skipLeb();
      r.byte();
    }
    const codeStart = r.at;
    const references = scanCode(r, end);
    r.at = end;
    return { bytes: bytes.slice(start, end), codeOffset: codeStart - start, references: references.map((reference) => ({ ...reference, at: reference.at - start, end: reference.end - start })) };
  });
}

/** What an instruction's immediate is, as far as joining needs to know. */
type ImmediateKind = "block" | "leb" | "table" | "function" | "type-and-table" | "valtypes" | "global" | "byte" | "four" | "eight";

/** The kinds of immediate an instruction has, by opcode, for those that have any (the 0xfc and 0xfe prefixes apart). */
const IMMEDIATES = new Map<number, ImmediateKind>([
  [0x02, "block"], [0x03, "block"], [0x04, "block"], [0x0c, "leb"], [0x0d, "leb"], [0x0e, "table"],
  [0x10, "function"], [0x11, "type-and-table"], [0x1c, "valtypes"],
  [0x20, "leb"], [0x21, "leb"], [0x22, "leb"], [0x23, "global"], [0x24, "global"], [0x25, "leb"], [0x26, "leb"],
  [0x3f, "byte"], [0x40, "byte"], [0x41, "leb"], [0x42, "leb"], [0x43, "four"], [0x44, "eight"], [0xd0, "byte"], [0xd2, "function"],
]);
const MEMORY_ACCESS = { first: 0x28, last: 0x3e };
/** The 0xfc instructions' immediates, by sub-opcode: none for the saturating truncations (0–7). */
const MISC_IMMEDIATES: Record<number, ImmediateKind[]> = { 8: ["leb", "byte"], 9: ["leb"], 10: ["byte", "byte"], 11: ["byte"], 12: ["leb", "leb"], 13: ["leb"], 14: ["leb", "leb"], 15: ["leb"], 16: ["leb"], 17: ["leb"] };
const ATOMIC_FENCE = 0x03;
const VALUE_TYPE_BYTES = new Set([0x7f, 0x7e, 0x7d, 0x7c, 0x7b, 0x70, 0x6f, 0x40]);

/** Reads one immediate of kind `kind`; a function, global or type one is recorded in `references`. */
function readImmediate(r: ByteReader, kind: ImmediateKind, references: LibraryReference[]): void {
  const start = r.at;
  if (kind === "leb") r.skipLeb();
  else if (kind === "byte") r.byte();
  else if (kind === "four") r.skip(4);
  else if (kind === "eight") r.skip(8);
  else if (kind === "block") VALUE_TYPE_BYTES.has(r.byte()) || (r.at--, r.skipLeb());
  else if (kind === "table") for (let count = r.uleb() + 1; count > 0; count--) r.skipLeb();
  else if (kind === "valtypes") r.skip(r.uleb());
  else if (kind === "function" || kind === "global") references.push({ kind, index: r.uleb(), at: start, end: r.at });
  else if (kind === "type-and-table") {
    references.push({ kind: "type", index: r.uleb(), at: start, end: r.at });
    const tableStart = r.at;
    references.push({ kind: "table", index: r.uleb(), at: tableStart, end: r.at });
  }
}

/** Walks a body's code to its end, recording where it names a function, a global or a type. */
function scanCode(r: ByteReader, end: number): LibraryReference[] {
  const references: LibraryReference[] = [];
  while (r.at < end) {
    const opcode = r.byte();
    const immediate = IMMEDIATES.get(opcode);
    if (immediate) readImmediate(r, immediate, references);
    else if (opcode >= MEMORY_ACCESS.first && opcode <= MEMORY_ACCESS.last) (r.skipLeb(), r.skipLeb());
    else if (opcode === 0xfc) for (const kind of MISC_IMMEDIATES[r.uleb()] ?? []) readImmediate(r, kind, references);
    else if (opcode === 0xfe) r.uleb() === ATOMIC_FENCE ? r.byte() : (r.skipLeb(), r.skipLeb());
    else if (opcode === 0xfd) throw new Error("the runtime library uses SIMD, which Solder's modules do not");
  }
  return references;
}

/**
 * The library functions `roots` reach, roots first, each once: through calls and, from a call through a pointer, every function of its type whose
 * address is taken, since which one it is only the running program knows.
 */
function reachable(library: DecodedLibrary, roots: number[]): number[] {
  const importCount = library.imports.length;
  const typeOf = (index: number): number => (index < importCount ? library.imports[index].type : library.functionTypes[index - importCount]);
  const order: number[] = [];
  const seen = new Set<number>();
  const visit = (index: number) => {
    if (index < importCount || seen.has(index)) return;
    seen.add(index);
    order.push(index);
    for (const reference of library.bodies[index - importCount].references) {
      if (reference.kind === "function") visit(reference.index);
      if (reference.kind === "type") library.table.forEach((target) => { if (target !== undefined && typeOf(target) === reference.index) visit(target); });
    }
  };
  roots.forEach(visit);
  return order;
}

const encodeUleb = (value: number): number[] => {
  const out: number[] = [];
  do {
    let byte = value & 0x7f;
    value >>>= 7;
    if (value) byte |= 0x80;
    out.push(byte);
  } while (value);
  return out;
};

/** A body with its references renumbered by `renumber(reference)`. */
function renumbered(body: LibraryBody, renumber: (reference: LibraryReference) => number): Uint8Array {
  const parts: Uint8Array[] = [];
  let from = 0;
  for (const reference of body.references) {
    parts.push(body.bytes.subarray(from, reference.at), Uint8Array.from(encodeUleb(renumber(reference))));
    from = reference.end;
  }
  parts.push(body.bytes.subarray(from));
  const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) (joined.set(part, at), (at += part.length));
  return joined;
}

/** Where the joined functions go in a module: see joinLibrary. */
interface JoinPlaces {
  firstIndex: number;
  runtimeFunctionIndex: (name: string) => number;
  stackPointerGlobal: number;
  typeIndex: (params: ValueType[], results: ValueType[]) => number;
}

/** Renumbers a reference of the library into the module: its stack pointer, a type, a runtime function or a joined one. */
function renumberer(library: DecodedLibrary, position: Map<number, number>, { runtimeFunctionIndex, stackPointerGlobal, typeIndex }: JoinPlaces) {
  return (reference: LibraryReference): number => {
    if (reference.kind === "global") {
      if (reference.index !== library.stackPointer) throw new Error("a library function reads a global other than its stack pointer");
      return stackPointerGlobal;
    }
    if (reference.kind === "table") return LIBRARY_TABLE;
    if (reference.kind === "type") return typeIndex(library.types[reference.index].params, library.types[reference.index].results);
    if (reference.index < library.imports.length) return runtimeFunctionIndex(library.imports[reference.index].name);
    const joinedIndex = position.get(reference.index);
    if (joinedIndex === undefined) throw new Error("a library function calls one that was not joined");
    return joinedIndex;
  };
}

/**
 * The library functions a module needs: for the names `names` it calls, every function they reach, renumbered to start
 * at function index `firstIndex`, the module's runtime functions found by `runtimeFunctionIndex`, its stack pointer at
 * global `stackPointerGlobal` and each type found by `typeIndex(params, results)`. Gives the functions (with raw bodies),
 * the index of each name and the data the joined functions need.
 */
export function joinLibrary(library: DecodedLibrary, names: string[], { firstIndex, runtimeFunctionIndex, stackPointerGlobal, typeIndex }: JoinPlaces): JoinedLibrary {
  const roots = names.map((name) => {
    const index = library.exports.get(name);
    if (index === undefined) throw new Error(`the runtime library has no function "${name}"`);
    return index;
  });
  const order = reachable(library, roots);
  const position = new Map(order.map((index, place) => [index, firstIndex + place]));
  const importCount = library.imports.length;
  const renumber = renumberer(library, position, { firstIndex, runtimeFunctionIndex, stackPointerGlobal, typeIndex });
  const refersTo = (kind: LibraryReference["kind"]): boolean => order.some((index) => library.bodies[index - importCount].references.some((reference) => reference.kind === kind));
  const usesStack = refersTo("global");
  const prologue = usesStack ? stackPrologue(stackPointerGlobal, runtimeFunctionIndex("library_stack")) : null;
  const functions = order.map((index): WasmFunction => {
    const type = library.types[library.functionTypes[index - importCount]];
    const body = library.bodies[index - importCount];
    const code = renumbered(body, renumber);
    const isRoot = roots.includes(index);
    return { params: type.params, results: type.results, locales: [], cuerpo: [], rawBody: prologue && isRoot ? withPrologue(code, body.codeOffset, prologue) : code };
  });
  return { functions, indexOf: (name) => position.get(library.exports.get(name) ?? -1), data: order.length ? library.data : [], table: refersTo("table") ? Array.from(library.table, (target) => (target === undefined ? undefined : position.get(target))) : null };
}

const encodeSleb = (value: number): number[] => {
  const out: number[] = [];
  for (;;) {
    const byte = value & 0x7f;
    value >>= 7;
    if ((value === 0 && !(byte & 0x40)) || (value === -1 && byte & 0x40)) return [...out, byte];
    out.push(byte | 0x80);
  }
};

/**
 * What a function the module calls in the library does first: if this thread has no library stack yet (its stack
 * pointer, a global of its own instance, is 0), ask for the one the heap keeps for it (heap.ts, `library_stack`): an
 * OVI that stays loaded has new instances at every Run. The stack grows down from its end, taken down to a multiple of 16: a
 * block of the heap is only a multiple of 4, and compiled code finds the parts of what it keeps on the stack with an `or`
 * instead of an addition, so on any other address it read and wrote other bytes and gave wrong results.
 */
function stackPrologue(stackPointerGlobal: number, libraryStack: number): Uint8Array {
  const [GLOBAL_GET, GLOBAL_SET, I32_EQZ, IF, EMPTY, I32_CONST, CALL, I32_ADD, I32_AND, END] = [0x23, 0x24, 0x45, 0x04, 0x40, 0x41, 0x10, 0x6a, 0x71, 0x0b];
  const size = encodeSleb(LIBRARY_STACK_BYTES);
  return Uint8Array.from([
    GLOBAL_GET, ...encodeUleb(stackPointerGlobal), I32_EQZ, IF, EMPTY,
    I32_CONST, ...size, CALL, ...encodeUleb(libraryStack), I32_CONST, ...size, I32_ADD, I32_CONST, ...encodeSleb(-STACK_ALIGNMENT), I32_AND, GLOBAL_SET, ...encodeUleb(stackPointerGlobal),
    END,
  ]);
}

/** A body with `prologue` before its code, after its locals. */
function withPrologue(body: Uint8Array, codeOffset: number, prologue: Uint8Array): Uint8Array {
  const joined = new Uint8Array(body.length + prologue.length);
  joined.set(body.subarray(0, codeOffset));
  joined.set(prologue, codeOffset);
  joined.set(body.subarray(codeOffset), codeOffset + prologue.length);
  return joined;
}
