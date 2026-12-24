// Numeric ▸ Expression Node: the formula is computed in DBL and the result goes back to the terminal's type, rounded to
// even (checked in LabVIEW: with an I32, 3/2 gives 2, 5/2 gives 2 and 5*2.7 gives 14). `^` is the exclusive or and
// works only on integers; the power is `**`.

import { esEntero } from "../../model/types.ts";
import { FUNCIONES, analizar } from "../expression-parser.ts";
import { callRuntimeLibrary, callScheduler } from "../runtime-functions.ts";
import { ins } from "../instructions.ts";
import { coercion } from "../wasm-types.ts";
import type { ExpressionFunction, ExpressionTree } from "../expression-parser.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction, Opcode } from "../wasm-encoder.ts";

const BINARY_INSTRUCTIONS: Record<string, Opcode> = { "+": "f64.add", "-": "f64.sub", "*": "f64.mul", "/": "f64.div" };

/** The call of an Expression Node function: its instruction, a function of the module's own or the runtime library's. */
export function functionCall(builtIn: ExpressionFunction, name: string): Instruction {
  if (builtIn.wasm) return ins(builtIn.wasm);
  return builtIn.module ? callScheduler(builtIn.module) : callRuntimeLibrary(`fn_${name}`);
}

/** The instructions of one expression tree over `variable`, the local that holds x. */
function emitTree(tree: ExpressionTree, variable: number): Instruction[] {
  const emit = (subtree: ExpressionTree) => emitTree(subtree, variable);
  const toInteger = [ins("f64.nearest"), ins("i64.trunc_sat_f64_s")];
  if ("n" in tree) return [ins("f64.const", tree.n)];
  if ("var" in tree) return [ins("local.get", variable)];
  if ("neg" in tree) return [...emit(tree.a), ins("f64.neg")];
  if ("fn" in tree) {
    const builtIn = FUNCIONES[tree.fn];
    return [...tree.args.flatMap(emit), functionCall(builtIn, tree.fn)];
  }
  const [left, right] = [emit(tree.a), emit(tree.b)];
  if (tree.op === "**") return [...left, ...right, callRuntimeLibrary("fn_pow")];
  if (tree.op === "%") return [...left, ...right, callRuntimeLibrary("fn_mod")];
  if (tree.op === "^") return [...left, ...toInteger, ...right, ...toInteger, ins("i64.xor"), ins("f64.convert_i64_s")];
  return [...left, ...right, ins(BINARY_INSTRUCTIONS[tree.op])];
}

/** Expression Node: its formula over its input, converted to and from DBL. */
export function expressionNode(node: NodeEmission): Instruction[] {
  const parsed = analizar(String(node.nodo.config?.expression ?? "x"));
  if (parsed.error !== undefined) throw new Error(`the expression "${node.nodo.config?.expression}" is not valid: ${parsed.error}`);
  if (parsed.xor && !esEntero(node.tIn(0))) throw new Error("exclusive or \"^\" needs an integer (Integer type required); the power is \"**\"");
  const variable = node.temporal("f64");
  return [...node.entrada(0), ...coercion(node.tIn(0), "number"), ins("local.set", variable), ...emitTree(parsed.ast, variable), ...coercion("number", node.tOut(0))];
}
