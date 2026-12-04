// Random Number computed inside the module (DT-120 §3): a SplitMix64 generator whose seed the host writes into the
// scheduler's header when the Run starts (numeric-functions.mjs). LabVIEW's own generator is not known, so these tests
// pin the generator against its definition, which lives only here, and the properties a Run relies on: the same seed
// gives the same numbers on both engines, every number is in [0, 1), and two threads never take the same state.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { NUMERIC_FUNCTIONS } from "../../core/compiler/numeric-functions.mjs";
import { SCHEDULER } from "../../core/compiler/linear-memory.mjs";
import { HEADER } from "../../core/compiler/pool-scheduler.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const ENGINES = ["v8", "wasmtime"];
const COUNT = 64;
const MASK_64 = (1n << 64n) - 1n;

/** SplitMix64's numbers as doubles in [0, 1), from `seed`: the definition the module must follow. */
function splitMix64(seed, count) {
  let state = seed;
  const mix = (value, shift, multiplier) => ((value ^ (value >> shift)) * multiplier) & MASK_64;
  return Array.from({ length: count }, () => {
    state = (state + 0x9e3779b97f4a7c15n) & MASK_64;
    let z = mix(state, 30n, 0xbf58476d1ce4e5b9n);
    z = mix(z, 27n, 0x94d049bb133111ebn);
    z ^= z >> 31n;
    return Number(z >> 11n) * 2 ** -53;
  });
}

/** A For Loop of `count` iterations that gathers a Random Number from each into an array. */
function randomArrayOVI(count) {
  return buildOVI(CAT, (b) => {
    b.loop("loop", "for-loop");
    b.node("n", "const", { value: count, type: "i32" });
    b.wire("n.result", "loop:N.count");
    b.node("random", "random-number", null, "loop");
    b.node("numbers", "indicator", { type: { array: "number" } });
    b.wire("random.result", "numbers.value");
  });
}

async function numbersOf(ovi, compiled, options) {
  const written = await ejecutar(compiled, {}, options);
  return written[ovi.id.numbers];
}

test("Random Number follows SplitMix64 from the Run's seed, the same on both engines", async () => {
  const ovi = randomArrayOVI(COUNT);
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  for (const seed of [0n, 1n, 0xdeadbeefcafef00dn, MASK_64]) {
    const wanted = splitMix64(seed, COUNT);
    for (const engine of ENGINES) assert.deepEqual(await numbersOf(ovi, compiled, { engine, randomSeed: seed }), wanted, `seed ${seed} on ${engine}`);
  }
});

test("without a seed each Run draws from the computer's entropy, and every number is in [0, 1)", async () => {
  const ovi = randomArrayOVI(COUNT);
  const compiled = compilar(ovi.g, CAT);
  const [first, second] = [await numbersOf(ovi, compiled, {}), await numbersOf(ovi, compiled, {})];
  assert.notDeepEqual(first, second);
  for (const number of [...first, ...second]) assert.ok(number >= 0 && number < 1, `${number}`);
});

test("the Expression Node's rand() and Random Number (Range) take the same generator", async () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("x", "const", { value: 0 });
    b.node("expression", "expression-node", { expression: "rand()+x" });
    b.wire("x.result", "expression.x");
    b.node("out", "indicator", { type: "number" });
    b.wire("expression.result", "out.value");
  });
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const written = await ejecutar(compiled, {}, { randomSeed: 7n });
  assert.equal(written[ovi.id.out], splitMix64(7n, 1)[0]);
});

// A clump on each of two threads may draw at once. A load, an add and a store would let both take the same state; the
// atomic addition gives each its own. A race shows only now and then, so the emitted code is what is checked (rule 6).
test("the generator takes its state with one atomic addition on the header, so two threads never share a number", () => {
  const generator = NUMERIC_FUNCTIONS.find((numericFunction) => numericFunction.nombre === "random_number");
  const touchesState = generator.cuerpo.filter((instruction) => instruction.arg === SCHEDULER + HEADER.randomState);
  assert.deepEqual(touchesState.map((instruction) => instruction.op), ["i64.atomic.rmw.add"]);
});
