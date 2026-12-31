// Random programs of the Formula Node's language (DT-152) and what they must give, for formula-node-properties.test.mjs. Each program is a tree of
// this file's own, printed as text with only the parentheses C's precedences ask for (and some to spare) and evaluated here with JavaScript's
// numbers, never with the product's parser, checker or compiler.
//
// The rules are LabVIEW's (labview-captures/reports/2026-12-24-formula-node-language.md): everything is computed in DBL; an integer expression
// wraps when it is stored in an integer, a floating one is rounded to even and stops at the ends, and so does any initial value.

const INTEGERS = { int8: [8, true], int16: [16, true], int32: [32, true], uInt8: [8, false], uInt16: [16, false], uInt32: [32, false] };
const isIntegerType = (type) => type in INTEGERS;
const TYPES = [...Object.keys(INTEGERS), "float64", "float32"];

// ——— Numbers ———

function roundHalfToEven(value) {
  if (!Number.isFinite(value)) return value;
  const floor = Math.floor(value);
  const fraction = value - floor;
  return fraction < 0.5 || (fraction === 0.5 && floor % 2 === 0) ? floor : floor + 1;
}

const [LEAST_I64, MOST_I64] = [-(2n ** 63n), 2n ** 63n - 1n];

/** A DBL as a whole number of 64 bits, stopped at the ends; NaN as an infinity. */
function whole(value) {
  if (Number.isNaN(value) || value === Infinity) return MOST_I64;
  if (value === -Infinity) return LEAST_I64;
  const exact = BigInt(roundHalfToEven(value));
  return exact > MOST_I64 ? MOST_I64 : exact < LEAST_I64 ? LEAST_I64 : exact;
}

const cut = ([bits, isSigned], value) => Number(isSigned ? BigInt.asIntN(bits, value) : BigInt.asUintN(bits, value));

function stopped([bits, isSigned], value) {
  const [least, most] = isSigned ? [-(2 ** (bits - 1)), 2 ** (bits - 1) - 1] : [0, 2 ** bits - 1];
  return Number.isNaN(value) ? most : Math.min(most, Math.max(least, roundHalfToEven(value))) + 0;
}

/** `value` as a variable of `type` keeps it. */
function stored(type, value, isInteger) {
  if (type === "float64") return value;
  if (type === "float32") return Math.fround(value);
  return isInteger ? cut(INTEGERS[type], whole(value)) : stopped(INTEGERS[type], value);
}

const asBits = (operation) => (a, b) => Number(BigInt.asIntN(64, operation(whole(a), whole(b))));
const truth = (value) => (value ? 1 : 0);
const isTrue = (value) => value !== 0;

/** What a shift works on: a whole number from the least I32 to the largest U32. */
const shiftable = (value) => BigInt(Number.isNaN(value) ? 2 ** 32 - 1 : Math.min(2 ** 32 - 1, Math.max(-(2 ** 31), roundHalfToEven(value))));
const count = (value) => stopped([32, true], value);

/** Each binary operator: how tight it binds, whether it takes whole numbers alone, and what it gives. */
const BINARY = {
  "||": { level: 0, compute: (a, b) => truth(isTrue(a) || isTrue(b)), gives: "integer" },
  "&&": { level: 1, compute: (a, b) => truth(isTrue(a) && isTrue(b)), gives: "integer" },
  "|": { level: 2, whole: true, compute: asBits((a, b) => a | b), gives: "integer" },
  "^": { level: 3, whole: true, compute: asBits((a, b) => a ^ b), gives: "integer" },
  "&": { level: 4, whole: true, compute: asBits((a, b) => a & b), gives: "integer" },
  "==": { level: 5, compute: (a, b) => truth(a === b), gives: "integer" },
  "!=": { level: 5, compute: (a, b) => truth(a !== b), gives: "integer" },
  "<": { level: 6, compute: (a, b) => truth(a < b), gives: "integer" },
  ">=": { level: 6, compute: (a, b) => truth(a >= b), gives: "integer" },
  "<<": { level: 7, whole: true, compute: (a, b) => (count(b) > 31 || count(b) < 0 ? 0 : Number(BigInt.asIntN(32, shiftable(a) << BigInt(count(b))))), gives: "integer" },
  ">>": { level: 7, whole: true, compute: (a, b) => Number(shiftable(a) >> BigInt(count(b) & 31)), gives: "integer" },
  "+": { level: 8, compute: (a, b) => a + b },
  "-": { level: 8, compute: (a, b) => a - b },
  "*": { level: 9, compute: (a, b) => a * b },
  "/": { level: 9, compute: (a, b) => a / b },
  "%": { level: 9, compute: (a, b) => a % b },
};
const UNARY_LEVEL = 10;
const PRIMARY_LEVEL = 12;
const CONDITIONAL_LEVEL = -1;
const ASSIGNMENT_LEVEL = -2;

