// The 1D array functions every compiled module carries (DT-120): Replace Array Subset, Insert Into Array, Delete From
// Array, Sort 1D Array, Rotate 1D Array, Split 1D Array and Increment/Decrement Array Element, over elements of a fixed
// size moved as bytes. They were imports answered in JavaScript (module `arr`, DT-042 update of 2026-10-02); inside
// the module they give the same bits on every engine. Each takes the output cells first, then the input array's cell
// and the element size, as the imports did, so the nodes call them the same way (core/compiler/nodes/arrays.ts).
//
// Measured in LabVIEW (DT-042): an index out of [0, n] (Insert) or [0, n) (Delete) leaves the array as it was; an
// unwired index inserts at the end and deletes the last elements.

import { ins, opcode } from "./instructions.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { Instruction, Opcode, ValueType } from "./wasm-encoder.ts";

const get = (local: number): Instruction => ins("local.get", local);
const set = (local: number): Instruction => ins("local.set", local);
const k = (number: number): Instruction => ins("i32.const", number);
const add = ins("i32.add");
const sub = ins("i32.sub");
const mul = ins("i32.mul");

/** How an element is loaded and compared, by the kind a node passes (`elementKindOf` of nodes/arrays.ts). */
export const ELEMENT_KINDS = ["f32", "f64", "i64", "i32", "i16", "u16", "i8", "u8", "u32", "u64"] as const;
/** The kind of an array's element, as the array functions load, store and compare it. */
export type ElementKind = (typeof ELEMENT_KINDS)[number];
const LOAD: Record<ElementKind, Opcode> = { f32: "f32.load", f64: "f64.load", i64: "i64.load", i32: "i32.load", i16: "i32.load16_s", u16: "i32.load16_u", i8: "i32.load8_s", u8: "i32.load8_u", u32: "i32.load", u64: "i64.load" };
const STORE: Record<ElementKind, Opcode> = { f32: "f32.store", f64: "f64.store", i64: "i64.store", i32: "i32.store", i16: "i32.store16", u16: "i32.store16", i8: "i32.store8", u8: "i32.store8", u32: "i32.store", u64: "i64.store" };
// U32 and U64 sort unsigned (reports/2026-12-03-sort-1d-array-edges.md Q1, Q2).
const LESS: Partial<Record<ElementKind, Opcode>> = { f32: "f32.lt", f64: "f64.lt", i64: "i64.lt_s", u32: "i32.lt_u", u64: "i64.lt_u" };
const ADD: Partial<Record<ElementKind, Opcode>> = { f32: "f32.add", f64: "f64.add", i64: "i64.add", u64: "i64.add" };
/** The delta of Increment or Decrement (an i32) as the element's own type, for the add. */
const DELTA: Partial<Record<ElementKind, Instruction[]>> = { f32: [ins("f32.convert_i32_s")], f64: [ins("f64.convert_i32_s")], i64: [ins("i64.extend_i32_s")], u64: [ins("i64.extend_i32_s")] };
/** The floating kinds, whose NaN sorts after everything (Q4, Q5). */
const FLOATING = new Set<ElementKind>(["f32", "f64"]);

/** What every array function is built with: the index of a function by name, and two builders of instructions. */
interface Tools {
  call: (name: string) => number;
  copy: typeof copyElements;
  select: typeof selectBy;
}

/** The array functions; `call(name)` gives the index of a memory function or of one of these. */
export function arrayFunctions(call: (name: string) => number): RuntimeFunction[] {
  const tools: Tools = { call, copy: copyElements, select: selectBy };
  return [replaceSubset(tools), insert(tools), remove(tools), sort(tools), rotate(tools), split(tools), addToElement(tools), elementLess()];
}

/** The names of the array functions, in the order they go in the module. */
export const ARRAY_FUNCTION_NAMES = ["a_reemplazar", "a_insertar", "a_borrar", "a_ordenar", "a_rotar", "a_partir", "a_sumar", "element_less"];

