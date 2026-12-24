// The values of a Formula Node in WebAssembly (DT-152): every expression leaves an f64, as LabVIEW computes them all in DBL, and what is stored
// is converted to the variable's type at that moment. What an expression means is in core/model/formula/program.ts; the cases that look odd here
// (both sides of `&&` computed, a shift of 32 that gives 0, an integer division that is not one) are LabVIEW's, measured
// (labview-captures/reports/2026-12-24-formula-node-language.md).

import { FUNCIONES } from "../expression-parser.ts";
import { functionCall } from "./expression-node.ts";
import { elementByValue } from "../memory-ops.ts";
import { NOT_A_NUMBER_TO_INFINITY, callRuntimeLibrary } from "../runtime-functions.ts";
import { i32Const, ins, localGet, opcode } from "../instructions.ts";
import { bitWidth, coercion, isFloat, narrowInteger, valueTypeOf } from "../wasm-types.ts";
import type { Place, Value, Variable } from "../../model/formula/program.ts";
import type { NumericType } from "../../model/types.ts";
import type { Temporal } from "../compiler-shapes.ts";
import type { Instruction, Opcode } from "../wasm-encoder.ts";

/** Where a variable lives while the node runs: a scalar in a local, an array's elements at `data` with its sizes. */
export type Home = { scalar: number } | { data: number; sizes: (Instruction[])[] };

const DBL: NumericType = "number";
const set = (local: number): Instruction => ins("local.set", local);
const tee = (local: number): Instruction => ins("local.tee", local);

const ARITHMETIC: Partial<Record<string, Opcode>> = { "+": "f64.add", "-": "f64.sub", "*": "f64.mul", "/": "f64.div" };
const COMPARISONS: Partial<Record<string, Opcode>> = { "==": "f64.eq", "!=": "f64.ne", "<": "f64.lt", ">": "f64.gt", "<=": "f64.le", ">=": "f64.ge" };
const BITS: Partial<Record<string, Opcode>> = { "&": "i64.and", "|": "i64.or", "^": "i64.xor" };

/** From an f64 to a whole number of 64 bits: rounded to the nearest, ties to even, and stopped at the ends; NaN as an infinity (measured: 5%0 into an int32 is -1). */
const TO_WHOLE: Instruction[] = [NOT_A_NUMBER_TO_INFINITY, ins("f64.nearest"), ins("i64.trunc_sat_f64_s")];

const zero = (type: NumericType): Instruction[] => [ins(opcode(`${valueTypeOf(type)}.const`), valueTypeOf(type) === "i64" ? 0n : 0)];

const [LEAST_I32, MOST_U32] = [-(2 ** 31), 2 ** 32 - 1];
/** The last bit of 32. */
const LAST_BIT = 31;

const isTruth = (operator: string): boolean => operator === "&&" || operator === "||" || COMPARISONS[operator] !== undefined;

/** What an f64 holds exactly: a whole number of this many bits. */
const EXACT_BITS = 53;
/** A term of a sum that another may be past EXACT_BITS beside: it cannot bring the sum back to where an index can be. */
const SMALL_TERM_BITS = 50;
const MOST_BITS = 63;

/** A whole value in 64 bits, and how many bits it may need: where it gives the same as the f64 that LabVIEW computes, and is faster. */
interface Whole {
  code: Instruction[];
  bits: number;
}

const COMPARED_WHOLE: Partial<Record<string, Opcode>> = { "==": "i64.eq", "!=": "i64.ne", "<": "i64.lt_s", ">": "i64.gt_s", "<=": "i64.le_s", ">=": "i64.ge_s" };

/** Makes the instructions of a formula's expressions, whose variables live in `homes`. */
export class FormulaValues {
  private readonly homes: Map<Variable, Home>;
  private readonly temporal: Temporal;
  constructor(homes: Map<Variable, Home>, temporal: Temporal) {
    this.homes = homes;
    this.temporal = temporal;
  }

  private scalarOf(variable: Variable): number {
    const home = this.homes.get(variable);
    if (!home || !("scalar" in home)) throw new Error(`The variable ${variable.name} of a formula is not a scalar.`);
    return home.scalar;
  }

