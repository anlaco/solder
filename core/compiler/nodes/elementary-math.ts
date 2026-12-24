// Mathematics ▸ Elementary & Special Functions: its trigonometric, exponential and hyperbolic functions (DT-151). Each is a function of
// the runtime library (native/solder-library/src/elementary_exports.rs and math_exports.rs) computed in DBL, whatever comes in: an SGL is
// rounded back at the end and an integer gives a DBL (measured, labview-captures/reports/2026-12-24-elementary-math.md §2).

import { callRuntimeLibrary } from "../runtime-functions.ts";
import { ins } from "../instructions.ts";
import { coercion } from "../wasm-types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

type Emitter = (node: NodeEmission) => Instruction[];

const argument = (node: NodeEmission, input: number): Instruction[] => [...node.entrada(input), ...coercion(node.tIn(input), "number")];

/** f(x). */
const ofOne = (libraryFunction: string): Emitter => (node) => [...argument(node, 0), callRuntimeLibrary(libraryFunction), ...coercion("number", node.tOut(0))];

/** The two-input nodes have `y` on top; the library takes them in the order of the function's name. */
const [Y, X] = [0, 1];
const ofTwo = (libraryFunction: string, first: number, second: number): Emitter => (node) => [...argument(node, first), ...argument(node, second), callRuntimeLibrary(libraryFunction), ...coercion("number", node.tOut(0))];

function sineAndCosine(node: NodeEmission): Instruction[] {
  const x = node.temporal("f64");
  return [
    ...argument(node, 0), ins("local.tee", x), callRuntimeLibrary("fn_sin"), ...coercion("number", node.tOut(0)),
    ins("local.get", x), callRuntimeLibrary("fn_cos"), ...coercion("number", node.tOut(1)),
  ];
}

export const ELEMENTARY_FUNCTIONS: Record<string, Emitter> = {
  sine: ofOne("fn_sin"),
  cosine: ofOne("fn_cos"),
  tangent: ofOne("fn_tan"),
  secant: ofOne("fn_sec"),
  cosecant: ofOne("fn_csc"),
  cotangent: ofOne("fn_cot"),
  "inverse-sine": ofOne("fn_asin"),
  "inverse-cosine": ofOne("fn_acos"),
  "inverse-tangent": ofOne("fn_atan"),
  "inverse-secant": ofOne("fn_asec"),
  "inverse-cosecant": ofOne("fn_acsc"),
  "inverse-cotangent": ofOne("fn_acot"),
  "sine-and-cosine": sineAndCosine,
  sinc: ofOne("fn_sinc"),
  "inverse-tangent-2-input": ofTwo("fn_atan2", Y, X),
  exponential: ofOne("fn_exp"),
  "exponential-arg-1": ofOne("fn_expm1"),
  "power-of-10": ofOne("fn_power_of_10"),
  "power-of-2": ofOne("fn_power_of_2"),
  "power-of-x": ofTwo("fn_power_of_x", X, Y),
  "y-th-root-of-x": ofTwo("fn_root", X, Y),
  "natural-logarithm": ofOne("fn_ln"),
  "natural-logarithm-arg-1": ofOne("fn_lnp1"),
  "logarithm-base-10": ofOne("fn_log"),
  "logarithm-base-2": ofOne("fn_log2"),
  "logarithm-base-x": ofTwo("fn_logarithm_base_x", X, Y),
  "hyperbolic-sine": ofOne("fn_sinh"),
  "hyperbolic-cosine": ofOne("fn_cosh"),
  "hyperbolic-tangent": ofOne("fn_tanh"),
  "hyperbolic-secant": ofOne("fn_sech"),
  "hyperbolic-cosecant": ofOne("fn_csch"),
  "hyperbolic-cotangent": ofOne("fn_coth"),
  "inverse-hyperbolic-sine": ofOne("fn_asinh"),
  "inverse-hyperbolic-cosine": ofOne("fn_acosh"),
  "inverse-hyperbolic-tangent": ofOne("fn_atanh"),
  "inverse-hyperbolic-secant": ofOne("fn_asech"),
  "inverse-hyperbolic-cosecant": ofOne("fn_acsch"),
  "inverse-hyperbolic-cotangent": ofOne("fn_acoth"),
};
