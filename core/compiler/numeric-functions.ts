// The numeric functions every compiled module carries (DT-039): what an instruction sequence cannot do on the stack
// alone, because it needs its operand twice, and Random Number's generator (DT-120 §3).

import { SCHEDULER } from "./linear-memory.ts";
import { HEADER } from "./scheduler-layout.ts";
import { ins } from "./instructions.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { Instruction } from "./wasm-encoder.ts";


/**
 * not_a_number_to_infinity(x) → x, or +∞ when x is NaN. A float becomes an integer saturated, and LabVIEW gives the
 * largest value of the integer type for NaN, as for +∞ (measured in 2026 Q3, labview-captures/reports/
 * 2026-11-16-numeric-edges.md Q4); WebAssembly's saturating truncation gives 0.
 */
const notANumberToInfinity: RuntimeFunction = {
  nombre: "not_a_number_to_infinity",
  params: ["f64"],
  results: ["f64"],
  locales: [],
  cuerpo: [ins("local.get", 0), ins("f64.const", Infinity), ins("local.get", 0), ins("local.get", 0), ins("f64.eq"), ins("select")],
};

// SplitMix64 (Steele, Lea and Flood, "Fast splittable pseudorandom number generators", 2014): the state advances by
// GOLDEN_GAMMA and each value is the state mixed. LabVIEW's own generator is not known, so its sequence is not cloned;
// any uniform one fits Random Number's [0, 1). The state is added to atomically, so two clumps on two threads of the pool
// never take the same value.
const GOLDEN_GAMMA = BigInt.asIntN(64, 0x9e3779b97f4a7c15n);
const FIRST_MIX = { shift: 30n, multiplier: BigInt.asIntN(64, 0xbf58476d1ce4e5b9n) };
const SECOND_MIX = { shift: 27n, multiplier: BigInt.asIntN(64, 0x94d049bb133111ebn) };
const FINAL_SHIFT = 31n;
/** A double has 53 bits of mantissa: the top 53 bits of a value over 2^53 give every double of [0, 1) evenly spaced. */
const DOUBLE_MANTISSA_BITS = 53n;
const TWO_TO_MINUS_53 = 2 ** -53;

/** z ^ (z >>> shift), with z in local 0. */
const xorShift = (shift: bigint): Instruction[] => [ins("local.get", 0), ins("local.get", 0), ins("i64.const", shift), ins("i64.shr_u"), ins("i64.xor")];

/**
 * random_number() → a double in [0, 1): Random Number (0-1) and the Expression Node's rand(). The seed is a datum of
 * the Run the host writes into the scheduler's header (`HEADER.randomState`).
 */
const randomNumber: RuntimeFunction = {
  nombre: "random_number",
  params: [],
  results: ["f64"],
  locales: ["i64"],
  cuerpo: [
    // The state from before the addition, plus the gamma: the state this call owns.
    ins("i32.const", 0), ins("i64.const", GOLDEN_GAMMA), ins("i64.atomic.rmw.add", SCHEDULER + HEADER.randomState), ins("i64.const", GOLDEN_GAMMA), ins("i64.add"), ins("local.set", 0),
    ...xorShift(FIRST_MIX.shift), ins("i64.const", FIRST_MIX.multiplier), ins("i64.mul"), ins("local.set", 0),
    ...xorShift(SECOND_MIX.shift), ins("i64.const", SECOND_MIX.multiplier), ins("i64.mul"), ins("local.set", 0),
    ...xorShift(FINAL_SHIFT), ins("i64.const", 64n - DOUBLE_MANTISSA_BITS), ins("i64.shr_u"),
    ins("f64.convert_i64_u"), ins("f64.const", TWO_TO_MINUS_53), ins("f64.mul"),
  ],
};

/** The numeric functions, in the order they go in the module. */
export const NUMERIC_FUNCTIONS = [notANumberToInfinity, randomNumber];
export const NUMERIC_FUNCTION_NAMES = NUMERIC_FUNCTIONS.map((numericFunction) => numericFunction.nombre);
