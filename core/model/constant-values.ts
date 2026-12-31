// The values that constants and controls store in Solder's files: what a scalar value may be, checked when the file
// is read (issue #22), and the numbers JSON cannot hold, written as the texts LabVIEW shows (DT-108). Only scalars, arrays
// of them and variants (DT-147), whose values say their own type, are handled here; paths, clusters and the rest keep their own readers, and a cluster's elements are
// read one by one as objects of their own.

import { TIME_STAMP, TIME_STAMP_LAYOUT, VARIANT, convertirValor, esArray, esCluster, esEntero, esEnum, esNumerico, isCollection, isSet, itemOfCollection, representacion, withoutOneDimension } from "./types.ts";
import { isIntegerText, isWideInteger, toWideInteger } from "./wide-integers.ts";
import type { ClusterType, DataType, MapType, SetType } from "./types.ts";
import type { WideInteger } from "./wide-integers.ts";
import type { Value } from "./graph-shapes.ts";

/** The text of each number JSON cannot hold, as LabVIEW shows it (`formatear` in types.ts). */
const INFINITY_TEXT = "Inf";
const MINUS_INFINITY_TEXT = "-Inf";
const NAN_TEXT = "NaN";
const NUMBER_OF_TEXT = new Map([[INFINITY_TEXT, Infinity], [MINUS_INFINITY_TEXT, -Infinity], [NAN_TEXT, NaN]]);

/** A `JSON.stringify` replacer that writes Inf, -Inf and NaN, wherever they are, as their texts instead of `null`. */
export function specialNumbersAsText(key: string, value: unknown): unknown {
  if (typeof value !== "number" || Number.isFinite(value)) return value;
  if (Number.isNaN(value)) return NAN_TEXT;
  return value > 0 ? INFINITY_TEXT : MINUS_INFINITY_TEXT;
}

/** Words for the kind each scalar type needs, for the message. */
const TEXT = "text";
const BOOLEAN = "true or false";
const NUMBER = `a number (or "${INFINITY_TEXT}", "${MINUS_INFINITY_TEXT}", "${NAN_TEXT}")`;
const WIDE_INTEGER = "an integer";
const TIME_STAMP_WORDS = "a time stamp: its seconds and its fraction, two integers";
const COLLECTION_WORDS = "a list: the elements of a set, or the [key, value] pairs of a map";
const VARIANT_WORDS = "a variant: a type, its value and its attributes";

/**
 * The kind of value `type` needs and whether `value` is one, or null for a type not checked here. A number may also
 * be null: an Inf or NaN saved before DT-108, which cannot be told apart and reads as the block's default.
 */
interface ExpectedKind {
  words: string;
  accepts: (value: unknown) => boolean;
}

function expectedKind(type: DataType | undefined): ExpectedKind | null {
  if (type === "string") return { words: TEXT, accepts: (value: unknown) => typeof value === "string" };
  if (type === VARIANT) return { words: VARIANT_WORDS, accepts: isVariantValue };
  if (type === TIME_STAMP) return { words: TIME_STAMP_WORDS, accepts: isTimeStampValue };
  if (type === "boolean") return { words: BOOLEAN, accepts: (value: unknown) => typeof value === "boolean" };
  // A 64-bit integer is read as a BigInt when a double cannot hold it (file-json.ts, DT-122); a file written on
  // 2026-12-03 before that holds its decimal text.
  if (isWideInteger(representacion(type))) return { words: WIDE_INTEGER, accepts: (value: unknown) => typeof value === "number" || typeof value === "bigint" || isIntegerText(value) };
  if (esNumerico(type)) return { words: NUMBER, accepts: (value: unknown) => value === null || typeof value === "number" || typeof value === "bigint" || NUMBER_OF_TEXT.has(value as string) };
  if (isCollection(type)) return { words: COLLECTION_WORDS, accepts: (value: unknown) => isCollectionValue(value, type) };
  return null;
}

