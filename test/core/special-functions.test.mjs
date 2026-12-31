// Mathematics ▸ Elementary & Special Functions, the nine palettes of special functions (DT-153), on what LabVIEW 2026 Q3 for Linux gives
// (test/fixtures/special-functions/labview-values.json) and, where it loses digits, on the exact values.

import assert from "node:assert/strict";
import { test } from "node:test";
import { compilar } from "../../core/compiler/compiler.ts";
import { SPECIAL_FUNCTIONS } from "../../core/compiler/nodes/special-math.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI, leer } from "../helpers.mjs";

const { functions: MEASURED } = leer("test/fixtures/special-functions/labview-values.json");

/** A number of the fixture: JSON has no infinities nor NaN. */
const numberOf = (value) => (typeof value === "string" ? Number(value) : value);
const isDbl = (type) => type === "number";
/** The largest relative error allowed: what the worst of the functions, on the worst of its arguments, misses. */
const TOLERANCE = 2e-12;
/** Under it a double has fewer digits. */
const LEAST_NORMAL = 1e-307;

const isNear = (actual, expected) => Object.is(actual, expected) || actual === expected || (Number.isFinite(expected) && Math.abs(actual - expected) <= Math.max(TOLERANCE * Math.abs(expected), LEAST_NORMAL));

