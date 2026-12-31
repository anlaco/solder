// A Formula Node's text with its names resolved (DT-152): what checker.ts gives and the compiler emits. Everything is computed in DBL, as
// LabVIEW does; what an expression keeps besides is whether it is an integer one, which decides how it becomes an integer when it is stored:
// an integer expression wraps to the type's size and a floating one stops at its ends (measured, labview-captures/reports/2026-12-24-formula-node-language.md).

import type { BinaryOperator, UnaryOperator } from "./syntax.ts";
import type { NumericType } from "../types.ts";

export interface Variable {
  name: string;
  /** Its type, or its elements'. */
  type: NumericType;
  /** The sizes an array was declared with; null for a scalar and for an array that comes in by a terminal. */
  sizes: number[] | null;
  /** How many indices it takes: 0 for a scalar. */
  dimensions: number;
  /** The terminals it comes in and goes out by, by their place in the node's lists. */
  input: number | null;
  output: number | null;
  isWritten: boolean;
}

/** Where a value is read from or stored: a scalar, or an element of an array. */
export interface Place {
  variable: Variable;
  indices: Value[];
}

export type Value = { isInteger: boolean } & (
  | { kind: "number"; value: number }
  | { kind: "read"; place: Place }
  | { kind: "size"; variable: Variable; dimension: Value }
  | { kind: "unary"; operator: UnaryOperator; operand: Value }
  | { kind: "step"; place: Place; by: 1 | -1; isPrefix: boolean }
  | { kind: "binary"; operator: BinaryOperator; left: Value; right: Value }
  | { kind: "conditional"; condition: Value; whenTrue: Value; whenFalse: Value }
  | { kind: "call"; name: string; arguments: Value[] }
  /** Its value is the one computed, not what was stored: `y=(a=2.6)` gives 2.6 for an integer `a`. */
  | { kind: "assignment"; place: Place; operator: BinaryOperator | null; value: Value }
  | { kind: "sequence"; items: Value[] }
);

export interface Case {
  values: number[];
  isDefault: boolean;
  body: Step[];
}

export type Step =
  | { kind: "value"; value: Value }
  /** A declared scalar's first value: unlike an assignment, it stops at the ends of the type (measured: `int8 v=200` is 127). */
  | { kind: "start"; variable: Variable; value: Value }
  | { kind: "block"; body: Step[] }
  | { kind: "if"; condition: Value; then: Step; otherwise: Step | null }
  | { kind: "while" | "do"; condition: Value; body: Step }
  | { kind: "for"; initial: Value | null; condition: Value | null; step: Value | null; body: Step }
  | { kind: "switch"; selector: Value; cases: Case[] }
  | { kind: "break" | "continue" };

export interface FormulaProgram {
  variables: Variable[];
  steps: Step[];
}
