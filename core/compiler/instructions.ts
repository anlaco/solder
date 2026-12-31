// The instructions the compiler emits, as plain objects that wasm-encoder.ts encodes: `{ op }` or `{ op, arg }`, with
// WebAssembly's own text names for `op` ("i32.add", "local.get"). The compiler builds about 1,400 of them, so the
// builder keeps the short name `ins`, read as WebAssembly's mnemonics are; the two most frequent forms have their own.

import { esOp } from "./wasm-encoder.ts";
import type { Instruction, Opcode } from "./wasm-encoder.ts";

/** One instruction: its WebAssembly text name and, when it takes one, its immediate argument. */
export const ins = (op: Opcode, arg?: number | bigint): Instruction => (arg === undefined ? { op } : { op, arg });

/** Pushes the value of a local. */
export const localGet = (local: number): Instruction => ins("local.get", local);

/** Pushes a 32-bit integer constant. */
export const i32Const = (value: number): Instruction => ins("i32.const", value);

/**
 * An instruction's name made from parts (`${valueType}.div_s`) that the type check cannot follow: checked here, so a
 * name the encoder does not know fails when the compiler builds it, with the name, as the encoder would fail later.
 */
export function opcode(name: string): Opcode {
  if (!esOp(name)) throw new Error(`unknown WebAssembly instruction: ${name}`);
  return name;
}
