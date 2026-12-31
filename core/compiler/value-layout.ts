// How a value of each Solder type is laid out in the module's memory and in its flat form (DT-042, DT-044), apart from the
// instructions that move it (wasm-types.ts, memory-ops.ts): whoever reads the bytes, a host or the screen of a built
// application, needs this and nothing of the compiler.

import { NUMERICOS, VARIANT, esArray, esCluster, esNumerico, isCollection, representacion } from "../model/types.ts";
import type { DataType, NumericType } from "../model/types.ts";
import type { Opcode, ValueType } from "./wasm-encoder.ts";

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
  // A string, a variant or a collection travels as its handle, the address of its cell in the data space; a cluster or an array, as the
  // address of its block (DT-042).
  if (isByReference(type)) return "i32";
  if (!esNumerico(type)) return null;
  const representation = representacion(type);
  if (representation === "number") return "f64";
  if (representation === "sgl") return "f32";
  return NUMERICOS[representation].bits === 64 ? "i64" : "i32";
}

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

/** Is a value of this type a cell that holds the address of a block: a string, a variant, a map, a set or an array? */
export const isHandle = (t: DataType | undefined): boolean => t === "string" || t === VARIANT || isCollection(t) || esArray(t);

/** Does a value of this type live by reference, in a cell or a block: a handle or a cluster? */
export const isByReference = (t: DataType | undefined): boolean => isHandle(t) || esCluster(t);

/** An array element held by value: its size, and how it is loaded and stored. */
export interface ElementByValue {
  tam: number;
  ref?: false;
  carga: Opcode;
  guarda: Opcode;
}

/** An array element held by reference (a string, a cluster, an array): its size; its address is its handle. */
export interface ElementByReference {
  tam: number;
  ref: true;
}

export type ArrayElement = ElementByValue | ElementByReference;

/**
 * How an array's element is stored (DT-042): its size (`tam`) and how it is loaded (`carga`) and stored (`guarda`).
 * An element that is a string, a variant, a cluster or an array goes by reference (`ref`): its address inside the array is its
 * handle. The keys are read by the host, so they stay.
 */
export function arrayElement(t: DataType): ArrayElement {
  if (isByReference(t)) return { tam: esCluster(t) ? clusterLayout(t).tam : 4, ref: true };
  if (t === "boolean") return { tam: 1, carga: "i32.load8_u", guarda: "i32.store8" };
  const n = NUMERICOS[representacion(t) as NumericType];
  if (!n.entero) return n.bits === 32 ? { tam: 4, carga: "f32.load", guarda: "f32.store" } : { tam: 8, carga: "f64.load", guarda: "f64.store" };
  if (n.bits === 64) return { tam: 8, carga: "i64.load", guarda: "i64.store" };
  if (n.bits === 32) return { tam: 4, carga: "i32.load", guarda: "i32.store" };
  if (n.bits === 16) return { tam: 2, carga: n.signo ? "i32.load16_s" : "i32.load16_u", guarda: "i32.store16" };
  return { tam: 1, carga: n.signo ? "i32.load8_s" : "i32.load8_u", guarda: "i32.store8" };
}
