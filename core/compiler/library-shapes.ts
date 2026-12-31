// The shapes of Solder's runtime library as library-join.ts decodes it (DT-121): its imports, globals, bodies and the
// places where a body names a function, a global, a type or a table.

import type { FunctionType, DataSegment, ValueType } from "./wasm-encoder.ts";

/** A reader of the library's bytes: LEB128 integers, bytes, and its place, which can be moved. */
export interface ByteReader {
  uleb(): number;
  skipLeb(): void;
  byte(): number;
  skip(count: number): number;
  at: number;
}

/** A function the library imports: what it calls of the module, by name. */
export interface LibraryImport {
  module: string;
  name: string;
  type: number;
}

/** A global of the library: its stack pointer (the one mutable) or a constant the linker exports. */
export interface LibraryGlobal {
  type: ValueType;
  mutable: boolean;
  value: number;
}

/** Where a body names a function, a global, a type or a table: the index named, and the bytes of the immediate. */
export interface LibraryReference {
  kind: "function" | "global" | "type" | "table";
  index: number;
  at: number;
  end: number;
}

/** A body of the library: its bytes (locals and code), where its code starts, and its references. */
export interface LibraryBody {
  bytes: Uint8Array;
  codeOffset: number;
  references: LibraryReference[];
}

/** The runtime library, decoded once. */
export interface DecodedLibrary {
  types: FunctionType[];
  imports: LibraryImport[];
  /** Each function's type index, the imports apart. */
  functionTypes: number[];
  bodies: LibraryBody[];
  globals: LibraryGlobal[];
  /** The functions whose address is taken, by address: what a call through a pointer reaches. */
  table: (number | undefined)[];
  /** The function index of each exported name. */
  exports: Map<string, number>;
  globalExports: Map<string, number>;
  data: DataSegment[];
  /** Where its static data ends (`__heap_base`). */
  dataEnd: number;
  /** The index of its stack pointer among its globals. */
  stackPointer: number;
}
