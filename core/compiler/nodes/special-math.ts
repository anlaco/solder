// Mathematics ▸ Elementary & Special Functions: its nine palettes of special functions (DT-153). Each is a function of the runtime library
// (native/solder-library/src/special_exports.rs), called with the node's inputs in the order the catalog gives them.

import { callRuntimeLibrary } from "../runtime-functions.ts";
import { i32Const, ins } from "../instructions.ts";
import { coercion } from "../wasm-types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { DataType } from "../../model/types.ts";
import type { Instruction } from "../wasm-encoder.ts";

type Emitter = (node: NodeEmission) => Instruction[];

const DOUBLE_BYTES = 8;

/** The node's inputs, each as the type its terminal has. */
const argumentsOf = (node: NodeEmission, types: DataType[]): Instruction[] => types.flatMap((type, input) => [...node.entrada(input), ...coercion(node.tIn(input), type)]);

const doubles = (count: number): DataType[] => Array(count).fill("number");
/** x and a whole order. */
const withWholeOrder: DataType[] = ["number", "i32"];

/** f(inputs), one output. */
const valueOf = (libraryFunction: string, inputs: DataType[]): Emitter => (node) => [...argumentsOf(node, inputs), callRuntimeLibrary(libraryFunction)];

/** The library writes the outputs, all DBL, one after the other in a place of the node. */
const valuesOf = (libraryFunction: string, inputs: DataType[], outputs: number): Emitter => (node) => {
  const place = node.bufer(outputs * DOUBLE_BYTES);
  const loads = Array.from({ length: outputs }, (_, index) => [i32Const(place), ins("f64.load", index * DOUBLE_BYTES)]);
  return [i32Const(place), ...argumentsOf(node, inputs), callRuntimeLibrary(libraryFunction), ...loads.flat()];
};

function primeFactors(node: NodeEmission): Instruction[] {
  const cell = node.celda();
  return [i32Const(cell), ...argumentsOf(node, ["i64"]), callRuntimeLibrary("special_prime_factors"), i32Const(cell)];
}

function binomialCoefficient(node: NodeEmission): Instruction[] {
  const [taken, total] = [node.temporal("i32"), node.temporal("i32")];
  const both = [ins("local.get", total), ins("local.get", taken)];
  return [
    ...argumentsOf(node, ["u32", "u32"]), ins("local.set", taken), ins("local.set", total),
    ...both, callRuntimeLibrary("special_combinations"), ...both, callRuntimeLibrary("special_combinations_error"),
  ];
}

function continuedFraction(node: NodeEmission): Instruction[] {
  const [result, error] = [node.bufer(DOUBLE_BYTES), node.temporal("i32")];
  return [
    i32Const(result), ...node.entrada(0), ...node.entrada(1), callRuntimeLibrary("special_continued_fraction"), ins("local.set", error),
    i32Const(result), ins("f64.load"), ins("local.get", error),
  ];
}

export const SPECIAL_FUNCTIONS: Record<string, Emitter> = {
  "spike-function": valueOf("special_spike", doubles(1)),
  "square-function": valueOf("special_square", doubles(1)),
  "step-function": valueOf("special_step", doubles(1)),

  gcd: valueOf("special_gcd", ["i32", "i32"]),
  lcm: valueOf("special_lcm", ["i32", "i32"]),
  factorial: valueOf("special_factorial", ["i32"]),
  "prime-factor": primeFactors,
  "check-prime": valueOf("special_is_prime", ["i64"]),
  permute: valueOf("special_permutations", ["u32", "u32"]),
  "binomial-coefficient": binomialCoefficient,
  "continued-fraction": continuedFraction,

  "bessel-function-jv": valueOf("special_bessel_j", doubles(2)),
  "bessel-function-yv": valueOf("special_bessel_y", doubles(2)),
  "modified-bessel-function-iv": valueOf("special_bessel_i", doubles(2)),
  "modified-bessel-function-kn": valueOf("special_bessel_k", withWholeOrder),
  "spherical-bessel-function-jn": valueOf("special_spherical_j", withWholeOrder),
  "spherical-bessel-function-yn": valueOf("special_spherical_y", withWholeOrder),
  "airy-functions": valuesOf("special_airy", doubles(1), 2),
  "struve-function": valueOf("special_struve", doubles(2)),

  "gamma-function": valueOf("special_gamma", doubles(1)),
  "incomplete-gamma-function": valueOf("special_gamma_lower", doubles(2)),
  "stirlings-formula": valueOf("special_stirling", doubles(1)),
  "beta-function": valueOf("special_beta", doubles(2)),
  "incomplete-beta-function": valueOf("special_incomplete_beta", doubles(3)),
  "logarithm-of-factorial": valueOf("special_log_factorial", ["i32"]),
  "logarithm-of-complete-gamma-function": valueOf("special_log_gamma", doubles(1)),
  "complementary-incomplete-gamma-function": valueOf("special_gamma_upper", doubles(2)),
  "psi-function": valueOf("special_digamma", doubles(1)),

  "gauss-function": valueOf("special_gauss", doubles(4)),
  "kummer-function": valueOf("special_kummer", doubles(3)),
  "tricomi-function": valueOf("special_tricomi", doubles(3)),

  "complete-elliptic-integral-k": valueOf("special_elliptic_k", doubles(1)),
  "incomplete-elliptic-integral-f": valueOf("special_elliptic_f", doubles(2)),
  "complete-elliptic-integral-e": valueOf("special_elliptic_e", doubles(1)),
  "incomplete-elliptic-integral-e": valueOf("special_elliptic_e_incomplete", doubles(2)),

  "exponential-integral": valueOf("special_exponential_integral", withWholeOrder),
  "sine-integral": valueOf("special_sine_integral", doubles(1)),
  "cosine-integral": valueOf("special_cosine_integral", doubles(1)),
  dilogarithm: valueOf("special_dilogarithm", doubles(1)),
  "hyperbolic-sine-integral": valueOf("special_hyperbolic_sine_integral", doubles(1)),
  "hyperbolic-cosine-integral": valueOf("special_hyperbolic_cosine_integral", doubles(1)),

  "error-function": valueOf("special_erf", doubles(1)),
  "error-function-complement": valueOf("special_erfc", doubles(1)),
  "scaled-error-function-complement": valueOf("special_scaled_erfc", doubles(1)),
  "inverse-error-function": valueOf("special_inverse_erf", doubles(1)),
  "inverse-error-function-complement": valueOf("special_inverse_erfc", doubles(1)),
  "fresnel-integrals": valuesOf("special_fresnel", doubles(1), 2),
  "dawsons-integral": valueOf("special_dawson", doubles(1)),

  "jacobian-elliptic-functions": valuesOf("special_jacobi", doubles(2), 4),
  "parabolic-cylinder-function": valueOf("special_parabolic_cylinder", doubles(2)),
};
