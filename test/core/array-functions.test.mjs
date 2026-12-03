// The 1D array functions computed inside the module (core/compiler/array-functions.mjs, DT-120) against a reference that
// lives only here: what the JavaScript imports they replaced did, with LabVIEW's measured rules (DT-042): an index out of
// [0, n] (Insert) or [0, n) (Delete) leaves the array as it was, an unwired index inserts at the end and deletes the last
// elements; Replace drops what falls outside; Split clamps; Rotate wraps both ways; Sort is stable; Increment and
// Decrement wrap as the element's type. Random arrays, indices and types, on both engines. SOLDER_PROPERTY_DIAGRAMS
// sets how many cases (default 80).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const CASES = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 80);
const ENGINES = ["v8", "wasmtime"];

/** Each element type with how it wraps a value and a random value of it, exactly representable. */
const TYPES = {
  i32: { wrap: (x) => x | 0, random: (rng) => rng.int(-2147483648, 2147483647) },
  i16: { wrap: (x) => ((x + 32768) & 0xffff) - 32768, random: (rng) => rng.int(-32768, 32767) },
  u16: { wrap: (x) => x & 0xffff, random: (rng) => rng.int(0, 65535) },
  u32: { wrap: (x) => x >>> 0, random: (rng) => rng.int(0, 4294967295) },
  i8: { wrap: (x) => ((x + 128) & 0xff) - 128, random: (rng) => rng.int(-128, 127) },
  u8: { wrap: (x) => x & 0xff, random: (rng) => rng.int(0, 255) },
  number: { wrap: (x) => x, random: (rng) => rng.int(-1000, 1000) / 4 },
  sgl: { wrap: Math.fround, random: (rng) => Math.fround(rng.int(-1e6, 1e6) / 8) },
};

/** A seeded generator: the same cases every run. */
function generator(seed) {
  let state = seed >>> 0;
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const int = (low, high) => low + Math.floor(next() * (high - low + 1));
  return { int, pick: (list) => list[int(0, list.length - 1)], chance: (p) => next() < p };
}

const randomArray = (rng, type, longest = 7) => Array.from({ length: rng.int(0, longest) }, () => TYPES[type].random(rng));
/** An index around the array: often inside, sometimes just out, sometimes far out either way. */
const randomIndex = (rng, length) => rng.pick([rng.int(0, length), rng.int(-2, length + 2), rng.pick([-2147483648, 2147483647, -1])]);

const reference = {
  replace: ({ array, index, subset }) => array.map((value, k) => (k - index >= 0 && k - index < subset.length ? subset[k - index] : value)),
  insert: ({ array, index, inserted }) => {
    const place = index ?? array.length;
    return place >= 0 && place <= array.length ? [...array.slice(0, place), ...inserted, ...array.slice(place)] : [...array];
  },
  remove: ({ array, length, index }) => {
    const count = Math.min(Math.max(length, 0), array.length);
    const from = index ?? array.length - count;
    if (!(from >= 0 && from < array.length)) return [[...array], []];
    const kept = [...array];
    const deleted = kept.splice(from, count);
    return [kept, deleted];
  },
  // NaN after every number (reports/2026-12-03-sort-1d-array-edges.md); stable.
  sort: ({ array }) => [...array].sort((x, y) => (Number.isNaN(x) - Number.isNaN(y)) || (x < y ? -1 : x > y ? 1 : 0)),
  rotate: ({ array, by }) => {
    const n = array.length;
    const rotated = new Array(n);
    array.forEach((value, k) => (rotated[(((k + by) % n) + n) % n] = value));
    return rotated;
  },
  split: ({ array, index }) => {
    const place = Math.min(Math.max(index, 0), array.length);
    return [array.slice(0, place), array.slice(place)];
  },
  add: ({ array, index, delta, type }) => array.map((value, k) => (k === index ? TYPES[type].wrap(value + delta) : value)),
};

/** One random case: the node, its inputs and what the reference says it gives. */
function randomCase(rng) {
  const type = rng.pick(Object.keys(TYPES));
  const array = randomArray(rng, type);
  const operation = rng.pick(["replace", "insert", "remove", "sort", "rotate", "split", "increment", "decrement"]);
  const inputs = { type, array };
  if (operation === "replace" || operation === "insert") {
    inputs.index = operation === "insert" && rng.chance(0.3) ? null : randomIndex(rng, array.length);
    inputs[operation === "replace" ? "subset" : "inserted"] = rng.chance(0.3) ? [TYPES[type].random(rng)] : randomArray(rng, type, 4);
    inputs.scalarNew = inputs[operation === "replace" ? "subset" : "inserted"].length === 1 && rng.chance(0.5);
  }
  if (operation === "remove") Object.assign(inputs, { length: rng.pick([1, rng.int(-1, array.length + 2)]), index: rng.chance(0.3) ? null : randomIndex(rng, array.length) });
  if (operation === "rotate") inputs.by = rng.pick([1, rng.int(-20, 20), -2147483648, 2147483647]);
  if (operation === "split" || operation === "increment" || operation === "decrement") inputs.index = randomIndex(rng, array.length);
  return { operation, inputs };
}

