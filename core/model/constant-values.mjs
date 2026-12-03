// The values that constants and controls store in Solder's files: what a scalar value may be, checked when the file
// is read (issue #22), and the numbers JSON cannot hold, written as the texts LabVIEW shows (DT-108). Only scalars and
// arrays of them are handled here; paths, clusters and the rest keep their own readers, and a cluster's elements are
// read one by one as objects of their own.

import { esArray, esCluster, esNumerico, representacion, withoutOneDimension } from "./types.mjs";
import { isIntegerText, isWideInteger, toWideInteger } from "./wide-integers.mjs";

/** The text of each number JSON cannot hold, as LabVIEW shows it (`formatear` in types.mjs). */
const INFINITY_TEXT = "Inf";
const MINUS_INFINITY_TEXT = "-Inf";
const NAN_TEXT = "NaN";
const NUMBER_OF_TEXT = new Map([[INFINITY_TEXT, Infinity], [MINUS_INFINITY_TEXT, -Infinity], [NAN_TEXT, NaN]]);

/** A `JSON.stringify` replacer that writes Inf, -Inf and NaN, wherever they are, as their texts instead of `null`. */
export function specialNumbersAsText(key, value) {
  if (typeof value !== "number" || Number.isFinite(value)) return value;
  if (Number.isNaN(value)) return NAN_TEXT;
  return value > 0 ? INFINITY_TEXT : MINUS_INFINITY_TEXT;
}

/** Words for the kind each scalar type needs, for the message. */
const TEXT = "text";
const BOOLEAN = "true or false";
const NUMBER = `a number (or "${INFINITY_TEXT}", "${MINUS_INFINITY_TEXT}", "${NAN_TEXT}")`;
const WIDE_INTEGER = "an integer";

/**
 * The kind of value `type` needs and whether `value` is one, or null for a type not checked here. A number may also
 * be null: an Inf or NaN saved before DT-108, which cannot be told apart and reads as the block's default.
 */
function expectedKind(type) {
  if (type === "string") return { words: TEXT, accepts: (value) => typeof value === "string" };
  if (type === "boolean") return { words: BOOLEAN, accepts: (value) => typeof value === "boolean" };
  // A 64-bit integer is read as a BigInt when a double cannot hold it (file-json.mjs, DT-122); a file written on
  // 2026-12-03 before that holds its decimal text.
  if (isWideInteger(representacion(type))) return { words: WIDE_INTEGER, accepts: (value) => typeof value === "number" || typeof value === "bigint" || isIntegerText(value) };
  if (esNumerico(type)) return { words: NUMBER, accepts: (value) => value === null || typeof value === "number" || typeof value === "bigint" || NUMBER_OF_TEXT.has(value) };
  return null;
}

/**
 * Throws `ErrorType` when `value`, the value an object named `name` stores for its `type`, is not of that type's kind.
 * An absent value is the block's own default and passes.
 */
export function checkScalarValue({ name, type, value, ErrorType }) {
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
export function valueFromFile(value, type) {
  if (isWideInteger(representacion(type))) return value === undefined || value === null ? value : toWideInteger(value, representacion(type));
  // A float written with an integer's many digits is read as a BigInt (file-json.mjs): a DBL takes its nearest double.
  if (esNumerico(type)) return NUMBER_OF_TEXT.has(value) ? NUMBER_OF_TEXT.get(value) : typeof value === "bigint" ? Number(value) : value;
  if (esArray(type) && Array.isArray(value)) return value.map((element) => valueFromFile(element, withoutOneDimension(type)));
  if (esCluster(type) && value && typeof value === "object") return clusterFromFile(value, type);
  return value;
}

/**
 * `value` as the file stores it for `type`: a 64-bit integer as a BigInt whether it is held as one or as a number, which
 * the file's writer gives its exact digits (file-json.mjs, DT-122); anything else as it is.
 */
export function valueToFile(value, type) {
  if (value === undefined || value === null) return value;
  if (isWideInteger(representacion(type))) return toWideInteger(value, representacion(type));
  if (esArray(type) && Array.isArray(value)) return value.map((element) => valueToFile(element, withoutOneDimension(type)));
  return value;
}

/** A cluster's value, a list in cluster order or a record by name (cluster-values.mjs), each element read by its type. */
function clusterFromFile(value, type) {
  if (Array.isArray(value)) return value.map((element, index) => valueFromFile(element, type.cluster[index]?.type));
  const typeByName = new Map(type.cluster.map((field) => [field.name, field.type]));
  return Object.fromEntries(Object.entries(value).map(([name, element]) => [name, valueFromFile(element, typeByName.get(name))]));
}

/**
 * The editor's clipboard carries graph fragments between windows as JSON (spec/05 rule 73), where a string may hold
 * any text, "Inf" included; so there each number JSON cannot hold, and each BigInt (DT-122), travels as an object no
 * graph holds.
 */
const CLIPBOARD_NUMBER_KEY = "solder-non-finite-number";
const CLIPBOARD_BIGINT_KEY = "solder-bigint";

/** The text of a clipboard packet, keeping Inf, -Inf, NaN and BigInts. */
export const clipboardText = (packet) =>
  JSON.stringify(packet, function tagged(key, value) {
    // `value` is a BigInt's text already (wide-integers.mjs); the holder still has the BigInt.
    if (typeof this[key] === "bigint") return { [CLIPBOARD_BIGINT_KEY]: value };
    return typeof value === "number" && !Number.isFinite(value) ? { [CLIPBOARD_NUMBER_KEY]: specialNumbersAsText(key, value) } : value;
  });

const isTaggedWith = (value, tag) => value && typeof value === "object" && Object.keys(value).length === 1 && tag in value;

/** A clipboard packet from its text, its Inf, -Inf, NaN and BigInts restored. */
export function clipboardPacket(text) {
  return JSON.parse(text, (key, value) => {
    if (isTaggedWith(value, CLIPBOARD_BIGINT_KEY)) return BigInt(value[CLIPBOARD_BIGINT_KEY]);
    return isTaggedWith(value, CLIPBOARD_NUMBER_KEY) ? NUMBER_OF_TEXT.get(value[CLIPBOARD_NUMBER_KEY]) : value;
  });
}
