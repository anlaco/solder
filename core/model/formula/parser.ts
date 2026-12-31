// The parser of a Formula Node's text (DT-152), by recursive descent: C's statements and expressions, with what LabVIEW leaves out and adds.
// Its precedences are in NI's help and each oddity below was measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-24-formula-node-language.md): `**` binds tighter than a sign before it and from the right, `^` is the
// exclusive or, a `case` takes a whole number and nothing else, an array has no initial values, and `for` declares no variable.

import { tokensOf } from "./lexer.ts";
import { CONSTANTS, FUNCTION_ARGUMENTS, isFunctionName, isReserved, isTypeName } from "./names.ts";
import { FormulaError } from "./syntax.ts";
import type { BinaryOperator, Declarator, Expression, Statement, SwitchCase, Target, UnaryOperator } from "./syntax.ts";
import type { Token } from "./lexer.ts";

/** The binary operators from the loosest to the tightest, all from the left; `**` is apart. */
const PRECEDENCE: readonly (readonly BinaryOperator[])[] = [["||"], ["&&"], ["|"], ["^"], ["&"], ["==", "!="], ["<", ">", "<=", ">="], ["<<", ">>"], ["+", "-"], ["*", "/", "%"]];
const ASSIGNMENTS: ReadonlyMap<string, BinaryOperator | null> = new Map<string, BinaryOperator | null>([["=", null], ...(["+", "-", "*", "/", "%", "**", "<<", ">>", "&", "|", "^"] as const).map((operator): [string, BinaryOperator] => [`${operator}=`, operator])]);
const UNARY = new Set(["+", "-", "!", "~"]);

/** The statements of `text`; what is wrong with it is thrown, with its place (FormulaError). */
export function parseFormula(text: string): Statement[] {
  const reader = new Reader(tokensOf(text));
  const statements: Statement[] = [];
  while (reader.next.kind !== "end") statements.push(statement(reader));
  return statements;
}

/** The words of the text, read one after another. */
class Reader {
  readonly tokens: Token[];
  position = 0;
  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }
  get next(): Token {
    return this.tokens[this.position];
  }
  /** Where the word before the next one ends: what is missing is missing there. */
  get endOfLast(): number {
    return this.position ? this.tokens[this.position - 1].end : 0;
  }
  is(text: string): boolean {
    return (this.next.kind === "sign" || this.next.kind === "name") && this.next.text === text;
  }
  take(): Token {
    const token = this.next;
    if (token.kind !== "end") this.position++;
    return token;
  }
  /** Takes the next word if it is `text`. */
  accept(text: string): boolean {
    if (!this.is(text)) return false;
    this.position++;
    return true;
  }
  expect(text: string, what: string): void {
    if (!this.accept(text)) throw new FormulaError(`${what} is missing.`, this.endOfLast);
  }
}

// ——— Statements ———

const endOfStatement = (reader: Reader): void => reader.expect(";", "A semicolon");

const STATEMENTS: Readonly<Record<string, (reader: Reader, at: number) => Statement>> = {
  if: ifStatement, while: whileStatement, do: doStatement, for: forStatement, switch: switchStatement,
  break: (reader, at) => (endOfStatement(reader), { kind: "break", at }),
  continue: (reader, at) => (endOfStatement(reader), { kind: "continue", at }),
};

function statement(reader: Reader): Statement {
  const { next } = reader;
  const { at } = next;
  if (reader.accept(";")) return { kind: "empty", at };
  if (reader.accept("{")) return block(reader, at);
  if (next.kind === "name" && Object.hasOwn(STATEMENTS, next.text)) {
    reader.take();
    return STATEMENTS[next.text](reader, at);
  }
  if (next.kind === "name" && isTypeName(next.text) && !followedByCall(reader)) return declaration(reader, next.text);
  const expression = sequence(reader);
  endOfStatement(reader);
  return { kind: "expression", at, expression };
}

/** `int` is a type and a function too. */
const followedByCall = (reader: Reader): boolean => {
  const after = reader.tokens[reader.position + 1];
  return after.kind === "sign" && after.text === "(";
};

function block(reader: Reader, at: number): Statement {
  const body: Statement[] = [];
  while (!reader.accept("}")) {
    if (reader.next.kind === "end") throw new FormulaError("A closing brace is missing.", reader.endOfLast);
    body.push(statement(reader));
  }
  if (!body.length) throw new FormulaError("A block needs a statement, at least a semicolon.", at);
  return { kind: "block", at, body };
}

