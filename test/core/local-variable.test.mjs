// The Local Variable (DT-111), as measured in LabVIEW 2026 Q3 (labview-captures/reports/2026-11-28-local-variable-behavior.md):
// a local reads and writes the very value its control's or indicator's terminal does, on one thread and on a pool.
// Where an order matters, the local and the terminal sit in frames of a Flat Sequence, as in the measured VIs: a
// terminal outside a structure is read before the structure starts.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import Ajv2020 from "ajv/dist/2020.js";

import { aTexto, leer } from "../../core/model/qvi-format.mjs";
import { CAT, buildOVI, callerCatalog, leer as readJson } from "../helpers.mjs";

const THREADS = 2;
const pool = createNodePool(THREADS);
after(() => pool.close());

const WAYS_TO_RUN = [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]];

/** A Local Variable named `name`, linked to the panel object built as `objectName`, in `frame` of `sequence` if given. */
function addLocal(builder, name, objectName, { write }, sequence, frame) {
  builder.node(name, "local-variable", { link: builder.nodeName(objectName), write }, sequence, frame);
}

/** A Flat Sequence named "sequence" of `frameCount` frames. */
function addSequence(builder, frameCount) {
  builder.loop("sequence", "flat-sequence");
  builder.frames("sequence", [{ de: 0 }, ...Array.from({ length: frameCount - 1 }, () => ({}))]);
}

/**
 * Compiles and runs `ovi` with the panel values `panel` (by the names `ovi` gave its nodes), and gives back the panel
 * after the Run by those names: the indicators it wrote and the controls, which a local may have changed.
 */
async function run(ovi, panel = {}, options = {}) {
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const nameOf = Object.fromEntries(Object.entries(ovi.id).map(([name, id]) => [id, name]));
  const values = Object.fromEntries(Object.entries(panel).map(([name, value]) => [ovi.id[name], value]));
  const written = await ejecutar(compiled, values, options);
  const byName = (byId) => Object.fromEntries(Object.entries(byId).filter(([id]) => nameOf[id]).map(([id, value]) => [nameOf[id], value]));
  return { ...byName(values), ...byName(written) };
}

for (const [where, options] of WAYS_TO_RUN) {
  test(`a control's local reads what its panel holds ${where} (Q1a)`, async () => {
    const ovi = buildOVI(CAT, (b) => {
      b.node("control", "control", { type: "i32", value: 0 });
      addLocal(b, "read", "control", { write: false });
      b.node("shown", "indicator", { type: "i32" });
      b.wire("read.value", "shown.value");
    });
    const panel = await run(ovi, { control: 5 }, options());
    assert.equal(panel.shown, 5);
  });

  test(`writing a control's local changes what its terminal reads later, and the control itself ${where} (Q1b)`, async () => {
    const ovi = buildOVI(CAT, (b) => {
      addSequence(b, 2);
      b.node("nine", "const", { value: 9, type: "i32" }, "sequence", 0);
      b.node("control", "control", { type: "i32", value: 0 }, "sequence", 1);
      addLocal(b, "write", "control", { write: true }, "sequence", 0);
      b.node("terminalRead", "indicator", { type: "i32" });
      b.wire("nine.result", "write.value");
      b.wire("control.result", "terminalRead.value");
    });
    const panel = await run(ovi, { control: 5 }, options());
    assert.equal(panel.terminalRead, 9, "the terminal reads what the local wrote");
    assert.equal(panel.control, 9, "and the control holds it after the Run");
  });

  test(`an indicator's local reads the value its panel shows, never reset by a Run ${where} (Q2)`, async () => {
    const ovi = buildOVI(CAT, (b) => {
      addSequence(b, 2);
      b.node("result", "indicator", { type: "i32" }, "sequence", 1);
      b.node("three", "const", { value: 3, type: "i32" }, "sequence", 1);
      addLocal(b, "readBefore", "result", { write: false }, "sequence", 0);
      b.node("seenBefore", "indicator", { type: "i32" });
      b.wire("readBefore.value", "seenBefore.value");
      b.wire("three.result", "result.value");
    });
    const panel = await run(ovi, { result: 7 }, options());
    assert.equal(panel.seenBefore, 7, "frame 0 read the 7 the indicator showed before the Run");
    assert.equal(panel.result, 3);
  });

  test(`a write to an indicator's local is read back by a later local ${where} (Q3)`, async () => {
    const ovi = buildOVI(CAT, (b) => {
      b.node("result", "indicator", { type: "i32" });
      addSequence(b, 2);
      b.node("eleven", "const", { value: 11, type: "i32" }, "sequence", 0);
      addLocal(b, "write", "result", { write: true }, "sequence", 0);
      addLocal(b, "read", "result", { write: false }, "sequence", 1);
      b.node("readBack", "indicator", { type: "i32" });
      b.wire("eleven.result", "write.value");
      b.wire("read.value", "readBack.value");
    });
    const panel = await run(ovi, {}, options());
    assert.equal(panel.readBack, 11);
    assert.equal(panel.result, 11, "the indicator shows what its local wrote");
  });
}