/** Whether `value` is a set's list of elements, or a map's of pairs, a key and its value, each of its type. Their order is the module's to check. */
function isCollectionValue(value: unknown, type: SetType | MapType): boolean {
  const isOf = (item: unknown, held: DataType) => expectedKind(held)?.accepts(item) ?? true;
  if (!Array.isArray(value)) return false;
  if (isSet(type)) return value.every((element) => isOf(element, type.set));
  return value.every((pair) => Array.isArray(pair) && pair.length === 2 && isOf(pair[0], type.map.key) && isOf(pair[1], type.map.value));
}

/** Whether `value` is a time stamp's: whole seconds since 1904-01-01 UTC and a fraction in units of 2^-64 s (DT-097). */
function isTimeStampValue(value: unknown): boolean {
  const isInteger = (part: unknown): boolean => Number.isInteger(part) || typeof part === "bigint" || isIntegerText(part);
  return !!value && typeof value === "object" && Object.keys(value).length === 2 && TIME_STAMP_LAYOUT.cluster.every(({ name }) => isInteger((value as Record<string, unknown>)[name]));
}

/** A variant as a panel holds it (DT-147 §4, core/runtime/variant-value.mjs): what the file stores for one. */
interface VariantValue {
  type?: DataType;
  label?: string;
  value?: unknown;
  attributes: { name: string; variant: VariantValue }[];
}

/** Whether `value` has a variant's shape, its attributes too, and data of the type it says. */
function isVariantValue(value: unknown): value is VariantValue {
  if (!value || typeof value !== "object") return false;
  const { type, value: data, attributes } = value as Partial<VariantValue>;
  if (!Array.isArray(attributes) || (type === undefined) !== (data === undefined)) return false;
  const kind = expectedKind(type);
  return (!kind || kind.accepts(data)) && attributes.every((attribute) => typeof attribute?.name === "string" && isVariantValue(attribute.variant));
}

/** `variant` with its data, and that of its attributes, changed by `convert`, which is told their type. */
function withVariantData(variant: VariantValue, convert: (value: unknown, type: DataType | undefined) => unknown): VariantValue {
  const attributes = variant.attributes.map(({ name, variant: held }) => ({ name, variant: withVariantData(held, convert) }));
  return { ...variant, ...(variant.type !== undefined && { value: convert(variant.value, variant.type) }), attributes };
}

/**
 * Throws `ErrorType` when `value`, the value an object named `name` stores for its `type`, is not of that type's kind.
 * An absent value is the block's own default and passes.
 */
export function checkScalarValue({ name, type, value, ErrorType }: { name: string; type: DataType | undefined; value: unknown; ErrorType: new (message: string) => Error }): void {
  if (value === undefined) return;
  const kind = expectedKind(type);
  if (!kind || kind.accepts(value)) return;
  throw new ErrorType(`"${name}" holds ${JSON.stringify(value)} as its value, which must be ${kind.words}`);
}

/**
 * `value` as the file stores it for `type`, read back: the texts of DT-108 become their numbers where `type` (or, in an
 * array or a cluster, its element's type) is numeric, and a 64-bit integer becomes a BigInt (DT-122). Anything else is
 * returned as it is.
 */
export function valueFromFile(value: unknown, type: DataType | undefined): unknown {
  if (isWideInteger(representacion(type))) return value === undefined || value === null ? value : toWideInteger(value as Value, representacion(type) as WideInteger);
  // A float written with an integer's many digits is read as a BigInt (file-json.ts): a DBL takes its nearest double.
  if (esNumerico(type)) return narrowNumberFromFile(value, type);
  if (type === VARIANT && isVariantValue(value)) return withVariantData(value, valueFromFile);
  if (type === TIME_STAMP && isTimeStampValue(value)) return clusterFromFile(value as Record<string, unknown>, TIME_STAMP_LAYOUT);
  if (esArray(type) && Array.isArray(value)) return value.map((element: unknown) => valueFromFile(element, withoutOneDimension(type)));
  if (isCollection(type) && Array.isArray(value)) return value.map((item: unknown) => valueFromFile(item, itemOfCollection(type)));
  if (esCluster(type) && value && typeof value === "object") return clusterFromFile(value as unknown[] | Record<string, unknown>, type);
  return value;
}