/** memory.copy of `count` elements of `size` bytes: each argument is the instructions that leave it. */
function copyElements(target: Instruction[], source: Instruction[], count: Instruction[], size: Instruction[]): Instruction[] {
  return [...target, ...source, ...count, ...size, mul, ins("memory.copy")];
}

/** `when` ? `ifTrue` : `ifFalse`, each the instructions that leave its value. */
function selectBy(ifTrue: Instruction[], ifFalse: Instruction[], when: Instruction[]): Instruction[] {
  return [...ifTrue, ...ifFalse, ...when, ins("select")];
}

/** The address of element `index` of the elements at `base`: base + index × size. */
const at = (base: Instruction[], index: Instruction[], size: Instruction[]): Instruction[] => [...base, ...index, ...size, mul, add];

/** A new array of `count` elements in `cell`, its elements' address left in `local`. */
const newArray = (call: Tools["call"], cell: Instruction[], count: Instruction[], size: Instruction[], local: number): Instruction[] => [...cell, ...count, ...size, k(0), ins("call", call("nuevo_array")), set(local)];

/**
 * a_reemplazar(cell, array, size, index, subset): the array with the subset written from `index`; what falls outside
 * the array is dropped. Locals: 5 n, 6 m, 7 target, 8 start, 9 end.
 */
function replaceSubset({ call, copy, select }: Tools): RuntimeFunction {
  const [cell, array, size, index, subset, n, m, target, start, end] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  return {
    nombre: "a_reemplazar",
    params: Array<ValueType>(5).fill("i32"),
    results: [],
    locales: Array<ValueType>(5).fill("i32"),
    cuerpo: [
      get(array), ins("call", call("longitud")), set(n), get(subset), ins("call", call("longitud")), set(m),
      ...newArray(call, [get(cell)], [get(n)], [get(size)], target),
      ...copy([get(target)], [get(array), ins("call", call("datos8"))], [get(n)], [get(size)]),
      ...select([get(index)], [k(0)], [get(index), k(0), ins("i32.gt_s")]), set(start),
      // end = min(index + m, n), without index + m overflowing where it matters: index ≥ n − m means the end is n.
      ...select([get(n)], [get(index), get(m), add], [get(index), get(n), get(m), sub, ins("i32.ge_s")]), set(end),
      get(start), get(end), ins("i32.lt_s"),
      ins("if"),
      ...copy(at([get(target)], [get(start)], [get(size)]), at([get(subset), ins("call", call("datos8"))], [get(start), get(index), sub], [get(size)]), [get(end), get(start), sub], [get(size)]),
      ins("end"),
    ],
  };
}

/** a_insertar(cell, array, size, index, inserted, wired): Locals: 6 n, 7 m, 8 place, 9 target, 10 source. */
function insert({ call, copy, select }: Tools): RuntimeFunction {
  const [cell, array, size, index, inserted, wired, n, m, place, target, source] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  return {
    nombre: "a_insertar",
    params: Array<ValueType>(6).fill("i32"),
    results: [],
    locales: Array<ValueType>(5).fill("i32"),
    cuerpo: [
      get(array), ins("call", call("longitud")), set(n), get(inserted), ins("call", call("longitud")), set(m),
      ...select([get(index)], [get(n)], [get(wired)]), set(place), get(array), ins("call", call("datos8")), set(source),
      // 0 ≤ place ≤ n, as unsigned: a negative place is past any n.
      get(place), get(n), ins("i32.le_u"),
      ins("if"),
      ...newArray(call, [get(cell)], [get(n), get(m), add], [get(size)], target),
      ...copy([get(target)], [get(source)], [get(place)], [get(size)]),
      ...copy(at([get(target)], [get(place)], [get(size)]), [get(inserted), ins("call", call("datos8"))], [get(m)], [get(size)]),
      ...copy(at([get(target)], [get(place), get(m), add], [get(size)]), at([get(source)], [get(place)], [get(size)]), [get(n), get(place), sub], [get(size)]),
      ins("else"),
      ...newArray(call, [get(cell)], [get(n)], [get(size)], target),
      ...copy([get(target)], [get(source)], [get(n)], [get(size)]),
      ins("end"),
    ],
  };
}

