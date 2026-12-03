// Decimal, Hexadecimal and Octal String To Number into an integer read it exactly, as LabVIEW 2026 Q3 does
// (labview-captures/reports/2026-12-04-read-integers.md): decimal saturates in the type's range and an unsigned type
// takes no minus sign; hexadecimal and octal read a bit pattern, the type's when it fits its width, the type's largest
// value when it does not, and a minus sign negates modulo 2^width. Before, the number went through a double and lost
// its digits past 2^53.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const BLOCK = { dec: "decimal-string-to-number", hex: "hexadecimal-string-to-number", oct: "octal-string-to-number" };
const DEFAULT = 7;

async function readInto(radix, type, text) {
  const ovi = buildOVI(CAT, (b) => {
    b.node("text", "str-control");
    b.node("fallback", "control", { type });
    b.node("read", BLOCK[radix]);
    b.wire("text.result", "read.string");
    b.wire("fallback.result", "read.default");
    b.node("number", "indicator", { type });
    b.wire("read.number", "number.value");
    b.node("past", "indicator", { type: "i32" });
    b.wire("read.offset-past-number", "past.value");
  });
  const fallback = type === "i64" || type === "u64" ? BigInt(DEFAULT) : DEFAULT;
  const written = await ejecutar(compilar(ovi.g, CAT), { [ovi.id.text]: text, [ovi.id.fallback]: fallback });
  return [written[ovi.id.number], written[ovi.id.past]];
}

const MEASURED = [
  ["dec", "i64", "9007199254740993", [9007199254740993n, 16]],
  ["dec", "i64", "9223372036854775808", [2n ** 63n - 1n, 19]],
  ["dec", "i64", "-9223372036854775809", [-(2n ** 63n), 20]],
  ["dec", "i64", "99999999999999999999", [2n ** 63n - 1n, 20]],
  ["dec", "i64", "-5", [-5n, 2]],
  ["dec", "u64", "18446744073709551616", [2n ** 64n - 1n, 20]],
  ["dec", "u64", "-1", [BigInt(DEFAULT), 0]],
  ["dec", "i32", "3000000000", [2147483647, 10]],
  ["dec", "i32", "-3000000000", [-2147483648, 11]],
  ["dec", "u8", "300", [255, 3]],
  ["dec", "u8", "-1", [DEFAULT, 0]],
  ["hex", "u64", "FFFFFFFFFFFFFFFF", [2n ** 64n - 1n, 16]],
  ["hex", "u64", "1FFFFFFFFFFFFFFFF", [2n ** 64n - 1n, 17]],
  ["hex", "u64", "20000000000001", [9007199254740993n, 14]],
  ["hex", "u64", "ffff", [65535n, 4]],
  ["hex", "u64", "-1", [2n ** 64n - 1n, 2]],
  ["hex", "u64", "0x10", [0n, 1]],
  ["hex", "i64", "FFFFFFFFFFFFFFFF", [-1n, 16]],
  ["hex", "i64", "8000000000000000", [-(2n ** 63n), 16]],
  ["hex", "i32", "FFFFFFFF", [-1, 8]],
  ["hex", "i32", "100000000", [2147483647, 9]],
  ["oct", "u64", "1777777777777777777777", [2n ** 64n - 1n, 22]],
  ["oct", "u64", "17777777777777777777777", [2n ** 64n - 1n, 23]],
  ["oct", "i32", "37777777777", [-1, 11]],
  ["oct", "i32", "17777777777", [2147483647, 11]],
];

test("Decimal, Hexadecimal and Octal String To Number read an integer exactly, as measured in LabVIEW", async () => {
  for (const [radix, type, text, wanted] of MEASURED) assert.deepEqual(await readInto(radix, type, text), wanted, `${radix} "${text}" into ${type}`);
});

test("into a DBL the decimal reader still gives the nearest double (measured)", async () => {
  assert.deepEqual(await readInto("dec", "number", "9007199254740993"), [9007199254740992, 16]);
});
