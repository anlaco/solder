// Programming ▸ Numeric, Boolean and Comparison: the arithmetic of two values, rounding, the comparisons, Max & Min,
// In Range and Coerce, the logical functions and Compound Arithmetic.
//
// Each emitter takes the node's emitting context (`node`, compile-ovi's `e`) and returns its instructions.

import { PATH, VARIANT, isCollection } from "../../model/types.ts";
import { constantOf, typeBytesOf } from "../constants.ts";
import { callByName, callRuntimeLibrary } from "../runtime-functions.ts";
import { i32Const, ins, opcode } from "../instructions.ts";
import { isFloat, isSigned, narrowInteger, valueTypeOf } from "../wasm-types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { DataType } from "../../model/types.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** An arithmetic function of two inputs: `operation` is WebAssembly's (add, sub, mul…), wrapped to the type's width. */
export function arithmetic(node: NodeEmission, operation: string): Instruction[] {
  const type = node.tOut(0);
  return [...node.entrada(0), ...node.entrada(1), ins(opcode(`${valueTypeOf(type)}.${operation}`)), ...narrowInteger(type)];
}

/** A rounding function (floor, ceil, nearest…): a float is rounded, an integer is already whole. */
export function rounding(node: NodeEmission, operation: string): Instruction[] {
  const type = node.tOut(0);
  return isFloat(type) ? [...node.entrada(0), ins(opcode(`${valueTypeOf(type)}.${operation}`))] : node.entrada(0);
}

/**
 * The instruction that compares two values of type `type`: `operation` is eq, ne, gt, lt, ge or le. Signed and unsigned
 * integers use their own comparison; floats, IEEE's: with a NaN everything is FALSE but `ne`.
 */
export function compareInstruction(type: DataType, operation: string): Instruction {
  const wasmType = valueTypeOf(type);
  if (isFloat(type) || operation === "eq" || operation === "ne") return ins(opcode(`${wasmType}.${operation}`));
  return ins(opcode(`${wasmType}.${operation}_${type === "boolean" || isSigned(type) ? "s" : "u"}`));
}

const isEquality = (operation: string): boolean => operation === "eq" || operation === "ne";

/** Leaves -1, 0 or 1: the order of two maps or two sets, as lists of what they hold, with a NaN the same as another (measured, DT-179). */
const compareCollections = (node: NodeEmission): Instruction[] => [...node.entrada(0), ...node.entrada(1), typeBytesOf(node.logicalTIn(0)), callRuntimeLibrary("collection_compare")];

/** A comparison of two inputs. */
export function compare(node: NodeEmission, operation: string): Instruction[] {
  // Two paths are equal with the host's rules (DT-067); how LabVIEW orders paths is not measured.
  if (node.logicalTIn(0) === PATH) {
    if (operation !== "eq" && operation !== "ne") throw new Error("Comparing paths by order is not measured in LabVIEW yet.");
    return [...node.entrada(0), ...node.entrada(1), callByName("paths_equal"), ...(operation === "ne" ? [ins("i32.eqz")] : [])];
  }
  if (node.logicalTIn(0) === VARIANT) {
    if (operation !== "eq" && operation !== "ne") throw new Error("How LabVIEW orders two variants is not measured yet (DT-147).");
    return [...node.entrada(0), ...node.entrada(1), callRuntimeLibrary("variant_equal"), ...(operation === "ne" ? [ins("i32.eqz")] : [])];
  }
  if (isCollection(node.logicalTIn(0))) return [...compareCollections(node), i32Const(0), ins(opcode(`i32.${operation}${isEquality(operation) ? "" : "_s"}`))];
  // Strings are compared byte by byte, by the host, which gives -1, 0 or 1.
  if (node.tIn(0) === "string") return [...node.entrada(0), ...node.entrada(1), callRuntimeLibrary("cmp"), i32Const(0), ins(opcode(`i32.${operation}${operation === "eq" || operation === "ne" ? "" : "_s"}`))];
  return [...node.entrada(0), ...node.entrada(1), compareInstruction(node.tIn(0), operation)];
}

/** A comparison of the input with zero (Equal To 0?, Greater Than 0?…). */
export function compareWithZero(node: NodeEmission, operation: string): Instruction[] {
  return [...node.entrada(0), ...constantOf(node.tIn(0), 0), compareInstruction(node.tIn(0), operation)];
}

