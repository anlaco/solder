// A WebAssembly module as a typed tree, its binary encoding and its WAT text (DT-039, decision 2).
//
// The compiler builds the tree; it never joins strings (DT-008). The tree is encoded in binary to run it and in WAT to
// read it while debugging. It covers only what the compiler emits: functions, imports, exports, locals, globals, linear
// memory with its data, and the numeric, control and memory instructions (DT-042). The field names of the tree are
// Spanish and stay so: the runtime and the tests read them.
//
// A memory with `importada: { modulo, nombre }` is the host's: every thread of a pool instantiates the module over the
// same one (DT-063 §1). Then the data must be passive, or each instantiation would write it again over what the other
// threads have done; one `memory.init` per segment copies it. A function's parameters are those of its type, before its
// locals.

import { NotInACloneError } from "./clone-error.ts";
import { ByteWriter } from "./byte-writer.ts";

/** A WebAssembly value type. */
export type ValueType = "i32" | "i64" | "f32" | "f64";

/** The name of an instruction the compiler emits, WebAssembly's own text name ("i32.add", "local.get"). */
export type Opcode = keyof typeof OPS;

/**
 * A call to a function of the runtime library by name (DT-121): its index is known only when the module is assembled,
 * and library-calls.ts puts it in place before the module is encoded.
 */
export interface LibraryCallTarget {
  library: string;
}

/**
 * One instruction: `{ op }`, or `{ op, arg }` with its immediate (a constant, an index, a memory offset, a depth, or a
 * runtime library function not resolved yet).
 */
export interface Instruction {
  op: Opcode;
  arg?: number | bigint | LibraryCallTarget;
  /** Of a call that may park and runs on other data than its caller's: stackless.ts writes it whole, so that no code has it when it is encoded. */
  around?: CallSurroundings;
}

/** What goes before and after such a call, when it is first made and again when its caller goes on from where it parked. */
export interface CallSurroundings {
  before: Instruction[];
  after: Instruction[];
}

/** A function's signature, an entry of the module's table of types. */
export interface FunctionType {
  params: ValueType[];
  results: ValueType[];
}

/** An imported function: its module and name, and the index of its type in `tipos`. */
export interface ModuleImport {
  modulo: string;
  nombre: string;
  tipo: number;
}

/**
 * A function of the module: the index of its type, its locals (after its parameters) and its body; or, for a function
 * of the runtime library, its body already encoded, locals included (library-join.ts, DT-121).
 */
export interface ModuleFunction {
  tipo: number;
  locales: ValueType[];
  cuerpo: Instruction[];
  rawBody?: number[] | Uint8Array;
  nombre?: string;
}

/** The module's memory: its pages, its maximum, whether it is shared, and the host's import when it is imported. */
export interface ModuleMemory {
  paginas: number;
  maximo?: number;
  compartida?: boolean;
  importada?: { modulo: string; nombre: string };
}

/** A data segment: where it goes in memory (ignored when the data is passive) and its bytes. */
export interface DataSegment {
  desde: number;
  bytes: Uint8Array;
}

/** A custom section, which no engine reads: its name and its bytes. */
export interface CustomSection {
  nombre: string;
  bytes: Uint8Array;
}

/** The module as a tree. */
export interface ModuleTree {
  tipos: FunctionType[];
  importaciones: ModuleImport[];
  funciones: ModuleFunction[];
  /** Mutable globals, each starting at zero. */
  globales?: ValueType[];
  /** Exported as "memoria". */
  memoria?: ModuleMemory;
  /** What the memory holds at instantiation, or what `memory.init` copies when `datosPasivos`. */
  datos?: DataSegment[];
  /** The data is copied by `memory.init`, not at instantiation. */
  datosPasivos?: boolean;
  /** Each function's index counts the imports first. */
  exportaciones: { nombre: string; funcion: number }[];
  /** Globals the host reads and writes. */
  globalesExportadas?: { nombre: string; global: number }[];
  /** After everything else. */
  seccionesPropias?: CustomSection[];
  /** The functions `call_indirect` reaches, by position. */
  tabla?: number[];
  /** A second table, the runtime library's: the function at each of its addresses, none where a call never goes. */
  libraryTable?: (number | undefined)[] | null;
}

