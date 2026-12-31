// The Formula Node on the diagram (DT-152): its text and its terminals, which are variables of the text. `config.formula` holds them; a terminal is named by its
// place in its side's list, `input-0`, `output-1`, so that renaming one keeps its wire.

import { formulaOutputType, formulaProgram, textHasLoops } from "./formula.ts";
import type { FormulaFault } from "./formula.ts";
import type { PortWithoutDirection, ResolvedTypes } from "../catalog-shapes.ts";
import type { DiagramNode, Direction, FormulaConfig, FormulaTerminal } from "../graph-shapes.ts";

export const FORMULA_NODE = "formula-node";
/** What an input takes: a number or an array of numbers of one or two dimensions (types.ts `graphAccepts`; measured: no Boolean, string nor complex number). */
export const FORMULA_INPUT = "formula-input";

const NOTHING: FormulaConfig = { text: "", inputs: [], outputs: [] };

export const isFormulaNode = (node: DiagramNode | undefined): boolean => node?.tipo === FORMULA_NODE;
export const formulaOf = (node: DiagramNode): FormulaConfig => node.config?.formula ?? NOTHING;

const namesOf = (terminals: FormulaTerminal[]): string[] => terminals.map(({ name }) => name);
export const formulaInputs = (node: DiagramNode): string[] => namesOf(formulaOf(node).inputs);
export const formulaOutputs = (node: DiagramNode): string[] => namesOf(formulaOf(node).outputs);

const PREFIXES = { in: "input-", out: "output-" } as const;
/** The port of the terminal at `index` of a side. */
export const formulaPort = (dir: Direction, index: number): string => `${PREFIXES[dir]}${index}`;
/** The place of a port in its side's list. */
export const terminalOfPort = (port: string): number => Number(port.slice(port.lastIndexOf("-") + 1));

/** The type variable of the input at `index`: an output of the same name gives it back. */
const inputType = (index: number): string => `I${index}`;

export function formulaPorts(node: DiagramNode, dir: Direction): PortWithoutDirection[] {
  const { text } = formulaOf(node);
  const inputs = formulaInputs(node);
  if (dir === "in") return inputs.map((name, index) => ({ name: formulaPort(dir, index), label: name, type: { var: inputType(index) }, acepta: FORMULA_INPUT }));
  return formulaOutputs(node).map((name, index) => {
    const input = inputs.indexOf(name);
    return { name: formulaPort(dir, index), label: name, type: input >= 0 ? { var: inputType(input) } : formulaOutputType(text, name) };
  });
}

/** Whether the text has a loop, so that the node takes time: it runs in a clump of its own, and yields. */
export const formulaHasLoops = (node: DiagramNode): boolean => textHasLoops(formulaOf(node).text);

/** What is wrong with the node's text for the types wired to it, or undefined. */
export function formulaFault(node: DiagramNode, resolved: ResolvedTypes): FormulaFault | undefined {
  const inputs = formulaInputs(node).map((name, index) => ({ name, type: resolved.entradas.get(`${node.id}.${formulaPort("in", index)}`) }));
  return formulaProgram(formulaOf(node).text, inputs, formulaOutputs(node)).fault;
}