function parenthesized(reader: Reader): Expression {
  reader.expect("(", "An opening parenthesis");
  const expression = sequence(reader);
  reader.expect(")", "A closing parenthesis");
  return expression;
}

function ifStatement(reader: Reader, at: number): Statement {
  const condition = parenthesized(reader);
  const then = statement(reader);
  return { kind: "if", at, condition, then, otherwise: reader.accept("else") ? statement(reader) : null };
}

function whileStatement(reader: Reader, at: number): Statement {
  const condition = parenthesized(reader);
  return { kind: "while", at, condition, body: statement(reader) };
}

function doStatement(reader: Reader, at: number): Statement {
  const body = statement(reader);
  reader.expect("while", "The while of a do");
  const condition = parenthesized(reader);
  endOfStatement(reader);
  return { kind: "do", at, condition, body };
}

function forStatement(reader: Reader, at: number): Statement {
  const partBefore = (end: string): Expression | null => (reader.is(end) ? null : sequence(reader));
  reader.expect("(", "An opening parenthesis");
  const initial = partBefore(";");
  endOfStatement(reader);
  const condition = partBefore(";");
  endOfStatement(reader);
  const step = partBefore(")");
  reader.expect(")", "A closing parenthesis");
  return { kind: "for", at, initial, condition, step, body: statement(reader) };
}

function switchStatement(reader: Reader, at: number): Statement {
  const selector = parenthesized(reader);
  reader.expect("{", "An opening brace");
  const cases: SwitchCase[] = [];
  while (!reader.accept("}")) cases.push(switchCase(reader));
  if (!cases.length) throw new FormulaError("A switch needs a case.", reader.endOfLast);
  return { kind: "switch", at, selector, cases };
}

/** The labels that come together and the statements after them, up to the next label. */
function switchCase(reader: Reader): SwitchCase {
  const found: SwitchCase = { at: reader.next.at, values: [], isDefault: false, body: [] };
  const isLabel = () => reader.is("case") || reader.is("default");
  if (!isLabel()) throw new FormulaError("A switch holds cases: case or default is missing.", reader.next.at);
  while (isLabel()) {
    if (reader.accept("default")) found.isDefault = true;
    else {
      reader.take();
      found.values.push(wholeNumber(reader, "A case takes a whole number, not a variable nor an operation."));
    }
    reader.expect(":", "The colon of a case");
  }
  while (!isLabel() && !reader.is("}")) {
    if (reader.next.kind === "end") throw new FormulaError("A closing brace is missing.", reader.endOfLast);
    found.body.push(statement(reader));
  }
  return found;
}

function wholeNumber(reader: Reader, problem: string): number {
  const token = reader.take();
  if (token.kind !== "number" || !token.isInteger) throw new FormulaError(problem, token.at);
  return token.value;
}

function declaration(reader: Reader, type: string): Statement {
  const { at } = reader.take();
  const declarators: Declarator[] = [];
  do declarators.push(declarator(reader));
  while (reader.accept(","));
  endOfStatement(reader);
  return { kind: "declaration", at, type, declarators };
}

function declarator(reader: Reader): Declarator {
  const token = reader.take();
  if (token.kind !== "name") throw new FormulaError("The name of a variable is missing.", token.at);
  if (isReserved(token.text)) throw new FormulaError(`"${token.text}" cannot name a variable: the language uses it.`, token.at);
  const sizes: number[] = [];
  while (reader.accept("[")) {
    // An array of size 0 has one element (measured).
    sizes.push(Math.max(1, wholeNumber(reader, "The size of an array is a whole number, not a variable nor an operation.")));
    reader.expect("]", "A closing bracket");
  }
  const initial = !sizes.length && reader.accept("=") ? assignment(reader) : null;
  return { at: token.at, name: token.text, sizes, initial };
}

// ——— Expressions ———

/** Expressions with commas between: each is computed, and the last one's value is given. */
function sequence(reader: Reader): Expression {
  const { at } = reader.next;
  const items = [assignment(reader)];
  while (reader.accept(",")) items.push(assignment(reader));
  return items.length === 1 ? items[0] : { kind: "sequence", at, items };
}

