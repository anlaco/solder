// The JSON text of Solder's files (.ovi, type definitions), read and written so that no number changes (DT-122). JSON's
// numbers have any number of digits, but JavaScript's `JSON.parse` rounds each to a double: an I64 or U64 past 2^53
// would change in silence. So a 64-bit integer is written as its exact digits, and an integer a double cannot hold is
// read from its own text as a BigInt. Inf, -Inf and NaN, which JSON cannot hold, are written as LabVIEW's texts (DT-108).

import { specialNumbersAsText } from "./constant-values.ts";

const INDENT = 2;
const INTEGER_SOURCE = /^-?\d+$/;

/** JSON.rawJSON (Node 21, Chromium 114): the text it is given goes into the JSON as it is. TypeScript's lib lacks it. */
const rawJson = (JSON as unknown as { rawJSON: (text: string) => unknown }).rawJSON;

/** A `JSON.stringify` replacer: a BigInt as its digits, a number JSON cannot hold as its text. */
function fileValue(this: Record<string, unknown>, key: string, value: unknown): unknown {
  // `value` is a BigInt's text already (its toJSON, wide-integers.ts); its holder still has the BigInt.
  const original = this[key];
  if (typeof original === "bigint") return rawJson(original.toString());
  return specialNumbersAsText(key, value);
}

/** The text of a file's object: JSON with two-space indent and a final newline, always the same for the same object. */
export const fileJsonText = (file: unknown): string => `${JSON.stringify(file, fileValue, INDENT)}\n`;

/**
 * A `JSON.parse` reviver: an integer written with more digits than a double holds exactly comes back as a BigInt from its
 * own text (`context.source`, Node 21, Chromium 114, which TypeScript's lib lacks); every other number as `JSON.parse`
 * reads it (a DBL's digits are its double's, so it stays).
 */
function exactInteger(key: string, value: unknown, context?: { source?: string }): unknown {
  if (typeof value !== "number" || Number.isSafeInteger(value) || !INTEGER_SOURCE.test(context?.source ?? "")) return value;
  const exact = BigInt(context!.source!);
  return Number.isInteger(value) && BigInt(value) === exact ? value : exact;
}

/** A file's object from its text, every integer exact. */
// The reviver's third argument is not in TypeScript's lib (see above), so the reviver is passed as the lib's own type. The
// object is `any`, as JSON.parse gives it, until its reader validates it against its schema.
export const parseFileJson = (text: string): any => JSON.parse(text, exactInteger as (key: string, value: unknown) => unknown);
