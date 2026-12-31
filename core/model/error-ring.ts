// The Error Ring (DT-159): a constant that gives an error or a warning of a code chosen in its dialog, with the call chain and, for a
// custom code, a description whose format specifiers each add an input. Measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-25-errors-and-run.md §c).

import type { DataType } from "./types.ts";
import type { DiagramNode } from "./graph-shapes.ts";

export const ERROR_RING = "error-ring";

/** What the ring gives. A `description` that is not undefined, even empty, is that of a custom code. */
export interface ErrorRing {
  code: number;
  description?: string;
  isWarning: boolean;
  hasCallChain: boolean;
}

/** A specifier as LabVIEW writes it: flags, width, precision and its letter. */
const SPECIFIER = /%[-+ 0#^]*\d*(?:\.\d+)?(.)/gs;
const LITERAL_PERCENT = "%";
const TYPE_OF_LETTER: Record<string, DataType> = {
  s: "string", d: "i32", u: "i32", x: "i32", o: "i32", b: "i32",
  f: "number", F: "number", e: "number", E: "number", g: "number", G: "number", p: "number",
};

export function errorRingOf(node: DiagramNode): ErrorRing {
  const { code = 0, description, warning = false, "call-chain": hasCallChain = true } = (node.config ?? {}) as { code?: number; description?: string; warning?: boolean; "call-chain"?: boolean };
  return { code, ...(description !== undefined && { description }), isWarning: warning, hasCallChain };
}

/** The types of the inputs its description asks for, in order; a letter that is no specifier asks for none (errorRingProblem). */
export function errorRingParameters(node: DiagramNode): DataType[] {
  const letters = [...(errorRingOf(node).description ?? "").matchAll(SPECIFIER)].map(([, letter]) => letter);
  return letters.flatMap((letter) => TYPE_OF_LETTER[letter] ?? []);
}

/** Why the ring cannot run, or null: a specifier of its description is not one it knows (in LabVIEW too it breaks the VI, measured with %q). */
export function errorRingProblem(node: DiagramNode): string | null {
  const wrong = [...(errorRingOf(node).description ?? "").matchAll(SPECIFIER)].find(([, letter]) => letter !== LITERAL_PERCENT && !TYPE_OF_LETTER[letter]);
  return wrong ? `The description of the Error Ring has "${wrong[0]}", which is no format specifier Solder knows there.` : null;
}