function assignment(reader: Reader): Expression {
  const left = conditional(reader);
  const { next } = reader;
  if (left.kind !== "variable" || next.kind !== "sign" || !ASSIGNMENTS.has(next.text)) return left;
  reader.take();
  return { kind: "assignment", at: left.at, target: left, operator: ASSIGNMENTS.get(next.text) ?? null, value: assignment(reader) };
}

function conditional(reader: Reader): Expression {
  const condition = binary(reader, 0);
  if (!reader.accept("?")) return condition;
  const whenTrue = assignment(reader);
  reader.expect(":", "The colon of ?:");
  return { kind: "conditional", at: condition.at, condition, whenTrue, whenFalse: conditional(reader) };
}

function binary(reader: Reader, level: number): Expression {
  if (level === PRECEDENCE.length) return unary(reader);
  let left = binary(reader, level + 1);
  for (;;) {
    const { next } = reader;
    const operator = next.kind === "sign" ? PRECEDENCE[level].find((candidate) => candidate === next.text) : undefined;
    if (!operator) return left;
    reader.take();
    left = { kind: "binary", at: next.at, operator, left, right: binary(reader, level + 1) };
  }
}

function unary(reader: Reader): Expression {
  const { next } = reader;
  if (next.kind === "sign" && (next.text === "++" || next.text === "--")) {
    reader.take();
    return { kind: "step", at: next.at, target: targetOf(primary(reader), reader), by: next.text === "++" ? 1 : -1, isPrefix: true };
  }
  if (next.kind === "sign" && UNARY.has(next.text)) {
    reader.take();
    return { kind: "unary", at: next.at, operator: next.text as UnaryOperator, operand: unary(reader) };
  }
  return power(reader);
}

function targetOf(expression: Expression, reader: Reader): Target {
  if (expression.kind !== "variable") throw new FormulaError("++ and -- go with a variable.", reader.endOfLast);
  return expression;
}

/** x ** y: from the right, and its exponent may have a sign. */
function power(reader: Reader): Expression {
  const base = postfix(reader);
  const { at } = reader.next;
  return reader.accept("**") ? { kind: "binary", at, operator: "**", left: base, right: unary(reader) } : base;
}

function postfix(reader: Reader): Expression {
  const operand = primary(reader);
  if (operand.kind !== "variable") return operand;
  if (reader.accept("++")) return { kind: "step", at: operand.at, target: operand, by: 1, isPrefix: false };
  return reader.accept("--") ? { kind: "step", at: operand.at, target: operand, by: -1, isPrefix: false } : operand;
}

function primary(reader: Reader): Expression {
  const token = reader.take();
  if (token.kind === "number") return { kind: "number", at: token.at, value: token.value, isInteger: token.isInteger };
  if (token.kind === "name") return named(reader, token.text, token.at);
  if (token.kind === "sign" && token.text === "(") {
    const inside = sequence(reader);
    reader.expect(")", "A closing parenthesis");
    // What is in parentheses is a value: `(a)=1` assigns nothing.
    return inside.kind === "variable" ? { kind: "unary", at: token.at, operator: "+", operand: inside } : inside;
  }
  throw new FormulaError("A value is missing.", token.kind === "end" ? reader.endOfLast : token.at);
}

function named(reader: Reader, name: string, at: number): Expression {
  if (Object.hasOwn(CONSTANTS, name)) return { kind: "number", at, value: CONSTANTS[name], isInteger: false };
  if (reader.accept("(")) return call(reader, name, at);
  if (isReserved(name)) throw new FormulaError(`"${name}" cannot be here: the language uses it.`, at);
  const indices: Expression[] = [];
  while (reader.accept("[")) {
    indices.push(assignment(reader));
    reader.expect("]", "A closing bracket");
  }
  return { kind: "variable", at, name, indices };
}

function call(reader: Reader, name: string, at: number): Expression {
  if (!isFunctionName(name)) throw new FormulaError(`There is no function "${name}".`, at);
  const given: Expression[] = [];
  if (!reader.is(")")) do given.push(assignment(reader));
  while (reader.accept(","));
  reader.expect(")", "A closing parenthesis");
  const taken = FUNCTION_ARGUMENTS[name];
  if (given.length !== taken) throw new FormulaError(`"${name}" takes ${taken} argument${taken === 1 ? "" : "s"}, not ${given.length}.`, at);
  return { kind: "call", at, name, arguments: given };
}
