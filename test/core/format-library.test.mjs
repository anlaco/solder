// Format Into String and Scan From String computed inside the module by the runtime library
// (native/solder-library/src/format_into.rs, scan.rs and format_exports.rs, DT-120) against core/runtime/format-string.mjs,
// how JavaScript computed them before: random formats over rows of every kind (DBL, I8, I32, I64, U64, Boolean, string)
// with the system's separator a comma, and random texts scanned from random locations, on both engines. Strings are
// ASCII: the library counts a width in bytes, as a LabVIEW string is bytes, where JavaScript counted UTF-16 units.
// SOLDER_PROPERTY_DIAGRAMS sets how many cases (default 60).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { ERROR } from "../../core/model/types.mjs";
import { formatIntoString, scanFromString } from "../../core/runtime/format-string.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const CASES = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 60);
const ENGINES = ["v8", "wasmtime"];
const SEPARATOR = ",";
/** The rows of every case: a type, how the reference names it, and a random value of it. */
const ROWS = [
  { type: "number", kind: "float" },
  { type: "i8", kind: "int", bits: 8, signed: true },
  { type: "i32", kind: "int", bits: 32, signed: true },
  { type: "i64", kind: "int", bits: 64, signed: true },
  { type: "u64", kind: "int", bits: 64, signed: false },
  { type: "boolean", kind: "bool" },
  { type: "string", kind: "string" },
];
const CONVERSIONS = ["d", "u", "x", "X", "o", "b", "f", "F", "e", "E", "g", "G", "p", "s", "S", "q", "[a-c]", "[^ ]", ""];
const LITERALS = ["", " ", "x", ":", "%%", "%;", "%,;", "%.;", "\t"];
const TEXT_PIECES = ["12", "-3", "+4", "2.5", "2,5", ",5", "1e3", "7E-2", "ff", "ABC", "abc", "5k", "3M", "2K", "inf", "-Inf", "nan", " ", "\t", ":", "x", "%", "99999999999999999999"];
const STRINGS = ["", "a", "b c", "abc", "-7", "TRUE"];

function generator(seed) {
  let state = seed >>> 0;
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const int = (low, high) => low + Math.floor(next() * (high - low + 1));
  return { int, chance: (p) => next() < p, pick: (list) => list[int(0, list.length - 1)], next };
}

const NUMERIC_CONVERSIONS = ["d", "u", "x", "X", "o", "b", "f", "F", "e", "E", "g", "G", "p"];
const STRING_CONVERSIONS = ["s", "S", "[a-c]", "[^ ]"];

/** A conversion that fits a row of `kind` most of the time, any other now and then (an error of type or specifier). */
function conversionFor(rng, kind, forScan) {
  if (rng.chance(0.03)) return rng.pick(CONVERSIONS);
  // A character set is Scan From String's only: Format Into String does not know it (error 82).
  if (kind === "string") return rng.pick(forScan ? STRING_CONVERSIONS : ["s", "S"]);
  return rng.pick(NUMERIC_CONVERSIONS);
}

/**
 * A format with one specifier for each row, in order or by position, among literals and separator codes; now and then
 * one specifier more or less (errors 84 and 83), or empty (each row's default format).
 */
function randomFormat(rng, forScan = false) {
  if (rng.chance(0.08)) return "";
  const positional = rng.chance(0.2);
  const order = ROWS.map((_, index) => index);
  if (positional) order.sort(() => rng.next() - 0.5);
  if (rng.chance(0.08)) order.pop();
  else if (rng.chance(0.08)) order.push(rng.int(0, ROWS.length - 1));
  let format = rng.pick(LITERALS);
  for (const row of order) {
    const flags = [..."-+0# "].filter(() => rng.chance(0.15)).join("");
    const width = rng.chance(0.3) ? String(rng.int(0, 10)) : "";
    const precision = rng.chance(0.3) ? `.${rng.int(0, 7)}` : "";
    format += `%${positional ? `${row + 1}$` : ""}${flags}${width}${precision}${conversionFor(rng, ROWS[row].kind, forScan)}${rng.pick(LITERALS)}`;
  }
  return format;
}

function randomValue(rng, row) {
  if (row.kind === "float") return rng.pick([0, -0, 1.5, -2.25, 12345.6, 1e-5, 1e22, NaN, Infinity, -Infinity, (rng.next() - 0.5) * 10 ** rng.int(-8, 12)]);
  if (row.kind === "bool") return rng.chance(0.5);
  if (row.kind === "string") return rng.pick(STRINGS);
  const bits = BigInt(row.bits);
  const [lowest, highest] = row.signed ? [-(2n ** (bits - 1n)), 2n ** (bits - 1n) - 1n] : [0n, 2n ** bits - 1n];
  const value = rng.chance(0.3) ? rng.pick([lowest, highest, 0n, -1n < lowest ? 0n : -1n]) : lowest + BigInt(Math.floor(rng.next() * Number(highest - lowest)));
  return bits === 64n ? value : Number(value);
}

const errorIndicator = (b, name) => b.node(name, "cluster-indicator", { type: ERROR, style: "error-out" });
const controlOf = (b, name, type) => (type === "string" ? b.node(name, "str-control") : type === "boolean" ? b.node(name, "bool-control") : b.node(name, "control", { type }));
const indicatorOf = (b, name, type) => (type === "string" ? b.node(name, "str-indicator") : type === "boolean" ? b.node(name, "bool-indicator") : b.node(name, "indicator", { type }));