/** How many arguments, what it gives, and whether that is an integer: always, when its arguments are, or never. */
const FUNCTIONS = {
  floor: [1, Math.floor, "always"], ceil: [1, Math.ceil, "always"], intrz: [1, Math.trunc, "always"], sqrt: [1, Math.sqrt],
  abs: [1, Math.abs, "kept"], max: [2, (a, b) => (b > a ? b : a), "kept"], min: [2, (a, b) => (b < a ? b : a), "kept"],
};

// ——— The program ———

/** A whole number from `least` to `most`, both included. */
const between = (random, least, most) => least + random.below(most - least + 1);

/** What a random program is made with. */
class Maker {
  constructor(random) {
    this.random = random;
    this.names = 0;
    /** The variables in sight, `{ name, type, size, isCounter }`. */
    this.scopes = [[]];
  }
  chance(share) {
    return this.random.chance(share);
  }
  visible(wanted) {
    const seen = new Set();
    // The innermost of each name only: names are never reused here, so all of them.
    return this.scopes.flat().filter((variable) => wanted(variable) && !seen.has(variable.name) && seen.add(variable.name));
  }
  declare(type, extra = {}) {
    const variable = { name: `v${this.names++}`, type, ...extra };
    this.scopes.at(-1).push(variable);
    return variable;
  }

  number() {
    const value = this.random.pick([0, 1, 2, 3, 7, 100, 255, 32767, 2147483647, 0.5, 1.5, 2.5, 1e10, 3.25]);
    return { kind: "number", value, isInteger: Number.isInteger(value) && value < 1e10, text: value === 1e10 ? "1e10" : String(value) };
  }
  read(wantsInteger) {
    const found = this.visible((variable) => !wantsInteger || isIntegerType(variable.type));
    if (!found.length) return this.wholeNumber();
    const variable = this.random.pick(found);
    return { kind: "read", variable, index: variable.size ? this.index(variable) : null, isInteger: isIntegerType(variable.type) };
  }
  wholeNumber() {
    const value = this.random.pick([0, 1, 2, 5, 31, 200]);
    return { kind: "number", value, isInteger: true, text: String(value) };
  }
  /** An index, now and then out of the array. */
  index(array) {
    if (this.chance(0.4)) return { kind: "number", value: between(this.random, 0, array.size), isInteger: true, text: null };
    return this.expression(1, true);
  }

