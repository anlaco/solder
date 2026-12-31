// The names a Formula Node's text knows (DT-152): its types, its functions, its one constant and its keywords, told apart by upper and lower
// case, as measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-24-formula-node-language.md). None can name a variable.

import type { NumericType } from "../types.ts";

/** The type specifiers of a declaration and the types they are. There is no 64-bit integer (measured). */
export const TYPE_NAMES: Readonly<Record<string, NumericType>> = {
  float: "number", float32: "sgl", float64: "number",
  int: "i32", int8: "i8", int16: "i16", int32: "i32",
  uInt8: "u8", uInt16: "u16", uInt32: "u32",
};

export const CONSTANTS: Readonly<Record<string, number>> = { pi: Math.PI };

/** The function that asks an array for its size: the only place an array goes whole. */
export const SIZE_OF_DIMENSION = "sizeOfDim";

/** Each function and how many arguments it takes. */
export const FUNCTION_ARGUMENTS: Readonly<Record<string, number>> = {
  abs: 1, acos: 1, acosh: 1, asin: 1, asinh: 1, atan: 1, atan2: 2, atanh: 1, ceil: 1, cos: 1, cosh: 1, cot: 1, csc: 1, exp: 1, expm1: 1, floor: 1, getexp: 1, getman: 1,
  int: 1, intrz: 1, ln: 1, lnp1: 1, log: 1, log2: 1, max: 2, min: 2, mod: 2, pow: 2, rand: 0, rem: 2, sec: 1, sign: 1, sin: 1, sinc: 1, sinh: 1, [SIZE_OF_DIMENSION]: 2, sqrt: 1, tan: 1, tanh: 1,
};

const KEYWORDS = new Set(["if", "else", "for", "while", "do", "switch", "case", "default", "break", "continue"]);

const isKnown = (table: Readonly<Record<string, unknown>>, name: string): boolean => Object.hasOwn(table, name);
export const isTypeName = (name: string): boolean => isKnown(TYPE_NAMES, name);
export const isFunctionName = (name: string): boolean => isKnown(FUNCTION_ARGUMENTS, name);
/** Whether a name is the language's own, so that no variable nor terminal can have it. */
export const isReserved = (name: string): boolean => KEYWORDS.has(name) || isTypeName(name) || isFunctionName(name) || isKnown(CONSTANTS, name);

const NAME = /^[A-Za-z_]\w*$/;
/** Whether a terminal can have the name `text`: letters without accents, digits and `_`. */
export const isVariableName = (text: string): boolean => NAME.test(text) && !isReserved(text);
