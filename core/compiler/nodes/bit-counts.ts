// How many places the bits of a number are moved: Logical Shift's y and Scale By Power Of 2's n, of any numeric type.

import { ins } from "../instructions.ts";
import { bitWidth, coercion, integerConstant, isFloat, isSigned } from "../wasm-types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

const MOST = 2 ** 31 - 1;
const LONG_BITS = 32;
const QUAD_BITS = 64;

/**
 * The input `input` as an i32, the farthest one when it does not fit: a U32 of 4294967295 is a great many places to the left, not one to the right. For a
 * 64-bit count LabVIEW keeps the low 32 bits instead, so that 1 shifted by 2^32 stays 1 (measured on 2026-12-29); all the bits have left by then, and here it is 0.
 */
export function clampedCount(node: NodeEmission, input: number): Instruction[] {
  const type = node.tIn(input), width = bitWidth(type);
  // A float saturates when it is converted.
  if (isFloat(type) || width < LONG_BITS || (width === LONG_BITS && isSigned(type))) return [...node.entrada(input), ...coercion(type, "i32")];
  const wasmType = width === QUAD_BITS ? "i64" : "i32";
  const count = node.temporal(wasmType);
  const get = ins("local.get", count);
  const most = integerConstant(wasmType, MOST), least = integerConstant(wasmType, -MOST);
  const toI32 = width === QUAD_BITS ? [ins("i32.wrap_i64")] : [];
  if (!isSigned(type)) return [...node.entrada(input), ins("local.set", count), get, most, get, most, ins(`${wasmType}.lt_u`), ins("select"), ...toI32];
  return [
    ...node.entrada(input), ins("local.set", count),
    get, most, get, most, ins("i64.lt_s"), ins("select"), ins("local.set", count),
    get, least, get, least, ins("i64.gt_s"), ins("select"), ...toI32,
  ];
}
