// A reference for the mathematical functions, independent of CORE-MATH and of V8 (DT-123): each is computed in binary
// fixed point with BigInts, PRECISION bits after the point, and rounded once to the nearest double. It is slow and
// only meant for tests: arguments within a few thousand, results normal doubles not too close to 0.

export const PRECISION = 400n;
const ONE = 1n << PRECISION;
/** How many of the last bits may be wrong after a function's series and reductions (generous). */
const GUARD_BITS = 40n;
const DOUBLE_MANTISSA_BITS = 53n;

/** The exact value of the double `x` in fixed point (exact for |x| ≥ 2^-400 and finite). */
export function fixed(x) {
  if (x === 0) return 0n;
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, Math.abs(x));
  const bits = view.getBigUint64(0);
  const exponent = (bits >> 52n) & 0x7ffn;
  const mantissa = exponent === 0n ? (bits & ((1n << 52n) - 1n)) << 1n : (bits & ((1n << 52n) - 1n)) | (1n << 52n);
  const shift = exponent - 1075n + PRECISION;
  const magnitude = shift >= 0n ? mantissa << shift : mantissa >> -shift;
  return x < 0 ? -magnitude : magnitude;
}

const multiply = (a, b) => (a * b) >> PRECISION;
const divide = (a, b) => (a << PRECISION) / b;
const abs = (a) => (a < 0n ? -a : a);

function squareRoot(a) {
  if (a <= 0n) return 0n;
  const target = a << PRECISION;
  let root = 1n << ((BigInt(target.toString(2).length) >> 1n) + 1n);
  for (;;) {
    const next = (root + target / root) >> 1n;
    if (next >= root) return root;
    root = next;
  }
}

/** Σ terms while they matter: `term(previous, k)` gives the k-th from the one before. */
function series(first, term) {
  let sum = 0n;
  let current = first;
  for (let k = 1n; current !== 0n; k++) {
    sum += current;
    current = term(current, k);
  }
  return sum;
}

/** atan(1/n) for an integer n, by its alternating series (Machin's terms). */
const arctangentOfInverse = (n) => series(ONE / n, (previous, k) => (-previous * (2n * k - 1n)) / ((2n * k + 1n) * n * n));
const PI = 16n * arctangentOfInverse(5n) - 4n * arctangentOfInverse(239n);
const HALF_PI = PI / 2n;
/** ln 2 = Σ 1/(k·2^k). */
const LN2 = series(ONE / 2n, (previous, k) => (previous * k) / (2n * (k + 1n)));

/** e^a by e^a = 2^k · e^r with r = a − k·ln 2 in [0, ln 2), and the Taylor series of e^r. */
export function exp(a) {
  const k = a >= 0n ? a / LN2 : a / LN2 - 1n;
  const reduced = a - k * LN2;
  const value = series(ONE, (previous, n) => multiply(previous, reduced) / n);
  return k >= 0n ? value << k : value >> -k;
}

/** ln a for a > 0: a = m·2^e with m in [1, 2), ln m = 2·atanh((m − 1)/(m + 1)). */
export function ln(a) {
  const exponent = BigInt(a.toString(2).length) - 1n - PRECISION;
  const mantissa = exponent >= 0n ? a >> exponent : a << -exponent;
  const ratio = divide(mantissa - ONE, mantissa + ONE);
  const ratioSquared = multiply(ratio, ratio);
  const atanh = series(ratio, (previous, k) => (multiply(previous, ratioSquared) * (2n * k - 1n)) / (2n * k + 1n));
  return 2n * atanh + exponent * LN2;
}

/** sin and cos of a reduced to [−π/4, π/4] around the nearest multiple of π/2. */
function sineAndCosine(a) {
  const quadrant = (a + HALF_PI / 2n) / HALF_PI - (a + HALF_PI / 2n < 0n ? 1n : 0n);
  const reduced = a - quadrant * HALF_PI;
  const squared = multiply(reduced, reduced);
  const sine = series(reduced, (previous, k) => -multiply(previous, squared) / ((2n * k) * (2n * k + 1n)));
  const cosine = series(ONE, (previous, k) => -multiply(previous, squared) / ((2n * k - 1n) * (2n * k)));
  return [[sine, cosine], [cosine, -sine], [-sine, -cosine], [-cosine, sine]][Number(((quadrant % 4n) + 4n) % 4n)];
}

export const sin = (a) => sineAndCosine(a)[0];
export const cos = (a) => sineAndCosine(a)[1];

/** atan a, halving the argument twice (atan a = 2·atan(a/(1 + √(1 + a²)))) before its series. */
export function atan(a) {
  if (abs(a) > ONE) return (a > 0n ? HALF_PI : -HALF_PI) - atan(divide(ONE, a));
  let reduced = a;
  for (let halving = 0; halving < 2; halving++) reduced = divide(reduced, ONE + squareRoot(ONE + multiply(reduced, reduced)));
  const squared = multiply(reduced, reduced);
  return 4n * series(reduced, (previous, k) => (-multiply(previous, squared) * (2n * k - 1n)) / (2n * k + 1n));
}

const LN10 = ln(10n * ONE);

/** Each function of the Expression Node in fixed point, by its name there (expression-parser.mjs). */
export const EXACT = {
  exp,
  expm1: (a) => exp(a) - ONE,
  ln,
  lnp1: (a) => ln(ONE + a),
  log: (a) => divide(ln(a), LN10),
  log2: (a) => divide(ln(a), LN2),
  sin,
  cos,
  tan: (a) => divide(sin(a), cos(a)),
  atan,
  asin: (a) => atan(divide(a, squareRoot(ONE - multiply(a, a)))),
  acos: (a) => HALF_PI - atan(divide(a, squareRoot(ONE - multiply(a, a)))),
  sinh: (a) => (exp(a) - exp(-a)) / 2n,
  cosh: (a) => (exp(a) + exp(-a)) / 2n,
  tanh: (a) => divide(exp(a) - exp(-a), exp(a) + exp(-a)),
  asinh: (a) => (a < 0n ? -1n : 1n) * ln(abs(a) + squareRoot(multiply(a, a) + ONE)),
  acosh: (a) => ln(a + squareRoot(multiply(a, a) - ONE)),
  atanh: (a) => ln(divide(ONE + a, ONE - a)) / 2n,
};

/** x ** y = e^(y · ln x), for x > 0. */
export const pow = (x, y) => exp(multiply(y, ln(x)));

/**
 * The double nearest to the fixed-point value `a`, or null when `a` is too close to halfway between two doubles for
 * the guard bits to tell which (it then decides nothing), or is not a normal double far enough from 0.
 */
export function nearestDouble(a) {
  const magnitude = abs(a);
  const length = BigInt(magnitude.toString(2).length);
  const shift = length - DOUBLE_MANTISSA_BITS;
  if (shift < GUARD_BITS + 2n || length - PRECISION > 1000n) return null;
  const kept = magnitude >> shift;
  const rest = magnitude - (kept << shift);
  const half = 1n << (shift - 1n);
  const uncertainty = 1n << GUARD_BITS;
  if (abs(rest - half) <= uncertainty) return null;
  const rounded = rest > half ? kept + 1n : kept;
  const value = Number(rounded) * 2 ** Number(shift - PRECISION);
  return a < 0n ? -value : value;
}