  expression(depth, wantsInteger = false) {
    if (depth <= 0 || this.chance(0.2)) return this.chance(0.4) ? (wantsInteger ? this.wholeNumber() : this.number()) : this.read(wantsInteger);
    const choice = this.random.below(1000) / 1000;
    if (choice < 0.55) return this.binary(depth, wantsInteger);
    if (choice < 0.7) {
      const operator = this.random.pick(["-", "!", "+"]);
      const operand = this.expression(depth - 1, wantsInteger && operator !== "!");
      return { kind: "unary", operator, operand, isInteger: operator === "!" || operand.isInteger };
    }
    if (choice < 0.8) {
      const [condition, whenTrue, whenFalse] = [this.expression(depth - 1), this.expression(depth - 1, wantsInteger), this.expression(depth - 1, wantsInteger)];
      return { kind: "conditional", condition, whenTrue, whenFalse, isInteger: whenTrue.isInteger };
    }
    if (choice < 0.9) return this.call(depth, wantsInteger);
    return this.change(depth, wantsInteger);
  }
  binary(depth, wantsInteger) {
    const operator = this.random.pick(Object.keys(BINARY));
    const rule = BINARY[operator];
    const operandsInteger = rule.whole || (wantsInteger && rule.gives !== "integer");
    const [left, right] = [this.expression(depth - 1, operandsInteger), this.expression(depth - 1, operandsInteger)];
    return { kind: "binary", operator, left, right, isInteger: rule.gives === "integer" || (left.isInteger && right.isInteger) };
  }
  call(depth, wantsInteger) {
    const name = this.random.pick(Object.keys(FUNCTIONS).filter((candidate) => !wantsInteger || FUNCTIONS[candidate][2]));
    const [count, , isWhole] = FUNCTIONS[name];
    const given = Array.from({ length: count }, () => this.expression(depth - 1, wantsInteger && isWhole === "kept"));
    return { kind: "call", name, given, isInteger: isWhole === "always" || (isWhole === "kept" && given.every((argument) => argument.isInteger)) };
  }
  /** An assignment, plain or with an operator, or a ++, on a variable no loop counts with. */
  change(depth, wantsInteger = false) {
    const found = this.visible((variable) => !variable.isCounter && (!wantsInteger || isIntegerType(variable.type)));
    if (!found.length) return this.read(wantsInteger);
    const variable = this.random.pick(found);
    const index = variable.size ? this.index(variable) : null;
    const isIntegerVariable = isIntegerType(variable.type);
    if (isIntegerVariable && this.chance(0.3)) return { kind: "step", variable, index, by: this.random.pick([1, -1]), isPrefix: this.chance(0.5), isInteger: true };
    const operator = this.chance(0.4) ? this.random.pick(["+", "-", "*", "/", "%"].concat(isIntegerVariable ? ["&", "|", "^"] : [])) : null;
    const value = this.expression(depth - 1, wantsInteger || !!(operator && BINARY[operator].whole));
    const isInteger = operator ? BINARY[operator].gives === "integer" || (isIntegerVariable && value.isInteger) : value.isInteger;
    return { kind: "assignment", variable, index, operator, value, isInteger };
  }

  statements(count, depth, inLoop) {
    return Array.from({ length: count }, () => this.statement(depth, inLoop));
  }
  block(depth, inLoop) {
    this.scopes.push([]);
    const body = this.statements(between(this.random, 1, 3), depth, inLoop);
    this.scopes.pop();
    return { kind: "block", body };
  }
  statement(depth, inLoop) {
    const choice = this.random.below(1000) / 1000;
    if (depth <= 0 || choice < 0.45) return { kind: "expression", expression: this.change(3) };
    if (choice < 0.6) return this.declaration();
    if (choice < 0.75) return { kind: "if", condition: this.expression(2), then: this.block(depth - 1, inLoop), otherwise: this.chance(0.5) ? this.block(depth - 1, inLoop) : null };
    if (choice < 0.85) return this.switch(depth);
    if (inLoop && choice < 0.9) return { kind: "if", condition: this.expression(2), then: { kind: this.random.pick(["break", "continue"]) }, otherwise: null };
    return this.loop(depth);
  }
  declaration() {
    const type = this.random.pick(TYPES);
    const initial = this.expression(2);
    return { kind: "declaration", variable: this.declare(type), initial };
  }
  /** A loop that a counter of its own ends, whatever its body does. */
  loop(depth) {
    const counter = this.declare("int32", { isCounter: true });
    const turns = between(this.random, 0, 5);
    const kind = this.random.pick(["for", "while", "do"]);
    return { kind, counter, turns, body: this.block(depth - 1, true) };
  }
  switch(depth) {
    const values = [0, 1, 2, 3].filter(() => this.chance(0.6));
    const places = values.map((value) => ({ value })).concat(this.chance(0.6) || !values.length ? [{ isDefault: true }] : []);
    places.sort(() => (this.chance(0.5) ? 1 : -1));
    this.scopes.push([]);
    const cases = places.map((label) => ({ ...label, body: [{ kind: "expression", expression: this.change(2) }], breaks: this.chance(0.6) }));
    this.scopes.pop();
    return { kind: "switch", selector: { kind: "binary", operator: "%", left: this.expression(1), right: { kind: "number", value: 4, isInteger: true, text: "4" }, isInteger: false }, cases };
  }
}