/**
 * a_borrar(kept cell, deleted cell, array, size, index, length, wired): Locals: 7 n, 8 count, 9 from, 10 taken,
 * 11 source, 12 target.
 */
function remove({ call, copy, select }: Tools): RuntimeFunction {
  const [keptCell, deletedCell, array, size, index, length, wired, n, count, from, taken, source, target] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  return {
    nombre: "a_borrar",
    params: Array<ValueType>(7).fill("i32"),
    results: [],
    locales: Array<ValueType>(6).fill("i32"),
    cuerpo: [
      get(array), ins("call", call("longitud")), set(n), get(array), ins("call", call("datos8")), set(source),
      ...select([get(length)], [k(0)], [get(length), k(0), ins("i32.gt_s")]), set(count),
      ...select([get(count)], [get(n)], [get(count), get(n), ins("i32.lt_s")]), set(count),
      ...select([get(index)], [get(n), get(count), sub], [get(wired)]), set(from),
      get(from), get(n), ins("i32.lt_u"),
      ins("if"),
      ...select([get(count)], [get(n), get(from), sub], [get(count), get(n), get(from), sub, ins("i32.lt_s")]), set(taken),
      ...newArray(call, [get(keptCell)], [get(n), get(taken), sub], [get(size)], target),
      ...copy([get(target)], [get(source)], [get(from)], [get(size)]),
      ...copy(at([get(target)], [get(from)], [get(size)]), at([get(source)], [get(from), get(taken), add], [get(size)]), [get(n), get(from), sub, get(taken), sub], [get(size)]),
      ...newArray(call, [get(deletedCell)], [get(taken)], [get(size)], target),
      ...copy([get(target)], at([get(source)], [get(from)], [get(size)]), [get(taken)], [get(size)]),
      ins("else"),
      ...newArray(call, [get(keptCell)], [get(n)], [get(size)], target),
      ...copy([get(target)], [get(source)], [get(n)], [get(size)]),
      ...newArray(call, [get(deletedCell)], [k(0)], [get(size)], target),
      ins("end"),
    ],
  };
}

/** a_rotar(cell, array, size, by): element i goes to (i + by) mod n. Locals: 4 n, 5 shift, 6 target, 7 source. */
function rotate({ call, copy }: Tools): RuntimeFunction {
  const [cell, array, size, by, n, shift, target, source] = [0, 1, 2, 3, 4, 5, 6, 7];
  return {
    nombre: "a_rotar",
    params: Array<ValueType>(4).fill("i32"),
    results: [],
    locales: Array<ValueType>(4).fill("i32"),
    cuerpo: [
      get(array), ins("call", call("longitud")), set(n), get(array), ins("call", call("datos8")), set(source),
      ...newArray(call, [get(cell)], [get(n)], [get(size)], target),
      get(n), k(0), ins("i32.gt_s"),
      ins("if"),
      get(by), get(n), ins("i32.rem_s"), get(n), add, get(n), ins("i32.rem_s"), set(shift),
      ...copy(at([get(target)], [get(shift)], [get(size)]), [get(source)], [get(n), get(shift), sub], [get(size)]),
      ...copy([get(target)], at([get(source)], [get(n), get(shift), sub], [get(size)]), [get(shift)], [get(size)]),
      ins("end"),
    ],
  };
}

/** a_partir(first cell, second cell, array, size, index): Locals: 5 n, 6 split, 7 source, 8 target. */
function split({ call, copy, select }: Tools): RuntimeFunction {
  const [firstCell, secondCell, array, size, index, n, place, source, target] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  return {
    nombre: "a_partir",
    params: Array<ValueType>(5).fill("i32"),
    results: [],
    locales: Array<ValueType>(4).fill("i32"),
    cuerpo: [
      get(array), ins("call", call("longitud")), set(n), get(array), ins("call", call("datos8")), set(source),
      ...select([get(index)], [k(0)], [get(index), k(0), ins("i32.gt_s")]), set(place),
      ...select([get(place)], [get(n)], [get(place), get(n), ins("i32.lt_s")]), set(place),
      ...newArray(call, [get(firstCell)], [get(place)], [get(size)], target),
      ...copy([get(target)], [get(source)], [get(place)], [get(size)]),
      ...newArray(call, [get(secondCell)], [get(n), get(place), sub], [get(size)], target),
      ...copy([get(target)], at([get(source)], [get(place)], [get(size)]), [get(n), get(place), sub], [get(size)]),
    ],
  };
}