/** The larger or the smaller of two locals; with floats a NaN wins, as WebAssembly's own max and min do. */
function extreme(type: DataType, operation: string, first: number, second: number): Instruction[] {
  const [getFirst, getSecond] = [ins("local.get", first), ins("local.get", second)];
  if (isFloat(type)) return [getFirst, getSecond, ins(opcode(`${valueTypeOf(type)}.${operation}`))];
  return [getFirst, getSecond, getFirst, getSecond, compareInstruction(type, operation === "max" ? "gt" : "lt"), ins("select")];
}

/**
 * The larger (`operation` "max") or the smaller ("min") of two locals of type `type`. With floats, as LabVIEW's Max &
 * Min (checked in 2026 Q3): a NaN is ignored when the other is a number, and two NaNs give NaN. WebAssembly's
 * `f64.max` propagates the NaN instead, so the result is corrected through `scratch`, a temporary local.
 */
function maxOrMin(type: DataType, operation: string, first: number, second: number, scratch: number): Instruction[] {
  if (!isFloat(type)) return extreme(type, operation, first, second);
  const wasmType = valueTypeOf(type);
  const [getFirst, getSecond] = [ins("local.get", first), ins("local.get", second)];
  return [
    getSecond, getFirst, getSecond, ins(opcode(`${wasmType}.${operation}`)), getFirst, getFirst, ins(opcode(`${wasmType}.ne`)), ins("select"), ins("local.set", scratch),
    getFirst, ins("local.get", scratch), getSecond, getSecond, ins(opcode(`${wasmType}.ne`)), ins("select"),
  ];
}

/** Leaves whether the string whose handle is in the local `first` is less, by its bytes, than that of `second`. */
const isLessText = (first: number, second: number): Instruction[] => [ins("local.get", first), ins("local.get", second), callRuntimeLibrary("cmp"), i32Const(0), ins("i32.lt_s")];

/** The smaller or the larger string of two locals: the first of them when they are the same. */
const extremeText = (operation: "min" | "max", first: number, second: number): Instruction[] =>
  [ins("local.get", second), ins("local.get", first), ...(operation === "min" ? isLessText(second, first) : isLessText(first, second)), ins("select")];

/** In Range and Coerce of strings: as with numbers, but with crossed limits, which are not put in order (measured: "b" from "c" to "a" gives "a"). */
function textInRange(node: NodeEmission, [includeUpper, includeLower]: boolean[]): Instruction[] {
  const [upper, value, lower, raised] = Array.from({ length: 4 }, () => node.temporal("i32"));
  const isPast = (one: number, other: number, includes: boolean): Instruction[] => (includes ? isLessText(one, other) : [...isLessText(other, one), ins("i32.eqz")]);
  return [
    ...node.entrada(0), ins("local.set", upper), ...node.entrada(1), ins("local.set", value), ...node.entrada(2), ins("local.set", lower),
    ...extremeText("max", value, lower), ins("local.set", raised), ...extremeText("min", raised, upper),
    ...isPast(value, lower, includeLower), ins("i32.eqz"), ...isPast(upper, value, includeUpper), ins("i32.eqz"), ins("i32.and"),
  ];
}

/** Max & Min: gives max(x, y) and min(x, y). */
export function maxAndMin(node: NodeEmission): Instruction[] {
  const type = node.tOut(0);
  if (type === "string") {
    const [first, second] = [node.temporal("i32"), node.temporal("i32")];
    return [...node.entrada(0), ins("local.set", first), ...node.entrada(1), ins("local.set", second), ...extremeText("max", first, second), ...extremeText("min", first, second)];
  }
  if (isCollection(type)) {
    const [isLess, x, y] = [node.temporal("i32"), node.entrada(0), node.entrada(1)];
    return [...compareCollections(node), i32Const(0), ins("i32.lt_s"), ins("local.set", isLess), ...y, ...x, ins("local.get", isLess), ins("select"), ...x, ...y, ins("local.get", isLess), ins("select")];
  }
  const wasmType = valueTypeOf(type);
  const [first, second, scratch] = [node.temporal(wasmType), node.temporal(wasmType), node.temporal(wasmType)];
  return [
    ...node.entrada(0), ins("local.set", first), ...node.entrada(1), ins("local.set", second),
    ...maxOrMin(type, "max", first, second, scratch), ...maxOrMin(type, "min", first, second, scratch),
  ];
}

