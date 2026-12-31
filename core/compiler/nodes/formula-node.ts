// The Formula Node (DT-152): its text compiled into the clump's own function, statement by statement. A scalar lives in a WebAssembly local; an
// array in a block of the heap that the node keeps from one execution to the next, as LabVIEW does within a Run. A loop spends the budget the
// diagram's loops do (DT-041), so it yields its turn and Abort stops it, which LabVIEW's does not.

import { formulaInputs, formulaOf, formulaOutputs } from "../../model/formula/formula-node.ts";
import { formulaProgram } from "../../model/formula/formula.ts";
import { arrayOf, esArray } from "../../model/types.ts";
import { copyValueTo, dimensionSize, elementByValue, reserveArrayAt } from "../memory-ops.ts";
import { callMemory, callScheduler } from "../runtime-functions.ts";
import { i32Const, ins, localGet, opcode } from "../instructions.ts";
import { coercion, valueTypeOf } from "../wasm-types.ts";
import { FormulaValues } from "./formula-values.ts";
import type { FormulaProgram, Step, Value, Variable } from "../../model/formula/program.ts";
import type { NodeEmission, Temporal } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";
import type { Home } from "./formula-values.ts";

const set = (local: number): Instruction => ins("local.set", local);

/** How many dimensions an array has as the rest of the diagram holds it; one of more is a row of them all, and cannot leave the node. */
const DIMENSIONS_OF_A_BLOCK = 2;

export function formulaNode(node: NodeEmission): Instruction[] {
  const inputs = formulaInputs(node.nodo).map((name, index) => ({ name, type: node.tIn(index) }));
  const { program, fault } = formulaProgram(formulaOf(node.nodo).text, inputs, formulaOutputs(node.nodo));
  if (!program) throw new Error(fault.message);
  const homes = new Map<Variable, Home>();
  const prepared = program.variables.flatMap((variable) => prepare(variable, node, homes));
  const values = new FormulaValues(homes, node.temporal);
  const steps = new FormulaSteps(values, homes, node.temporal).block(program.steps);
  return [...prepared, ...steps, ...outputsOf(program, node, homes)];
}

/** Gives the variable its home and the instructions that fill it when the node starts. */
function prepare(variable: Variable, node: NodeEmission, homes: Map<Variable, Home>): Instruction[] {
  if (variable.dimensions) return variable.sizes ? declaredArray(variable, variable.sizes, node, homes) : incomingArray(variable, node, homes);
  const scalar = node.temporal(valueTypeOf(variable.type));
  homes.set(variable, { scalar });
  const start = variable.input === null ? [ins(opcode(`${valueTypeOf(variable.type)}.const`), valueTypeOf(variable.type) === "i64" ? 0n : 0)] : node.entrada(variable.input);
  return [...start, set(scalar)];
}

/** Where the elements of an array that goes out are: its cell, which the wire carries. */
const cellOf = new WeakMap<Variable, number>();

/**
 * An array declared in the text. One that goes out starts from zeros at each execution; any other keeps what it had, from one execution to the next
 * and from one Run to the next, while the OVI stays loaded, as an uninitialized shift register does (both measured).
 */
function declaredArray(variable: Variable, sizes: number[], node: NodeEmission, homes: Map<Variable, Home>): Instruction[] {
  const [cell, data] = [node.celda(), node.temporal("i32")];
  const count = sizes.reduce((product, size) => product * size, 1);
  const blockSizes = sizes.length > DIMENSIONS_OF_A_BLOCK ? [count] : sizes;
  const sizeLocals = blockSizes.map(() => node.temporal("i32"));
  cellOf.set(variable, cell);
  homes.set(variable, { data, sizes: sizes.map((size) => [i32Const(size)]) });
  const zeros = [localGet(data), i32Const(0), i32Const(count), i32Const(elementByValue(variable.type).tam), ins("i32.mul"), ins("memory.fill")];
  const reserve = [
    ...blockSizes.flatMap((size, dimension) => [i32Const(size), set(sizeLocals[dimension])]),
    ...reserveArrayAt(arrayOf(variable.type, blockSizes.length), [i32Const(cell)], sizeLocals, node.temporal), set(data), ...zeros,
  ];
  if (variable.output !== null) return reserve;
  // Its cell holds no block until the first execution.
  return [i32Const(cell), ins("i32.load"), ins("if"), i32Const(cell), callMemory("datos8"), set(data), ins("else"), ...reserve, ins("end")];
}

/** An array wired in: the wire's own when the text only reads it, else a copy, since a wire carries a value and others may read it. */
function incomingArray(variable: Variable, node: NodeEmission, homes: Map<Variable, Home>): Instruction[] {
  const input = variable.input ?? 0;
  const type = node.tIn(input);
  if (!esArray(type)) throw new Error(`The input ${variable.name} is not an array.`);
  const [handle, data] = [node.temporal("i32"), node.temporal("i32")];
  const sizeLocals = Array.from({ length: variable.dimensions }, () => node.temporal("i32"));
  homes.set(variable, { data, sizes: sizeLocals.map((local) => [localGet(local)]) });
  const code: Instruction[] = [];
  if (variable.isWritten || variable.output !== null) {
    const cell = node.celda();
    cellOf.set(variable, cell);
    code.push(...copyValueTo(type, node.entrada(input), [i32Const(cell)], node.temporal), i32Const(cell), set(handle));
  } else code.push(...node.entrada(input), set(handle));
  const sizes = sizeLocals.flatMap((local, dimension) => [...dimensionSize(handle, dimension, node.temporal), set(local)]);
  return [...code, ...sizes, localGet(handle), callMemory("datos8"), set(data)];
}