  private arrayOf(variable: Variable) {
    const home = this.homes.get(variable);
    if (!home || "scalar" in home) throw new Error(`The variable ${variable.name} of a formula is not an array.`);
    return home;
  }

  /** The value on the stack, computed for an expression that is `isInteger`, as `type` stores it. */
  private toStored(type: NumericType, isInteger: boolean): Instruction[] {
    if (isFloat(type) || !isInteger) return coercion(DBL, type);
    if (type === "u64") return wholeToU64(this.temporal("f64"));
    return [...TO_WHOLE, ...(bitWidth(type) === 64 ? [] : [ins("i32.wrap_i64")]), ...narrowInteger(type)];
  }

  // ——— Places ———

  /** Leaves in new locals where the element is, as an address, and whether it is inside the array. */
  private locate({ variable, indices }: Place): { code: Instruction[]; address: number; isInside: number } {
    const { data, sizes } = this.arrayOf(variable);
    const [address, isInside] = [this.temporal("i32"), this.temporal("i32")];
    const { tam: bytes } = elementByValue(variable.type);
    const code: Instruction[] = [];
    indices.forEach((index, dimension) => {
      const at = this.temporal("i64");
      code.push(...this.asIndex(index), tee(at), ...sizes[dimension], ins("i64.extend_i32_u"), ins("i64.lt_u"), ...(dimension ? [localGet(isInside), ins("i32.and")] : []), set(isInside));
      code.push(...(dimension ? [localGet(address), ...sizes[dimension], ins("i32.mul"), localGet(at), ins("i32.wrap_i64"), ins("i32.add")] : [localGet(at), ins("i32.wrap_i64")]), set(address));
    });
    code.push(localGet(data), localGet(address), i32Const(bytes), ins("i32.mul"), ins("i32.add"), set(address));
    return { code, address, isInside };
  }

  /** An index as an I64: the whole number when it can be computed as one, or the f64 rounded, which stops far out of any array. */
  private asIndex(index: Value): Instruction[] {
    return this.whole(index)?.code ?? [...this.value(index), ...TO_WHOLE];
  }

  /**
   * The value in whole numbers of 64 bits, for an index or an integer variable, or null when that could differ from computing it in f64: a sum
   * may hold one product past what an f64 holds, since both are then far from any index, but nothing is computed from it.
   */
  private whole(expression: Value): Whole | null {
    switch (expression.kind) {
      case "number": return expression.isInteger && Math.abs(expression.value) < 2 ** EXACT_BITS ? { code: [ins("i64.const", BigInt(expression.value))], bits: bitsOf(expression.value) } : null;
      case "read": return this.wholeRead(expression.place);
      case "unary": {
        const operand = expression.operator === "-" || expression.operator === "+" ? this.whole(expression.operand) : null;
        return operand && expression.operator === "-" ? { code: [ins("i64.const", 0n), ...operand.code, ins("i64.sub")], bits: operand.bits } : operand;
      }
      case "binary": return this.wholeOperation(expression);
      default: return null;
    }
  }

  private wholeRead(place: Place): Whole | null {
    const { type } = place.variable;
    if (isFloat(type) || bitWidth(type) > 32) return null;
    const { code, read } = this.access(place);
    return { code: [...code, ...read, ...coercion(type, "i64")], bits: bitWidth(type) + 1 };
  }

  private wholeOperation({ operator, left, right }: Value & { kind: "binary" }): Whole | null {
    if (!["+", "-", "*", "%"].includes(operator)) return null;
    // Asked before any code is made: what is refused here is computed in f64, once.
    const [first, second] = [bitsOfWhole(left), bitsOfWhole(right)];
    if (first === null || second === null) return null;
    const bits = bitsOfOperation(operator, first, second, right);
    if (bits === null) return null;
    const operation = ({ "+": "i64.add", "-": "i64.sub", "*": "i64.mul", "%": "i64.rem_s" } as Record<string, Opcode>)[operator];
    return { code: [...this.whole(left)!.code, ...this.whole(right)!.code, ins(operation)], bits };
  }

  /** The element at a located place, in its own type; 0 out of the array (measured). */
  private loadLocated(type: NumericType, address: number, isInside: number): Instruction[] {
    const native = this.temporal(valueTypeOf(type));
    return [...zero(type), set(native), localGet(isInside), ins("if"), localGet(address), ins(elementByValue(type).carga), set(native), ins("end"), localGet(native)];
  }


