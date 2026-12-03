// The Expression Node's mathematical functions and x ** y are computed inside the module by the runtime library,
// correctly rounded (CORE-MATH, DT-123): each result is the double nearest to the exact value, which exact-math.mjs
// computes with 400-bit BigInts. JavaScript's Math, which computed them before, misses it by one ulp on many inputs.
// SOLDER_PROPERTY_DIAGRAMS sets how many arguments per function (default 40).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { EXACT, fixed, nearestDouble, pow } from "./exact-math.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const ARGUMENTS = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 40);
const ENGINES = ["v8", "wasmtime"];

/** Where each function is tried: arguments a few thousand at most, so the reference stays quick and exact enough. */
const DOMAINS = {
  exp: [-700, 700], expm1: [-30, 30], ln: [1e-30, 1e30], lnp1: [-0.9, 1e6], log: [1e-30, 1e30], log2: [1e-30, 1e30],
  sin: [-1000, 1000], cos: [-1000, 1000], tan: [-1000, 1000], atan: [-1e6, 1e6], asin: [-0.999, 0.999],
  acos: [-0.999, 0.999], sinh: [-700, 700], cosh: [-700, 700], tanh: [-19, 19], asinh: [-1e6, 1e6], acosh: [1.001, 1e6],
  atanh: [-0.999, 0.999],
};

function generator(seed) {
  let state = seed >>> 0;
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  return { between: ([low, high]) => (low > 0 && high / low > 1e3 ? low * (high / low) ** next() : low + (high - low) * next()) };
}

/** One Expression Node per function on the same x, and x ** y. */
function everyFunctionOVI() {
  return buildOVI(CAT, (b) => {
    b.node("x", "control");
    b.node("y", "control");
    for (const name of Object.keys(DOMAINS)) {
      b.node(`${name}Node`, "expression-node", { expression: `${name}(x)` });
      b.wire("x.result", `${name}Node.x`);
      b.node(name, "indicator");
      b.wire(`${name}Node.result`, `${name}.value`);
    }
  });
}

function powerOVI() {
  return buildOVI(CAT, (b) => {
    b.node("y", "control");
    b.node("power", "expression-node", { expression: "x**y" });
    b.wire("y.result", "power.x");
    b.node("shown", "indicator");
    b.wire("power.result", "shown.value");
  });
}

test("each function gives the double nearest to its exact value, on both engines", async () => {
  const ovi = everyFunctionOVI();
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const rng = generator(20261203);
  for (let k = 0; k < ARGUMENTS; k++) {
    for (const [name, domain] of Object.entries(DOMAINS)) {
      const x = rng.between(domain);
      const wanted = nearestDouble(EXACT[name](fixed(x)));
      if (wanted === null) continue;
      for (const engine of ENGINES) {
        const shown = (await ejecutar(compiled, { [ovi.id.x]: x }, { engine }))[ovi.id[name]];
        assert.equal(shown, wanted, `${name}(${x}) on ${engine}`);
      }
    }
  }
});

test("x ** y gives the double nearest to its exact value", async () => {
  // The Expression Node has one variable, so x is the constant written in the expression and y the variable.
  const rng = generator(31);
  for (let k = 0; k < ARGUMENTS / 4; k++) {
    const base = rng.between([0.01, 100]);
    const ovi = powerOVI();
    const node = ovi.g.nodos.find((candidate) => candidate.id === ovi.id.power);
    node.config = { ...node.config, expression: `${base}**x` };
    const compiled = compilar(ovi.g, CAT);
    const exponent = rng.between([-50, 50]);
    const wanted = nearestDouble(pow(fixed(base), fixed(exponent)));
    if (wanted === null) continue;
    assert.equal((await ejecutar(compiled, { [ovi.id.y]: exponent }))[ovi.id.shown], wanted, `${base} ** ${exponent}`);
  }
});

test("JavaScript's Math misses the nearest double where the module does not (the test has teeth)", () => {
  // Found by the same comparison: V8 gives the neighbour of the nearest double for these arguments.
  const missed = [["sinh", Math.sinh, 9.72454901872365], ["tanh", Math.tanh, 0.07310629765203465], ["asinh", Math.asinh, 0.8781079154505371]];
  for (const [name, javascript, x] of missed) assert.notEqual(javascript(x), nearestDouble(EXACT[name](fixed(x))), name);
});

