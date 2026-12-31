// The words of a Formula Node's text (DT-152): numbers, names and signs, without spaces nor comments. What LabVIEW 2026 Q3 takes was
// measured (labview-captures/reports/2026-12-24-formula-node-language.md, "Literals and names").

import { FormulaError } from "./syntax.ts";

export type Token =
  | { kind: "number"; at: number; end: number; value: number; isInteger: boolean }
  | { kind: "name"; at: number; end: number; text: string }
  | { kind: "sign"; at: number; end: number; text: string }
  | { kind: "end"; at: number; end: number; text: "" };

/** A comment with no end takes the rest of the text, with no error (measured). */
const SPACE_OR_COMMENT = /(?:\s+|\/\/[^\n]*|\/\*[^]*?(?:\*\/|$))+/y;
const FLOATING = /(?:\d+\.\d*|\.\d+)(?:[eE][+-]?\d+)?|\d+[eE][+-]?\d+/y;
/** A 0 before other digits makes it octal, so `08` is a 0 and then an 8, which is refused (measured). */
const INTEGER = /0[xX][0-9a-fA-F]+|0[bB][01]+|0[0-7]*|[1-9]\d*/y;
const NAME = /[A-Za-z_]\w*/y;
/** The longest first: `**=` before `**` before `*`. */
const SIGN = /\*\*=|<<=|>>=|\*\*|\+\+|--|<<|>>|<=|>=|==|!=|&&|\|\||\+=|-=|\*=|\/=|%=|&=|\^=|\|=|[-+*/%<>=!~&|^?:;,(){}[\]]/y;

const OCTAL = /^0[0-7]+$/;

/** An integer's value: hexadecimal, binary, octal with a leading 0, or decimal. */
const integerValue = (text: string): number => (OCTAL.test(text) ? Number.parseInt(text, 8) : Number(text));

/** The words of `text`, the last one the end. */
export function tokensOf(text: string): Token[] {
  const tokens: Token[] = [];
  let at = 0;
  const match = (pattern: RegExp): string | null => {
    pattern.lastIndex = at;
    return pattern.exec(text)?.[0] ?? null;
  };
  for (;;) {
    at += match(SPACE_OR_COMMENT)?.length ?? 0;
    if (at >= text.length) return [...tokens, { kind: "end", at, end: at, text: "" }];
    const token = numberAt(match, at) ?? wordAt(match, at);
    if (!token) throw new FormulaError(`The character "${String.fromCodePoint(text.codePointAt(at)!)}" cannot be here.`, at);
    tokens.push(token);
    at = token.end;
  }
}

type Match = (pattern: RegExp) => string | null;

function numberAt(match: Match, at: number): Token | null {
  const floating = match(FLOATING);
  if (floating !== null) return { kind: "number", at, end: at + floating.length, value: Number(floating), isInteger: false };
  const integer = match(INTEGER);
  return integer === null ? null : { kind: "number", at, end: at + integer.length, value: integerValue(integer), isInteger: true };
}

function wordAt(match: Match, at: number): Token | null {
  const name = match(NAME);
  if (name !== null) return { kind: "name", at, end: at + name.length, text: name };
  const sign = match(SIGN);
  return sign === null ? null : { kind: "sign", at, end: at + sign.length, text: sign };
}
