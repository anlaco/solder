// Array To Spreadsheet String and Spreadsheet String To Array computed inside the module by the runtime library
// (native/solder-library/src/spreadsheet.rs and format.rs, DT-120) against core/runtime/spreadsheet.mjs, how JavaScript
// computed them before (and still does for Write and Read Delimited Spreadsheet): random formats, arrays of every
// element type in one and two dimensions, and random texts, on both engines. Strings are ASCII here: the library counts
// a width in bytes, as a LabVIEW string is bytes, where JavaScript counted UTF-16 units. SOLDER_PROPERTY_DIAGRAMS sets
// how many cases per array type (default 8).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { arrayToSpreadsheetString, endOfLineFor, spreadsheetStringToArray } from "../../core/runtime/spreadsheet.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const CASES = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 8);
const ENGINES = ["v8", "wasmtime"];
const ELEMENT_TYPES = ["number", "sgl", "i8", "i16", "i32", "i64", "u8", "u16", "u32", "u64", "string"];
const INTEGER_BITS = { i8: 8, i16: 16, i32: 32, i64: 64, u8: 8, u16: 16, u32: 32, u64: 64 };
const CONVERSIONS = ["d", "u", "x", "X", "o", "b", "f", "F", "e", "E", "g", "G", "p", "s", "S", "q", ",", "[a-z]", "%", ""];
const LITERALS = ["", "x", " ", ",", "%%", "%;", "%,;"];
const TEXT_PIECES = ["1", "-2", "3.5", "1e3", "+7", "ff", "-ff", "inf", "-INF", "nan", "-nan", " ", "\t", ",", ";", "\r\n", "\n", "\r", "abc", "99999999999999999999", "0x10", ".5", "1.", "1e", "-0", "300"];
const STRING_ELEMENTS = ["", "a", "b c", "1.5", "-7", "ff", "  x", "long text"];

function generator(seed) {
  let state = seed >>> 0;
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const int = (low, high) => low + Math.floor(next() * (high - low + 1));
  return { int, chance: (p) => next() < p, pick: (list) => list[int(0, list.length - 1)], next };
}

function randomFormat(rng) {
  if (rng.chance(0.1)) return "";
  let format = rng.pick(LITERALS);
  for (let count = rng.int(1, 2); count > 0; count--) {
    const flags = [..."-+0# "].filter(() => rng.chance(0.2)).join("");
    const width = rng.chance(0.4) ? String(rng.int(0, 12)) : "";
    const precision = rng.chance(0.4) ? `.${rng.int(0, 8)}` : "";
    format += `%${flags}${width}${precision}${rng.pick(CONVERSIONS)}${rng.pick(LITERALS)}`;
  }
  return format;
}

function randomElement(rng, type) {
  if (type === "string") return rng.pick(STRING_ELEMENTS);
  if (type === "number" || type === "sgl") {
    const special = [0, -0, 0.5, 2.5, 1e7, 1e-5, 12345.6, 1e30, NaN, Infinity, -Infinity];
    const value = rng.chance(0.3) ? rng.pick(special) : (rng.next() - 0.5) * 10 ** rng.int(-6, 12);
    return type === "sgl" ? Math.fround(value) : value;
  }
  const bits = BigInt(INTEGER_BITS[type]);
  const [lowest, highest] = type.startsWith("i") ? [-(2n ** (bits - 1n)), 2n ** (bits - 1n) - 1n] : [0n, 2n ** bits - 1n];
  const value = rng.chance(0.3) ? rng.pick([lowest, highest, 0n, 1n]) : lowest + BigInt(Math.floor(rng.next() * Number(highest - lowest)));
  const clamped = value < lowest ? lowest : value > highest ? highest : value;
  return bits === 64n ? clamped : Number(clamped);
}

/** A 1D or 2D array of `type` as the panel takes it, nested by rows. */
function randomArray(rng, type, dimensions) {
  if (dimensions === 1) return Array.from({ length: rng.int(0, 4) }, () => randomElement(rng, type));
  const columns = rng.int(0, 3);
  return Array.from({ length: rng.int(0, 3) }, () => Array.from({ length: columns }, () => randomElement(rng, type)));
}