/** One case per element kind, chosen by the local `kind`: `caseOf(kindName)` gives each case's instructions. */
function byKind(kind: number, caseOf: (kindName: ElementKind) => Instruction[]): Instruction[] {
  return ELEMENT_KINDS.flatMap((name, position) => [get(kind), k(position), ins("i32.eq"), ins("if"), ...caseOf(name), ins("end")]);
}

/** a_sumar(cell, array, size, kind, index, delta): the array with `delta` added to one element, wrapping as its type. */
function addToElement({ call, copy }: Tools): RuntimeFunction {
  const [cell, array, size, kind, index, delta, n, target, place] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const addDelta = (name: ElementKind) => {
    return [get(place), get(place), ins(LOAD[name]), get(delta), ...(DELTA[name] ?? []), ins(ADD[name] ?? "i32.add"), ins(STORE[name])];
  };
  return {
    nombre: "a_sumar",
    params: Array<ValueType>(6).fill("i32"),
    results: [],
    locales: Array<ValueType>(3).fill("i32"),
    cuerpo: [
      get(array), ins("call", call("longitud")), set(n),
      ...newArray(call, [get(cell)], [get(n)], [get(size)], target),
      ...copy([get(target)], [get(array), ins("call", call("datos8"))], [get(n)], [get(size)]),
      get(index), get(n), ins("i32.lt_u"),
      ins("if"), ...at([get(target)], [get(index)], [get(size)]), set(place), ...byKind(kind, addDelta), ins("end"),
    ],
  };
}

/**
 * element_less(kind, first, second) → whether the element at `first` sorts before the one at `second`, by its kind:
 * unsigned for U32 and U64, NaN after every number; −0 and 0 equal.
 */
function elementLess(): RuntimeFunction {
  const [kind, first, second, answer] = [0, 1, 2, 3];
  const load = (place: number, name: ElementKind) => [get(place), ins(LOAD[name])];
  const isNumber = (place: number, name: ElementKind) => [...load(place, name), ...load(place, name), ins(opcode(`${name}.eq`))];
  const compare = (name: ElementKind) => [
    ...load(first, name), ...load(second, name), ins(LESS[name] ?? "i32.lt_s"),
    // A number is less than NaN, so NaN goes last (reports/2026-12-03-sort-1d-array-edges.md Q4, Q5); NaN equals NaN.
    ...(FLOATING.has(name) ? [...isNumber(first, name), ...isNumber(second, name), ins("i32.eqz"), ins("i32.and"), ins("i32.or")] : []),
    set(answer),
  ];
  return {
    nombre: "element_less",
    params: ["i32", "i32", "i32"],
    results: ["i32"],
    locales: ["i32"],
    cuerpo: [...byKind(kind, compare), get(answer)],
  };
}

/**
 * a_ordenar(cell, array, size, kind): the array sorted ascending by element_less, a stable merge sort (whether
 * LabVIEW's is stable is unverified: equal −0 and 0 kept their order in small arrays, not in one of 8). Locals: 4 n,
 * 5 target, 6 scratch, 7 width, 8 from, 9 to, 10 left, 11 middle, 12 right, 13 x, 14 y, 15 out, 16 swap, 17 takeLeft.
 */
