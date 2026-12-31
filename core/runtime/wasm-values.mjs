// A scalar as JavaScript holds it on a panel and as the module holds it in WebAssembly: a Boolean is an i32 0 or 1, an
// I64 or U64 a BigInt both ways (DT-122), every other number a JavaScript number cut to its representation.

import { NUMERICOS, convertirValor, esEntero, representacion } from "../model/types.ts";
import { wideIntegerBits } from "../model/wide-integers.ts";
import { wasmTypeOf } from "../compiler/value-layout.ts";

/** A control's value as the module takes it, for a scalar of type `type`. */
export function toWasm(value, type) {
  if (type === "boolean") return value ? 1 : 0;
  const wasmType = wasmTypeOf(type);
  // A BigInt, or the decimal text a file keeps, is taken digit by digit: through a JavaScript number an I64 would lose
  // its last digits (DT-122). The bits wrap to 64, as the module holds a U64.
  if (wasmType === "i64") return wideIntegerBits(value, Math.round);
  // An integer goes in rounded and within its range, whoever gives it: the module takes a U8 it is handed for one (issue #8).
  if (wasmType === "i32") return (esEntero(type) ? Number(convertirValor(value ?? 0, type)) : Math.round(Number(value ?? 0))) | 0;
  return Number(value ?? 0);
}

/** What the module writes into an indicator, for a scalar of type `type`: a Boolean, a BigInt for an I64 or U64, else a number. */
export function fromWasm(value, type) {
  if (type === "boolean") return value !== 0;
  const representation = representacion(type);
  if (typeof value === "bigint") return representation === "u64" ? BigInt.asUintN(64, value) : value;
  if (representation === "u32") return value >>> 0;
  return NUMERICOS[representation]?.entero ? value | 0 : value;
}