/** Leaves what goes out, in the order of the terminals: a scalar's value or an array's cell. */
function outputsOf({ variables }: FormulaProgram, node: NodeEmission, homes: Map<Variable, Home>): Instruction[] {
  return formulaOutputs(node.nodo).flatMap((name, index) => {
    const variable = variables.find((candidate) => candidate.output === index);
    const home = variable && homes.get(variable);
    if (!variable || !home) throw new Error(`The output ${name} of the formula has no variable.`);
    if ("scalar" in home) return [localGet(home.scalar)];
    const cell = cellOf.get(variable);
    if (cell === undefined) throw new Error(`The output ${name} of the formula has no array.`);
    return [i32Const(cell)];
  });
}

/** A place a statement can leave to: the end of a loop or a switch, or a loop's next turn. */
type Exit = "break" | "continue" | null;

/** The statements, with the WebAssembly blocks they are in, innermost last, so that a branch can count how many it leaves. */
class FormulaSteps {
  private readonly blocks: Exit[] = [];
  private readonly values: FormulaValues;
  private readonly homes: Map<Variable, Home>;
  private readonly temporal: Temporal;
  private readonly budget: number;
  constructor(values: FormulaValues, homes: Map<Variable, Home>, temporal: Temporal) {
    this.values = values;
    this.homes = homes;
    this.temporal = temporal;
    this.budget = temporal("i32");
  }

  /** `code` inside a WebAssembly block or loop, where `exit` is what leaving it means. */
  private inside(op: "block" | "loop", exit: Exit, code: () => Instruction[]): Instruction[] {
    this.blocks.push(exit);
    const body = code();
    this.blocks.pop();
    return [ins(op), ...body, ins("end")];
  }

  private branchTo(exit: "break" | "continue"): Instruction {
    return ins("br", this.blocks.length - 1 - this.blocks.lastIndexOf(exit));
  }

  private conditionally(code: () => Instruction[]): Instruction[] {
    this.blocks.push(null);
    const body = code();
    this.blocks.pop();
    return body;
  }

  block(steps: Step[]): Instruction[] {
    return steps.flatMap((one) => this.step(one));
  }

  private step(one: Step): Instruction[] {
    switch (one.kind) {
      case "value": return this.values.effect(one.value);
      case "start": return this.start(one.variable, one.value);
      case "block": return this.block(one.body);
      case "if": {
        const { then, otherwise } = one;
        return [...this.values.truth(one.condition), ins("if"), ...this.conditionally(() => this.step(then)), ...(otherwise ? [ins("else"), ...this.conditionally(() => this.step(otherwise))] : []), ins("end")];
      }
      case "while": return this.loop({ before: one.condition, body: one.body });
      case "do": return this.loop({ after: one.condition, body: one.body });
      case "for": return [...(one.initial ? this.values.effect(one.initial) : []), ...this.loop({ before: one.condition ?? undefined, body: one.body, step: one.step ?? undefined })];
      case "switch": return this.switched(one);
      case "break": case "continue": return [this.branchTo(one.kind)];
    }
  }

  private start(variable: Variable, value: Value): Instruction[] {
    const home = this.homes.get(variable);
    if (!home || !("scalar" in home)) throw new Error(`The variable ${variable.name} of a formula has no place.`);
    return [...this.values.value(value), ...coercion("number", variable.type), set(home.scalar)];
  }

  /** A loop that asks `before` each turn or `after` it, and takes `step` between them; with neither question it is left by a break. */
  private loop({ before, after, body, step: next }: { before?: Value; after?: Value; body: Step; step?: Value }): Instruction[] {
    return this.inside("block", "break", () =>
      this.inside("loop", null, () => [
        ...(before ? [...this.values.truth(before), ins("i32.eqz"), ins("br_if", 1)] : []),
        ...this.inside("block", "continue", () => this.step(body)),
        ...(next ? this.values.effect(next) : []),
        ...this.spendTurn(),
        ...(after ? [...this.values.truth(after), ins("br_if", 0)] : [ins("br", 0)]),
      ]));
  }

  /** One turn less of the budget, and a pause for the other clumps when it is spent (loop-budget.ts). */
  private spendTurn(): Instruction[] {
    return [
      localGet(this.budget), i32Const(1), ins("i32.sub"), ins("local.tee", this.budget), i32Const(0), ins("i32.le_s"),
      ins("if"), callScheduler("yield_point"), set(this.budget), ins("end"),
    ];
  }

  /**
   * A switch: a block for each case, one inside another, so that leaving the k-th one lands at the start of the k-th body and the bodies follow
   * each other, as C falls through them. A selector no case has goes to the default, or past them all.
   */
  private switched({ selector, cases }: Step & { kind: "switch" }): Instruction[] {
    const chosen = this.temporal("f64");
    const defaultCase = cases.findIndex((one) => one.isDefault);
    const dispatch = [
      ...this.values.value(selector), set(chosen),
      ...cases.flatMap(({ values: labels }, index) => labels.flatMap((label) => [localGet(chosen), ins("f64.const", label), ins("f64.eq"), ins("br_if", index)])),
      ins("br", defaultCase < 0 ? cases.length : defaultCase),
    ];
    return this.inside("block", "break", () => {
      // Opened from the last to the first: the innermost one ends where the first body starts.
      cases.forEach(() => this.blocks.push(null));
      const bodies = cases.flatMap(({ body }) => {
        this.blocks.pop();
        return [ins("end"), ...this.block(body)];
      });
      return [...cases.map(() => ins("block")), ...dispatch, ...bodies];
    });
  }

}
