// The instructions that push a constant of a Solder type, and the error cluster's layout (DT-042, DT-043).
//
// A cluster constant is the module's zero cluster: one block, all zeros and empty strings, that is the default value of
// every cluster. compile-ovi.ts reserves it once it knows the largest cluster of the OVI, and says where it is with
// `setModulePlaces`; until then it is address 0.

import { VARIANT, ERROR, esArray, esCluster, isCollection } from "../model/types.ts";
import { variantTypeBytes } from "../model/variant-type.ts";
import { wideIntegerBits } from "../model/wide-integers.ts";
import { ins, opcode } from "./instructions.ts";
import { isByReference } from "./memory-ops.ts";
import { clusterLayout, wasmTypeOf } from "./wasm-types.ts";
import type { LaidOutField } from "./wasm-types.ts";
import type { NodeEmission } from "./compiler-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { Value } from "../model/graph-shapes.ts";
import type { Instruction } from "./wasm-encoder.ts";

let zeroClusterAddress = 0;

let placeOfString: (bytes: Uint8Array) => number = () => {
  throw new Error("No OVI is being compiled: the bytes of a type have no place.");
};
/** The cell of each type's bytes in the OVI being compiled, by the type's JSON. */
let cellsOfTypes = new Map<string, number>();

/** Where the OVI being compiled keeps its zero cluster, and what gives a string constant its cell. */
export function setModulePlaces(zeroCluster: number, stringPlace: (bytes: Uint8Array) => number): void {
  zeroClusterAddress = zeroCluster;
  placeOfString = stringPlace;
  cellsOfTypes = new Map();
}

function cellOfType(type: DataType): number {
  const said = JSON.stringify(type);
  const known = cellsOfTypes.get(said) ?? placeOfString(variantTypeBytes(type));
  cellsOfTypes.set(said, known);
  return known;
}

/** Pushes the cell of the bytes that say `type` (core/model/variant-type.ts). */
export const typeBytesOf = (type: DataType): Instruction => ins("i32.const", cellOfType(type));

/** The empty array is handle 0, as in LabVIEW. */
const EMPTY_ARRAY_HANDLE = 0;

/** Pushes the constant `value` of type `type`; a cluster is the zero cluster and an array the empty one, whatever `value`. */
export function constantOf(type: DataType | undefined, value: Value): Instruction[] {
  if (esCluster(type)) return [ins("i32.const", zeroClusterAddress)];
  if (esArray(type)) return [ins("i32.const", EMPTY_ARRAY_HANDLE)];
  const wasmType = wasmTypeOf(type);
  if (wasmType === "f64" || wasmType === "f32") return [ins(opcode(`${wasmType}.const`), Number(value))];
  if (wasmType === "i64") return [ins("i64.const", wideIntegerBits(value))];
  return [ins("i32.const", Number(value) | 0)];
}

/** Where status, code and source lie in an error cluster (DT-043), and its size (`tam`). */
export const ERROR_FIELDS = (() => {
  const fields = clusterLayout(ERROR).campos;
  return { status: fields[0].off, code: fields[1].off, source: fields[2].off, tam: clusterLayout(ERROR).tam };
})();

/**
 * Reads the given fields of the cluster at the node's input, without copying (DT-042): a string or a cluster by its
 * address, a scalar by its value.
 */
export function readClusterFields(node: NodeEmission, fields: LaidOutField[]): Instruction[] {
  const cluster = node.temporal("i32");
  const reads = [...node.entrada(0), ins("local.set", cluster)];
  for (const field of fields) {
    if (isByReference(field.tipo)) reads.push(ins("local.get", cluster), ins("i32.const", field.off), ins("i32.add"));
    else reads.push(ins("local.get", cluster), ins(opcode(`${wasmTypeOf(field.tipo)}.load`), field.off));
  }
  return reads;
}

/** The bytes of scalar `value` of type `type` as the memory holds it, little-endian: what a place starts with. */
export function scalarBytes(type: DataType, value: Value | undefined): Uint8Array {
  const wasmType = wasmTypeOf(type);
  const bytes = new Uint8Array(wasmType === "f64" || wasmType === "i64" ? 8 : 4);
  // A variant in a constant holds nothing, and a collection is empty: its cell is 0.
  if (type === VARIANT || isCollection(type)) return bytes;
  const view = new DataView(bytes.buffer);
  if (wasmType === "f64") view.setFloat64(0, Number(value ?? 0), true);
  else if (wasmType === "f32") view.setFloat32(0, Number(value ?? 0), true);
  else if (wasmType === "i64") view.setBigInt64(0, wideIntegerBits(value), true);
  else view.setInt32(0, type === "boolean" ? (value ? 1 : 0) : Number(value ?? 0) | 0, true);
  return bytes;
}