  /** How one place is read and written, its indices computed once, by `code`. */
  private access(place: Place): { code: Instruction[]; read: Instruction[]; write: (stored: Instruction[]) => Instruction[] } {
    const { type } = place.variable;
    if (!place.indices.length) {
      const local = this.scalarOf(place.variable);
      return { code: [], read: [localGet(local)], write: (stored) => [...stored, set(local)] };
    }
    const { code, address, isInside } = this.locate(place);
    // What is written out of the array is computed and lost (measured).
    const write = (stored: Instruction[]) => {
      const native = this.temporal(valueTypeOf(type));
      return [...stored, set(native), localGet(isInside), ins("if"), localGet(address), localGet(native), ins(elementByValue(type).guarda), ins("end")];
    };
    return { code, read: this.loadLocated(type, address, isInside), write };
  }

  // ——— Expressions ———

  /** Leaves the expression's value, an f64. */
  value(expression: Value): Instruction[] {
    switch (expression.kind) {
      case "number": return [ins("f64.const", expression.value)];
      case "read": {
        const { code, read } = this.access(expression.place);
        return [...code, ...read, ...coercion(expression.place.variable.type, DBL)];
      }
      case "size": return this.sizeOf(expression.variable, expression.dimension);
      case "unary": return this.unary(expression);
      case "binary": return isTruth(expression.operator) ? [...this.truth(expression), ins("f64.convert_i32_u")] : this.binary(expression.operator, this.value(expression.left), this.value(expression.right));
      case "conditional": {
        const result = this.temporal("f64");
        return [...this.truth(expression.condition), ins("if"), ...this.value(expression.whenTrue), set(result), ins("else"), ...this.value(expression.whenFalse), set(result), ins("end"), localGet(result)];
      }
      case "call": return this.call(expression.name, expression.arguments);
      case "step": case "assignment": return this.changed(expression, true);
      case "sequence": return expression.items.flatMap((item, index) => (index === expression.items.length - 1 ? this.value(item) : this.effect(item)));
    }
  }

  /** The expression for what it does alone: its value is not left. */
  effect(expression: Value): Instruction[] {
    if (expression.kind === "step" || expression.kind === "assignment") return this.changed(expression, false);
    if (expression.kind === "sequence") return expression.items.flatMap((one) => this.effect(one));
    return [...this.value(expression), ins("drop")];
  }

  /** Leaves 1 or 0, an i32: anything but 0 is true, NaN too (measured). */
  truth(expression: Value): Instruction[] {
    if (expression.kind === "unary" && expression.operator === "!") return [...this.truth(expression.operand), ins("i32.eqz")];
    if (expression.kind === "binary") {
      const comparison = COMPARISONS[expression.operator];
      if (comparison && [expression.left, expression.right].every(isExactWhole)) return [...this.whole(expression.left)!.code, ...this.whole(expression.right)!.code, ins(COMPARED_WHOLE[expression.operator]!)];
      if (comparison) return [...this.value(expression.left), ...this.value(expression.right), ins(comparison)];
      // Both sides are computed, whatever the first one gives (measured: `0&&(a=5)` leaves 5 in a).
      if (expression.operator === "&&" || expression.operator === "||") return [...this.truth(expression.left), ...this.truth(expression.right), ins(expression.operator === "&&" ? "i32.and" : "i32.or")];
    }
    if (isExactWhole(expression)) return [...this.whole(expression)!.code, ins("i64.const", 0n), ins("i64.ne")];
    return [...this.value(expression), ins("f64.const", 0), ins("f64.ne")];
  }

  private unary(expression: Value & { kind: "unary" }): Instruction[] {
    if (expression.operator === "!") return [...this.truth(expression), ins("f64.convert_i32_u")];
    const operand = this.value(expression.operand);
    if (expression.operator === "+") return operand;
    if (expression.operator === "-") return [...operand, ins("f64.neg")];
    // ~ is of 32 bits without a sign: ~5 is 4294967290 (measured).
    return [...operand, ...coercion(DBL, "u32"), i32Const(-1), ins("i32.xor"), ins("f64.convert_i32_u")];
  }

