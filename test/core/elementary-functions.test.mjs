// Mathematics ▸ Elementary & Special Functions (DT-151): the values LabVIEW 2026 Q3 for Linux gives
// (labview-captures/reports/2026-12-24-elementary-math.md §3, "%.17g"), and the exact ones where it is known to miss them.

import assert from "node:assert/strict";
import { test } from "node:test";
import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import * as Gr from "../../core/model/graph.ts";
import { ELEMENTARY_FUNCTIONS } from "../../core/compiler/nodes/elementary-math.ts";
import { EXACT, PRECISION, fixed, nearestDouble } from "./exact-math.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const [Inf, NaN_, PI] = [Infinity, NaN, Math.PI];
const ARGUMENTS = [0, -0, 0.5, 1, -1, 2, 1e22, 1e-10, Inf, -Inf, NaN_];

/** What LabVIEW gave for ARGUMENTS, in order. */
const MEASURED = {
  sine: [0, -0, 0.479425538604203, 0.8414709848078965, -0.8414709848078965, 0.9092974268256817, -0.8522008497671888, 1e-10, NaN_, NaN_, NaN_],
  cosine: [1, 1, 0.8775825618903728, 0.5403023058681398, 0.5403023058681398, -0.4161468365471424, 0.523214785395139, 1, NaN_, NaN_, NaN_],
  tangent: [0, -0, 0.5463024898437905, 1.5574077246549023, -1.5574077246549023, -2.185039863261519, -1.6287782256068988, 1e-10, NaN_, NaN_, NaN_],
  secant: [1, 1, 1.139493927324549, 1.8508157176809255, 1.8508157176809255, -2.402997961722381, 1.911260973339632, 1, NaN_, NaN_, NaN_],
  cosecant: [Inf, -Inf, 2.085829642933488, 1.1883951057781212, -1.1883951057781212, 1.0997501702946164, -1.1734322962400099, 1e10, NaN_, NaN_, NaN_],
  cotangent: [Inf, -Inf, 1.830487721712452, 0.6420926159343306, -0.6420926159343306, -0.45765755436028577, -0.6139571270529419, 1e10, NaN_, NaN_, NaN_],
  sinc: [1, 1, 0.958851077208406, 0.8414709848078965, 0.8414709848078965, 0.45464871341284085, -8.522008497671888e-23, 1, NaN_, NaN_, NaN_],
  "inverse-sine": [0, -0, 0.5235987755982989, PI / 2, -PI / 2, NaN_, NaN_, 1e-10, NaN_, NaN_, NaN_],
  "inverse-cosine": [PI / 2, PI / 2, 1.0471975511965979, 0, PI, NaN_, NaN_, 1.5707963266948965, NaN_, NaN_, NaN_],
  "inverse-tangent": [0, -0, 0.4636476090008061, PI / 4, -PI / 4, 1.1071487177940904, PI / 2, 1e-10, PI / 2, -PI / 2, NaN_],
  "inverse-cosecant": [NaN_, NaN_, NaN_, PI / 2, -PI / 2, 0.5235987755982989, 1e-22, NaN_, 0, -0, NaN_],
  "inverse-secant": [NaN_, NaN_, NaN_, 0, PI, 1.0471975511965979, PI / 2, NaN_, PI / 2, PI / 2, NaN_],
  "inverse-cotangent": [PI / 2, -PI / 2, 1.1071487177940904, PI / 4, -PI / 4, 0.4636476090008061, 1e-22, 1.5707963266948965, 0, -0, NaN_],
  exponential: [1, 1, 1.6487212707001282, 2.718281828459045, 0.36787944117144233, 7.38905609893065, Inf, 1.0000000001, Inf, 0, NaN_],
  "exponential-arg-1": [0, 0, 0.6487212707001282, 1.7182818284590453, -0.6321205588285577, 6.38905609893065, Inf, 1.00000000005e-10, Inf, -1, NaN_],
  "power-of-10": [1, 1, 3.1622776601683795, 10, 0.1, 100, Inf, 1.0000000002302585, Inf, 0, NaN_],
  "power-of-2": [1, 1, Math.SQRT2, 2, 0.5, 4, Inf, 1.0000000000693148, Inf, 0, NaN_],
  "natural-logarithm": [-Inf, -Inf, -0.6931471805599453, 0, NaN_, 0.6931471805599453, 50.65687204586901, -23.025850929940457, Inf, NaN_, NaN_],
  "natural-logarithm-arg-1": [0, -0, 0.4054651081081644, 0.6931471805599453, -Inf, 1.0986122886681096, 50.65687204586901, 9.999999999500001e-11, Inf, NaN_, NaN_],
  "logarithm-base-10": [-Inf, -Inf, -0.3010299956639812, 0, NaN_, 0.3010299956639812, 22, -10, Inf, NaN_, NaN_],
  "logarithm-base-2": [-Inf, -Inf, -1, 0, NaN_, 1, 73.08241808752197, -33.219280948873624, Inf, NaN_, NaN_],
  "hyperbolic-sine": [0, -0, 0.5210953054937474, 1.1752011936438014, -1.1752011936438014, 3.626860407847019, Inf, 1e-10, Inf, -Inf, NaN_],
  "hyperbolic-cosine": [1, 1, 1.1276259652063807, 1.5430806348152437, 1.5430806348152437, 3.7621956910836314, Inf, 1, Inf, Inf, NaN_],
  "hyperbolic-tangent": [0, -0, 0.46211715726000974, 0.7615941559557649, -0.7615941559557649, 0.9640275800758169, 1, 1e-10, 1, -1, NaN_],
  "hyperbolic-secant": [1, 1, 0.886818883970074, 0.6480542736638855, 0.6480542736638855, 0.2658022288340797, 0, 1, 0, 0, NaN_],
  "hyperbolic-cosecant": [NaN_, NaN_, 1.9190347513349437, 0.8509181282393216, -0.8509181282393216, 0.2757205647717832, 0, 1e10, 0, -0, NaN_],
  "hyperbolic-cotangent": [NaN_, NaN_, 2.163953413738653, 1.3130352854993315, -1.3130352854993315, 1.0373147207275482, 1, 1e10, 1, -1, NaN_],
  "inverse-hyperbolic-sine": [0, 0, 0.48121182505960347, 0.8813735870195429, -0.8813735870195429, 1.4436354751788103, 51.35001922642895, 1.000000082690371e-10, Inf, -Inf, NaN_],
  "inverse-hyperbolic-cosine": [NaN_, NaN_, NaN_, 0, NaN_, 1.3169578969248166, 51.35001922642895, NaN_, Inf, NaN_, NaN_],
  "inverse-hyperbolic-tangent": [0, 0, 0.5493061443340549, Inf, -Inf, NaN_, NaN_, 1.000000082640371e-10, NaN_, NaN_, NaN_],
  "inverse-hyperbolic-secant": [Inf, NaN_, 1.3169578969248166, 0, NaN_, NaN_, NaN_, 23.7189981105004, NaN_, NaN_, NaN_],
  "inverse-hyperbolic-cosecant": [NaN_, NaN_, 1.4436354751788103, 0.8813735870195429, -0.8813735870195429, 0.48121182505960347, 0, 23.7189981105004, 0, 0, NaN_],
  "inverse-hyperbolic-cotangent": [NaN_, NaN_, NaN_, Inf, -Inf, 0.5493061443340549, 0, NaN_, 0, 0, NaN_],
};

