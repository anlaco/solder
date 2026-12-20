// How Solder's types are held in WebAssembly (DT-039, DT-042): the value type of each, the layout of a cluster in
// linear memory, and the instructions that convert a value from one numeric type to another, as LabVIEW's coercion dot.

import { NUMERICOS, esArray, esCluster, esEntero, esNumerico, representacion } from "../model/types.ts";
import { ins, opcode } from "./instructions.ts";
import { NOT_A_NUMBER_TO_INFINITY } from "./runtime-functions.ts";
import type { ArrayType, DataType } from "../model/types.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** A field of a cluster laid out in memory: its offset, name and type. The names are read by the runtime. */
export interface LaidOutField {
  off: number;
  nombre: string;
  tipo: DataType;
}

/** A cluster laid out in memory: its size, 8-aligned, and its fields. */
export interface ClusterLayout {
  tam: number;
  campos: LaidOutField[];
}

/** The WebAssembly value type a Solder type travels as, or null for one that has none. */
export function wasmTypeOf(type: DataType | undefined): ValueType | null {
  if (type === "boolean") return "i32";
  // A string travels as its handle, the address of its cell in the data space; a cluster or an array, as the address
  // of its block (DT-042).
  if (type === "string" || esCluster(type) || esArray(type)) return "i32";
  if (!esNumerico(type)) return null;
  const representation = representacion(type);
  if (representation === "number") return "f64";
  if (representation === "sgl") return "f32";
  return NUMERICOS[representation].bits === 64 ? "i64" : "i32";
}

/**
 * The WebAssembly value type of a type that must have one: what a local, a cell or a stack slot holding it is. A type
 * with none (void, a refnum the compiler cannot carry) is a fault of the caller, reported with the type.
 */
export function valueTypeOf(type: DataType | undefined): ValueType {
  const valueType = wasmTypeOf(type);
  if (!valueType) throw new Error(`${JSON.stringify(type)} has no WebAssembly value type.`);
  return valueType;
}

/** The WebAssembly type an integer lives in. */
export type IntegerValueType = "i32" | "i64";

/** The WebAssembly type of an integer (or Boolean) a node's terminal guarantees; any other is a fault of the caller. */
export function integerValueTypeOf(type: DataType | undefined): IntegerValueType {
  const valueType = valueTypeOf(type);
  if (valueType !== "i32" && valueType !== "i64") throw new Error(`${JSON.stringify(type)} is not an integer.`);
  return valueType;
}

/** A type a node's terminal guarantees to be an array, as an ArrayType; any other is a fault of the caller. */
export function arrayTypeOf(type: DataType | undefined): ArrayType {
  if (!esArray(type)) throw new Error(`${JSON.stringify(type)} is not an array.`);
  return type;
}

/** What NUMERICOS says of a numeric type or an enum's representation, or undefined for any other type. */
const numericInfo = (type: DataType | undefined) => (esNumerico(type) ? NUMERICOS[representacion(type)] : undefined);
export const isSigned = (type: DataType | undefined): boolean => numericInfo(type)?.signo ?? true;
export const bitWidth = (type: DataType | undefined): number => numericInfo(type)?.bits ?? 32;
export const isFloat = (type: DataType | undefined): boolean => esNumerico(type) && !esEntero(type);

const CLUSTER_ALIGNMENT = 8;
const alignUp = (offset: number, alignment: number): number => (offset + alignment - 1) & ~(alignment - 1);

/**
 * A cluster's layout in memory, as LabVIEW's (DT-042 §3): its fields in order, each scalar inside, aligned to its
 * size; a string as the cell of its handle; a cluster inside another, inline and aligned to 8. `tam` (its size) is
 * aligned to 8. The field names (`tam`, `campos`, `off`, `nombre`, `tipo`) are read by the runtime, so they stay.
 */
export function clusterLayout(type: DataType | undefined): ClusterLayout {
  if (!esCluster(type)) throw new Error(`${JSON.stringify(type)} is not a cluster: it has no layout of fields.`);
  let offset = 0;
  const campos: LaidOutField[] = [];
  for (const field of type.cluster) {
    const size = esCluster(field.type) ? clusterLayout(field.type).tam : ["f64", "i64"].includes(wasmTypeOf(field.type) ?? "") ? 8 : 4;
    offset = alignUp(offset, esCluster(field.type) ? CLUSTER_ALIGNMENT : size);
    campos.push({ off: offset, nombre: field.name, tipo: field.type });
    offset += size;
  }
  return { tam: alignUp(offset, CLUSTER_ALIGNMENT), campos };
}

