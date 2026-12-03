// An I64 or U64 keeps every digit outside the module (DT-122): on the panel, in a constant, in a file (as a JSON number
// with all its digits) and on the clipboard. A JavaScript number holds integers exactly only up to 2^53, and LabVIEW shows all of a 64-bit integer's
// digits (measured: an I64 9007199254740993 stays odd, compiler.test.mjs).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { aTexto, leer } from "../../core/model/qvi-format.mjs";
import { clipboardPacket, clipboardText } from "../../core/model/constant-values.mjs";
import { convertirValor, elementoPorDefecto, formatear, leerNumero, steppedValue } from "../../core/model/types.mjs";
import { withWindows, withoutWindows } from "../../editor/electron/saved-windows.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const ENGINES = ["v8", "wasmtime"];
/** 2^53 + 1, the first integer a JavaScript number cannot hold. */
const PAST_DOUBLE = 9007199254740993n;
const I64_MIN = -(2n ** 63n);
const U64_MAX = 2n ** 64n - 1n;

/** A control of `type` wired to an indicator, the same for an array of it and for a constant of it. */
function passThrough(type, constantValue) {
  return buildOVI(CAT, (b) => {
    b.node("control", "control", { type });
    b.node("shown", "indicator", { type });
    b.wire("control.result", "shown.value");
    b.node("array", "arr-control", { type: { array: type } });
    b.node("shownArray", "arr-indicator", { type: { array: type } });
    b.wire("array.result", "shownArray.value");
    b.node("constant", "num-const", { type, value: constantValue });
    b.node("shownConstant", "indicator", { type });
    b.wire("constant.result", "shownConstant.value");
  });
}

test("an I64 and a U64 past 2^53 go from a control, an array and a constant to their indicators unchanged, on both engines", async () => {
  for (const [type, value] of [["i64", PAST_DOUBLE], ["i64", I64_MIN], ["u64", U64_MAX]]) {
    const ovi = passThrough(type, value);
    const compiled = compilar(ovi.g, CAT);
    for (const engine of ENGINES) {
      const written = await ejecutar(compiled, { [ovi.id.control]: value, [ovi.id.array]: [value, 1n] }, { engine });
      const shown = [written[ovi.id.shown], written[ovi.id.shownArray], written[ovi.id.shownConstant]];
      assert.deepEqual(shown, [value, [value, 1n], value], `${type} ${value} on ${engine}`);
    }
  }
});

test("typing a 64-bit integer reads every digit, and the display shows them all", () => {
  assert.deepEqual(leerNumero("9007199254740993", "i64"), { valor: PAST_DOUBLE, tipo: "i64" });
  assert.deepEqual(leerNumero("18446744073709551615", "u64"), { valor: U64_MAX, tipo: "u64" });
  assert.deepEqual(leerNumero("99999999999999999999", "u64"), { valor: U64_MAX, tipo: "u64" }, "saturated, as the narrower integers");
  assert.deepEqual(leerNumero("2.5", "i64"), { valor: 2.5, tipo: "number" }, "a fraction still makes the constant a DBL");
  assert.equal(formatear(U64_MAX, "u64"), "18446744073709551615");
  assert.equal(formatear(I64_MIN, "i64"), "-9223372036854775808");
});

test("a value made 64-bit is a BigInt in range, and the incrementer moves it by exactly one", () => {
  assert.equal(convertirValor(2.5, "i64"), 2n, "half to even");
  assert.equal(convertirValor(-1, "u64"), 0n);
  assert.equal(convertirValor(Infinity, "i64"), 2n ** 63n - 1n);
  assert.equal(convertirValor(NaN, "u64"), 0n);
  assert.equal(convertirValor(PAST_DOUBLE, "number"), 9007199254740992, "a DBL takes the nearest double");
  assert.equal(steppedValue(PAST_DOUBLE, 1, "i64"), PAST_DOUBLE + 1n);
  assert.equal(steppedValue(U64_MAX, 1, "u64"), U64_MAX, "stops at the end");
  assert.equal(elementoPorDefecto("u64"), 0n);
});

test("a file keeps a 64-bit value's exact digits as a JSON number and reads it back as a BigInt", () => {
  // Not only the ends of a range: a value rounded past U64's end would be saturated back to it.
  for (const [type, value] of [["u64", U64_MAX], ["i64", PAST_DOUBLE], ["i64", -PAST_DOUBLE]]) {
    const text = aTexto(passThrough(type, value).g, CAT);
    assert.match(text, new RegExp(`"default": ${value}\n`));
    const read = leer(text, CAT);
    assert.equal(read.nodos.find((node) => node.tipo === "num-const").config.value, value);
    assert.equal(aTexto(read, CAT), text);
  }
});

test("an older file's number or decimal text reads as a BigInt, and a DBL's many digits stay a DBL", () => {
  const withConstant = (type, value) => {
    const file = JSON.parse(aTexto(passThrough(type, 0n).g, CAT));
    file["block-diagram"].nodes.find((node) => node.type === "num-const").config = { type, default: value };
    return JSON.stringify(file);
  };
  const constantOf = (text) => leer(text, CAT).nodos.find((node) => node.tipo === "num-const").config.value;
  assert.equal(constantOf(withConstant("i64", 12345)), 12345n);
  assert.equal(constantOf(withConstant("i64", "9007199254740993")), PAST_DOUBLE, "the text written on 2026-12-03 before the digits");
  const manyDigits = withConstant("number", 12.5).replace('"default":12.5', '"default":18446744073709551615');
  assert.equal(constantOf(manyDigits), 18446744073709551616, "the nearest double");
});

test("moving a file's windows or its links keeps a 64-bit value's digits", () => {
  const text = aTexto(passThrough("u64", U64_MAX).g, CAT);
  assert.match(withWindows(text, { "front-panel": { x: 1, y: 2, width: 3, height: 4 } }), /"default": 18446744073709551615\n/);
  assert.match(withoutWindows(withWindows(text, {})), /"default": 18446744073709551615\n/);
});

test("the clipboard carries a BigInt between windows as a BigInt", () => {
  const packet = { nodes: [{ config: { type: "i64", value: PAST_DOUBLE } }] };
  assert.deepEqual(clipboardPacket(clipboardText(packet)), packet);
});
