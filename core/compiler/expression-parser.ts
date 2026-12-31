// The expression of an Expression Node: a formula of one variable, as "x*2+1" or "sqrt(a)**2", parsed to a tree that the compiler emits.
//
// Its syntax is that of LabVIEW's Formula Node, which is C's, checked in LabVIEW 2026 Q3 (labview-captures/expresion/):
// - `**` is the power, from the right and tighter than a minus before it: -x**2 = -(x**2) and x**3**2 = x**9.
// - `^` is the bitwise exclusive or, looser than + and -, and only for integers: with a DBL, LabVIEW says "Integer type required".
// - `%` is the truncated remainder, as C's fmod (-2.5 % 2 = -0.5).
// - Numbers with decimals and an exponent. The constant `pi`.
// - The functions of FUNCIONES, with their number of arguments.
// Not done: the comma as an operator, comparisons, logic, shifts and `sizeOfDim`, which waits for arrays.
//
// A pure module: the compiler, the runtime and the editor use it.

import type { Opcode } from "./wasm-encoder.ts";

/** A binary operator of the expression. */
export type BinaryOperator = "+" | "-" | "*" | "/" | "%" | "**" | "^";

/** An expression's tree: a number, the variable, an operation, a negation or a function's call. */
export type ExpressionTree =
  | { n: number }
  | { var: string }
  | { op: BinaryOperator; a: ExpressionTree; b: ExpressionTree }
  | { neg: true; a: ExpressionTree }
  | { fn: FunctionName; args: ExpressionTree[] };

/** A function of the Expression Node: its arguments and how it is computed (see FUNCIONES). */
export interface ExpressionFunction {
  args: number;
  wasm?: Opcode;
  module?: string;
}

/** What analizar gives: the tree, its one variable and whether it uses `^`, or why it is not valid. */
export type ParsedExpression = { ast: ExpressionTree; variable: string | null; xor: boolean; error?: undefined } | { error: string; ast?: undefined; variable?: undefined; xor?: undefined };

/** A token: a number, a name or an operator. */
type Token = { t: "num"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

/**
 * The functions of the Expression Node's context help, with their number of arguments. `wasm` is the instruction that
 * computes one; `module` names a function every module carries (rand's generator, numeric-functions.ts); without either
 * the runtime library computes it inside the module, correctly rounded (`fn_<name>`,
 * native/solder-library/src/math_exports.rs, DT-123). Measured in LabVIEW: sinc(x) = sin(x)/x; int rounds to even; intrz
 * truncates; mod and rem both truncate, as `%`; getexp and getman split in base 2 (-2.5 → 1 and -1.25).
 */
export const FUNCIONES = {
  abs: { args: 1, wasm: "f64.abs" },
  acos: { args: 1 },
  acosh: { args: 1 },
  asin: { args: 1 },
  asinh: { args: 1 },
  atan: { args: 1 },
  atanh: { args: 1 },
  ceil: { args: 1, wasm: "f64.ceil" },
  cos: { args: 1 },
  cosh: { args: 1 },
  cot: { args: 1 },
  csc: { args: 1 },
  exp: { args: 1 },
  expm1: { args: 1 },
  floor: { args: 1, wasm: "f64.floor" },
  getexp: { args: 1 },
  getman: { args: 1 },
  int: { args: 1, wasm: "f64.nearest" },
  intrz: { args: 1, wasm: "f64.trunc" },
  ln: { args: 1 },
  lnp1: { args: 1 },
  log: { args: 1 },
  log2: { args: 1 },
  max: { args: 2, wasm: "f64.max" },
  min: { args: 2, wasm: "f64.min" },
  mod: { args: 2 },
  rand: { args: 0, module: "random_number" },
  rem: { args: 2 },
  sec: { args: 1 },
  sign: { args: 1 },
  sin: { args: 1 },
  sinc: { args: 1 },
  sinh: { args: 1 },
  sqrt: { args: 1, wasm: "f64.sqrt" },
  tan: { args: 1 },
  tanh: { args: 1 },
} satisfies Record<string, ExpressionFunction>;

/** The name of a function of the Expression Node. */
export type FunctionName = keyof typeof FUNCIONES;

const isFunctionName = (name: string): name is FunctionName => Object.hasOwn(FUNCIONES, name);

/** Those of the help that cannot be used yet, with the reason. */
const PENDING_FUNCTIONS: Record<string, string> = { sizeOfDim: "waits for arrays" };

const CONSTANTS: Record<string, number> = { pi: Math.PI };

/**
 * How many parentheses, calls, signs and powers may be open at once. Each one is a level of recursion here and in the
 * compiler, so without a limit the stack of whoever calls would decide it (issue #10). The limit is Solder's own,
 * the one clang puts on brackets; LabVIEW's is not measured. A sum or a product of any length nests nothing.
 */
const DEEPEST_NESTING = 256;

function tokensOf(text: string): Token[] {
  const tokens: Token[] = [];
  const pattern = /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|([A-Za-z_]\w*)|(\*\*|.))/gy;
  for (const [, number, name, operator] of text.matchAll(pattern)) {
    if (number !== undefined) tokens.push({ t: "num", v: Number(number) });
    else if (name !== undefined) tokens.push({ t: "id", v: name });
    else if (operator.trim()) tokens.push({ t: "op", v: operator });
  }
  return tokens;
}

