// The names and types of a Formula Node's text (DT-152): each name to its variable, by C's rules of scope, and what cannot be computed refused.
// Measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-24-formula-node-language.md, A to C): an input is a variable of
// the outermost block with the type wired to it; an output takes the type its variable is declared with, or DBL.

import { SIZE_OF_DIMENSION, TYPE_NAMES } from "./names.ts";
import { FormulaError } from "./syntax.ts";
import { arrayOf, dimensionsOf, esArray, esEntero, esNumerico, representacion } from "../types.ts";
import type { DataType, NumericType } from "../types.ts";
import type { BinaryOperator, Declarator, Expression, Statement, Target } from "./syntax.ts";
import type { FormulaProgram, Place, Step, Value, Variable } from "./program.ts";

export interface FormulaInput {
  name: string;
  /** What is wired to it, or undefined while it is not known: a DBL is taken, since the wire is what is broken. */
  type: DataType | undefined;
}

type Scope = Map<string, Variable>;

/** The operators that work on whole numbers alone. */
const BITWISE = new Set<BinaryOperator>(["<<", ">>", "&", "^", "|"]);
/** Those whose result is a whole number whatever they are given: 1 or 0. */
const TRUTHS = new Set<BinaryOperator>(["==", "!=", "<", ">", "<=", ">=", "&&", "||"]);

const scalarVariable = (name: string, type: NumericType): Variable => ({ name, type, sizes: null, dimensions: 0, input: null, output: null, isWritten: false });

/** The program of `statements` for these terminals; a fault is thrown with its place (FormulaError). */
export function checkFormula(statements: Statement[], inputs: FormulaInput[], outputs: string[]): FormulaProgram {
  const checker = new Checker();
  const outermost: Scope = new Map();
  inputs.forEach((input, index) => outermost.set(input.name, checker.added(inputVariable(input, index))));
  const declaredOutside = new Set(statements.flatMap((statement) => (statement.kind === "declaration" ? statement.declarators.map(({ name }) => name) : [])));
  for (const name of outputs) {
    if (!outermost.has(name) && !declaredOutside.has(name)) outermost.set(name, checker.added(scalarVariable(name, innerTypeOf(statements, name) ?? "number")));
  }
  const steps = checker.steps(statements, [outermost]);
  outputs.forEach((name, index) => (outermost.get(name)!.output = index));
  return { variables: checker.variables, steps };
}

function inputVariable({ name, type }: FormulaInput, index: number): Variable {
  const isArray = esArray(type);
  const element = isArray ? type.array : type;
  return { ...scalarVariable(name, esNumerico(element) ? representacion(element) : "number"), dimensions: isArray ? dimensionsOf(type) : 0, input: index };
}

/** The type of the first declaration of `name` inside a block: an output takes it, though it is another variable and stays 0 (measured). */
function innerTypeOf(statements: Statement[], name: string): NumericType | undefined {
  for (const statement of statements) {
    if (statement.kind === "declaration" && statement.declarators.some((declarator) => declarator.name === name && !declarator.sizes.length)) return TYPE_NAMES[statement.type];
    const found = innerTypeOf(statementsInside(statement), name);
    if (found) return found;
  }
  return undefined;
}

/**
 * The type of an output that is no input: its variable's in the outermost block, an array if declared so; else the first inner declaration's, or DBL.
 */
export function declaredOutputType(statements: Statement[], name: string): DataType {
  for (const statement of statements) {
    const found = statement.kind === "declaration" ? statement.declarators.find((declarator) => declarator.name === name) : undefined;
    if (found && statement.kind === "declaration") return found.sizes.length ? arrayOf(TYPE_NAMES[statement.type], found.sizes.length) : TYPE_NAMES[statement.type];
  }
  return innerTypeOf(statements, name) ?? "number";
}

/** The statements a statement holds. */
export function statementsInside(statement: Statement): Statement[] {
  switch (statement.kind) {
    case "block": return statement.body;
    case "if": return statement.otherwise ? [statement.then, statement.otherwise] : [statement.then];
    case "while": case "do": case "for": return [statement.body];
    case "switch": return statement.cases.flatMap((found) => found.body);
    default: return [];
  }
}

/** Where a statement is, for what depends on it. */
interface Around {
  canBreak: boolean;
  canContinue: boolean;
}

class Checker {
  readonly variables: Variable[] = [];