test("a control written by a local keeps that value for the next Run, whose terminal reads it (Q1c)", async () => {
  const ovi = buildOVI(CAT, (b) => {
    addSequence(b, 2);
    b.node("control", "control", { type: "i32", value: 0 }, "sequence", 0);
    b.node("readAtStart", "indicator", { type: "i32" });
    b.node("nine", "const", { value: 9, type: "i32" }, "sequence", 1);
    addLocal(b, "write", "control", { write: true }, "sequence", 1);
    b.wire("control.result", "readAtStart.value");
    b.wire("nine.result", "write.value");
  });
  const first = await run(ovi, { control: 5 });
  assert.equal(first.readAtStart, 5);
  const second = await run(ovi, { control: first.control });
  assert.equal(second.readAtStart, 9, "the second Run's terminal reads the 9 the first Run's local wrote");
});

const POINT = { cluster: [{ name: "n", type: "i32" }, { name: "s", type: "string" }] };
const WHOLE_VALUES = [
  ["a cluster", "cluster-control", "cluster-indicator", { type: POINT }, [7, "abc"]],
  ["a 1D array", "arr-control", "arr-indicator", { type: { array: "number" } }, [1.5, 2.5, 3.5]],
  ["a string", "str-control", "str-indicator", undefined, "hello"],
];
for (const [what, controlBlock, indicatorBlock, config, value] of WHOLE_VALUES) {
  for (const [where, options] of WAYS_TO_RUN) {
    test(`${what} goes whole through a local ${where} (Q5)`, async () => {
      const ovi = buildOVI(CAT, (b) => {
        addSequence(b, 2);
        b.node("source", controlBlock, config);
        b.node("control", controlBlock, config, "sequence", 1);
        addLocal(b, "write", "control", { write: true }, "sequence", 0);
        b.node("copy", indicatorBlock, config);
        b.wire("source.result", "write.value");
        b.wire("control.result", "copy.value");
      });
      const panel = await run(ovi, { source: value }, options());
      assert.deepEqual(panel.copy, value);
      assert.deepEqual(panel.control, value);
    });
  }
}

test("a chart's local appends each write to its history, and reads the last point as a scalar (Q8)", async () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("chart", "waveform-chart");
    addSequence(b, 2);
    b.loop("loop", "for-loop");
    b.inside("loop", "sequence");
    b.node("five", "const", { value: 5, type: "i32" });
    b.node("toDouble", "to-double-precision-float", null, "loop");
    addLocal(b, "write", "chart", { write: true }, "loop");
    addLocal(b, "read", "chart", { write: false }, "sequence", 1);
    b.node("last", "indicator", { type: "number" });
    b.wire("five.result", "loop:N.count");
    b.wire("loop:i.i", "toDouble.number");
    b.wire("toDouble.result", "write.value");
    b.wire("read.value", "last.value");
  });
  const points = [];
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const written = await ejecutar(compiled, {}, { alEscribir: (node, value) => node === ovi.id.chart && points.push(value) });
  assert.deepEqual(points, [0, 1, 2, 3, 4], "five points, as writing the chart's terminal gives");
  assert.equal(written[ovi.id.last], 4);
});

/** The errors the compiler gives for `ovi`, by their text. */
const compileErrors = (ovi) => (compilar(ovi.g, CAT, { name: "Locals.ovi" }).errores ?? []).map((error) => error.motivo);

test("a Boolean with a latch action and a local breaks the OVI; a switch action does not (Q6)", () => {
  const withAction = (mechanical) =>
    buildOVI(CAT, (b) => {
      b.node("button", "bool-control", { mechanical });
      addLocal(b, "read", "button", { write: false });
      b.node("led", "bool-indicator");
      b.wire("read.value", "led.value");
    });
  const latched = withAction("latch-when-released");
  const label = latched.g.nodos.find((node) => node.id === latched.id.button).label?.text ?? "";
  assert.deepEqual(compileErrors(latched), [`Boolean '${label}': Boolean latch action is incompatible with local variables`]);
  assert.deepEqual(compileErrors(withAction("switch-when-pressed")), []);
});