test("NaN, infinities, signed zeros and arguments out of a function's domain give what JavaScript's Math gave", async () => {
  // Both follow IEEE 754 and C's Annex F on these (sin(Inf) = NaN, ln(0) = -Inf, atanh(1) = Inf, ln(-1) = NaN…).
  const ovi = everyFunctionOVI();
  const compiled = compilar(ovi.g, CAT);
  const javascript = { exp: Math.exp, expm1: Math.expm1, ln: Math.log, lnp1: Math.log1p, log: Math.log10, log2: Math.log2, sin: Math.sin, cos: Math.cos, tan: Math.tan, atan: Math.atan, asin: Math.asin, acos: Math.acos, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh };
  for (const x of [NaN, Infinity, -Infinity, 0, -0, 1, -1, 2, -2, 1e300, -1e300, 5e-324]) {
    for (const engine of ENGINES) {
      const written = await ejecutar(compiled, { [ovi.id.x]: x }, { engine });
      for (const name of Object.keys(DOMAINS)) {
        const [shown, wanted] = [written[ovi.id[name]], javascript[name](x)];
        // Away from the specials one ulp may separate them: that is the rounding the first test checks.
        const isSpecial = !Number.isFinite(wanted) || wanted === 0 || !Number.isFinite(shown);
        if (isSpecial) assert.ok(Object.is(shown, wanted), `${name}(${x}) on ${engine}: ${shown}, not ${wanted}`);
      }
    }
  }
});

test("getexp and getman split the largest double and the smallest subnormal in base 2", async () => {
  // The JavaScript split took log2 of the largest double as 1024 and gave 0 for its mantissa.
  const ovi = buildOVI(CAT, (b) => {
    b.node("x", "control");
    for (const name of ["getexp", "getman"]) {
      b.node(`${name}Node`, "expression-node", { expression: `${name}(x)` });
      b.wire("x.result", `${name}Node.x`);
      b.node(name, "indicator");
      b.wire(`${name}Node.result`, `${name}.value`);
    }
  });
  const compiled = compilar(ovi.g, CAT);
  const split = async (x) => {
    const written = await ejecutar(compiled, { [ovi.id.x]: x });
    return [written[ovi.id.getman], written[ovi.id.getexp]];
  };
  assert.deepEqual(await split(-2.5), [-1.25, 1], "measured in LabVIEW");
  assert.deepEqual(await split(Number.MAX_VALUE), [Number.MAX_VALUE / 2 ** 1023, 1023]);
  assert.deepEqual(await split(Number.MIN_VALUE), [1, -1074]);
});

test("x ** y gives NaN where C's pow gives 1, as LabVIEW does", async () => {
  // labview-captures/reports/2026-12-03-pow-edges.md: the Expression Node and Power Of X agree on each.
  const cases = [["1", NaN, NaN], ["1", Infinity, NaN], ["(-1)", Infinity, NaN], ["(-1)", -Infinity, NaN], ["(-1)", 3, -1],
    ["0", -1, Infinity], ["0", 0, 1], ["(-8)", 0.333333333333333, NaN], ["(-8)", 3, -512], ["2", 0.5, 1.4142135623730951]];
  for (const [base, exponent, wanted] of cases) {
    const ovi = powerOVI();
    const node = ovi.g.nodos.find((candidate) => candidate.id === ovi.id.power);
    node.config = { ...node.config, expression: `${base}**x` };
    const shown = (await ejecutar(compilar(ovi.g, CAT), { [ovi.id.y]: exponent }))[ovi.id.shown];
    assert.ok(Object.is(shown, wanted), `${base} ** ${exponent}: ${shown}, not ${wanted}`);
  }
  const nanToTheZero = powerOVI();
  const node = nanToTheZero.g.nodos.find((candidate) => candidate.id === nanToTheZero.id.power);
  node.config = { ...node.config, expression: "x**0" };
  assert.ok(Number.isNaN((await ejecutar(compilar(nanToTheZero.g, CAT), { [nanToTheZero.id.y]: NaN }))[nanToTheZero.id.shown]), "NaN ** 0");
});
