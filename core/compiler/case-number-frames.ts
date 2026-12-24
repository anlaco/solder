// How the module compares a Case Structure's selector with the values of its frames when it is a number, a Boolean or an error's
// code: in the selector's own type, at its full width and with its sign, as LabVIEW does (measured,
// reports/2026-12-24-case-wide-selectors.md). Which values that type holds is the model's (case-structure-problems.ts).

import { holds } from "../model/case-structure-problems.ts";
import { ins, opcode } from "./instructions.ts";
import { bitWidth, integerConstant, isSigned, valueTypeOf } from "./wasm-types.ts";
import type { FrameRange, FrameValue } from "../model/graph-shapes.ts";
import type { NumericType } from "../model/types.ts";
import type { IntegerValueType } from "./wasm-types.ts";
import type { Instruction } from "./wasm-encoder.ts";

/**
 * The comparisons that say whether the selector in the local `selector`, compared as `type`, is of `value`: each leaves an i32 on
 * the stack, and all have to hold. A value `isFrameValueOf` refuses gives none for what it refuses: its error is reported, and
 * the encoder could not take it (issue #12).
 */
export function numberConditions(selector: number, type: NumericType, value: FrameValue): Instruction[][] {
  const wasmType = valueTypeOf(type) as IntegerValueType;
  // WebAssembly writes a constant with a sign: the largest U32 is -1, the same bits.
  const constant = (operand: number | bigint) => integerConstant(wasmType, BigInt.asIntN(Math.max(32, bitWidth(type)), BigInt(operand)));
  const compare = (operation: string, operand: unknown): Instruction[][] =>
    holds(type, operand) ? [[ins("local.get", selector), constant(operand), ins(opcode(`${wasmType}.${operation}`))]] : [];
  if (value === null || typeof value !== "object") return compare("eq", typeof value === "boolean" ? Number(value) : value);
  const sign = isSigned(type) ? "s" : "u";
  const { min, max } = value as FrameRange;
  return [...compare(`ge_${sign}`, min), ...compare(`le_${sign}`, max)];
}