function sort({ call, copy }: Tools): RuntimeFunction {
  const L: SortLocals = { cell: 0, array: 1, size: 2, kind: 3, n: 4, target: 5, scratch: 6, width: 7, from: 8, to: 9, left: 10, middle: 11, right: 12, x: 13, y: 14, out: 15, swap: 16, takeLeft: 17 };
  return {
    nombre: "a_ordenar",
    params: Array<ValueType>(4).fill("i32"),
    results: [],
    locales: Array<ValueType>(14).fill("i32"),
    cuerpo: [
      get(L.array), ins("call", call("longitud")), set(L.n),
      ...newArray(call, [get(L.cell)], [get(L.n)], [get(L.size)], L.target),
      ...copy([get(L.target)], [get(L.array), ins("call", call("datos8"))], [get(L.n)], [get(L.size)]),
      get(L.n), k(1), ins("i32.gt_u"),
      ins("if"),
      get(L.n), get(L.size), mul, ins("call", call("asignar")), set(L.scratch),
      get(L.target), set(L.from), get(L.scratch), set(L.to), k(1), set(L.width),
      ...mergePasses(L, call, copy),
      // An odd number of passes leaves the sorted elements in the scratch block.
      get(L.from), get(L.target), ins("i32.ne"), ins("if"), ...copy([get(L.target)], [get(L.from)], [get(L.n)], [get(L.size)]), ins("end"),
      get(L.scratch), ins("call", call("liberar")),
      ins("end"),
    ],
  };
}

/** The locals of a_ordenar, by name. */
type SortLocals = Record<"cell" | "array" | "size" | "kind" | "n" | "target" | "scratch" | "width" | "from" | "to" | "left" | "middle" | "right" | "x" | "y" | "out" | "swap" | "takeLeft", number>;

/** The passes of the merge sort: runs of `width` merged from `from` into `to`, then the two swapped, width doubled. */
function mergePasses(L: SortLocals, call: Tools["call"], copy: Tools["copy"]): Instruction[] {
  const min = (a: Instruction[], b: Instruction[]) => [...a, ...b, ...a, ...b, ins("i32.lt_u"), ins("select")];
  return [
    ins("block"), ins("loop"), get(L.width), get(L.n), ins("i32.ge_u"), ins("br_if", 1),
    k(0), set(L.left),
    ins("block"), ins("loop"), get(L.left), get(L.n), ins("i32.ge_u"), ins("br_if", 1),
    ...min([get(L.left), get(L.width), add], [get(L.n)]), set(L.middle),
    ...min([get(L.left), get(L.width), k(1), ins("i32.shl"), add], [get(L.n)]), set(L.right),
    ...mergeRun(L, call, copy),
    get(L.left), get(L.width), k(1), ins("i32.shl"), add, set(L.left), ins("br", 0), ins("end"), ins("end"),
    get(L.from), set(L.swap), get(L.to), set(L.from), get(L.swap), set(L.to),
    get(L.width), k(1), ins("i32.shl"), set(L.width), ins("br", 0), ins("end"), ins("end"),
  ];
}

/** Merges the runs [left, middle) and [middle, right) of `from` into `to`: the right one's element first only if less. */
function mergeRun(L: SortLocals, call: Tools["call"], copy: Tools["copy"]): Instruction[] {
  const element = (base: number, index: number) => at([get(base)], [get(index)], [get(L.size)]);
  const take = (index: number) => [...copy(element(L.to, L.out), element(L.from, index), [k(1)], [get(L.size)]), get(index), k(1), add, set(index)];
  const rightIsLess = [get(L.kind), ...element(L.from, L.y), ...element(L.from, L.x), ins("call", call("element_less"))];
  return [
    get(L.left), set(L.x), get(L.middle), set(L.y), get(L.left), set(L.out),
    ins("block"), ins("loop"), get(L.out), get(L.right), ins("i32.ge_u"), ins("br_if", 1),
    // The left run's element, while it has one and the right run is spent or not less.
    k(0), set(L.takeLeft),
    get(L.x), get(L.middle), ins("i32.lt_u"),
    ins("if"), k(1), set(L.takeLeft), get(L.y), get(L.right), ins("i32.lt_u"), ins("if"), ...rightIsLess, ins("i32.eqz"), set(L.takeLeft), ins("end"), ins("end"),
    get(L.takeLeft), ins("if"), ...take(L.x), ins("else"), ...take(L.y), ins("end"),
    get(L.out), k(1), add, set(L.out), ins("br", 0), ins("end"), ins("end"),
  ];
}
