// The performance comparison of DT-113 stage 0: the same four programs on V8 and on wasmtime, and the numbers
// LabVIEW 2026 Q3 gives for the same diagrams (measured in the virtual machine, written below by hand). Each program
// is a For Loop whose count is a constant, run once to warm up (and compile) and then `RUNS` times; the best time of
// a Run is reported, and the time of one iteration from it. `--write <folder>` saves the four OVIs as `.ovi`, which is
// what the LabVIEW VIs are built from. `--json` prints the results as JSON.

import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

import { compilar } from "../core/compiler/compiler.mjs";
import { ejecutar } from "../core/runtime/runtime.mjs";
import { aTexto } from "../core/model/qvi-format.mjs";
import { CAT, buildOVI } from "../test/helpers.mjs";

const RUNS = 5;

/** A For Loop of `count` turns with `body` inside; `name` names the loop for the builder. */
const forLoop = (b, count) => {
  b.loop("loop", "for-loop");
  b.node("count", "const", { value: count, type: "i32" });
  b.wire("count.result", "loop:N.count");
};

/** Σ i² in DBL over 10⁷ turns, through a shift register: arithmetic only, no import is called. */
const COMPUTE_TURNS = 10_000_000;
const computeLoop = () =>
  buildOVI(CAT, (b) => {
    forLoop(b, COMPUTE_TURNS);
    b.shiftRegister("sum", "loop");
    b.node("zero", "const", { value: 0 });
    b.node("toDouble", "to-double-precision-float", null, "loop");
    b.node("square", "mul", null, "loop");
    b.node("add", "add", null, "loop");
    b.node("total", "indicator");
    b.wire("zero.result", "sum.left.init");
    b.wire("loop:i.i", "toDouble.number");
    b.wire("toDouble.result", "square.a");
    b.wire("toDouble.result", "square.b");
    b.wire("sum.left.value", "add.a");
    b.wire("square.result", "add.b");
    b.wire("add.result", "sum.right.value");
    b.wire("sum.right.result", "total.value");
  });

/** 10⁵ numbers to decimal strings, their lengths gathered into an array, sorted and summed: strings and arrays. */
const STRING_TURNS = 100_000;
const stringsAndArrays = () =>
  buildOVI(CAT, (b) => {
    forLoop(b, STRING_TURNS);
    b.node("text", "number-to-decimal-string", null, "loop");
    b.node("length", "string-length", null, "loop");
    b.node("sort", "sort-1d-array");
    b.node("sum", "add-array-elements");
    b.node("total", "indicator");
    b.wire("loop:i.i", "text.number");
    b.wire("text.decimal-integer-string", "length.string");
    // Crossing the For Loop's border makes an indexing tunnel, as LabVIEW does.
    b.wire("length.length", "sort.array");
    b.wire("sort.result", "sum.numeric-array");
    b.wire("sum.sum", "total.value");
  });

/** 10⁴ writes of Value through a Property Node to an indicator nothing else wires. */
const VALUE_TURNS = 10_000;
const valueWrites = () =>
  buildOVI(CAT, (b) => {
    b.node("shown", "indicator", { type: "i32" });
    forLoop(b, VALUE_TURNS);
    b.node("node", "property-node", { class: "Numeric", link: b.nodeName("shown"), rows: [{ property: "Value", write: true }] }, "loop");
    b.wire("loop:i.i", "node.row-0");
  });

/** 10⁵ points written to a Waveform Chart of the default history (1024). */
const CHART_TURNS = 100_000;
const chartUpdates = () =>
  buildOVI(CAT, (b) => {
    forLoop(b, CHART_TURNS);
    b.node("toDouble", "to-double-precision-float", null, "loop");
    b.node("chart", "waveform-chart", null, "loop");
    b.wire("loop:i.i", "toDouble.number");
    b.wire("toDouble.result", "chart.value");
  });

export const PROGRAMS = [
  { name: "compute loop", file: "Compute Loop.ovi", turns: COMPUTE_TURNS, build: computeLoop },
  { name: "strings and arrays", file: "Strings And Arrays.ovi", turns: STRING_TURNS, build: stringsAndArrays },
  { name: "Value writes", file: "Value Writes.ovi", turns: VALUE_TURNS, build: valueWrites },
  { name: "chart updates", file: "Chart Updates.ovi", turns: CHART_TURNS, build: chartUpdates },
];

/** The first Run (compiling included) and the best of `RUNS` more, in milliseconds, of `compiled` on `engine`. */
async function timeRuns(compiled, engine) {
  const timeOne = async () => {
    const started = performance.now();
    await ejecutar(compiled, {}, { engine });
    return performance.now() - started;
  };
  const first = await timeOne();
  const times = [];
  for (let run = 0; run < RUNS; run++) times.push(await timeOne());
  return { first, best: Math.min(...times) };
}

async function benchmark() {
  const results = [];
  for (const program of PROGRAMS) {
    const compiled = compilar(program.build().g, CAT);
    if (compiled.errores) throw new Error(`${program.name}: ${JSON.stringify(compiled.errores)}`);
    for (const engine of ["v8", "wasmtime"]) {
      const { first, best } = await timeRuns(compiled, engine);
      results.push({ program: program.name, engine, firstMs: first, bestMs: best, nsPerTurn: (best * 1e6) / program.turns });
    }
  }
  return results;
}

function writePrograms(folder) {
  mkdirSync(folder, { recursive: true });
  for (const program of PROGRAMS) writeFileSync(path.join(folder, program.file), aTexto(program.build().g, CAT));
}

const format = (number, digits) => number.toFixed(digits).padStart(9);

if (import.meta.url === `file://${process.argv[1]}`) {
  const writeAt = process.argv.indexOf("--write");
  if (writeAt >= 0) writePrograms(process.argv[writeAt + 1]);
  else {
    const results = await benchmark();
    if (process.argv.includes("--json")) console.log(JSON.stringify(results, null, 2));
    else {
      console.log("program              engine     first ms   best ms   ns/turn");
      for (const r of results) console.log(`${r.program.padEnd(20)} ${r.engine.padEnd(9)}${format(r.firstMs, 1)} ${format(r.bestMs, 1)} ${format(r.nsPerTurn, 1)}`);
    }
  }
}
