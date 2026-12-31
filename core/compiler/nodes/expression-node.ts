// Numeric ▸ Expression Node: the formula is computed in DBL and the result goes back to the terminal's type, rounded to
// even (checked in LabVIEW: with an I32, 3/2 gives 2, 5/2 gives 2 and 5*2.7 gives 14). `^` is the exclusive or and
// works only on integers; the power is `**`.

import { esEntero } from "../../model/types.ts";
import { FUNCIONES, analizar } from "../expression-parser.ts";
import { callRuntimeLibrary, callScheduler } from "../runtime-functions.ts";
import { ins } from "../instructions.ts";
import { coercion } from "../wasm-types.ts";
import type { BinaryOperator, ExpressionFunction, ExpressionTree } from "../expression-parser.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction, Opcode } from "../wasm-encoder.ts";

const BINARY_INSTRUCTIONS: Record<string, Opcode> = { "+": "f64.add", "-": "f64.sub", "*": "f64.mul", "/": "f64.div" };

/** The call of an Expression Node function: its instruction, a function of the module's own or the runtime library's. */
export function functionCall(builtIn: ExpressionFunction, name: string): Instruction {
  if (builtIn.wasm) return ins(builtIn.wasm);
  return builtIn.module ? callScheduler(builtIn.module) : callRuntimeLibrary(`fn_${name}`);
}

/** An operation of two operands. */
type Operation = Extract<ExpressionTree, { op: BinaryOperator }>;

/** Rounded to a whole number, for the exclusive or. */
const TO_INTEGER: Instruction[] = [ins("f64.nearest"), ins("i64.trunc_sat_f64_s")];

/** What an operator does once its two operands are on the stack. */
function operation(operator: BinaryOperator): Instruction[] {
  if (operator === "**") return [callRuntimeLibrary("fn_pow")];
  if (operator === "%") return [callRuntimeLibrary("fn_mod")];
  if (operator === "^") return [...TO_INTEGER, ins("i64.xor"), ins("f64.convert_i64_s")];
  return [ins(BINARY_INSTRUCTIONS[operator])];
}

/** Adds to `code` the instructions of `tree` over `variable`, the local that holds x. */
function emitTree(tree: ExpressionTree, variable: number, code: Instruction[]): void {
  // A long sum is a tree as deep on its left as it has terms: that side is walked, not recursed into (issue #10).
  const operations: Operation[] = [];
  let first = tree;
  for (; "op" in first; first = first.a) operations.push(first);
  emitOperand(first, variable, code);
  for (const { op, b } of operations.reverse()) {
    if (op === "^") code.push(...TO_INTEGER);
    emitTree(b, variable, code);
    code.push(...operation(op));
  }
}

/** Adds to `code` a tree that is not an operation of two. */
function emitOperand(tree: Exclude<ExpressionTree, Operation>, variable: number, code: Instruction[]): void {
  if ("n" in tree) code.push(ins("f64.const", tree.n));
  else if ("var" in tree) code.push(ins("local.get", variable));
  else if ("neg" in tree) {
    emitTree(tree.a, variable, code);
    code.push(ins("f64.neg"));
  } else {
    for (const argument of tree.args) emitTree(argument, variable, code);
    code.push(functionCall(FUNCIONES[tree.fn], tree.fn));
  }
}

/** As much of an expression as a message shows. */
const SHOWN_CHARACTERS = 60;
const shown = (expression: string): string => (expression.length > SHOWN_CHARACTERS ? `${expression.slice(0, SHOWN_CHARACTERS)}…` : expression);

/** Expression Node: its formula over its input, converted to and from DBL. */
export function expressionNode(node: NodeEmission): Instruction[] {
  const expression = String(node.nodo.config?.expression ?? "x");
  const parsed = analizar(expression);
  if (parsed.error !== undefined) throw new Error(`the expression "${shown(expression)}" is not valid: ${parsed.error}`);
  if (parsed.xor && !esEntero(node.tIn(0))) throw new Error("exclusive or \"^\" needs an integer (Integer type required); the power is \"**\"");
  const variable = node.temporal("f64");
  const code = [...node.entrada(0), ...coercion(node.tIn(0), "number"), ins("local.set", variable)];
  emitTree(parsed.ast, variable, code);
  return [...code, ...coercion("number", node.tOut(0))];
}
