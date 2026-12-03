// A scalar as JavaScript holds it on a panel and as the module holds it in WebAssembly: a Boolean is an i32 0 or 1, an
// I64 or U64 a BigInt, every other number a JavaScript number cut to its representation.

import { NUMERICOS, representacion } from "../model/types.mjs";
import { wasmTypeOf } from "../compiler/wasm-types.mjs";

/** A control's value as the module takes it, for a scalar of type `type`. */
export function toWasm(value, type) {
  if (type === "boolean") return value ? 1 : 0;
  const wasmType = wasmTypeOf(type);
  // A BigInt is kept as it is: through a JavaScript number an I64 would lose its last digits.
  if (wasmType === "i64") return typeof value === "bigint" ? BigInt.asIntN(64, value) : BigInt(Math.round(Number(value ?? 0)));
  if (wasmType === "i32") return Math.round(Number(value ?? 0)) | 0;
  return Number(value ?? 0);
}

/** What the module writes into an indicator, for a scalar of type `type`: a JavaScript number or a Boolean. */
export function fromWasm(value, type) {
  if (type === "boolean") return value !== 0;
  const representation = representacion(type);
  if (typeof value === "bigint") return Number(representation === "u64" ? BigInt.asUintN(64, value) : value);
  if (representation === "u32") return value >>> 0;
  return NUMERICOS[representation]?.entero ? value | 0 : value;
}