function spreadsheetOVI(type, dimensions) {
  return buildOVI(CAT, (b) => {
    b.node("data", "arr-control", { type: { array: type, dims: dimensions } });
    b.node("format", "str-control");
    b.node("delimiter", "str-control");
    b.node("text", "str-control");
    b.node("type", "arr-control", { type: { array: type, dims: dimensions } });
    b.node("write", "array-to-spreadsheet-string");
    b.node("written", "str-indicator");
    b.node("read", "spreadsheet-string-to-array");
    b.node("back", "arr-indicator", { type: { array: type, dims: dimensions } });
    b.wire("data.result", "write.array");
    b.wire("format.result", "write.format-string");
    b.wire("delimiter.result", "write.delimiter");
    b.wire("write.spreadsheet-string", "written.value");
    b.wire("text.result", "read.spreadsheet-string");
    b.wire("format.result", "read.format-string");
    b.wire("delimiter.result", "read.delimiter");
    b.wire("type.result", "read.array-type");
    b.wire("read.array", "back.value");
  });
}

const elementOf = (type) => (type === "string" ? { kind: "string" } : type in INTEGER_BITS ? { kind: "int", bits: INTEGER_BITS[type], signed: type.startsWith("i") } : { kind: "float" });

/** What the reference gives for the written text and the array read back, nested as the panel shows it. */
function expected(type, dimensions, { data, format, delimiter, text }) {
  const element = elementOf(type);
  const rows = dimensions === 1 ? [data] : data;
  const sizes = dimensions === 1 ? [data.length] : [data.length, data[0]?.length ?? 0];
  const elements = rows.flat().map((value) => (element.kind === "int" ? BigInt(value) : value));
  const written = arrayToSpreadsheetString({ format, array: { sizes, elements }, element, delimiter, endOfLine: endOfLineFor("windows") });
  const read = spreadsheetStringToArray({ format, text, element, delimiter, dimensions });
  const values = read.elements.map((value) => (type === "sgl" ? Math.fround(value) : value));
  const back = dimensions === 1 ? values : Array.from({ length: read.sizes[0] }, (_, row) => values.slice(row * read.sizes[1], (row + 1) * read.sizes[1]));
  return { written, back };
}

/** Integers compared by value, whether the panel hands them over as numbers or BigInts. */
function comparable(value) {
  if (Array.isArray(value)) return value.map(comparable);
  if (typeof value === "bigint" || (Number.isInteger(value) && !Object.is(value, -0))) return `${value}`;
  if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, comparable(inner)]));
  return value;
}

test("the spreadsheet strings inside the module give what JavaScript gave, on both engines", async () => {
  const rng = generator(20261204);
  for (const type of ELEMENT_TYPES) {
    for (const dimensions of [1, 2]) {
      const ovi = spreadsheetOVI(type, dimensions);
      const compiled = compilar(ovi.g, CAT);
      assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
      for (let k = 0; k < CASES; k++) {
        const text = Array.from({ length: rng.int(0, 7) }, () => rng.pick(TEXT_PIECES)).join("");
        const values = { data: randomArray(rng, type, dimensions), format: randomFormat(rng), delimiter: rng.pick(["", ",", ";", "ab"]), text, type: [] };
        const wanted = expected(type, dimensions, values);
        for (const engine of ENGINES) {
          const written = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([control, value]) => [ovi.id[control], value])), { engine, pathRules: "windows" });
          const shown = { written: written[ovi.id.written], back: written[ovi.id.back] };
          const where = `${type} ${dimensions}D ${JSON.stringify(values, (_, value) => (typeof value === "bigint" ? `${value}n` : typeof value === "number" && !Number.isFinite(value) ? String(value) : value))} on ${engine}`;
          assert.deepEqual(comparable(shown), comparable(wanted), where);
        }
      }
    }
  }
});

test("the end of line follows the Run's rules: LF on POSIX's", async () => {
  const ovi = spreadsheetOVI("number", 1);
  const compiled = compilar(ovi.g, CAT);
  const values = { data: [1.5, 2], format: "%.1f", delimiter: ",", text: "", type: [] };
  const written = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([control, value]) => [ovi.id[control], value])), { pathRules: "posix" });
  assert.equal(written[ovi.id.written], "1.5,2.0\n");
});
