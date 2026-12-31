// The tree of a Formula Node's text (DT-152): what the parser gives, and the checker and the compiler read. Every node says where it starts in
// the text, `at`, which the Error List points at.

export type BinaryOperator = "**" | "*" | "/" | "%" | "+" | "-" | "<<" | ">>" | "<" | ">" | "<=" | ">=" | "==" | "!=" | "&" | "^" | "|" | "&&" | "||";
export type UnaryOperator = "+" | "-" | "!" | "~";

/** A variable, or an element of an array. */
export interface Target {
  kind: "variable";
  at: number;
  name: string;
  indices: Expression[];
}

export type Expression =
  | { kind: "number"; at: number; value: number; isInteger: boolean }
  | Target
  | { kind: "unary"; at: number; operator: UnaryOperator; operand: Expression }
  /** `++x`, `x--`: the variable changed by one, giving the value from after the change or from before it. */
  | { kind: "step"; at: number; target: Target; by: 1 | -1; isPrefix: boolean }
  | { kind: "binary"; at: number; operator: BinaryOperator; left: Expression; right: Expression }
  | { kind: "conditional"; at: number; condition: Expression; whenTrue: Expression; whenFalse: Expression }
  | { kind: "call"; at: number; name: string; arguments: Expression[] }
  /** `x = v`, or `x += v` with its operator. */
  | { kind: "assignment"; at: number; target: Target; operator: BinaryOperator | null; value: Expression }
  /** `a=2, a+1`: each in order, giving the last one's value. */
  | { kind: "sequence"; at: number; items: Expression[] };

/** One variable of a declaration: `sizes` are an array's dimensions. */
export interface Declarator {
  at: number;
  name: string;
  sizes: number[];
  initial: Expression | null;
}

export interface SwitchCase {
  at: number;
  /** The values of its `case` labels; `default` counts as one of them. */
  values: number[];
  isDefault: boolean;
  body: Statement[];
}

export type Statement =
  | { kind: "empty"; at: number }
  | { kind: "expression"; at: number; expression: Expression }
  | { kind: "declaration"; at: number; type: string; declarators: Declarator[] }
  | { kind: "block"; at: number; body: Statement[] }
  | { kind: "if"; at: number; condition: Expression; then: Statement; otherwise: Statement | null }
  | { kind: "while"; at: number; condition: Expression; body: Statement }
  | { kind: "do"; at: number; condition: Expression; body: Statement }
  | { kind: "for"; at: number; initial: Expression | null; condition: Expression | null; step: Expression | null; body: Statement }
  | { kind: "switch"; at: number; selector: Expression; cases: SwitchCase[] }
  | { kind: "break" | "continue"; at: number };

/** A fault of the text, in our own words, and where it is. */
export class FormulaError extends Error {
  readonly at: number;
  constructor(message: string, at: number) {
    super(message);
    this.at = at;
  }
}