  added(variable: Variable): Variable {
    this.variables.push(variable);
    return variable;
  }

  /** The steps of a block's statements, the names declared among them seen from there to its end. */
  steps(statements: Statement[], scopes: Scope[], around: Around = { canBreak: false, canContinue: false }): Step[] {
    return statements.flatMap((statement) => this.step(statement, scopes, around));
  }

  private step(statement: Statement, scopes: Scope[], around: Around): Step[] {
    const inLoop = { canBreak: true, canContinue: true };
    const one = (inner: Statement, where: Around): Step => ({ kind: "block", body: this.step(inner, scopes, where) });
    switch (statement.kind) {
      case "empty": return [];
      case "expression": return [{ kind: "value", value: this.value(statement.expression, scopes) }];
      case "declaration": return statement.declarators.flatMap((declarator) => this.declared(statement.type, declarator, scopes));
      case "block": return [{ kind: "block", body: this.steps(statement.body, [...scopes, new Map()], around) }];
      case "if": return [{ kind: "if", condition: this.value(statement.condition, scopes), then: one(statement.then, around), otherwise: statement.otherwise && one(statement.otherwise, around) }];
      case "while": case "do": return [{ kind: statement.kind, condition: this.value(statement.condition, scopes), body: one(statement.body, inLoop) }];
      case "for": {
        const part = (expression: Expression | null) => expression && this.value(expression, scopes);
        return [{ kind: "for", initial: part(statement.initial), condition: part(statement.condition), step: part(statement.step), body: one(statement.body, inLoop) }];
      }
      case "switch": return [this.switch(statement, scopes, around)];
      case "break": case "continue": {
        if (statement.kind === "break" ? around.canBreak : around.canContinue) return [{ kind: statement.kind }];
        throw new FormulaError(statement.kind === "break" ? "break is outside a loop or a switch." : "continue is outside a loop.", statement.at);
      }
    }
  }

  private switch(statement: Statement & { kind: "switch" }, scopes: Scope[], around: Around): Step {
    const seen = new Set<number>();
    let hasDefault = false;
    for (const { at, values, isDefault } of statement.cases) {
      if (isDefault && hasDefault) throw new FormulaError("The switch has two defaults.", at);
      hasDefault ||= isDefault;
      for (const value of values) {
        if (seen.has(value)) throw new FormulaError(`Two cases have the value ${value}.`, at);
        seen.add(value);
      }
    }
    const inside = [...scopes, new Map<string, Variable>()];
    const cases = statement.cases.map(({ values, isDefault, body }) => ({ values, isDefault, body: this.steps(body, inside, { ...around, canBreak: true }) }));
    return { kind: "switch", selector: this.value(statement.selector, scopes), cases };
  }

  private declared(typeName: string, { at, name, sizes, initial }: Declarator, scopes: Scope[]): Step[] {
    const scope = scopes.at(-1)!;
    if (scope.has(name)) throw new FormulaError(`"${name}" is already a variable here.`, at);
    // The initial value is computed before the name is seen: in `int32 a=a;` the second one is the outer `a`.
    const value = initial ? this.value(initial, scopes) : null;
    const variable = this.added({ ...scalarVariable(name, TYPE_NAMES[typeName]), sizes: sizes.length ? sizes : null, dimensions: sizes.length });
    scope.set(name, variable);
    if (sizes.length) return [];
    variable.isWritten = true;
    return [{ kind: "start", variable, value: value ?? ZERO }];
  }

  private variableNamed(name: string, at: number, scopes: Scope[]): Variable {
    const scope = scopes.findLast((candidate) => candidate.has(name));
    if (!scope) throw new FormulaError(`There is no variable "${name}": declare it, or add a terminal with its name.`, at);
    return scope.get(name)!;
  }

  private place({ at, name, indices }: Target, scopes: Scope[]): Place {
    const variable = this.variableNamed(name, at, scopes);
    if (indices.length !== variable.dimensions) {
      throw new FormulaError(variable.dimensions ? `"${name}" is an array of ${variable.dimensions} dimension${variable.dimensions === 1 ? "" : "s"}: it needs as many indices.` : `"${name}" is not an array.`, at);
    }
    return { variable, indices: indices.map((index) => this.wholeValue(index, scopes)) };
  }