/** A random program: its text, and the variables of its outermost block, which are its outputs, `{ name, type, size }`. */
export function randomFormula(random) {
  const maker = new Maker(random);
  const start = Array.from({ length: between(random, 2, 5) }, () => maker.declaration());
  const arrays = Array.from({ length: between(random, 0, 2) }, () => ({ kind: "array", variable: maker.declare(random.pick(TYPES), { size: between(random, 1, 5) }) }));
  const statements = [...start, ...arrays, ...maker.statements(between(random, 3, 8), 3, false)];
  const outputs = maker.scopes[0];
  return { text: textOf(statements), outputs, expected: () => run(statements, outputs) };
}

// ——— The text ———

const textOf = (statements) => statements.map((statement) => `${printed(statement)}\n`).join("");
const target = ({ variable, index }) => (index ? `${variable.name}[${expressionText(index, ASSIGNMENT_LEVEL)}]` : variable.name);

function printed(statement) {
  switch (statement.kind) {
    case "expression": return `${expressionText(statement.expression, ASSIGNMENT_LEVEL)};`;
    case "declaration": return `${statement.variable.type} ${statement.variable.name} = ${expressionText(statement.initial, ASSIGNMENT_LEVEL)};`;
    case "array": return `${statement.variable.type} ${statement.variable.name}[${statement.variable.size}];`;
    case "block": return `{ ${statement.body.map(printed).join(" ")} }`;
    case "if": return `if (${expressionText(statement.condition, ASSIGNMENT_LEVEL)}) ${printed(statement.then)}${statement.otherwise ? ` else ${printed(statement.otherwise)}` : ""}`;
    case "break": case "continue": return `${statement.kind};`;
    case "for": return `int32 ${statement.counter.name}; for (${statement.counter.name} = 0; ${statement.counter.name} < ${statement.turns}; ${statement.counter.name}++) ${printed(statement.body)}`;
    case "while": return `int32 ${statement.counter.name} = 0; while (${statement.counter.name}++ < ${statement.turns}) ${printed(statement.body)}`;
    case "do": return `int32 ${statement.counter.name} = 0; do ${printed(statement.body)} while (++${statement.counter.name} < ${statement.turns});`;
    case "switch": return `switch (${expressionText(statement.selector, ASSIGNMENT_LEVEL)}) { ${statement.cases.map((one) => `${one.isDefault ? "default" : `case ${one.value}`}: ${one.body.map(printed).join(" ")}${one.breaks ? " break;" : ""}`).join(" ")} }`;
  }
}

/** The expression as text, in parentheses when it binds looser than `level`. */
function expressionText(expression, level) {
  const [text, own] = textAndLevel(expression);
  return own < level ? `(${text})` : text;
}

function textAndLevel(expression) {
  switch (expression.kind) {
    case "number": return [expression.text ?? String(expression.value), PRIMARY_LEVEL];
    case "read": return [target(expression), PRIMARY_LEVEL];
    // A space, so that - -x is not a --.
    case "unary": return [`${expression.operator} ${expressionText(expression.operand, UNARY_LEVEL)}`, UNARY_LEVEL];
    case "step": {
      const sign = expression.by > 0 ? "++" : "--";
      return expression.isPrefix ? [`${sign}${target(expression)}`, UNARY_LEVEL] : [`${target(expression)}${sign}`, PRIMARY_LEVEL];
    }
    case "binary": {
      const { level } = BINARY[expression.operator];
      return [`${expressionText(expression.left, level)} ${expression.operator} ${expressionText(expression.right, level + 1)}`, level];
    }
    case "conditional": return [`${expressionText(expression.condition, 0)} ? ${expressionText(expression.whenTrue, ASSIGNMENT_LEVEL)} : ${expressionText(expression.whenFalse, CONDITIONAL_LEVEL)}`, CONDITIONAL_LEVEL];
    case "call": return [`${expression.name}(${expression.given.map((argument) => expressionText(argument, ASSIGNMENT_LEVEL)).join(", ")})`, PRIMARY_LEVEL];
    case "assignment": return [`${target(expression)} ${expression.operator ?? ""}= ${expressionText(expression.value, ASSIGNMENT_LEVEL)}`, ASSIGNMENT_LEVEL];
  }
}

