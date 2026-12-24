// A Formula Node's text, read and checked (DT-152): the one door to the language for the node's ports, the Error List and the compiler. The text is
// parsed once and kept, since the ports of a node are asked for many times between two edits.

import { checkFormula, declaredOutputType, statementsInside } from "./checker.ts";
import { isReserved, isVariableName } from "./names.ts";
import { parseFormula } from "./parser.ts";
import { FormulaError } from "./syntax.ts";
import type { FormulaInput } from "./checker.ts";
import type { FormulaProgram } from "./program.ts";
import type { Statement } from "./syntax.ts";
import type { DataType } from "../types.ts";

/** What is wrong with a text, and where: `line` counts from 1, and `lineText` is that line with its mark. */
export interface FormulaFault {
  message: string;
  at: number;
  line: number;
  lineText: string;
}

type Parsed = { statements: Statement[]; error?: undefined } | { statements?: undefined; error: FormulaError };

const PARSED_TEXTS_KEPT = 200;
const parsedTexts = new Map<string, Parsed>();

/** `compute`, with a text nested deeper than the stack takes said as any other fault. */
function withinTheStack<T>(compute: () => T): T {
  try {
    return compute();
  } catch (error) {
    if (error instanceof RangeError) throw new FormulaError("The formula is nested too deep.", 0);
    throw error;
  }
}

/** The statements of `text`, or its first fault. */
export function parsedFormula(text: string): Parsed {
  const known = parsedTexts.get(text);
  if (known) return known;
  let parsed: Parsed;
  try {
    parsed = { statements: withinTheStack(() => parseFormula(text)) };
  } catch (error) {
    if (!(error instanceof FormulaError)) throw error;
    parsed = { error };
  }
  if (parsedTexts.size >= PARSED_TEXTS_KEPT) parsedTexts.delete(parsedTexts.keys().next().value!);
  parsedTexts.set(text, parsed);
  return parsed;
}

/** The type of the output `name`, which is no input, while the text can be read; DBL otherwise. */
export const formulaOutputType = (text: string, name: string): DataType => {
  const { statements } = parsedFormula(text);
  return statements ? declaredOutputType(statements, name) : "number";
};

const LOOPS = new Set(["while", "do", "for"]);
/** Whether a text that can be read has a loop. */
export const textHasLoops = (text: string): boolean => {
  const hasLoop = (statements: Statement[]): boolean => statements.some((statement) => LOOPS.has(statement.kind) || hasLoop(statementsInside(statement)));
  return hasLoop(parsedFormula(text).statements ?? []);
};

const MARK = "#";

/** `error` with the line it is on, marked where it is, as LabVIEW marks it. */
function faultOf(text: string, { message, at }: FormulaError): FormulaFault {
  const before = text.slice(0, at).split("\n");
  const [line, column] = [before.length, before.at(-1)!.length];
  const whole = text.split("\n")[line - 1] ?? "";
  return { message, at, line, lineText: `${whole.slice(0, column)}${MARK}${whole.slice(column)}` };
}

/** Why the names of the terminals cannot be, or null: an input and an output may share one, two inputs or two outputs may not. */
function terminalProblem(inputs: string[], outputs: string[]): string | null {
  for (const names of [inputs, outputs]) {
    for (const [index, name] of names.entries()) {
      if (!name) return "A terminal has no name.";
      if (!isVariableName(name)) return isReserved(name) ? `A terminal cannot be named "${name}": the language uses it.` : `"${name}" cannot name a terminal: only letters without accents, digits and _ can.`;
      if (names.indexOf(name) !== index) return `Two terminals of the same side are named "${name}".`;
    }
  }
  return null;
}

/** The program of a Formula Node, or its first fault. */
export function formulaProgram(text: string, inputs: FormulaInput[], outputs: string[]): { program: FormulaProgram; fault?: undefined } | { program?: undefined; fault: FormulaFault } {
  const problem = terminalProblem(inputs.map(({ name }) => name), outputs);
  if (problem) return { fault: { message: problem, at: 0, line: 0, lineText: "" } };
  const { statements, error } = parsedFormula(text);
  if (error) return { fault: faultOf(text, error) };
  try {
    return { program: withinTheStack(() => checkFormula(statements, inputs, outputs)) };
  } catch (thrown) {
    if (!(thrown instanceof FormulaError)) throw thrown;
    return { fault: faultOf(text, thrown) };
  }
}

export type { FormulaInput, FormulaProgram };