const TIPOS_VALOR: Record<ValueType, number> = { i32: 0x7f, i64: 0x7e, f32: 0x7d, f64: 0x7c };

/** The opcodes of the instructions the compiler emits. */
const OPS = {
  unreachable: [0x00], nop: [0x01], drop: [0x1a], select: [0x1b],
  // Control: `block`, `loop` and `if` carry an empty block type (0x40); `br` and `br_if`, the depth of the block
  // they jump to.
  block: [0x02, 0x40], loop: [0x03, 0x40], if: [0x04, 0x40], else: [0x05], end: [0x0b], br: [0x0c], br_if: [0x0d],
  "local.get": [0x20], "local.set": [0x21], "local.tee": [0x22], call: [0x10], call_indirect: [0x11],
  "global.get": [0x23], "global.set": [0x24], return: [0x0f],
  // Memory: `arg` is the offset; the alignment, the type's natural one.
  "i32.load": [0x28], "i64.load": [0x29], "f32.load": [0x2a], "f64.load": [0x2b],
  "i32.load8_s": [0x2c], "i32.load8_u": [0x2d], "i32.load16_s": [0x2e], "i32.load16_u": [0x2f],
  "i32.store": [0x36], "i64.store": [0x37], "f32.store": [0x38], "f64.store": [0x39], "i32.store8": [0x3a], "i32.store16": [0x3b],
  "memory.size": [0x3f, 0x00], "memory.grow": [0x40, 0x00],
  "memory.copy": [0xfc, 10, 0x00, 0x00], "memory.fill": [0xfc, 11, 0x00],
  "i32.const": [0x41], "i64.const": [0x42], "f32.const": [0x43], "f64.const": [0x44],
  "i32.clz": [0x67], "i32.ctz": [0x68],
  "i32.eqz": [0x45], "i32.eq": [0x46], "i32.ne": [0x47], "i32.lt_s": [0x48], "i32.lt_u": [0x49], "i32.gt_s": [0x4a], "i32.gt_u": [0x4b],
  "i32.le_s": [0x4c], "i32.le_u": [0x4d], "i32.ge_s": [0x4e], "i32.ge_u": [0x4f],
  "i64.eqz": [0x50], "i64.eq": [0x51], "i64.ne": [0x52], "i64.lt_s": [0x53], "i64.lt_u": [0x54], "i64.gt_s": [0x55], "i64.gt_u": [0x56],
  "i64.le_s": [0x57], "i64.le_u": [0x58], "i64.ge_s": [0x59], "i64.ge_u": [0x5a],
  "f32.eq": [0x5b], "f32.ne": [0x5c], "f32.lt": [0x5d], "f32.gt": [0x5e], "f32.le": [0x5f], "f32.ge": [0x60],
  "f64.eq": [0x61], "f64.ne": [0x62], "f64.lt": [0x63], "f64.gt": [0x64], "f64.le": [0x65], "f64.ge": [0x66],
  "i32.add": [0x6a], "i32.sub": [0x6b], "i32.mul": [0x6c], "i32.div_s": [0x6d], "i32.div_u": [0x6e], "i32.rem_s": [0x6f], "i32.rem_u": [0x70],
  "i32.and": [0x71], "i32.or": [0x72], "i32.xor": [0x73], "i32.shl": [0x74], "i32.shr_s": [0x75], "i32.shr_u": [0x76],
  "i64.add": [0x7c], "i64.sub": [0x7d], "i64.mul": [0x7e], "i64.div_s": [0x7f], "i64.div_u": [0x80], "i64.rem_s": [0x81], "i64.rem_u": [0x82],
  "i64.and": [0x83], "i64.or": [0x84], "i64.xor": [0x85], "i64.shl": [0x86], "i64.shr_s": [0x87], "i64.shr_u": [0x88],
  "f32.abs": [0x8b], "f32.neg": [0x8c], "f32.ceil": [0x8d], "f32.floor": [0x8e], "f32.trunc": [0x8f], "f32.nearest": [0x90], "f32.sqrt": [0x91],
  "f32.add": [0x92], "f32.sub": [0x93], "f32.mul": [0x94], "f32.div": [0x95], "f32.min": [0x96], "f32.max": [0x97],
  "f64.abs": [0x99], "f64.neg": [0x9a], "f64.ceil": [0x9b], "f64.floor": [0x9c], "f64.trunc": [0x9d], "f64.nearest": [0x9e], "f64.sqrt": [0x9f],
  "f64.add": [0xa0], "f64.sub": [0xa1], "f64.mul": [0xa2], "f64.div": [0xa3], "f64.min": [0xa4], "f64.max": [0xa5],
  "i32.rotl": [0x77], "i32.rotr": [0x78], "i64.rotl": [0x89], "i64.rotr": [0x8a],
  "i32.reinterpret_f32": [0xbc], "i64.reinterpret_f64": [0xbd], "f32.reinterpret_i32": [0xbe], "f64.reinterpret_i64": [0xbf],
  "i32.wrap_i64": [0xa7], "i64.extend_i32_s": [0xac], "i64.extend_i32_u": [0xad],
  "f32.convert_i32_s": [0xb2], "f32.convert_i32_u": [0xb3], "f32.convert_i64_s": [0xb4], "f32.convert_i64_u": [0xb5], "f32.demote_f64": [0xb6],
  "f64.convert_i32_s": [0xb7], "f64.convert_i32_u": [0xb8], "f64.convert_i64_s": [0xb9], "f64.convert_i64_u": [0xba], "f64.promote_f32": [0xbb],
  "i32.extend8_s": [0xc0], "i32.extend16_s": [0xc1],
  "memory.init": [0xfc, 8], "data.drop": [0xfc, 9],
  // Atomics (prefix 0xfe, the threads proposal): sequentially consistent, on naturally aligned addresses.
  "memory.atomic.notify": [0xfe, 0x00], "memory.atomic.wait32": [0xfe, 0x01], "memory.atomic.wait64": [0xfe, 0x02], "atomic.fence": [0xfe, 0x03, 0x00],
  "i32.atomic.load": [0xfe, 0x10], "i64.atomic.load": [0xfe, 0x11], "i32.atomic.store": [0xfe, 0x17], "i64.atomic.store": [0xfe, 0x18],
  "i32.atomic.rmw.add": [0xfe, 0x1e], "i64.atomic.rmw.add": [0xfe, 0x1f], "i32.atomic.rmw.sub": [0xfe, 0x25], "i64.atomic.rmw.sub": [0xfe, 0x26],
  "i32.atomic.rmw.and": [0xfe, 0x2c], "i32.atomic.rmw.or": [0xfe, 0x33], "i32.atomic.rmw.xor": [0xfe, 0x3a],
  "i32.atomic.rmw.xchg": [0xfe, 0x41], "i64.atomic.rmw.xchg": [0xfe, 0x42], "i32.atomic.rmw.cmpxchg": [0xfe, 0x48], "i64.atomic.rmw.cmpxchg": [0xfe, 0x49],
  // Saturating conversions (prefix 0xfc): from float to integer without a trap.
  "i32.trunc_sat_f32_s": [0xfc, 0], "i32.trunc_sat_f32_u": [0xfc, 1], "i32.trunc_sat_f64_s": [0xfc, 2], "i32.trunc_sat_f64_u": [0xfc, 3],
  "i64.trunc_sat_f32_s": [0xfc, 4], "i64.trunc_sat_f32_u": [0xfc, 5], "i64.trunc_sat_f64_s": [0xfc, 6], "i64.trunc_sat_f64_u": [0xfc, 7],
} satisfies Record<string, number[]>;