test("a local with no item, or with nothing wired, breaks the OVI with LabVIEW's words (Q7)", () => {
  const noItem = buildOVI(CAT, (b) => {
    b.node("read", "local-variable", { link: null, write: false });
    b.node("shown", "indicator");
    b.wire("read.value", "shown.value");
  });
  assert.deepEqual(compileErrors(noItem), ["Local Variable 'Locals.ovi': No item with this name"]);
  const unwired = buildOVI(CAT, (b) => {
    b.node("control", "control", { type: "i32" });
    addLocal(b, "read", "control", { write: false });
  });
  assert.deepEqual(compileErrors(unwired), ["Local Variable 'Locals.ovi': This variable is not connected to anything."]);
});

/**
 * The measured subVI of Q4: connector input X, outputs Y0 and Y; frame 0 reads X's local into Y0, frame 1 writes 8 to
 * X's local, frame 2 reads X's terminal into Y.
 */
const writesItsInput = () =>
  buildOVI(CAT, (b) => {
    addSequence(b, 3);
    b.node("x", "control", { type: "i32", value: 0 }, "sequence", 2);
    b.node("y", "indicator", { type: "i32" });
    b.node("y0", "indicator", { type: "i32" });
    addLocal(b, "readX", "x", { write: false }, "sequence", 0);
    b.node("eight", "const", { value: 8, type: "i32" }, "sequence", 1);
    addLocal(b, "writeX", "x", { write: true }, "sequence", 1);
    b.wire("readX.value", "y0.value");
    b.wire("eight.result", "writeX.value");
    b.wire("x.result", "y.value");
    b.connector(["x"], ["y", "y0"]);
  });

/** A caller of `subOVIs` (path → OVI) built by `steps`, run on one thread or on the pool. */
async function runCaller(subOVIs, steps, options = {}) {
  const catalog = callerCatalog(subOVIs);
  const caller = buildOVI(catalog, steps);
  const compiled = compilar(caller.g, catalog);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const nameOf = Object.fromEntries(Object.entries(caller.id).map(([name, id]) => [id, name]));
  const written = await ejecutar(compiled, {}, options);
  return Object.fromEntries(Object.entries(written).map(([id, value]) => [nameOf[id], value]));
}

for (const [where, options] of WAYS_TO_RUN) {
  test(`in a subOVI, a connector input's local and its terminal share one value ${where} (Q4)`, async () => {
    const outputs = await runCaller({ "writes-x.ovi": writesItsInput() }, (b) => {
      b.node("four", "const", { value: 4, type: "i32" });
      b.node("wired", "subvi", { vi: "writes-x.ovi" });
      b.node("unwired", "subvi", { vi: "writes-x.ovi" });
      for (const result of ["y", "y0", "unwiredY", "unwiredY0"]) b.node(result, "indicator", { type: "i32" });
      b.wire("four.result", "wired.control_1");
      b.wire("wired.indicator_1", "y.value");
      b.wire("wired.indicator_2", "y0.value");
      b.wire("unwired.indicator_1", "unwiredY.value");
      b.wire("unwired.indicator_2", "unwiredY0.value");
    }, options());
    assert.equal(outputs.y, 8, "the caller gets the 8 the local wrote, not the 4 it passed");
    assert.equal(outputs.y0, 4, "the local read the 4 the caller passed");
    assert.equal(outputs.unwiredY, 8);
    assert.equal(outputs.unwiredY0, 0, "an unwired input takes its default at each call, not the 8 left by the last call");
  });
}

test("in a subOVI, an object that is not on the connector keeps its local's value from one call to the next", async () => {
  // Each call adds 1 to a hidden counter through its local and hands the counter out: 1, then 2.
  const counts = buildOVI(CAT, (b) => {
    addSequence(b, 2);
    b.node("count", "indicator", { type: "i32" });
    b.node("hidden", "indicator", { type: "i32" });
    addLocal(b, "readHidden", "hidden", { write: false }, "sequence", 0);
    b.node("plusOne", "increment", null, "sequence", 0);
    addLocal(b, "writeHidden", "hidden", { write: true }, "sequence", 0);
    addLocal(b, "readAgain", "hidden", { write: false }, "sequence", 1);
    b.wire("readHidden.value", "plusOne.x");
    b.wire("plusOne.result", "writeHidden.value");
    b.wire("readAgain.value", "count.value");
    b.connector([], ["count"]);
  });
  const outputs = await runCaller({ "counts.ovi": counts }, (b) => {
    addSequence(b, 2);
    b.node("first", "subvi", { vi: "counts.ovi" }, "sequence", 0);
    b.node("second", "subvi", { vi: "counts.ovi" }, "sequence", 1);
    b.node("firstCount", "indicator", { type: "i32" });
    b.node("secondCount", "indicator", { type: "i32" });
    b.wire("first.indicator_1", "firstCount.value");
    b.wire("second.indicator_1", "secondCount.value");
  });
  assert.deepEqual([outputs.firstCount, outputs.secondCount], [1, 2]);
});