// ——— What it gives ———

const [BREAK, CONTINUE] = ["break", "continue"];

/** The outputs' values after the program: a number, or an array's elements. */
function run(statements, outputs) {
  const memory = new Map();
  const machine = createMachine(memory);
  machine.all(statements);
  return outputs.map((variable) => memory.get(variable));
}

function createMachine(memory) {
  /** Where a place is, its index computed once. */
  function placeOf({ variable, index }) {
    if (!index) return { get: () => memory.get(variable), set: (value) => memory.set(variable, value) };
    const at = stopped([32, true], value(index));
    const elements = memory.get(variable);
    return { get: () => elements[at] ?? 0, set: (given) => { if (at >= 0 && at < elements.length) elements[at] = given; } };
  }

  function value(expression) {
    switch (expression.kind) {
      case "number": return expression.value;
      case "read": return placeOf(expression).get();
      case "unary": {
        const operand = value(expression.operand);
        return expression.operator === "-" ? -operand : expression.operator === "!" ? truth(!isTrue(operand)) : operand;
      }
      case "binary": {
        const left = value(expression.left);
        return BINARY[expression.operator].compute(left, value(expression.right));
      }
      case "conditional": return isTrue(value(expression.condition)) ? value(expression.whenTrue) : value(expression.whenFalse);
      case "call": return FUNCTIONS[expression.name][1](...expression.given.map(value));
      case "step": {
        const place = placeOf(expression);
        const before = place.get();
        place.set(stored(expression.variable.type, before + expression.by, true));
        return expression.isPrefix ? before + expression.by : before;
      }
      case "assignment": {
        const place = placeOf(expression);
        const before = expression.operator ? place.get() : 0;
        const given = value(expression.value);
        const result = expression.operator ? BINARY[expression.operator].compute(before, given) : given;
        place.set(stored(expression.variable.type, result, expression.isInteger));
        return result;
      }
    }
  }

  /** Runs statements until one leaves; gives what it leaves by, if any. */
  function all(statements) {
    for (const statement of statements) {
      const left = one(statement);
      if (left) return left;
    }
    return null;
  }

  function loop({ kind, counter, turns, body }) {
    let turn = 0;
    const ends = () => memory.set(counter, kind === "for" ? turn : kind === "while" ? turn + 1 : turn);
    memory.set(counter, 0);
    if (kind === "do") {
      do {
        memory.set(counter, turn);
        if (one(body) === BREAK) return;
        turn++;
        memory.set(counter, turn);
      } while (turn < turns);
      return;
    }
    for (; turn < turns; turn++) {
      memory.set(counter, kind === "for" ? turn : turn + 1);
      if (one(body) === BREAK) return;
    }
    ends();
  }

  function one(statement) {
    switch (statement.kind) {
      case "expression": return void value(statement.expression);
      case "declaration": return void memory.set(statement.variable, stored(statement.variable.type, value(statement.initial), false));
      case "array": return void memory.set(statement.variable, Array(statement.variable.size).fill(0));
      case "block": return all(statement.body);
      case "if": return isTrue(value(statement.condition)) ? one(statement.then) : statement.otherwise && one(statement.otherwise);
      case "break": return BREAK;
      case "continue": return CONTINUE;
      case "switch": return chosen(statement);
      default: return void loop(statement);
    }
  }

  function chosen({ selector, cases }) {
    const given = value(selector);
    const found = cases.findIndex((candidate) => !candidate.isDefault && candidate.value === given);
    const from = found >= 0 ? found : cases.findIndex((candidate) => candidate.isDefault);
    if (from < 0) return null;
    for (const { body, breaks } of cases.slice(from)) {
      const left = all(body);
      if (left) return left;
      if (breaks) return null;
    }
    return null;
  }
  return { all };
}
