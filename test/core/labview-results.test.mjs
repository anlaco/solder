// What the scalar functions give, against LabVIEW 2026 Q3 run with the same inputs, edges included: labview-results.json has some
// 21,000 cases of 125 functions, each with every numeric type, measured on 2026-12-29.
//
// Here each function runs with one of its types, a different one for each, since all of them take minutes: SOLDER_ALL_RESULTS=1 runs them all.
// What differs is in known-result-differences.json, each group with its reason, by function and type, with how many cases: `kept`, where LabVIEW loses
// exactness or gives a senseless result and Solder does not follow it (CLAUDE.md rule 2), and `open`, still to be decided. A list that only gets shorter.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compareEntry } from "./result-comparison.ts";
import { CAT, leer } from "../helpers.mjs";

const ENTRIES = leer("test/fixtures/measured/labview-results.json");
const KNOWN = Object.assign({}, ...leer("test/fixtures/measured/known-result-differences.json").map(({ cases }) => cases));
/** The ones Solder gave wrong until they were measured (2026-12-29), which run every time. */
const ONCE_WRONG = new Set([
  "Sign number", "Sign sgl", "Split Number i8", "Swap Bytes number", "Swap Words sgl", "Logical Shift u32", "Logical Shift number", "Rotate sgl", "Rotate Left With Carry number",
  "Rotate Right With Carry sgl", "Scale By Power Of 2 u64", "Scale By Power Of 2 number", "Mantissa & Exponent number", "Mantissa & Exponent sgl", "Power Of X number", "Y-th Root of X i32",
]);

const nameOf = ({ function: name, type }) => (type ? `${name} ${type}` : name);

/** One entry of each function, going round its types from one function to the next. */
function oneOfEach(entries) {
  const byFunction = Map.groupBy(entries, ({ block }) => block);
  const chosen = new Set([...byFunction.values()].map((types, index) => types[index % types.length]));
  return entries.filter((entry) => chosen.has(entry) || ONCE_WRONG.has(nameOf(entry)));
}

for (const entry of process.env.SOLDER_ALL_RESULTS ? ENTRIES : oneOfEach(ENTRIES)) {
  test(`${nameOf(entry)} gives what LabVIEW gives`, async () => {
    const differences = await compareEntry(entry, CAT);
    assert.equal(differences.length, KNOWN[nameOf(entry)] ?? 0, `a new difference is a fault; one that is gone leaves the list:\n${differences.join("\n")}`);
  });
}

/** One function of numbers of the type `type`, with the inputs and the outputs it has to give. */
const single = (block, type, inputs, outputs) => ({
  function: block, block, type, inputs: Object.keys(inputs), outputs: Object.keys(outputs),
  types: Object.fromEntries([...Object.keys(inputs), ...Object.keys(outputs)].map((port) => [port, type])), cases: [[...Object.values(inputs), ...Object.values(outputs)]],
});
const SCALE = "scale-by-power-of-2", SHIFT = "logical-shift", MANTISSA = "mantissa-and-exponent";

test("the edges the sample does not have: LabVIEW's values, run on 2026-12-29", async () => {
  const edges = [
    single(SCALE, "number", { x: 1e-300, n: 1500 }, { result: 3.507466211043404e151 }), // 2^1500 alone is out of a DBL
    single(SCALE, "number", { x: 1e300, n: -1500 }, { result: 2.851060964896706e-152 }),
    single(SCALE, "number", { x: 1, n: 2.5 }, { result: 4 }),
    single(MANTISSA, "number", { number: 1e-310 }, { mantissa: 1.1505236063118787, exponent: -1030 }),
    single(MANTISSA, "sgl", { number: Math.fround(1e-40) }, { mantissa: 1.088897705078125, exponent: -133 }),
  ];
  for (const edge of edges) assert.deepEqual(await compareEntry(edge, CAT), []);
});

test("a 64-bit count is not cut: every bit has left, where LabVIEW gives 1", async () => {
  assert.deepEqual(await compareEntry(single(SHIFT, "i64", { x: 1, y: "4294967296" }, { result: 0 }), CAT), []);
  assert.deepEqual(await compareEntry(single(SHIFT, "i64", { x: -1, y: "-4294967297" }, { result: 0 }), CAT), []);
  assert.deepEqual(await compareEntry(single(SCALE, "i64", { x: -5, n: "-4294967297" }, { result: -1 }), CAT), [], "rounded down, as every shift to the right");
});