export const esOp = (op: string): op is Opcode => op in OPS;

/** The natural alignment (log2 of the bytes) of each load and store. */
const ALINEACION: Partial<Record<Opcode, number>> = {
  "i32.load": 2, "i64.load": 3, "f32.load": 2, "f64.load": 3, "i32.load8_s": 0, "i32.load8_u": 0, "i32.load16_s": 1, "i32.load16_u": 1,
  "i32.store": 2, "i64.store": 3, "f32.store": 2, "f64.store": 3, "i32.store8": 0, "i32.store16": 1,
  "memory.atomic.notify": 2, "memory.atomic.wait32": 2, "memory.atomic.wait64": 3,
  "i32.atomic.load": 2, "i64.atomic.load": 3, "i32.atomic.store": 2, "i64.atomic.store": 3,
  "i32.atomic.rmw.add": 2, "i64.atomic.rmw.add": 3, "i32.atomic.rmw.sub": 2, "i64.atomic.rmw.sub": 3,
  "i32.atomic.rmw.and": 2, "i32.atomic.rmw.or": 2, "i32.atomic.rmw.xor": 2,
  "i32.atomic.rmw.xchg": 2, "i64.atomic.rmw.xchg": 3, "i32.atomic.rmw.cmpxchg": 2, "i64.atomic.rmw.cmpxchg": 3,
};