  /** An operation of two f64, whose instructions are `left` and `right`; those that give a truth are `truth`'s. */
  private binary(operator: string, left: Instruction[], right: Instruction[]): Instruction[] {
    const arithmetic = ARITHMETIC[operator];
    if (arithmetic) return [...left, ...right, ins(arithmetic)];
    if (operator === "%") return [...left, ...right, callRuntimeLibrary("fn_mod")];
    if (operator === "**") return [...left, ...right, callRuntimeLibrary("fn_pow")];
    const bits = BITS[operator];
    // In 64 bits, so that every whole number of 32, with a sign or without, is itself. LabVIEW gives -8.99e-95 for a negative one: a fault not followed (DT-152).
    if (bits) return [...left, ...TO_WHOLE, ...right, ...TO_WHOLE, ins(bits), ins("f64.convert_i64_s")];
    if (operator === "<<" || operator === ">>") return this.shifted(operator, left, right);
    throw new Error(`A formula has no operator ${operator}.`);
  }

  /**
   * Shifts of 32 bits. What is shifted may have a sign or be as large as a U32, and stops at those ends; to the left, a count of 32 or more gives 0
   * and the result has a sign; to the right, the count goes modulo 32 (measured: 3000000000>>1 is 1500000000, and 3000000000<<1 is 1705032704).
   */
  private shifted(operator: string, left: Instruction[], right: Instruction[]): Instruction[] {
    const shiftable = [NOT_A_NUMBER_TO_INFINITY, ins("f64.nearest"), ins("f64.const", LEAST_I32), ins("f64.max"), ins("f64.const", MOST_U32), ins("f64.min"), ins("i64.trunc_sat_f64_s")];
    const count = this.temporal("i32");
    const operands = [...left, ...shiftable, ...right, ...coercion(DBL, "i32"), tee(count)];
    if (operator === ">>") return [...operands, i32Const(LAST_BIT), ins("i32.and"), ins("i64.extend_i32_u"), ins("i64.shr_s"), ins("f64.convert_i64_s")];
    return [...operands, ins("i64.extend_i32_u"), ins("i64.shl"), ins("i32.wrap_i64"), i32Const(0), localGet(count), i32Const(LAST_BIT), ins("i32.le_u"), ins("select"), ins("f64.convert_i32_s")];
  }

  /** An assignment or a step: the place's indices once, then its value; with `leaves`, the expression's own value stays on the stack. */
  private changed(expression: Value & { kind: "step" | "assignment" }, leaves: boolean): Instruction[] {
    const { type } = expression.place.variable;
    const { code, read, write } = this.access(expression.place);
    const asDouble = [...read, ...coercion(type, DBL)];
    if (expression.kind === "step") {
      const quick = !leaves && !isFloat(type) && bitWidth(type) <= 32;
      if (quick) return [...code, ...write([...read, i32Const(expression.by), ins("i32.add"), ...narrowInteger(type)])];
      const [before, after] = [this.temporal("f64"), this.temporal("f64")];
      const computed = [...code, ...asDouble, tee(before), ins("f64.const", expression.by), ins("f64.add"), set(after)];
      return [...computed, ...write([localGet(after), ...this.toStored(type, expression.isInteger)]), ...(leaves ? [localGet(expression.isPrefix ? after : before)] : [])];
    }
    const quick = !leaves && !isFloat(type) && bitWidth(type) <= 32 && expression.isInteger && this.wholeAssigned(expression, read, type);
    if (quick) return [...code, ...write([...quick, ins("i32.wrap_i64"), ...narrowInteger(type)])];
    const given = expression.operator ? this.binary(expression.operator, asDouble, this.value(expression.value)) : this.value(expression.value);
    if (!leaves) return [...code, ...write([...given, ...this.toStored(type, expression.isInteger)])];
    const result = this.temporal("f64");
    return [...code, ...given, set(result), ...write([localGet(result), ...this.toStored(type, expression.isInteger)]), localGet(result)];
  }

