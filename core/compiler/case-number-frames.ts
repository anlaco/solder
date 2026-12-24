// The values of a Case Structure's frames when its selector is a number, a Boolean or an error's code: which ones the selector's
// type holds, and how the module compares them. LabVIEW compares in the selector's own type, at its full width and with its sign,
// and a value that type does not hold, as -1 for a U32, breaks the Case (measured, reports/2026-12-24-case-wide-selectors.md).

import { NUMERICOS, esEntero, esEnum, limites } from "../model/types.ts";
import { ins, opcode } from "./instructions.ts";
import { bitWidth, integerConstant, isSigned, valueTypeOf } from "./wasm-types.ts";
import type { FrameRange, FrameValue } from "../model/graph-shapes.ts";
import type { DataType, NumericType } from "../model/types.ts";
import type { IntegerValueType } from "./wasm-types.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** An error's code, a Boolean and a float, which is rounded first (Rule 17b), are compared as this. */
const DEFAULT_COMPARED: NumericType = "i32";

/** The type a selector of type `selector` is compared as: its own when it is an integer. */
export const comparedType = (selector: DataType | undefined): NumericType =>
  esEntero(selector) && !esEnum(selector) && Object.hasOwn(NUMERICOS, selector as string) ? (selector as NumericType) : DEFAULT_COMPARED;

/** Whether `value` is an integer that `type` holds. In a range, a bound out of the type is taken for the same fault, unverified. */
function holds(type: NumericType, value: unknown): value is number | bigint {
  if (typeof value !== "bigint" && !Number.isInteger(value)) return false;
  const { min, max } = limites(type);
  return (value as number | bigint) >= min && (value as number | bigint) <= max;
}

/** Whether `value` can be a frame's for a selector compared as `type`: an integer of it, a Boolean, or a range of such integers. */
export function isFrameValueOf(type: NumericType, value: FrameValue): boolean {
  if (typeof value === "boolean") return true;
  if (value === null || typeof value !== "object") return holds(type, value);
  const { min, max } = value as FrameRange;
  return [min, max].every((bound) => bound === undefined || holds(type, bound));
}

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