  /** A value where only a whole number goes: an index, or what is shifted or taken by its bits. */
  private wholeValue(expression: Expression, scopes: Scope[]): Value {
    const value = this.value(expression, scopes);
    if (!value.isInteger) throw new FormulaError("A whole number is needed here: round it with int().", expression.at);
    return value;
  }

  private value(expression: Expression, scopes: Scope[]): Value {
    const inner = (operand: Expression) => this.value(operand, scopes);
    switch (expression.kind) {
      case "number": return { kind: "number", value: expression.value, isInteger: expression.isInteger };
      case "variable": {
        const place = this.place(expression, scopes);
        return { kind: "read", place, isInteger: esEntero(place.variable.type) };
      }
      case "unary": {
        const { operator } = expression;
        const operand = operator === "~" ? this.wholeValue(expression.operand, scopes) : inner(expression.operand);
        return { kind: "unary", operator, operand, isInteger: operator === "!" || operand.isInteger };
      }
      case "step": {
        const place = this.written(expression.target, scopes);
        return { kind: "step", place, by: expression.by, isPrefix: expression.isPrefix, isInteger: esEntero(place.variable.type) };
      }
      case "binary": return this.binary(expression.operator, expression.left, expression.right, scopes);
      case "conditional": {
        // It is an integer one when its first value is (measured: `int32 y; y=1?2147483648:0.5` wraps).
        const [condition, whenTrue, whenFalse] = [expression.condition, expression.whenTrue, expression.whenFalse].map(inner);
        return { kind: "conditional", condition, whenTrue, whenFalse, isInteger: whenTrue.isInteger };
      }
      case "call": return this.call(expression, scopes);
      case "assignment": return this.assignment(expression, scopes);
      case "sequence": {
        const items = expression.items.map(inner);
        return { kind: "sequence", items, isInteger: items.at(-1)!.isInteger };
      }
    }
  }

  private written(target: Target, scopes: Scope[]): Place {
    const place = this.place(target, scopes);
    place.variable.isWritten = true;
    return place;
  }

  private binary(operator: BinaryOperator, left: Expression, right: Expression, scopes: Scope[]): Value {
    const [first, second] = [left, right].map((operand) => (BITWISE.has(operator) ? this.wholeValue(operand, scopes) : this.value(operand, scopes)));
    return { kind: "binary", operator, left: first, right: second, isInteger: isIntegerResult(operator, first.isInteger, second.isInteger) };
  }

  private assignment({ at, target, operator, value }: Expression & { kind: "assignment" }, scopes: Scope[]): Value {
    const place = this.written(target, scopes);
    const isBitwise = operator !== null && BITWISE.has(operator);
    if (isBitwise && !esEntero(place.variable.type)) throw new FormulaError(`${operator}= needs an integer variable.`, at);
    const given = isBitwise ? this.wholeValue(value, scopes) : this.value(value, scopes);
    return { kind: "assignment", place, operator, value: given, isInteger: operator ? isIntegerResult(operator, esEntero(place.variable.type), given.isInteger) : given.isInteger };
  }

  private call({ name, arguments: given }: Expression & { kind: "call" }, scopes: Scope[]): Value {
    if (name === SIZE_OF_DIMENSION) return this.sizeOf(given, scopes);
    const values = given.map((argument) => this.value(argument, scopes));
    return { kind: "call", name, arguments: values, isInteger: ROUND.has(name) || (KEEP_INTEGERS.has(name) && values.every((value) => value.isInteger)) };
  }

  private sizeOf([array, dimension]: Expression[], scopes: Scope[]): Value {
    const variable = array.kind === "variable" && !array.indices.length ? this.variableNamed(array.name, array.at, scopes) : null;
    if (!variable?.dimensions) throw new FormulaError(`${SIZE_OF_DIMENSION} takes an array and one of its dimensions, from 0.`, array.at);
    return { kind: "size", variable, dimension: this.wholeValue(dimension, scopes), isInteger: true };
  }
}

const ZERO: Value = { kind: "number", value: 0, isInteger: true };
/** The functions whose result is a whole number when their arguments are, and those whose result always is (`int` and `floor` measured). */
const KEEP_INTEGERS = new Set(["abs", "max", "min", "mod", "rem"]);
const ROUND = new Set(["int", "intrz", "floor", "ceil"]);

function isIntegerResult(operator: BinaryOperator, left: boolean, right: boolean): boolean {
  if (TRUTHS.has(operator) || BITWISE.has(operator)) return true;
  return operator !== "**" && left && right;
}