  /** What an assignment stores, in 64 bits, or null when it is computed in f64. `read` leaves the variable's value before it. */
  private wholeAssigned({ operator, value: given }: Value & { kind: "assignment" }, read: Instruction[], type: NumericType): Instruction[] | null {
    const bits = bitsOfWhole(given);
    if (bits === null || bits > EXACT_BITS) return null;
    if (!operator) return this.whole(given)!.code;
    if (operator !== "+" && operator !== "-") return null;
    const sum = bitsOfOperation(operator, bitWidth(type) + 1, bits, given);
    return sum !== null && sum <= EXACT_BITS ? [...read, ...coercion(type, "i64"), ...this.whole(given)!.code, ins(operator === "+" ? "i64.add" : "i64.sub")] : null;
  }

  /** sizeOfDim: the size of a dimension, 0 for one the array has not (measured). */
  private sizeOf(variable: Variable, dimension: Value): Instruction[] {
    const { sizes } = this.arrayOf(variable);
    const asked = this.temporal("i64");
    const chosen = sizes.map((size, index) => [...size, i32Const(0), localGet(asked), ins("i64.const", BigInt(index)), ins("i64.eq"), ins("select"), ...(index ? [ins("i32.add")] : [])]);
    return [...this.asIndex(dimension), set(asked), ...chosen.flat(), ins("f64.convert_i32_u")];
  }

  private call(name: string, given: Value[]): Instruction[] {
    const values = given.map((one) => this.value(one));
    // The one that is greater, or less, than the first; so a NaN is given only when it is the first (measured).
    if (name === "max" || name === "min") {
      const [first, second] = [this.temporal("f64"), this.temporal("f64")];
      return [...values[0], set(first), ...values[1], tee(second), localGet(first), localGet(second), localGet(first), ins(name === "max" ? "f64.gt" : "f64.lt"), ins("select")];
    }
    if (name === "atan2" || name === "pow") return [...values.flat(), callRuntimeLibrary(`fn_${name}`)];
    return [...values.flat(), functionCall(FUNCIONES[name as keyof typeof FUNCIONES], name)];
  }

}

const bitsOf = (value: number): number => Math.ceil(Math.log2(Math.abs(value) + 1)) + 1;

/** How many bits `whole` would need for the expression, or null when it would refuse it. */
function bitsOfWhole(expression: Value): number | null {
  switch (expression.kind) {
    case "number": return expression.isInteger && Math.abs(expression.value) < 2 ** EXACT_BITS ? bitsOf(expression.value) : null;
    case "read": return isFloat(expression.place.variable.type) || bitWidth(expression.place.variable.type) > 32 ? null : bitWidth(expression.place.variable.type) + 1;
    case "unary": return expression.operator === "-" || expression.operator === "+" ? bitsOfWhole(expression.operand) : null;
    case "binary": {
      const [left, right] = [bitsOfWhole(expression.left), bitsOfWhole(expression.right)];
      return left === null || right === null ? null : bitsOfOperation(expression.operator, left, right, expression.right);
    }
    default: return null;
  }
}

/** Whether the expression is a whole number an f64 holds: comparing it in either way gives the same. */
const isExactWhole = (expression: Value): boolean => (bitsOfWhole(expression) ?? MOST_BITS) <= EXACT_BITS;

function bitsOfOperation(operator: string, left: number, right: number, divisor: Value): number | null {
  if (operator === "+" || operator === "-") return Math.min(left, right) <= SMALL_TERM_BITS && Math.max(left, right) < MOST_BITS ? Math.max(left, right) + 1 : null;
  if (Math.max(left, right) > EXACT_BITS) return null;
  if (operator === "*") return left + right <= MOST_BITS ? left + right : null;
  // A remainder by a number that is not 0: by 0 it is NaN, which a whole number cannot be.
  return operator === "%" && divisor.kind === "number" && divisor.value !== 0 ? Math.min(left, right) : null;
}

/** A whole number computed in DBL into a U64: a negative one wraps, and one past what an I64 holds is still itself. */
function wholeToU64(number: number): Instruction[] {
  return [
    NOT_A_NUMBER_TO_INFINITY, ins("f64.nearest"), tee(number), ins("i64.trunc_sat_f64_u"), localGet(number), ins("i64.trunc_sat_f64_s"),
    localGet(number), ins("f64.const", 0), ins("f64.ge"), ins("select"),
  ];
}