/** Cuts an 8- or 16-bit integer back to its size, as LabVIEW wraps it on overflow. */
export function narrowInteger(type: DataType): Instruction[] {
  if (!esEntero(type) || bitWidth(type) > 16) return [];
  if (isSigned(type)) return [ins(bitWidth(type) === 8 ? "i32.extend8_s" : "i32.extend16_s")];
  return [ins("i32.const", bitWidth(type) === 8 ? 0xff : 0xffff), ins("i32.and")];
}

/** The range a float is clamped to before it becomes a small integer: [signed low, signed high, unsigned low, unsigned high]. */
const SMALL_INTEGER_RANGES: Record<number, number[]> = { 8: [-128, 127, 0, 255], 16: [-32768, 32767, 0, 65535] };

/**
 * From a float to an integer: rounded to the nearest, ties to even, and saturated, as LabVIEW does (NI's help,
 * "Numeric Conversion"); a NaN gives the largest value of the type, as +∞ does (measured in 2026 Q3,
 * labview-captures/reports/2026-11-16-numeric-edges.md Q4). The work is done in f64, which holds every f32.
 */
function floatToInteger(fromWasm: ValueType | null, toWasm: ValueType | null, to: DataType): Instruction[] {
  const conversion = [...(fromWasm === "f32" ? [ins("f64.promote_f32")] : []), NOT_A_NUMBER_TO_INFINITY, ins("f64.nearest")];
  if (bitWidth(to) <= 16) {
    const range = SMALL_INTEGER_RANGES[bitWidth(to)];
    const [low, high] = isSigned(to) ? range.slice(0, 2) : range.slice(2);
    conversion.push(ins("f64.const", low), ins("f64.max"), ins("f64.const", high), ins("f64.min"));
  }
  conversion.push(ins(opcode(`${toWasm}.trunc_sat_f64_${isSigned(to) ? "s" : "u"}`)));
  return conversion;
}

/**
 * The instructions that convert the value on the stack from type `from` to type `to`, or null when a Boolean meets a
 * type of another width. Between integers the low bits are kept (unverified in LabVIEW: the common type never narrows,
 * so it does not happen today).
 */
export function convertValue(from: DataType, to: DataType): Instruction[] | null {
  if (from === to || JSON.stringify(from) === JSON.stringify(to)) return [];
  const [fromWasm, toWasm] = [wasmTypeOf(from), wasmTypeOf(to)];
  if (from === "boolean" || to === "boolean") return fromWasm === toWasm ? [] : null;
  if (isFloat(from) && isFloat(to)) return fromWasm === toWasm ? [] : [ins(toWasm === "f64" ? "f64.promote_f32" : "f32.demote_f64")];
  if (!isFloat(from) && isFloat(to)) return [ins(opcode(`${toWasm}.convert_${fromWasm}_${isSigned(from) ? "s" : "u"}`))];
  if (isFloat(from)) return floatToInteger(fromWasm, toWasm, to);
  const widening: Instruction[] = [];
  if (fromWasm === "i32" && toWasm === "i64") widening.push(ins(isSigned(from) ? "i64.extend_i32_s" : "i64.extend_i32_u"));
  if (fromWasm === "i64" && toWasm === "i32") widening.push(ins("i32.wrap_i64"));
  return [...widening, ...narrowInteger(to)];
}

/**
 * The instructions that convert the value on the stack from `from` to `to`, for a pair that has a conversion: a node
 * whose types have none is refused with an error before it is emitted.
 */
export function coercion(from: DataType, to: DataType): Instruction[] {
  const instructions = convertValue(from, to);
  if (!instructions) throw new Error(`A value of ${JSON.stringify(from)} cannot be converted into ${JSON.stringify(to)}.`);
  return instructions;
}

/** An integer constant of the value type `wasmType` ("i32" or "i64"). */
export const integerConstant = (wasmType: IntegerValueType, value: number | bigint): Instruction => ins(opcode(`${wasmType}.const`), wasmType === "i64" ? BigInt(value) : Number(value));

/** The low `width` bits set to one (only for widths under 32 bits). */
export const lowBitsMask = (width: number): bigint => (1n << BigInt(width)) - 1n;
