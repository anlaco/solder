// The error the Explain Error window has (DT-159, DT-163), and what is typed into it. Measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-25-explain-error-window.md).

import { hex } from "../../../core/runtime/error-codes.mjs";

export interface ExplainedError {
  status: boolean;
  code: number;
  source: string;
}

/** What the window has when Help opens it: an error with nothing to explain yet. */
export const NO_ERROR_YET: ExplainedError = Object.freeze({ status: true, code: 0, source: "" });

/** The window, and the row that opens it from an error cluster, are of a warning when the status is FALSE; the title does not follow the status changed inside. */
export const explainTitle = ({ status }: ExplainedError): string => (status ? "Explain Error" : "Explain Warning");

/** A cluster with neither error nor warning has nothing to explain: its row is greyed. */
export const hasNothingToExplain = ({ status, code }: ExplainedError): boolean => !status && code === 0;

/** An error cluster's value, a record or a list in cluster order (cluster-values.ts). */
export function errorFromValue(value: unknown): ExplainedError {
  const [status, code, source] = Array.isArray(value) ? value : ["status", "code", "source"].map((name) => (value as Record<string, unknown> | null | undefined)?.[name]);
  return { status: status === true, code: Number(code ?? 0) | 0, source: typeof source === "string" ? source : "" };
}

export const hexDigits = (code: number): string => (hex(code) as string).slice("0x".length);

/** The code typed in decimal, or null when it is not a number of 32 bits. */
export function codeFromDecimal(text: string): number | null {
  const code = Number(text);
  return /^\s*-?\d+\s*$/.test(text) && code === (code | 0) ? code : null;
}

/** The code typed in hexadecimal, or null when it is not one of 32 bits. */
export const codeFromHex = (text: string): number | null => (/^\s*(0x)?[\da-f]{1,8}\s*$/i.test(text) ? parseInt(text, 16) | 0 : null);