// The limits of a memory: its pages, and its maximum when it has one (a shared memory must).
const NO_MAXIMUM = 0x00;
const WITH_MAXIMUM = 0x01;
const SHARED_WITH_MAXIMUM = 0x03;
function limitesMemoria({ paginas, maximo, compartida }: ModuleMemory): number[] {
  if (compartida) return [SHARED_WITH_MAXIMUM, ...uleb(paginas), ...uleb(maximo ?? 0)];
  return maximo === undefined ? [NO_MAXIMUM, ...uleb(paginas)] : [WITH_MAXIMUM, ...uleb(paginas), ...uleb(maximo)];
}
const IMPORT_FUNCTION = 0x00;
const IMPORT_MEMORY = 0x02;
const ACTIVE_SEGMENT = 0x00;
const PASSIVE_SEGMENT = 0x01;

/** The bytes that `write` writes. */
function bytesOf(write: (out: ByteWriter) => void): Uint8Array {
  const out = new ByteWriter();
  write(out);
  return out.written();
}
const uleb = (value: number): Uint8Array => bytesOf((out) => out.unsigned(value));
const nombreBytes = (name: string): Uint8Array => bytesOf((out) => out.appendSized(new TextEncoder().encode(name)));

/** How many items there are, then each one. */
const vector = (items: ArrayLike<number>[]): Uint8Array =>
  bytesOf((out) => {
    out.unsigned(items.length);
    for (const item of items) out.append(item);
  });

const INDEXED = new Set<Opcode>(["local.get", "local.set", "local.tee", "global.get", "global.set", "call", "br", "br_if", "data.drop"]);
/** Those with an index and then a zero: call_indirect names the type of what it calls and table 0; memory.init, its data segment and memory 0. */
const INDEXED_OVER_ZERO = new Set<Opcode>(["call_indirect", "memory.init"]);

function writeInstruction(out: ByteWriter, { op, arg }: Instruction): void {
  const opcodeBytes: number[] = OPS[op];
  if (!opcodeBytes) throw new Error(`unknown WebAssembly instruction: ${op}`);
  if (typeof arg === "object") throw new Error(`the call to the runtime library's "${arg.library}" was not resolved`);
  out.append(opcodeBytes);
  const alignment = ALINEACION[op];
  if (op === "i32.const" && Number(arg) >= 2 ** 32) throw new NotInACloneError("a function of the module names data of a clone");
  if (op === "i32.const" || op === "i64.const") out.signed(arg ?? 0);
  else if (op === "f32.const") out.float(Number(arg), 4);
  else if (op === "f64.const") out.float(Number(arg), 8);
  else if (INDEXED.has(op)) out.unsigned(Number(arg));
  else if (alignment !== undefined) {
    out.unsigned(alignment);
    out.unsigned(Number(arg ?? 0));
  } else if (INDEXED_OVER_ZERO.has(op)) {
    out.unsigned(Number(arg));
    out.byte(0x00);
  }
}

/** The locals of a function, grouped by consecutive type. */
function localGroups(locals: ValueType[]): Uint8Array {
  const groups: [number, ValueType][] = [];
  for (const type of locals) {
    const last = groups.at(-1);
    if (last && last[1] === type) last[0]++;
    else groups.push([1, type]);
  }
  return vector(groups.map(([count, type]) => [...uleb(count), TIPOS_VALOR[type]]));
}