/**
 * Where Solder does not give what LabVIEW does, by the place of the argument: LabVIEW computes the inverse hyperbolic ones with a formula that loses digits near 0
 * (asinh(1e-10) = 1.000000082690371e-10), and with them the sign of a zero and what is smaller than its epsilon; elsewhere it misses the last digit.
 * Solder gives the double nearest to the exact value (DT-123), which a test below checks against exact-math.mjs.
 */
const EXACT_INSTEAD = {
  "exponential-arg-1": { 1: -0 },
  "natural-logarithm-arg-1": { 5: 1.0986122886681098 },
  "hyperbolic-sine": { 5: 3.6268604078470186 },
  "inverse-hyperbolic-cosine": { 5: 1.3169578969248168 },
  "inverse-hyperbolic-secant": { 2: 1.3169578969248168 },
  "inverse-hyperbolic-sine": { 1: -0, 3: 0.881373587019543, 4: -0.881373587019543, 7: 1e-10 },
  "inverse-hyperbolic-tangent": { 1: -0, 7: 1e-10 },
  "inverse-hyperbolic-cosecant": { 3: 0.881373587019543, 4: -0.881373587019543, 6: 1e-22, 9: -0 },
  "inverse-hyperbolic-cotangent": { 6: 1e-22, 9: -0 },
};

