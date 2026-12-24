// The Formula Node against LabVIEW (DT-152): some 650 formulas and what LabVIEW 2026 Q3 for Linux gave for each, to the last bit
// (test/fixtures/formula-node/labview-language.json; labview-captures/reports/2026-12-24-formula-node-language.md).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as Gr from "../../core/model/graph.ts";
import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { esArray } from "../../core/model/types.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const { cases, inALoopOfThree } = JSON.parse(readFileSync(new URL("../fixtures/formula-node/labview-language.json", import.meta.url), "utf8"));

const X_TYPES = { array: { array: "number" }, array2: { array: "number", dims: 2 } };
const controlOf = (type) => (type === "boolean" ? "bool-control" : type === "string" ? "str-control" : esArray(type) ? "arr-control" : "control");
const isWide = (type) => type === "i64" || type === "u64";
const terminals = (names) => names.map((name, index) => ({ name, at: index * 20 }));
const outputsOf = ({ givesBackX }) => (givesBackX ? ["y", "x"] : ["y", "z"]);

/** The OVI of a case: its formula, with x from a control and an indicator on each output. */
function formulaOVI(found) {
  const outputs = outputsOf(found);
  return buildOVI(CAT, (b) => {
    if (found.x) {
      const type = X_TYPES[found.x[0]] ?? found.x[0];
      b.node("x", controlOf(type), { type });
    }
    b.node("formula", "formula-node", { formula: { text: found.text, inputs: terminals(found.x ? ["x"] : []), outputs: terminals(outputs) } });
    if (found.x) b.wire("x.result", "formula.input-0");
  });
}

/** The same OVI with an indicator on each output, of the type the output has. */
function withIndicators(vi, outputs) {
  let { g } = vi;
  const id = { ...vi.id };
  const resolved = Gr.tipos(g, CAT);
  outputs.forEach((name, index) => {
    const type = resolved.salidas.get(`${id.formula}.output-${index}`);
    const placed = Gr.crearNodo(g, CAT, esArray(type) ? "arr-indicator" : "indicator", 300, 0);
    id[`shown ${name}`] = placed.id;
    g = Gr.conectar(Gr.fijarConfig(placed.g, placed.id, { type }), CAT, { nodo: id.formula, puerto: `output-${index}`, dir: "out" }, { nodo: placed.id, puerto: "value", dir: "in" }).g;
  });
  return { g, id, typeOf: (index) => resolved.salidas.get(`${id.formula}.output-${index}`) };
}

const SPECIAL = { Inf: Infinity, "-Inf": -Infinity, NaN: NaN, "-0": -0 };
const measured = (value) => (Array.isArray(value) ? value.map(measured) : typeof value === "string" ? SPECIAL[value] : value);
const elementOf = (type) => (esArray(type) ? type.array : type);

/** Where Solder does not follow LabVIEW, by the text, and why. */
const NOT_FOLLOWED = [
  // LabVIEW gives -8.995005309268079e-95 for & | ^ with a negative operand, 0 in an integer: Solder, the operation on its bits.
  ({ text, shown }) => JSON.stringify(shown ?? null).includes("-8.99500530926") || /-(1|8) ?[&|^]/.test(text),
  // The value of x++ is x, not x + 1 - 1, which is what LabVIEW gives and loses digits (DT-151 §4, the same for the last digit of acosh and asinh).
  ({ text }) => /y=a(\+\+|--);|acosh\(2\); z=asinh\(1\)/.test(text),
  ({ text, x }) => x?.[0] === "i64" && text.startsWith("z=x++"),
  // Random numbers.
  ({ text }) => text.includes("rand()"),
];

const describe = (found) => `${JSON.stringify(found.text)}${found.x ? ` with x = ${found.x[0]} ${JSON.stringify(found.x[1])}` : ""}`;

/** What differs between Solder and LabVIEW for a case, in words; null when nothing does. */
async function differenceOf(found) {
  const outputs = outputsOf(found);
  const vi = withIndicators(formulaOVI(found), outputs);
  const compiled = compilar(vi.g, CAT);
  if (compiled.errores) return found.broken ? null : `${describe(found)} is broken: ${compiled.errores.map(({ motivo }) => motivo).join(" ")}`;
  if (found.broken) return `${describe(found)} runs, and LabVIEW refuses it`;
  const given = found.x && (isWide(found.x[0]) ? BigInt(found.x[1]) : found.x[1]);
  const written = await ejecutar(compiled, found.x ? { [vi.id.x]: given } : {});
  for (const [index, name] of outputs.entries()) {
    const [type, value] = found.shown[name] ?? [];
    if (type === undefined) continue;
    if (elementOf(vi.typeOf(index)) !== type) return `${describe(found)}: ${name} is ${JSON.stringify(vi.typeOf(index))}, not ${type}`;
    const actual = written[vi.id[`shown ${name}`]];
    try {
      assert.deepStrictEqual(actual, measured(value));
    } catch {
      return `${describe(found)}: ${name} is ${JSON.stringify(actual)}${Object.is(actual, -0) ? " (-0)" : ""} ${actual}, not ${JSON.stringify(value)}`;
    }
  }
  return null;
}

test("every formula gives what LabVIEW gave, or is refused as LabVIEW refused it", async () => {
  const differences = [];
  for (const found of cases) {
    if (NOT_FOLLOWED.some((isOne) => isOne(found))) continue;
    try {
      const difference = await differenceOf(found);
      if (difference) differences.push(difference);
    } catch (error) { differences.push(`${describe(found)} throws ${error.stack.split("\n").slice(0, 3).join(" ")}`); }
  }
  assert.deepEqual(differences, []);
});

test("inside a For Loop, scalars start again at each turn and the arrays that do not go out keep what they had", async () => {
  for (const { text, shown } of inALoopOfThree) {
    const usesK = /\bk\b/.test(text);
    const vi = buildOVI(CAT, (b) => {
      b.loop("loop", "for-loop");
      b.node("three", "const", { value: 3, type: "i32" });
      b.wire("three.result", "loop:N.count");
      b.node("formula", "formula-node", { formula: { text, inputs: terminals(usesK ? ["k"] : []), outputs: terminals(["y"]) } }, "loop");
      if (usesK) b.wire("loop:i.i", "formula.input-0");
      b.tunnel("out", "loop", "out");
      b.tunnelMode("out", "indexing");
      b.wire("formula.output-0", "out.x");
      b.node("y", "arr-indicator", { type: { array: "number" } });
      b.wire("out.y", "y.value");
    });
    const compiled = compilar(vi.g, CAT);
    if (shown === "broken") {
      assert.ok(compiled.errores, text);
      continue;
    }
    assert.ok(!compiled.errores, `${text}: ${JSON.stringify(compiled.errores)}`);
    assert.deepEqual((await ejecutar(compiled, {}))[vi.id.y], shown.y[1], text);
  }
});