/**
 * A number of at most 32 bits, or a float, read by its type: an integer's is rounded and kept in its range, as LabVIEW does with
 * one typed in a control (3000000000 in an I32 is 2147483647, reports/2026-10-15-numeric-display.md) and as To Unsigned Byte Integer
 * does (300 is 255, -5 is 0, 2.5 is 2, reports/2026-11-16-numeric-edges.md). Without it a U8 ran as 4294967295 (issue #8).
 * An enum's value is an item, checked against its items elsewhere.
 */
function narrowNumberFromFile(value: unknown, type: DataType): unknown {
  const number = NUMBER_OF_TEXT.has(value as string) ? NUMBER_OF_TEXT.get(value as string) : typeof value === "bigint" ? Number(value) : value;
  return typeof number === "number" && esEntero(type) && !esEnum(type) ? convertirValor(number, type) : number;
}

/**
 * `value` as the file stores it for `type`: a 64-bit integer as a BigInt whether it is held as one or as a number, which
 * the file's writer gives its exact digits (file-json.ts, DT-122); anything else as it is.
 */
export function valueToFile(value: unknown, type: DataType | undefined): unknown {
  if (value === undefined || value === null) return value;
  if (isWideInteger(representacion(type))) return toWideInteger(value as Value, representacion(type) as WideInteger);
  if (type === VARIANT && isVariantValue(value)) return withVariantData(value, valueToFile);
  if (esArray(type) && Array.isArray(value)) return value.map((element: unknown) => valueToFile(element, withoutOneDimension(type)));
  if (isCollection(type) && Array.isArray(value)) return value.map((item: unknown) => valueToFile(item, itemOfCollection(type)));
  return value;
}

/** A cluster's value, a list in cluster order or a record by name (cluster-values.ts), each element read by its type. */
function clusterFromFile(value: unknown[] | Record<string, unknown>, type: ClusterType): unknown {
  if (Array.isArray(value)) return value.map((element, index): unknown => valueFromFile(element, type.cluster[index]?.type));
  const typeByName = new Map(type.cluster.map((field) => [field.name, field.type] as const));
  return Object.fromEntries(Object.entries(value).map(([name, element]): [string, unknown] => [name, valueFromFile(element, typeByName.get(name))]));
}

/**
 * The editor's clipboard carries graph fragments between windows as JSON (spec/05 rule 73), where a string may hold
 * any text, "Inf" included; so there each number JSON cannot hold, and each BigInt (DT-122), travels as an object no
 * graph holds.
 */
const CLIPBOARD_NUMBER_KEY = "solder-non-finite-number";
const CLIPBOARD_BIGINT_KEY = "solder-bigint";

/** The text of a clipboard packet, keeping Inf, -Inf, NaN and BigInts. */
export const clipboardText = (packet: unknown): string =>
  JSON.stringify(packet, function tagged(this: Record<string, unknown>, key: string, value: unknown) {
    // `value` is a BigInt's text already (wide-integers.ts); the holder still has the BigInt.
    if (typeof this[key] === "bigint") return { [CLIPBOARD_BIGINT_KEY]: value };
    return typeof value === "number" && !Number.isFinite(value) ? { [CLIPBOARD_NUMBER_KEY]: specialNumbersAsText(key, value) } : value;
  });

const isTaggedWith = (value: unknown, tag: string): value is Record<string, string> => !!value && typeof value === "object" && Object.keys(value).length === 1 && tag in value;

/** A clipboard packet from its text, its Inf, -Inf, NaN and BigInts restored. */
// The packet is whatever graph fragment the editor copied: its shape is the reader's to know.
export function clipboardPacket(text: string): any {
  return JSON.parse(text, (key, value: unknown) => {
    if (isTaggedWith(value, CLIPBOARD_BIGINT_KEY)) return BigInt(value[CLIPBOARD_BIGINT_KEY]!);
    return isTaggedWith(value, CLIPBOARD_NUMBER_KEY) ? NUMBER_OF_TEXT.get(value[CLIPBOARD_NUMBER_KEY]!) : value;
  });
}
