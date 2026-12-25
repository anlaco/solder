// The comparisons in the mode Compare Aggregates (DT-155): two arrays or two clusters compared whole, the first pair of different values deciding, and then the sizes. The runtime library walks
// their flat forms (native/solder-library/src/flattened/order.rs), whatever is inside.

import { isContainer } from "../../model/lifted-types.ts";
import { variantTypeBytes } from "../../model/variant-type.ts";
import { i32Const, ins, opcode } from "../instructions.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import { copyFlattened } from "./flatten.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** What the library says of x and y: less, 0 for equal, 1 for greater and 2 when a NaN decides. */
const LESS = -1;

const [X, Y] = [0, 1];
/** In Range and Coerce's inputs. */
const [UPPER, VALUE, LOWER] = [0, 1, 2];

const get = (local: number): Instruction => ins("local.get", local);
const set = (local: number): Instruction => ins("local.set", local);
const is = (order: number, value: number, operation = "eq"): Instruction[] => [get(order), i32Const(value), ins(opcode(`i32.${operation}`))];

/** Whether the node compares wholes: its mode says so and it has containers, or strings, which In Range and Coerce then leaves as they are too (measured). */
export const comparesAggregates = (node: NodeEmission): boolean => node.nodo.config?.["compare-aggregates"] === true && node.cat.puertos(node.nodo).in.some((_, input) => isContainer(node.logicalTIn(input)) || node.logicalTIn(input) === "string");

/** The node's inputs flattened, and what leaves in a local the order of two of them. */
function orders(node: NodeEmission): { flatten: Instruction[]; order(one: number, other: number): { local: number; code: Instruction[] } } {
  const inputs = node.cat.puertos(node.nodo).in.map((_, input) => copyFlattened(node, input));
  const terms = (input: number): Instruction[] => [i32Const(node.cadena(variantTypeBytes(node.logicalTIn(input)))), i32Const(inputs[input].cell)];
  return {
    flatten: inputs.flatMap(({ code }) => code),
    order(one, other) {
      const local = node.temporal("i32");
      return { local, code: [...terms(one), ...terms(other), callRuntimeLibrary("compare_values"), set(local)] };
    },
  };
}

/** The Boolean of each comparison from the order of x and y: a NaN that decides makes only Not Equal? true. */
const SAID: Record<string, (order: number) => Instruction[]> = {
  "equal": (order) => is(order, 0),
  "not-equal": (order) => is(order, 0, "ne"),
  "greater": (order) => is(order, 1),
  "less": (order) => is(order, LESS),
  "greater-or-equal": (order) => is(order, 1, "le_u"), // 0 or 1: -1 is a large number with no sign
  "less-or-equal": (order) => is(order, 0, "le_s"),
};

const comparison = (block: string): NodeEmitter => (node) => {
  const { flatten, order } = orders(node);
  const { local, code } = order(X, Y);
  return [...flatten, ...code, ...SAID[block](local)];
};

/** Max & Min: x is the smaller only when it is less, so with a NaN that decides the smaller is y (measured). */
const maxAndMin: NodeEmitter = (node) => {
  const { flatten, order } = orders(node);
  const { local, code } = order(X, Y);
  return [...flatten, ...code, ...node.entrada(Y), ...node.entrada(X), ...is(local, LESS), ins("select"), ...node.entrada(X), ...node.entrada(Y), ...is(local, LESS), ins("select")];
};

/** In Range and Coerce: x as it came (measured: nothing is coerced), and whether it is less than the upper limit and not less than the lower; so a NaN in x leaves it out and one in the lower limit does not. */
const inRange: NodeEmitter = (node) => {
  const { flatten, order } = orders(node);
  const [below, above] = [order(VALUE, LOWER), order(VALUE, UPPER)];
  const { "include-lower-limit": includesLower = true, "include-upper-limit": includesUpper = false } = (node.nodo.config ?? {}) as Record<string, boolean>;
  const isOverLower = includesLower ? is(below.local, LESS, "ne") : is(below.local, 0, "gt_s");
  const isUnderUpper = includesUpper ? is(above.local, 0, "le_s") : is(above.local, LESS);
  return [...flatten, ...below.code, ...above.code, ...node.entrada(VALUE), ...isOverLower, ...isUnderUpper, ins("i32.and")];
};

/** The emitters of the comparisons in this mode. */
export const AGGREGATE_EMITTERS: Readonly<Record<string, NodeEmitter>> = Object.freeze({
  ...Object.fromEntries(Object.keys(SAID).map((block) => [block, comparison(block)])),
  "max-and-min": maxAndMin,
  "in-range-and-coerce": inRange,
});
