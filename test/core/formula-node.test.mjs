// The Formula Node in a diagram (DT-152): what its measured formulas (formula-node-labview.test.mjs) and the random ones do not show.

import assert from "node:assert/strict";
import { test } from "node:test";
import * as Gr from "../../core/model/graph.ts";
import { compilar } from "../../core/compiler/compiler.ts";
import { formulaProgram } from "../../core/model/formula/formula.ts";
import { ErrorOvi, aTexto, leer } from "../../core/model/ovi-format.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const terminals = (names) => names.map((name, index) => ({ name, at: index * 20 }));
const formula = (text, inputs = [], outputs = []) => ({ formula: { text, inputs: terminals(inputs), outputs: terminals(outputs) } });
const ROW = { array: "number" };

async function run(vi, values = {}, options = {}) {
  const compiled = compilar(vi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const nameOf = Object.fromEntries(Object.entries(vi.id).map(([name, id]) => [id, name]));
  const written = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([name, value]) => [vi.id[name], value])), options);
  return Object.fromEntries(Object.entries(written).map(([id, value]) => [nameOf[id], value]));
}

test("an array changed by the text is the node's own: what is wired elsewhere keeps its values", async () => {
  const vi = buildOVI(CAT, (b) => {
    b.node("row", "arr-control", { type: ROW });
    b.node("formula", "formula-node", formula("x[0]=x[0]+x[1];", ["x"], ["x"]));
    b.wire("row.result", "formula.input-0");
    for (const [name, from] of [["same", "row.result"], ["changed", "formula.output-0"]]) {
      b.node(name, "arr-indicator", { type: ROW });
      b.wire(from, `${name}.value`);
    }
  });
  const shown = await run(vi, { row: [1, 2, 3] });
  assert.deepEqual([shown.same, shown.changed], [[1, 2, 3], [3, 2, 3]]);
});

test("a formula that computes over a wired array, of one and of two dimensions, or of none", async () => {
  const total = "int32 i, j; for (i = 0; i < sizeOfDim(m, 0); i++) for (j = 0; j < sizeOfDim(m, 1); j++) total += m[i][j]; for (i = 0; i < sizeOfDim(v, 0); i++) total += v[i]*v[i];";
  const vi = buildOVI(CAT, (b) => {
    b.node("matrix", "arr-control", { type: { array: "i32", dims: 2 } });
    b.node("vector", "arr-control", { type: ROW });
    b.node("formula", "formula-node", formula(total, ["m", "v"], ["total"]));
    b.wire("matrix.result", "formula.input-0");
    b.wire("vector.result", "formula.input-1");
    b.node("total", "indicator");
    b.wire("formula.output-0", "total.value");
  });
  assert.equal((await run(vi, { matrix: [[1, 2, 3], [4, 5, 6]], vector: [0.5, 2] })).total, 25.25);
  assert.equal((await run(vi, { matrix: [], vector: [] })).total, 0);
});

test("an array that does not go out lasts from one Run to the next while the OVI is loaded; one that goes out starts from zeros", async () => {
  const vi = buildOVI(CAT, (b) => {
    b.node("formula", "formula-node", formula("float64 kept[2]; kept[0]+=1; seen=kept[0]; float64 row[2]; row[1]+=1; int32 grid[2][2]; grid[1][0]+=3;", [], ["seen", "row", "grid"]));
    b.node("seen", "indicator");
    b.node("row", "arr-indicator", { type: ROW });
    b.node("grid", "arr-indicator", { type: { array: "i32", dims: 2 } });
    ["seen", "row", "grid"].forEach((name, index) => b.wire(`formula.output-${index}`, `${name}.value`));
  });
  const compiled = compilar(vi.g, CAT);
  const estado = {};
  for (const seen of [1, 2, 3]) {
    const written = await ejecutar(compiled, {}, { estado });
    assert.deepEqual([written[vi.id.seen], written[vi.id.row], written[vi.id.grid]], [seen, [0, 1], [[0, 0], [3, 0]]]);
  }
});

/** The outputs `names` of a formula with no inputs, each an I32 or a DBL as it is declared. */
async function resultsOf(text, names) {
  const vi = buildOVI(CAT, (b) => {
    b.node("formula", "formula-node", formula(text, [], names));
    names.forEach((name, index) => { b.node(name, "indicator"); b.wire(`formula.output-${index}`, `${name}.value`); });
  });
  const shown = await run(vi);
  return names.map((name) => shown[name]);
}

test("whole numbers are computed in 64 bits only while a DBL would hold them exactly", async () => {
  const declared = "int32 a=2147483647; int16 b=32767; int8 c=127; int32 y;";
  // The product has 53 bits and more: LabVIEW computes it in DBL, which rounds it, and so must the quick way.
  const rounded = (2147483647 * 32767 * 127 * 3 + 2) % 1000;
  assert.notEqual(BigInt(rounded), (2147483647n * 32767n * 127n * 3n + 2n) % 1000n, "the case tells one from the other");
  assert.deepEqual(await resultsOf(`${declared} y=(a*b*c*3+2)%1000;`, ["y"]), [rounded]);
});