/** One Format Into String and one Scan From String over a row of each kind, each value a control. */
function formatScanOVI() {
  return buildOVI(CAT, (b) => {
    for (const name of ["format", "initial", "input", "scanFormat"]) b.node(name, "str-control");
    b.node("location", "control", { type: "i32" });
    b.node("into", "format-into-string", { inputs: ROWS.length });
    b.node("scan", "scan-from-string", { inputs: ROWS.length });
    b.wire("format.result", "into.format-string");
    b.wire("initial.result", "into.initial-string");
    b.wire("input.result", "scan.input-string");
    b.wire("scanFormat.result", "scan.format-string");
    b.wire("location.result", "scan.initial-scan-location");
    ROWS.forEach(({ type }, index) => {
      controlOf(b, `row${index}`, type);
      b.wire(`row${index}.result`, `into.input-${index}`);
      b.wire(`row${index}.result`, `scan.default-${index}`);
      indicatorOf(b, `out${index}`, type);
      b.wire(`scan.output-${index}`, `out${index}.value`);
    });
    b.node("text", "str-indicator");
    b.wire("into.resulting-string", "text.value");
    errorIndicator(b, "intoError");
    b.wire("into.error-out", "intoError.value");
    b.node("rest", "str-indicator");
    b.node("offset", "indicator", { type: "i32" });
    errorIndicator(b, "scanError");
    for (const [from, to] of [["scan.remaining-string", "rest.value"], ["scan.offset-past-scan", "offset.value"], ["scan.error-out", "scanError.value"]]) b.wire(from, to);
  });
}

const errorOf = (functionName, { error, arg }) => (error ? { status: true, code: error, source: `${functionName}${arg ? ` (arg ${arg})` : ""}` } : { status: false, code: 0, source: "" });
const asArgument = (row, value) => (row.kind === "int" ? { ...row, value: BigInt(value) } : { kind: row.kind, value });

/** What the reference gives for every indicator. */
function expected(values) {
  const rows = ROWS.map((row, index) => asArgument(row, values[`row${index}`]));
  const formatted = formatIntoString(values.format, values.initial, rows, SEPARATOR);
  const scanned = scanFromString(values.input, values.scanFormat, values.location >>> 0, rows, SEPARATOR);
  const consumed = new TextEncoder().encode(values.input.slice(0, scanned.offset)).length;
  return {
    text: formatted.text, intoError: errorOf("Format Into String", formatted),
    ...Object.fromEntries(ROWS.map((_, index) => [`out${index}`, scanned.values[index]])),
    rest: scanned.remaining, offset: consumed, scanError: errorOf("Scan From String", scanned),
  };
}

/** Integers compared by value, whether they come as numbers or BigInts. */
function comparable(value) {
  if (Array.isArray(value)) return value.map(comparable);
  if (typeof value === "bigint" || (Number.isInteger(value) && !Object.is(value, -0))) return `${value}`;
  if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, comparable(inner)]));
  return value;
}

/** Cases the random ones rarely reach: SI prefixes of either case, separator codes, sets and widths in a scan. */
const FIXED_CASES = [
  { format: "%p %p %p %p %p %d %s", scanFormat: "%p %p %p %p %p %d %s", input: "2K 5k 3M 1m 4G 7 x" },
  { format: "%.;%.2f|%,;%5d|%x|%o|%b|%d|%-4s|", scanFormat: "%,;%f%.;%2d%3x %o %b %d %[a-c]", input: "1,5 7 ff 17 101 1 abcd" },
];
const FIXED_ROWS = { row0: 1234.5, row1: -5, row2: 77, row3: -9007199254740993n, row4: 18446744073709551615n, row5: true, row6: "ab" };

test("Format Into String and Scan From String inside the module give what JavaScript gave, on both engines", async () => {
  const ovi = formatScanOVI();
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const rng = generator(20261204);
  for (let k = 0; k < FIXED_CASES.length + CASES; k++) {
    const values = k < FIXED_CASES.length ? { initial: "", ...FIXED_ROWS, ...FIXED_CASES[k] } : {
      format: randomFormat(rng), initial: rng.pick(["", "> "]),
      input: Array.from({ length: rng.int(0, 8) }, () => rng.pick(TEXT_PIECES)).join(""), scanFormat: randomFormat(rng, true),
      ...Object.fromEntries(ROWS.map((row, index) => [`row${index}`, randomValue(rng, row)])),
    };
    // Half the time the scan reads back what the format wrote, with the same format, so that whole scans happen too.
    const roundTrip = expected(values);
    if (k >= FIXED_CASES.length && rng.chance(0.5) && !roundTrip.intoError.status) Object.assign(values, { input: roundTrip.text.slice(values.initial.length), scanFormat: values.format });
    values.location = k < FIXED_CASES.length ? 0 : rng.int(-1, values.input.length + 1);
    const wanted = expected(values);
    for (const engine of ENGINES) {
      const written = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([control, value]) => [ovi.id[control], value])), { engine, separador: SEPARATOR });
      const shown = Object.fromEntries(Object.keys(wanted).map((name) => [name, written[ovi.id[name]]]));
      const where = JSON.stringify(values, (_, value) => (typeof value === "bigint" ? `${value}n` : typeof value === "number" && !Number.isFinite(value) ? String(value) : value));
      assert.deepEqual(comparable(shown), comparable(wanted), `${where} on ${engine}`);
    }
  }
});
