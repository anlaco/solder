// Number/String Conversion computed inside the module by the runtime library (native/solder-library/src/
// number_exports.rs and decimal.rs, DT-120) against string-reference.mjs, how JavaScript computed it before: random
// doubles of every size (ties of the decimal rounding among them), widths, precisions and the system's separator, and
// random texts with numbers in them read from random offsets, on both engines. SOLDER_PROPERTY_DIAGRAMS sets how
// many cases (default 60).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { NUMBERS } from "./string-reference.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const CASES = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 60);
const ENGINES = ["v8", "wasmtime"];
const FLOAT_BITS = 64;
const SEPARATOR = ",";
const NUMBER_PIECES = ["0", "7", "12", "+", "-", ".", "5", "e", "E", "+3", "-2", "9", "inf", "INF", "ff", "A", "x", " ", "\t", "1234567890123456789"];

function generator(seed) {
  let state = seed >>> 0;
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  return { int: (low, high) => low + Math.floor(next() * (high - low + 1)), chance: (p) => next() < p, next };
}

/** A double of any size, or one of the values where the notations are delicate. */
function randomDouble(rng) {
  const special = [0, -0, 0.125, 0.375, 2.5, -2.5, 999.96, 9.96, 1e22, 5e-324, Number.MAX_VALUE, 2 ** 63, -(2 ** 63), NaN, Infinity, -Infinity];
  if (rng.chance(0.25)) return special[rng.int(0, special.length - 1)];
  const magnitude = 10 ** rng.int(-12, 25);
  const value = (rng.next() - 0.5) * magnitude;
  return rng.chance(0.3) ? Math.round(value * 8) / 8 : value;
}

function conversionsOVI() {
  return buildOVI(CAT, (b) => {
    b.node("x", "control");
    for (const name of ["width", "precision", "offset"]) b.node(name, "control", { type: "i32" });
    b.node("useSystem", "bool-control");
    b.node("text", "str-control");
    b.node("fallback", "control");
    const node = (name, block, inputs, port, indicator, config) => {
      b.node(name, block);
      for (const [input, from] of Object.entries(inputs)) b.wire(`${from}.result`, `${name}.${input}`);
      b.node(`${name}_`, indicator, config);
      b.wire(`${name}.${port}`, `${name}_.value`);
    };
    node("dec", "number-to-decimal-string", { number: "x", width: "width" }, "decimal-integer-string", "str-indicator");
    node("hex", "number-to-hexadecimal-string", { number: "x", width: "width" }, "hex-integer-string", "str-indicator");
    node("oct", "number-to-octal-string", { number: "x", width: "width" }, "octal-integer-string", "str-indicator");
    const float = { number: "x", width: "width", precision: "precision", "use-system-decimal-point": "useSystem" };
    node("frac", "number-to-fractional-string", float, "f-format-string", "str-indicator");
    node("exp", "number-to-exponential-string", float, "e-format-string", "str-indicator");
    node("eng", "number-to-engineering-string", float, "engineering-string", "str-indicator");
    for (const name of ["readDec", "readHex", "readOct", "readFrac"]) {
      const block = { readDec: "decimal-string-to-number", readHex: "hexadecimal-string-to-number", readOct: "octal-string-to-number", readFrac: "fract-exp-string-to-number" }[name];
      node(name, block, { string: "text", offset: "offset", default: "fallback" }, "number", "indicator");
      b.node(`${name}Past`, "indicator", { type: "i32" });
      b.wire(`${name}.offset-past-number`, `${name}Past.value`);
    }
  });
}

/** What the reference gives; a number that was not read is the default. */
function expected({ x, width, precision, useSystem, text, offset, fallback }) {
  const separator = useSystem ? SEPARATOR : ".";
  const read = (reader) => {
    const { valor, pasado } = reader(text, offset);
    return [Number.isNaN(valor) ? fallback : valor, pasado];
  };
  const [readDec_, readDecPast] = read(NUMBERS.leerDec);
  const [readHex_, readHexPast] = read(NUMBERS.leerHex);
  const [readOct_, readOctPast] = read(NUMBERS.leerOct);
  const [readFrac_, readFracPast] = read(NUMBERS.leerFrac);
  return {
    dec_: NUMBERS.dec(x, width), hex_: NUMBERS.hex(x, width, FLOAT_BITS), oct_: NUMBERS.oct(x, width, FLOAT_BITS),
    frac_: NUMBERS.frac(x, width, precision, separator), exp_: NUMBERS.exp(x, width, precision, separator), eng_: NUMBERS.eng(x, width, precision, separator),
    readDec_, readDecPast, readHex_, readHexPast, readOct_, readOctPast, readFrac_, readFracPast,
  };
}

test("Number/String Conversion inside the module gives what JavaScript gave, on both engines", async () => {
  const ovi = conversionsOVI();
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const names = Object.keys(expected({ x: 0, width: 0, precision: 0, useSystem: false, text: "", offset: 0, fallback: 0 }));
  const rng = generator(20261205);
  for (let k = 0; k < CASES; k++) {
    const text = Array.from({ length: rng.int(0, 5) }, () => NUMBER_PIECES[rng.int(0, NUMBER_PIECES.length - 1)]).join("");
    const values = { x: randomDouble(rng), width: rng.int(-12, 12), precision: rng.int(-1, 20), useSystem: rng.chance(0.3), text, offset: rng.int(-1, text.length + 1), fallback: -7.5 };
    const wanted = expected(values);
    for (const engine of ENGINES) {
      const written = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([control, value]) => [ovi.id[control], value])), { engine, separador: SEPARATOR });
      const shown = Object.fromEntries(names.map((name) => [name, written[ovi.id[name]]]));
      assert.deepEqual(shown, wanted, `${JSON.stringify(values, (_, value) => (typeof value === "number" && !Number.isFinite(value) ? String(value) : value))} on ${engine}`);
    }
  }
});