test("a shift to the left by 32 or more is 0, by 64 too; continue goes on to a for's step", async () => {
  assert.deepEqual(await resultsOf("y=1<<64; z=1<<96;", ["y", "z"]), [0, 0]);
  assert.deepEqual(await resultsOf("int32 i; for(i=0;i<5;i++){ if(i==2) continue; y+=i; }", ["y"]), [8]);
});

const FOREVER = () => buildOVI(CAT, (b) => {
  b.node("formula", "formula-node", formula("while (1) y++;", [], ["y"]));
  b.node("other", "const", { value: 4 });
  b.node("beside", "indicator");
  b.wire("other.result", "beside.value");
});

test("a loop with no end yields: what is beside it runs, and Abort stops it", { timeout: 20_000 }, async () => {
  const vi = FOREVER();
  const compiled = compilar(vi.g, CAT);
  const abort = new AbortController();
  const seen = [];
  // The indicator beside it is written once the loop gives up its turn; then the operator presses Abort.
  const running = ejecutar(compiled, {}, { host: createVirtualHost(), senal: abort.signal, alEscribir: (node, value) => { seen.push([node, value]); abort.abort(); } });
  await assert.rejects(running, (error) => error.abortado === true || /abort/i.test(error.message));
  assert.deepEqual(seen, [[vi.id.beside, 4]]);
});

const faultOf = (text, inputs = [], outputs = ["y"]) => formulaProgram(text, inputs.map((name) => ({ name, type: "number" })), outputs).fault;

test("a fault says its line, with the place marked as LabVIEW marks it", () => {
  for (const [text, line, lineText] of [
    ["y=1", 1, "y=1#"], ["y=(1+2;", 1, "y=(1+2#;"], ["y=q+1;", 1, "y=#q+1;"], ["y=1;\nbreak;", 2, "#break;"], ["int32 a=1;\ny=a;\nz=a+;", 3, "z=a+#;"], ["y=foo(2);", 1, "y=#foo(2);"],
  ]) {
    const fault = faultOf(text);
    assert.deepEqual([fault.line, fault.lineText], [line, lineText], fault.message);
  }
  assert.equal(faultOf("y=1;"), undefined);
});

test("a terminal needs a name of its own that the language does not use", () => {
  for (const [inputs, outputs] of [[[""], []], [["x", "x"], []], [[], ["y", "y"]], [["sin"], []], [["año"], []], [["2x"], []], [["int32"], []]]) assert.ok(faultOf("", inputs, outputs), JSON.stringify([inputs, outputs]));
  assert.equal(faultOf("", ["x", "X"], ["x"]), undefined, "an input and an output may share one, and upper case is another name");
});

test("a text nested too deep is refused with words, not with JavaScript's error", () => {
  assert.match(faultOf(`y=${"(".repeat(50000)}1${")".repeat(50000)};`).message, /too deep/);
});

test("a fault breaks the OVI, and so do an input with nothing wired and one of another type", () => {
  const brokenOf = (steps) => {
    const vi = buildOVI(CAT, steps);
    return { runs: Gr.ejecutable(vi.g, CAT, Gr.tipos(vi.g, CAT)), errors: compilar(vi.g, CAT).errores };
  };
  const wrong = brokenOf((b) => b.node("formula", "formula-node", formula("y=1", [], ["y"])));
  assert.equal(wrong.runs, false);
  assert.match(wrong.errors[0].motivo, /semicolon is missing.* Line 1: y=1#/);
  assert.equal(brokenOf((b) => b.node("formula", "formula-node", formula("y=1;", [], ["y"]))).runs, true, "an output with nothing wired is fine");
  assert.equal(brokenOf((b) => b.node("formula", "formula-node", formula("y=x;", ["x"], ["y"]))).runs, false);
  assert.equal(brokenOf((b) => { b.node("text", "str-const", { value: "a" }); b.node("formula", "formula-node", formula("y=1;", ["x"], ["y"])); b.wire("text.result", "formula.input-0"); }).runs, false);
});

test("the file keeps the text and the terminals, and refuses what is not one", () => {
  const vi = buildOVI(CAT, (b) => { b.node("x", "control"); b.node("formula", "formula-node", formula("// half\ny = x / 2;\n", ["x"], ["y"])); b.wire("x.result", "formula.input-0"); });
  const text = aTexto(vi.g, CAT);
  assert.equal(aTexto(leer(text, CAT), CAT), text);
  const file = JSON.parse(text);
  const node = file["block-diagram"].nodes.find(({ type }) => type === "formula-node");
  assert.deepEqual(node.config.formula, { text: "// half\ny = x / 2;\n", inputs: [{ name: "x", at: 0 }], outputs: [{ name: "y", at: 0 }] });
  delete node.config.formula.outputs;
  assert.throws(() => leer(JSON.stringify(file), CAT), ErrorOvi);
});