/**
 * In Range and Coerce (upper limit, x, lower limit). In Range? compares with the limits as they come, including each
 * end or not by the node's configuration; with crossed limits it is FALSE. coerced(x) brings x into the range with the
 * limits in order, and is NaN when x or a limit is. Checked in LabVIEW 2026 Q3.
 */
export function inRangeAndCoerce(node: NodeEmission): Instruction[] {
  const type = node.tOut(0);
  const wasmType = valueTypeOf(type);
  const [upper, value, lower, low, high, raised] = Array.from({ length: 6 }, () => node.temporal(wasmType));
  const config = node.nodo.config ?? {};
  const [includeUpper, includeLower] = [config["include-upper-limit"] ?? false, config["include-lower-limit"] ?? true];
  if (type === "string") return textInRange(node, [Boolean(includeUpper), Boolean(includeLower)]);
  return [
    ...node.entrada(0), ins("local.set", upper), ...node.entrada(1), ins("local.set", value), ...node.entrada(2), ins("local.set", lower),
    // coerced(x) = min(max(x, min(L, U)), max(L, U))
    ...extreme(type, "min", lower, upper), ins("local.set", low),
    ...extreme(type, "max", lower, upper), ins("local.set", high),
    ...extreme(type, "max", value, low), ins("local.set", raised),
    ...extreme(type, "min", raised, high),
    // In Range?
    ins("local.get", value), ins("local.get", lower), compareInstruction(type, includeLower ? "ge" : "gt"),
    ins("local.get", value), ins("local.get", upper), compareInstruction(type, includeUpper ? "le" : "lt"),
    ins("i32.and"),
  ];
}

/** Logical negation: of a Boolean, its opposite; of an integer, all its bits. */
export function negate(type: DataType): Instruction[] {
  if (type === "boolean") return [ins("i32.eqz")];
  return [...constantOf(type, -1), ins(opcode(`${valueTypeOf(type)}.xor`)), ...narrowInteger(type)];
}

/** A logical function of two inputs (And, Or, Exclusive Or). */
export function logical(node: NodeEmission, operation: string): Instruction[] {
  return [...node.entrada(0), ...node.entrada(1), ins(opcode(`${valueTypeOf(node.tOut(0))}.${operation}`))];
}

const COMPOUND_OPERATIONS: Record<string, string> = { add: "add", multiply: "mul", and: "and", or: "or", xor: "xor" };

/** What an inverted input or output of Compound Arithmetic becomes: negated (add), its reciprocal (multiply) or its bits negated. */
function compoundInversion(node: NodeEmission, mode: string, type: DataType): Instruction[] {
  const wasmType = valueTypeOf(type);
  // An integer of 8 or 16 bits wraps to its width, as every operation on it does: a U8 5 negated is 251.
  if (mode === "add") return isFloat(type) ? [ins(opcode(`${wasmType}.neg`))] : [...constantOf(type, -1), ins(opcode(`${wasmType}.mul`)), ...narrowInteger(type)];
  if (mode === "multiply") {
    const value = node.temporal(wasmType);
    return [ins("local.set", value), ...constantOf(type, 1), ins("local.get", value), ins(opcode(isFloat(type) ? `${wasmType}.div` : `${wasmType}.div_s`))];
  }
  return negate(type);
}

/** Compound Arithmetic: its operation over all its inputs, each inverted one inverted first. */
export function compoundArithmetic(node: NodeEmission): Instruction[] {
  const type = node.tOut(0);
  const wasmType = valueTypeOf(type);
  const mode = String(node.nodo.config?.mode ?? node.cat.bloque(node.nodo.tipo).config?.mode.value);
  const inverted = new Set(node.nodo.config?.inverted ?? []);
  const inputCount = node.cat.puertos(node.nodo).in.length;
  const code: Instruction[] = [];
  for (let input = 0; input < inputCount; input++) {
    code.push(...node.entrada(input));
    if (inverted.has(`value-${input}`)) code.push(...compoundInversion(node, mode, type));
    if (input) code.push(ins(opcode(`${wasmType}.${COMPOUND_OPERATIONS[mode]}`)), ...narrowInteger(type));
  }
  if (inverted.has("result")) code.push(...compoundInversion(node, mode, type));
  return code;
}