/** Where Solder is the one that misses the last digit: a reciprocal is rounded twice, as the Expression Node's (math_exports.rs). */
const LAST_DIGIT = { "hyperbolic-cosecant": { 5: 0.27572056477178325 } };

/** Two inputs, `[first, second, value]`, in the order of LabVIEW's terminals: `y` on top. */
const MEASURED_PAIRS = {
  "inverse-tangent-2-input": [[0, 0, 0], [0, -1, PI], [-0, -1, -PI], [1, 0, PI / 2], [-1, -1, -2.356194490192345], [Inf, Inf, PI / 4], [NaN_, 1, NaN_]],
  "power-of-x": [
    [0, 0, 1], [0.5, 2, Math.SQRT2], [1 / 3, -8, NaN_], [3, -2, -8], [-1, 0, Inf], [0, Inf, NaN_], [0, NaN_, NaN_], [NaN_, 1, NaN_], [Inf, 1, NaN_], [Inf, -1, NaN_], [-2, 10, 0.01],
    [308, 10, 1e308], [10, 1.1, 2.5937424601000023], [33, 3, 5559060566555523], [-5, 10, 1.0000000000000001e-5], [22, 10, 1e22], [-3, 5, 0.008], [-1074, 2, 5e-324], [2, -8, 64], [-1, -8, -0.125], [0.5, 0, 0],
    [-1, -0, Inf], [3, -0, 0], [3, -Inf, -Inf], [-1, Inf, 0], [Inf, 2, Inf], [-Inf, 2, 0], [1, NaN_, NaN_],
  ],
  "logarithm-base-x": [[8, 2, 3], [1000, 10, 3], [5, 0, -0], [5, 1, Inf], [8, -2, NaN_], [0, 2, -Inf], [-1, 2, NaN_], [243, 3, 5]],
  "y-th-root-of-x": [[0, 0, 0], [0.5, 2, 4], [1 / 3, -8, -512], [3, -2, NaN_], [-1, 0, Inf], [0, Inf, Inf], [0, NaN_, NaN_], [NaN_, 1, NaN_], [Inf, 1, 1], [Inf, -1, 1], [-2, 10, 0.31622776601683794]],
};