/** The outputs of `block` for every row of inputs, by one loop that takes an element of the array of each input at each turn. */
async function valuesOf(block, rows) {
  const ports = CAT.puertos({ tipo: block });
  const ovi = buildOVI(CAT, (b) => {
    b.loop("each", "for-loop");
    ports.in.forEach((port, index) => {
      b.node(`in ${index}`, "arr-const", { type: { array: port.type }, value: rows.map((row) => (isDbl(port.type) ? numberOf(row[index]) : row[index])) });
    });
    b.node("count", "num-const", { type: "i32", value: rows.length });
    b.wire("count.result", "each:N.count");
    b.node("node", block, null, "each");
    ports.in.forEach((port, index) => b.wire(`in ${index}.result`, `node.${port.name}`));
    ports.out.forEach((port, index) => {
      b.node(`out ${index}`, "arr-indicator", { type: { array: port.type } });
      b.wire(`node.${port.name}`, `out ${index}.value`);
    });
  });
  const compiled = compilar(ovi.g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const shown = await ejecutar(compiled);
  return rows.map((_, row) => ports.out.map((_port, index) => shown[ovi.id[`out ${index}`]][row])).map((outputs) => outputs.map((value) => (typeof value === "bigint" ? Number(value) : value)));
}

/** Where a function has no value and LabVIEW gives one that means nothing, or has a limit and LabVIEW gives none (DT-153 §3). */
const NOT_FOLLOWED = {
  // The sign of an order that is not a number does not matter at 0, and to LabVIEW neither does the order.
  "bessel-function-jv": ([, order]) => order === "NaN",
  // Out of the range of an I32 LabVIEW's divisor changes its sign, and with it the multiple.
  gcd: (inputs) => inputs.includes(-2147483648),
  lcm: (inputs) => inputs.includes(-2147483648),
  // With x or y 0 the limit, 0 or 1, and not an infinity.
  "incomplete-beta-function": ([x, y]) => x === 0 || y === 0,
  // An infinite x with no integral, or with one under 0.
  "incomplete-gamma-function": ([x]) => x === "Infinity",
  "complementary-incomplete-gamma-function": ([x]) => x === "Infinity",
  // The poles of M, which LabVIEW gives as an infinity of either sign, NaN or a finite number.
  "kummer-function": ([, a, b]) => [0, -1, -2].includes(b) && a !== 0,
  // At 0 a polynomial has a value, and no infinity.
  "tricomi-function": ([x, a]) => x === 0 && a <= 0 && Number.isInteger(a),
  // With the parameter 1 LabVIEW gives the complement of the amplitude.
  "jacobian-elliptic-functions": ([, k]) => k === 1,
};
/** Where M is e^x by definition, and not the limit the exact value takes. */
const isMatterOfDefinition = (block, [, a, b]) => block === "kummer-function" && a === b;
/** Outside 0 ≤ k ≤ 1 LabVIEW gives zeros. */
const isOutOfDomain = (block, inputs, measured) => measured === "NaN" || (block === "jacobian-elliptic-functions" && (inputs[1] < 0 || inputs[1] > 1));
/** The functions LabVIEW gives NaN for though they have a value inside their domain: its algorithm fails there. */
const FAILS_INSIDE = new Set(["modified-bessel-function-iv", "bessel-function-yv", "spherical-bessel-function-yn", "parabolic-cylinder-function", "tricomi-function", "gauss-function"]);

for (const block of Object.keys(SPECIAL_FUNCTIONS).filter((name) => !["prime-factor", "continued-fraction"].includes(name))) {
  test(`${block} gives LabVIEW's value, or the exact one where LabVIEW misses it`, async () => {
    const rows = MEASURED[block];
    const given = await valuesOf(block, rows.map(([inputs]) => inputs));
    let departures = 0;
    rows.forEach(([inputs, measured, exact], row) => {
      measured.forEach((value, output) => {
        const actual = given[row][output];
        if (typeof value === "boolean") return assert.equal(actual, value, `${block}(${inputs})`);
        if (isNear(actual, numberOf(value))) return undefined;
        departures++;
        const best = exact?.[output] ?? null;
        const what = `${block}(${inputs.join(", ")}) output ${output} is ${actual}; LabVIEW ${value}, exact ${best}`;
        if (NOT_FOLLOWED[block]?.(inputs)) return undefined;
        assert.ok(best !== null && !isMatterOfDefinition(block, inputs), what);
        assert.ok(!isOutOfDomain(block, inputs, value) || FAILS_INSIDE.has(block), `${what}: LabVIEW has no value there`);
        return assert.ok(isNear(actual, numberOf(best)), what);
      });
    });
    assert.ok(departures < rows.length, "most of LabVIEW's values are followed");
  });
}

/** One node of `block` with constants on its inputs; its outputs in order. */
async function outputsOf(block, inputs) {
  const ports = CAT.puertos({ tipo: block });
  const ovi = buildOVI(CAT, (b) => {
    b.node("node", block);
    ports.in.forEach((port, index) => {
      if (inputs[index] === undefined) return;
      const isArray = Array.isArray(inputs[index]);
      b.node(`in ${index}`, isArray ? "arr-const" : "num-const", { type: port.type, value: isArray ? inputs[index].map(numberOf) : inputs[index] });
      b.wire(`in ${index}.result`, `node.${port.name}`);
    });
    ports.out.forEach((port, index) => {
      b.node(`out ${index}`, port.type.array ? "arr-indicator" : "indicator", { type: port.type });
      b.wire(`node.${port.name}`, `out ${index}.value`);
    });
  });
  const compiled = compilar(ovi.g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const shown = await ejecutar(compiled);
  return ports.out.map((_, index) => shown[ovi.id[`out ${index}`]]);
}

const asNumbers = (values) => values.map(Number);

test("Prime Factor gives the factors in order: none of 0, 1 of 1, and those of the size of a negative number", async () => {
  for (const [[n], [factors]] of MEASURED["prime-factor"]) assert.deepEqual(asNumbers((await outputsOf("prime-factor", [n]))[0]), factors, String(n));
});

test("Prime Factor finds large factors at once", async () => {
  for (const [n, factors] of [[4611686014132420609n, [2147483647, 2147483647]], [9223372036854775783n, [9223372036854775783]], [1000036000099n, [1000003, 1000033]], [-9223372036854775808n, Array(63).fill(2)]]) {
    assert.deepEqual((await outputsOf("prime-factor", [n]))[0].map(BigInt), factors.map((factor) => (factor > Number.MAX_SAFE_INTEGER ? n : BigInt(factor))), String(n));
  }
});

test("Continued Fraction gives its value, or NaN and an error with arrays empty or of different sizes", async () => {
  for (const [inputs, [value, error]] of MEASURED["continued-fraction"]) {
    const [actual, code] = await outputsOf("continued-fraction", inputs);
    assert.ok(isNear(actual, numberOf(value)), `${JSON.stringify(inputs)} gives ${actual}, not ${value}`);
    assert.equal(code, error);
  }
});

test("an input with nothing wired has LabVIEW's value: the whole integral, and order 0", async () => {
  assert.deepEqual(await outputsOf("incomplete-gamma-function", [2]), [1]);
  assert.deepEqual(await outputsOf("complementary-incomplete-gamma-function", [2]), [0]);
  assert.deepEqual(await outputsOf("incomplete-beta-function", [2, 3]), [1]);
  assert.deepEqual(await outputsOf("bessel-function-jv", [0]), [1]);
  assert.deepEqual(await outputsOf("incomplete-elliptic-integral-f", [0.5]), await outputsOf("complete-elliptic-integral-k", [0.5]));
});

test("huge orders and counts end, and do not hold the OVI", async () => {
  const LARGEST = 2147483647;
  const cases = [["permute", [4294967295, 4294967295]], ["binomial-coefficient", [4294967295, LARGEST]], ["exponential-integral", [1, LARGEST]], ["modified-bessel-function-kn", [1, LARGEST]],
    ["spherical-bessel-function-jn", [1, LARGEST]], ["spherical-bessel-function-yn", [1, LARGEST]], ["kummer-function", [1e6, 1e9, 1]], ["tricomi-function", [1e6, -1e9 + 0.5, 1]], ["tricomi-function", [1, 0.5, 1e9]], ["parabolic-cylinder-function", [5, 1e9 + 0.5]]];
  for (const [block, inputs] of cases) {
    const start = performance.now();
    await outputsOf(block, inputs);
    assert.ok(performance.now() - start < 2000, `${block}(${inputs}) took ${performance.now() - start} ms`);
  }
});