/** A function's body: its locals, then its code. One of the runtime library comes already encoded, its locals included (library-join.ts, DT-121). */
function encodeBody(f: ModuleFunction): ArrayLike<number> {
  return f.rawBody ?? bytesOf((out) => {
    out.append(localGroups(f.locales));
    for (const instruction of f.cuerpo) writeInstruction(out, instruction);
    out.byte(OPS.end[0]);
  });
}

/** The code of every function, each with its size. */
const codeSection = (functions: ModuleFunction[]): Uint8Array =>
  bytesOf((out) => {
    out.unsigned(functions.length);
    for (const f of functions) out.appendSized(encodeBody(f));
  });

/** What the module takes from the host: functions, then its memory. */
function importEntries({ importaciones, memoria }: ModuleTree): number[][] {
  const functions = importaciones.map((i) => [...nombreBytes(i.modulo), ...nombreBytes(i.nombre), IMPORT_FUNCTION, ...uleb(i.tipo)]);
  const imported = memoria?.importada;
  return imported ? [...functions, [...nombreBytes(imported.modulo), ...nombreBytes(imported.nombre), IMPORT_MEMORY, ...limitesMemoria(memoria)]] : functions;
}

const exportEntries = (m: ModuleTree): number[][] => [
  ...m.exportaciones.map((e) => [...nombreBytes(e.nombre), 0x00, ...uleb(e.funcion)]),
  ...(m.globalesExportadas ?? []).map((e) => [...nombreBytes(e.nombre), 0x03, ...uleb(e.global)]),
  ...(m.memoria ? [[...nombreBytes("memoria"), 0x02, 0x00]] : []),
];

/** A global's start value, zero, as a constant expression without its end. */
const ZERO_OF: Record<ValueType, number[]> = { i32: [0x41, 0], i64: [0x42, 0], f32: [0x43, 0, 0, 0, 0], f64: [0x44, 0, 0, 0, 0, 0, 0, 0, 0] };
/** Each global is mutable and starts at zero: its type, 0x01 and the constant expression. */
const globalEntries = (types: ValueType[] = []): number[][] => types.map((type) => [TIPOS_VALOR[type], 0x01, ...ZERO_OF[type], 0x0b]);

const FUNCREF = 0x70;
/** A module with a table has it even when empty: its call_indirect needs table 0 to exist. */
const tableEntries = (m: ModuleTree): number[][] => [m.tabla, m.libraryTable].flatMap((table) => (table ? [[FUNCREF, NO_MAXIMUM, ...uleb(table.length)]] : []));

/** One active segment fills the first table from position 0; those of the library's follow it. */
const elementEntries = ({ tabla, libraryTable }: ModuleTree): number[][] =>
  tabla?.length ? [[ACTIVE_SEGMENT, 0x41, 0x00, 0x0b, ...vector(tabla.map(uleb))], ...(libraryTable ?? []).flatMap(librarySegment)] : [];

const dataEntry = ({ desde, bytes }: DataSegment, isPassive: boolean | undefined): Uint8Array =>
  bytesOf((out) => {
    out.byte(isPassive ? PASSIVE_SEGMENT : ACTIVE_SEGMENT);
    if (!isPassive) {
      out.append(OPS["i32.const"]);
      out.signed(desde);
      out.append(OPS.end);
    }
    out.appendSized(bytes);
  });

/** A custom section's content: its name, then its bytes, which no engine reads (the WebAssembly specification, §5.5.3). */
const customContent = ({ nombre, bytes }: CustomSection): Uint8Array =>
  bytesOf((out) => {
    out.append(nombreBytes(nombre));
    out.append(bytes);
  });

const MAGIC_AND_VERSION = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];