/** The expression `text` as a tree, with the name of its one variable (null when it has none) and whether it uses `^`; or why it is not valid. */
export function analizar(text: string): ParsedExpression {
  if (!text.trim()) return { error: "the expression is empty" };
  try {
    return new ExpressionReader(tokensOf(text)).whole();
  } catch (error) {
    return { error: (error as Error).message };
  }
}

/** Reads the tokens by recursive descent, a method for each precedence, from the loosest to the tightest. */
class ExpressionReader {
  private readonly tokens: Token[];
  private position = 0;
  private nesting = 0;
  private variable: string | null = null;
  private usesXor = false;
  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  whole(): ParsedExpression {
    const ast = this.exclusiveOr();
    if (this.position < this.tokens.length) throw new Error(`unexpected "${this.tokens[this.position].v}"`);
    return { ast, variable: this.variable, xor: this.usesXor };
  }

  /** Takes the next token if it is one of `operators`. */
  private accept<Operator extends string>(...operators: Operator[]): Operator | null {
    const next = this.tokens[this.position];
    const found = next?.t === "op" ? operators.find((operator) => operator === next.v) : undefined;
    if (found === undefined) return null;
    this.position++;
    return found;
  }

  private closeParenthesis(): void {
    if (!this.accept(")")) throw new Error("a closing parenthesis is missing");
  }

  /** What `read` gives, one level deeper. */
  private nested(read: () => ExpressionTree): ExpressionTree {
    if (++this.nesting > DEEPEST_NESTING) throw new Error(`it is nested too deep, more than ${DEEPEST_NESTING} levels`);
    const tree = read();
    this.nesting--;
    return tree;
  }

  /** Operands of `operand` with any of `operators` between, from the left. */
  private leftToRight(operand: () => ExpressionTree, ...operators: BinaryOperator[]): ExpressionTree {
    let tree = operand();
    for (let op = this.accept(...operators); op; op = this.accept(...operators)) tree = { op, a: tree, b: operand() };
    return tree;
  }

  private exclusiveOr(): ExpressionTree {
    const sum = () => this.leftToRight(product, "+", "-");
    const product = () => this.leftToRight(() => this.signed(), "*", "/", "%");
    const tree = this.leftToRight(sum, "^");
    this.usesXor ||= "op" in tree && tree.op === "^";
    return tree;
  }

  private signed(): ExpressionTree {
    const sign = this.accept("-", "+");
    if (!sign) return this.power();
    const operand = this.nested(() => this.signed());
    return sign === "-" ? { neg: true, a: operand } : operand;
  }

  /** From the right, and the exponent may have a sign. */
  private power(): ExpressionTree {
    const base = this.atom();
    return this.accept("**") ? { op: "**", a: base, b: this.nested(() => this.signed()) } : base;
  }

  private atom(): ExpressionTree {
    const token = this.tokens[this.position++];
    if (!token) throw new Error("the expression ends too early");
    if (token.t === "num") return { n: token.v };
    if (token.t === "id") return this.accept("(") ? this.call(token.v) : this.named(token.v);
    if (token.v !== "(") throw new Error(`unexpected "${token.v}"`);
    const inside = this.nested(() => this.exclusiveOr());
    this.closeParenthesis();
    return inside;
  }

  private named(name: string): ExpressionTree {
    if (Object.hasOwn(CONSTANTS, name)) return { n: CONSTANTS[name] };
    if (this.variable !== null && this.variable !== name) throw new Error(`only one variable is allowed: "${this.variable}" and "${name}"`);
    this.variable = name;
    return { var: name };
  }

  /** The call of `name`, its opening parenthesis already taken. */
  private call(name: string): ExpressionTree {
    if (Object.hasOwn(PENDING_FUNCTIONS, name)) throw new Error(`the function "${name}" ${PENDING_FUNCTIONS[name]}`);
    if (!isFunctionName(name)) throw new Error(`the function "${name}" does not exist`);
    const args: ExpressionTree[] = [];
    if (!this.accept(")")) {
      do args.push(this.nested(() => this.exclusiveOr()));
      while (this.accept(","));
      this.closeParenthesis();
    }
    const taken = FUNCIONES[name].args;
    if (args.length !== taken) throw new Error(`"${name}" takes ${taken} argument${taken === 1 ? "" : "s"}`);
    return { fn: name, args };
  }
}