test("in a subOVI, a control off the connector reads what its local wrote, not its default", async () => {
  const hiddenControl = buildOVI(CAT, (b) => {
    addSequence(b, 2);
    b.node("out", "indicator", { type: "i32" });
    b.node("hidden", "control", { type: "i32", value: 0 }, "sequence", 1);
    b.node("six", "const", { value: 6, type: "i32" }, "sequence", 0);
    addLocal(b, "writeHidden", "hidden", { write: true }, "sequence", 0);
    b.wire("six.result", "writeHidden.value");
    b.wire("hidden.result", "out.value");
    b.connector([], ["out"]);
  });
  const outputs = await runCaller({ "hidden.ovi": hiddenControl }, (b) => {
    b.node("call", "subvi", { vi: "hidden.ovi" });
    b.node("result", "indicator", { type: "i32" });
    b.wire("call.indicator_1", "result.value");
  });
  assert.equal(outputs.result, 6);
});

for (const [where, options] of WAYS_TO_RUN) {
  test(`in a subOVI, a string read from a terminal is not changed by a later write to its local ${where}`, async () => {
    // A wire carries a value, never a place: the terminal's read must not be the slot the local rewrites after it.
    const rewritesItsInput = buildOVI(CAT, (b) => {
      addSequence(b, 3);
      b.node("text", "str-control", undefined, "sequence", 0);
      b.node("changed", "str-const", { value: "changed" }, "sequence", 1);
      addLocal(b, "writeText", "text", { write: true }, "sequence", 1);
      b.node("seen", "str-indicator", undefined, "sequence", 2);
      b.wire("changed.result", "writeText.value");
      b.wire("text.result", "seen.value");
      b.connector(["text"], ["seen"]);
    });
    const outputs = await runCaller({ "rewrites.ovi": rewritesItsInput }, (b) => {
      b.node("original", "str-const", { value: "abc" });
      b.node("call", "subvi", { vi: "rewrites.ovi" });
      b.node("result", "str-indicator");
      b.wire("original.result", "call.str-control_1");
      b.wire("call.str-indicator_1", "result.value");
    }, options());
    assert.equal(outputs.result, "abc");
  });
}

test("in a subOVI, a control off the connector starts at its default, a scalar or a string", async () => {
  const defaults = buildOVI(CAT, (b) => {
    b.node("number", "indicator", { type: "i32" });
    b.node("text", "str-indicator");
    b.node("hiddenNumber", "control", { type: "i32", value: 3 });
    b.node("hiddenText", "str-control", { value: "abc" });
    addLocal(b, "readNumber", "hiddenNumber", { write: false });
    addLocal(b, "readText", "hiddenText", { write: false });
    b.wire("readNumber.value", "number.value");
    b.wire("readText.value", "text.value");
    b.connector([], ["number", "text"]);
  });
  const outputs = await runCaller({ "defaults.ovi": defaults }, (b) => {
    b.node("call", "subvi", { vi: "defaults.ovi" });
    b.node("number", "indicator", { type: "i32" });
    b.node("text", "str-indicator");
    b.wire("call.indicator_1", "number.value");
    b.wire("call.str-indicator_1", "text.value");
  });
  assert.deepEqual([outputs.number, outputs.text], [3, "abc"]);
});

test("a local is saved with its item and its direction, read back unchanged and valid against the schema", () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("control", "control", { type: "i32" });
    addLocal(b, "read", "control", { write: false });
    b.node("shown", "indicator", { type: "i32" });
    b.wire("read.value", "shown.value");
  });
  const text = aTexto(ovi.g, CAT);
  const validate = new Ajv2020({ allErrors: true, strict: false }).compile(readJson("docs/schema/qvi.schema.json"));
  assert.ok(validate(JSON.parse(text)), JSON.stringify(validate.errors));
  const saved = JSON.parse(text).blockDiagram ?? JSON.parse(text)["block-diagram"];
  const local = saved.nodes.find((node) => node.type === "local-variable");
  assert.deepEqual(local.config, { link: ovi.g.nodos.find((node) => node.id === ovi.id.control).name, write: false });
  assert.equal(aTexto(leer(text, CAT), CAT), text, "saving what was opened gives the same text");
});