/** The module in binary, ready for `WebAssembly.instantiate`. */
export function codificar(m: ModuleTree): Uint8Array {
  const { datos = [], datosPasivos, memoria } = m;
  const out = new ByteWriter();
  const section = (id: number, content: Uint8Array) => {
    out.byte(id);
    out.appendSized(content);
  };
  const sectionOf = (id: number, entries: ArrayLike<number>[]) => {
    if (entries.length) section(id, vector(entries));
  };
  out.append(MAGIC_AND_VERSION);
  section(1, vector(m.tipos.map((t) => [0x60, ...vector(t.params.map((p) => [TIPOS_VALOR[p]])), ...vector(t.results.map((r) => [TIPOS_VALOR[r]]))])));
  sectionOf(2, importEntries(m));
  section(3, vector(m.funciones.map((f) => uleb(f.tipo))));
  sectionOf(4, tableEntries(m));
  sectionOf(5, memoria && !memoria.importada ? [limitesMemoria(memoria)] : []);
  sectionOf(6, globalEntries(m.globales));
  sectionOf(7, exportEntries(m));
  sectionOf(9, elementEntries(m));
  // The data count, which memory.init needs before the code is read.
  if (datosPasivos && datos.length) section(12, uleb(datos.length));
  section(10, codeSection(m.funciones));
  sectionOf(11, datos.map((segment) => dataEntry(segment, datosPasivos)));
  for (const custom of m.seccionesPropias ?? []) section(0, customContent(custom));
  return out.written().slice();
}

/** The segment that puts one function in the library's table, at its address. */
function librarySegment(target: number | undefined, address: number): number[][] {
  const [ACTIVE_IN_TABLE, SECOND_TABLE, FUNCTIONS] = [0x02, 0x01, 0x00];
  const at = bytesOf((out) => out.signed(address));
  return target === undefined ? [] : [[ACTIVE_IN_TABLE, ...uleb(SECOND_TABLE), ...OPS["i32.const"], ...at, ...OPS.end, FUNCTIONS, ...vector([uleb(target)])]];
}

/** The module in WAT text, to read it. */
export function wat(m: ModuleTree): string {
  const firma = (t: FunctionType) => [t.params.length ? ` (param ${t.params.join(" ")})` : "", t.results.length ? ` (result ${t.results.join(" ")})` : ""].join("");
  const lineas = ["(module"];
  m.tipos.forEach((t, i) => lineas.push(`  (type (;${i};) (func${firma(t)}))`));
  m.importaciones.forEach((im, i) => lineas.push(`  (import "${im.modulo}" "${im.nombre}" (func (;${i};) (type ${im.tipo})))`));
  const memoria = m.memoria;
  if (memoria?.importada) lineas.push(`  (import "${memoria.importada.modulo}" "${memoria.importada.nombre}" (memory ${memoria.paginas} ${memoria.maximo}${memoria.compartida ? " shared" : ""}))`);
  (m.globales ?? []).forEach((t, i) => lineas.push(`  (global (;${i};) (mut ${t}) (${t}.const 0))`));
  m.funciones.forEach((f, i) => {
    if (f.rawBody) return lineas.push(`  (func (;${m.importaciones.length + i};) (type ${f.tipo}) (; ${f.nombre ?? "runtime library"}: ${f.rawBody.length} bytes already encoded ;))`);
    lineas.push(`  (func (;${m.importaciones.length + i};) (type ${f.tipo})${f.locales.length ? ` (local ${f.locales.join(" ")})` : ""}`);
    for (const ins of f.cuerpo) lineas.push(`    ${ins.op}${ins.arg !== undefined ? ` ${ins.arg}` : ""}`);
    lineas.push("  )");
  });
  if (m.tabla) lineas.push(`  (table ${m.tabla.length} funcref)`);
  if (m.tabla?.length) lineas.push(`  (elem (i32.const 0) func ${m.tabla.join(" ")})`);
  if (m.libraryTable) lineas.push(`  (table ${m.libraryTable.length} funcref) (; the runtime library's ;)`);
  m.exportaciones.forEach((e) => lineas.push(`  (export "${e.nombre}" (func ${e.funcion}))`));
  (m.globalesExportadas ?? []).forEach((e) => lineas.push(`  (export "${e.nombre}" (global ${e.global}))`));
  // The text format has no custom sections; the custom-annotations proposal's syntax shows them.
  (m.seccionesPropias ?? []).forEach((section) => lineas.push(`  (@custom "${section.nombre}" "${[...section.bytes].map((byte) => `\\${byte.toString(16).padStart(2, "0")}`).join("")}")`));
  lineas.push(")");
  return `${lineas.join("\n")}\n`;
}
