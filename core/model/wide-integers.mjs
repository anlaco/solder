// I64 and U64 values (DT-122). A JavaScript number holds integers exactly only up to 2^53, and LabVIEW shows every
// digit of a 64-bit integer (measured: an I64 9007199254740993 stays odd, test/core/compiler.test.mjs). So a 64-bit
// integer is a BigInt wherever Solder holds it outside the module: on the panel, in a constant, in a probe and between
// windows. A file writes it as its decimal text, since JSON's numbers are doubles.

/** The range of each 64-bit representation, the one Range Limits For Type gives (types.mjs `limites`). */
const WIDE_INTEGER_RANGES = {
  i64: [-(2n ** 63n), 2n ** 63n - 1n],
  u64: [0n, 2n ** 64n - 1n],
};

const INTEGER_TEXT = /^[+-]?\d+$/;

/**
 * JSON cannot hold a BigInt and `JSON.stringify` throws on one: Solder compares graphs and values through their JSON
 * text in many places, and writes files with it. A BigInt is written as its decimal text, as MDN suggests; the readers
 * of files and of the clipboard turn it back by its type (constant-values.mjs).
 */
if (!Object.hasOwn(BigInt.prototype, "toJSON")) {
  Object.defineProperty(BigInt.prototype, "toJSON", { value() { return this.toString(); }, writable: true, configurable: true });
}

/** Is `representation` I64 or U64? */
export const isWideInteger = (representation) => typeof representation === "string" && Object.hasOwn(WIDE_INTEGER_RANGES, representation);

/** Is `text` a decimal integer, as a file writes a 64-bit value? */
export const isIntegerText = (text) => typeof text === "string" && INTEGER_TEXT.test(text.trim());

const saturated = (value, representation) => {
  const [lowest, highest] = WIDE_INTEGER_RANGES[representation];
  return value < lowest ? lowest : value > highest ? highest : value;
};

/**
 * `value` (a BigInt, a number, a decimal text or nothing) as a BigInt of `representation`, saturated in its range: a
 * number is rounded by `round` first, NaN is 0 and an infinity the end of the range (as `convertirValor` does for the
 * narrower integers).
 */
export function toWideInteger(value, representation, round = Math.round) {
  if (typeof value === "bigint") return saturated(value, representation);
  if (isIntegerText(value)) return saturated(BigInt(value.trim()), representation);
  const number = Number(value ?? 0);
  if (Number.isNaN(number)) return 0n;
  if (!Number.isFinite(number)) return WIDE_INTEGER_RANGES[representation][number > 0 ? 1 : 0];
  return saturated(BigInt(round(number)), representation);
}

/**
 * The 64 bits the module holds for `value` of an I64 or U64 (a BigInt, a decimal text or a number, `round`ed first), as
 * a signed BigInt: a U64 past I64's range wraps, as `i64.const` and `i64.store` take it.
 */
export function wideIntegerBits(value, round = Math.trunc) {
  if (typeof value === "bigint") return BigInt.asIntN(64, value);
  if (isIntegerText(value)) return BigInt.asIntN(64, BigInt(value.trim()));
  return BigInt.asIntN(64, BigInt(round(Number(value ?? 0))));
}