/** An OVI with every block of `blocks`, its inputs from the controls `first` and `second`. Shown by the block's name. */
function functionsOVI(blocks, { type = "number" } = {}) {
  const vi = buildOVI(CAT, (b) => {
    b.node("first", "control", { type });
    b.node("second", "control", { type });
    for (const block of blocks) {
      b.node(`node ${block}`, block);
      const ports = CAT.puertos({ tipo: block });
      ports.in.forEach((port, index) => b.wire(`${index ? "second" : "first"}.result`, `node ${block}.${port.name}`));
      ports.out.forEach((port, index) => {
        const name = index ? `${block} ${port.name}` : block;
        b.node(name, "indicator", { type: type === "sgl" ? "sgl" : "number" });
        b.wire(`node ${block}.${port.name}`, `${name}.value`);
      });
    }
  });
  const compiled = compilar(vi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const nameOf = Object.fromEntries(Object.entries(vi.id).map(([name, id]) => [id, name]));
  return async (first, second = 0) => {
    const shown = await ejecutar(compiled, { [vi.id.first]: first, [vi.id.second]: second });
    return Object.fromEntries(Object.entries(shown).map(([id, value]) => [nameOf[id], value]));
  };
}

const same = (actual, expected, what) => assert.ok(Object.is(actual, expected), `${what} is ${Object.is(actual, -0) ? "-0" : actual}, not ${Object.is(expected, -0) ? "-0" : expected}`);

test("the functions of one input give LabVIEW's values, or the exact ones where it misses them", async () => {
  const run = functionsOVI(Object.keys(MEASURED));
  for (const [index, x] of ARGUMENTS.entries()) {
    const shown = await run(x);
    for (const [block, values] of Object.entries(MEASURED)) same(shown[block], EXACT_INSTEAD[block]?.[index] ?? LAST_DIGIT[block]?.[index] ?? values[index], `${block}(${x})`);
  }
});

test("where Solder and LabVIEW differ in a last digit, Solder's is the nearest double", () => {
  const exactOf = { "natural-logarithm-arg-1": "lnp1", "hyperbolic-sine": "sinh", "inverse-hyperbolic-cosine": "acosh", "inverse-hyperbolic-sine": "asinh", "inverse-hyperbolic-tangent": "atanh" };
  for (const [block, exact] of Object.entries(exactOf)) {
    for (const [index, value] of Object.entries(EXACT_INSTEAD[block])) if (ARGUMENTS[index] !== 0) same(value, nearestDouble(EXACT[exact](fixed(ARGUMENTS[index]))), `${block}(${ARGUMENTS[index]})`);
  }
});

test("the two-input arctangent gives the nearest double, whatever the size of its inputs", async () => {
  const run = functionsOVI(["inverse-tangent-2-input"]);
  for (let k = 1; k <= 40; k++) {
    // Deterministic and spread over the sizes and the signs of y; x > 0, where atan2(y, x) is atan(y / x).
    const [y, x] = [Math.sin(k * 12.9898) * 10 ** (k % 7), Math.abs(Math.cos(k * 78.233)) * 10 ** (k % 5) + 0.01];
    const exact = nearestDouble(EXACT.atan(((fixed(y) << PRECISION) / fixed(x))));
    if (exact !== null) same((await run(y, x))["inverse-tangent-2-input"], exact, `atan2(${y}, ${x})`);
  }
});

test("the functions of two inputs take y on top, and have no value where LabVIEW's have none", async () => {
  for (const [block, cases] of Object.entries(MEASURED_PAIRS)) {
    const run = functionsOVI([block]);
    for (const [first, second, value] of cases) same((await run(first, second))[block], value, `${block}(${first}, ${second})`);
  }
});

test("Sine & Cosine gives both, and every block of the palettes has been asked", async () => {
  const shown = await functionsOVI(["sine-and-cosine"])(2);
  assert.deepEqual([shown["sine-and-cosine"], shown["sine-and-cosine cosine"]], [0.9092974268256817, -0.4161468365471424]);
  assert.deepEqual([...Object.keys(MEASURED), ...Object.keys(MEASURED_PAIRS), "sine-and-cosine"].sort(), Object.keys(ELEMENTARY_FUNCTIONS).sort());
});

test("an integer gives a DBL and an SGL an SGL", async () => {
  assert.equal((await functionsOVI(["sine"], { type: "i32" })(1)).sine, 0.8414709848078965);
  const single = await functionsOVI(["sine"], { type: "sgl" })(1);
  assert.equal(single.sine, 0.8414709568023682);
  for (const [type, expected] of [["u8", "number"], ["i64", "number"], ["sgl", "sgl"]]) {
    const vi = buildOVI(CAT, (b) => { b.node("x", "control", { type }); b.node("f", "power-of-x"); b.wire("x.result", "f.x"); b.wire("x.result", "f.y"); });
    assert.equal(Gr.tipos(vi.g, CAT).salidas.get(`${vi.id.f}.result`), expected);
  }
});