/** The OVI of a case, with its expected outputs by indicator name. */
function caseOVI({ operation, inputs }) {
  const { type, array } = inputs;
  const arrayType = { array: type };
  const expected = {};
  const ovi = buildOVI(CAT, (b) => {
    const constant = (name, value) => b.node(name, "const", { value, type: "i32" });
    const arrayConstant = (name, values) => b.node(name, "arr-const", { type: arrayType, value: values });
    const show = (name, port, value) => {
      b.node(name, "arr-indicator", { type: arrayType });
      b.wire(port, `${name}.value`);
      expected[name] = value;
    };
    arrayConstant("array", array);
    const wireIndex = (port) => {
      if (inputs.index === null) return;
      constant("index", inputs.index);
      b.wire("index.result", port);
    };
    const node = { replace: "replace-array-subset", insert: "insert-into-array", remove: "delete-from-array", sort: "sort-1d-array", rotate: "rotate-1d-array", split: "split-1d-array", increment: "increment-array-element", decrement: "decrement-array-element" }[operation];
    b.node("f", node);
    b.wire("array.result", "f.array");
    if (operation === "replace" || operation === "insert") {
      const values = inputs.subset ?? inputs.inserted;
      if (inputs.scalarNew) b.node("new", "const", { value: values[0], type });
      else arrayConstant("new", values);
      b.wire("new.result", "f.new");
      wireIndex("f.index");
      show("result", "f.result", operation === "replace" ? reference.replace(inputs) : reference.insert(inputs));
    } else if (operation === "remove") {
      constant("length", inputs.length);
      b.wire("length.result", "f.length");
      wireIndex("f.index");
      const [kept, deleted] = reference.remove(inputs);
      show("kept", "f.result", kept);
      show("deleted", "f.deleted", deleted);
    } else if (operation === "split") {
      wireIndex("f.index");
      const [first, second] = reference.split(inputs);
      show("first", "f.first", first);
      show("second", "f.second", second);
    } else if (operation === "rotate") {
      constant("by", inputs.by);
      b.wire("by.result", "f.n");
      show("result", "f.result", reference.rotate(inputs));
    } else if (operation === "sort") show("result", "f.result", reference.sort(inputs));
    else {
      wireIndex("f.index");
      show("result", "f.result", reference.add({ ...inputs, delta: operation === "increment" ? 1 : -1 }));
    }
  });
  return { ovi, expected };
}

test("the array functions inside the module give what the reference gives, on both engines", async () => {
  const rng = generator(20261203);
  for (let k = 0; k < CASES; k += 1) {
    const testCase = randomCase(rng);
    const { ovi, expected } = caseOVI(testCase);
    const compiled = compilar(ovi.g, CAT);
    assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
    for (const engine of ENGINES) {
      const written = await ejecutar(compiled, {}, { engine });
      const shown = Object.fromEntries(Object.keys(expected).map((name) => [name, written[ovi.id[name]]]));
      assert.deepEqual(shown, expected, `case ${k} on ${engine}: ${JSON.stringify(testCase)}`);
    }
  }
});

test("Sort 1D Array is stable and sorts long arrays: 2000 elements with many repeats", async () => {
  const rng = generator(7);
  const array = Array.from({ length: 2000 }, () => rng.int(-50, 50));
  const { ovi, expected } = caseOVI({ operation: "sort", inputs: { type: "i32", array } });
  const compiled = compilar(ovi.g, CAT);
  for (const engine of ENGINES) assert.deepEqual((await ejecutar(compiled, {}, { engine }))[ovi.id.result], expected.result);
});

/** Sorts `values` of element type `type` on both engines. */
async function sorted(type, values) {
  const ovi = buildOVI(CAT, (b) => {
    b.node("array", "arr-const", { type: { array: type }, value: values });
    b.node("sort", "sort-1d-array");
    b.wire("array.result", "sort.array");
    b.node("shown", "arr-indicator", { type: { array: type } });
    b.wire("sort.result", "shown.value");
  });
  const compiled = compilar(ovi.g, CAT);
  return Promise.all(ENGINES.map(async (engine) => (await ejecutar(compiled, {}, { engine }))[ovi.id.shown]));
}

test("Sort 1D Array sorts U32 and U64 unsigned, I64 signed, NaN last, Booleans FALSE first, as LabVIEW does", async () => {
  // reports/2026-12-03-sort-1d-array-edges.md Q1–Q6. 64-bit integers come back as BigInts (DT-122), every digit kept.
  const cases = [
    ["u32", [3000000000, 1, 2147483648, 0, 4294967295], [0, 1, 2147483648, 3000000000, 4294967295]],
    ["u64", [18446744073709551615n, 9223372036854775809n, 1n, 0n], [0n, 1n, 9223372036854775809n, 18446744073709551615n]],
    ["i64", [-1n, 5n, -9223372036854775807n, 9007199254740993n, 0n], [-9223372036854775807n, -1n, 0n, 5n, 9007199254740993n]],
    ["number", [3, NaN, 1, -Infinity, NaN, 2, Infinity, 0.1], [-Infinity, 0.1, 1, 2, 3, Infinity, NaN, NaN]],
    ["sgl", [2, NaN, -1, Infinity, -Infinity], [-Infinity, -1, 2, Infinity, NaN]],
    ["boolean", [true, false, true, false], [false, false, true, true]],
  ];
  for (const [type, values, expected] of cases) for (const result of await sorted(type, values)) assert.deepEqual(result, expected, type);
});
