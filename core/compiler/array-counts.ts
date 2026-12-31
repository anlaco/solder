// How many elements an array of several sizes has, or several arrays together, counted so that it cannot wrap (issue #2). They are
// emitted in every module with the memory's functions (linear-memory.ts).

import { ins } from "./instructions.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** The most elements an array has: its sizes and its count are I32, as LabVIEW's sizes are. */
const MOST_ELEMENTS = 0x7fffffffn;

const get = (local: number): Instruction => ins("local.get", local);
const tee = (local: number): Instruction => ins("local.tee", local);
const k = (value: number): Instruction => ins("i32.const", value);

/** The two functions; `call(name)` calls the memory function `name`. */
export function arrayCountFunctions(call: (name: string) => Instruction): RuntimeFunction[] {
  // count_of_sizes(rows, columns) → the elements of a 2D array of those sizes. In 32 bits their product wraps, and an array of
  // 65536 × 65536 had no elements behind it and gave what lay in the heap (issue #2): past an I32 it is out of memory.
  const countOfSizes: RuntimeFunction = {
    nombre: "count_of_sizes",
    params: ["i32", "i32"],
    results: ["i32"],
    locales: ["i64"], // 2 the product
    cuerpo: [
      get(0), ins("i64.extend_i32_u"), get(1), ins("i64.extend_i32_u"), ins("i64.mul"), tee(2), ins("i64.const", MOST_ELEMENTS), ins("i64.gt_u"),
      get(0), get(1), ins("i32.or"), k(0), ins("i32.lt_s"), ins("i32.or"), ins("if"), call("memory_full"), ins("end"),
      get(2), ins("i32.wrap_i64"),
    ],
  };
  // add_counts(one, other) → the elements of both together, counts that an I32 holds; out of memory when it does not hold the sum.
  const addCounts: RuntimeFunction = {
    nombre: "add_counts",
    params: ["i32", "i32"],
    results: ["i32"],
    locales: ["i32"], // 2 the sum
    cuerpo: [get(0), get(1), ins("i32.add"), tee(2), k(0), ins("i32.lt_s"), ins("if"), call("memory_full"), ins("end"), get(2)],
  };
  return [countOfSizes, addCounts];
}
