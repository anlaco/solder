// The Invoke Node (DT-184): Run OVI, Control Value:Set and Get, and the two Reinitialize. What each case gives was measured in LabVIEW 2026 Q3 for
// Linux on 2026-12-31 (labview-captures/reports/2026-12-31-invoke-node.md), unless the test says otherwise.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutable, tipos } from "../../core/model/graph.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";
import { ERROR_TYPE, FOLDER, I32, NO_ERROR, REENTRANT, connectorOf, collector as collectorOf, counter as counterOf, program, sequence } from "./ovi-reference-programs.mjs";

const pool = createNodePool(4);
after(() => pool.close());

/** An OVI whose controls and indicators have their names in the test as labels: a method finds them by those. */
function labelled(ovi) {
  for (const [name, id] of Object.entries(ovi.id)) {
    const node = ovi.g.nodos.find((candidate) => candidate.id === id);
    if (node && CAT.bloque(node.tipo).panel) node.label = { text: name };
  }
  return ovi;
}
const [counter, collector] = [counterOf, collectorOf].map((of) => (...configuration) => labelled(of(...configuration)));

const LOOSE = { refnum: "OVI" };
const failed = (method, code, more = "") => ({ status: true, code, source: `Invoke Node in top.ovi\n<APPEND>\nMethod Name: <b>${method}</b>${more}` });

/** `sequence`, with the methods; each shows its error in `errorOf` when it has one, and the chain goes on without it. */
function invoking(b) {
  const s = sequence(b, LOOSE);
  let made = 0;
  const constant = (id, value) => b.node(id, typeof value === "string" ? "str-const" : typeof value === "boolean" ? "bool-const" : "const", typeof value === "object" ? value : { value, ...(typeof value === "number" && (Number.isInteger(value) ? I32 : { type: "number" })) });
  function invoke(reference, method, inputs, errorOf) {
    const id = `invoke${made++}`;
    b.node(id, "invoke-node", { class: "OVI", method });
    b.wire(reference, `${id}.reference`);
    b.wire(s.lastError(), `${id}.error-in`);
    for (const [port, value] of Object.entries(inputs)) {
      constant(`${id}${port}`, value);
      b.wire(`${id}${port}.result`, `${id}.${port}`);
    }
    if (errorOf) {
      b.node(errorOf, "cluster-indicator", { type: ERROR_TYPE });
      b.wire(`${id}.error-out`, `${errorOf}.value`);
    } else s.apart(`${id}.error-out`);
    return id;
  }
  return {
    ...s,
    set: (reference, name, value, errorOf) => invoke(reference, "Control Value:Set", { "control-name": name, value }, errorOf),
    run: (reference, { wait, dispose, errorOf } = {}) => invoke(reference, "Run OVI", { ...(wait !== undefined && { "wait-until-done": wait }), ...(dispose !== undefined && { "auto-dispose-ref": dispose }) }, errorOf),
    reinitialize: (reference, errorOf) => invoke(reference, "Default Values:Reinitialize All To Default", {}, errorOf),
    /** Shows the value of `name`, as a number or as a text. */
    get: (reference, name, shown, { text = false, errorOf } = {}) => {
      const id = invoke(reference, "Control Value:Get", { "control-name": name }, errorOf);
      b.node(`${id}data`, "variant-to-data");
      constant(`${id}type`, text ? "" : 0);
      b.node(shown, text ? "str-indicator" : "indicator", text ? undefined : I32);
      b.wire(`${id}.method`, `${id}data.variant`);
      b.wire(`${id}type.result`, `${id}data.type`);
      if (errorOf) b.node(`${id}ignored`, "cluster-indicator", { type: ERROR_TYPE });
      if (errorOf) b.wire(`${id}data.error-out`, `${id}ignored.value`);
      b.wire(`${id}data.data`, `${shown}.value`);
    },
    wait: (ms) => {
      const id = `pause${made++}`;
      b.node(id, "time-delay");
      b.node(`${id}s`, "const", { value: ms / 1000, type: "number" });
      b.wire(`${id}s.result`, `${id}.delay-time`);
      b.wire(s.lastError(), `${id}.error-in`);
      s.apart(`${id}.error-out`);
    },
  };
}

test("the values set stay in the OVI, which runs with them and leaves its indicators to be read", async () => {
  const run = program({ "counter.ovi": counter() }, (b) => {
    const s = invoking(b);
    const reference = s.open("counter.ovi");
    s.get(reference, "a", "default");
    s.run(reference);
    s.get(reference, "count", "first");
    s.set(reference, "a", 10);
    s.run(reference, { wait: true });
    s.run(reference);
    s.get(reference, "count", "third");
    s.set(reference, "count", 7);
    s.get(reference, "count", "written");
    s.reinitialize(reference);
    s.get(reference, "a", "again");
    s.get(reference, "count", "cleared");
    s.end();
  });
  assert.deepEqual(await run(), { default: 1, first: 1, third: 21, written: 7, again: 1, cleared: 0, error: NO_ERROR });
});

test("a value goes in as Variant To Data converts it, and what does not fit leaves the control as it was", async () => {
  const run = program({ "counter.ovi": counter(), "collector.ovi": collector() }, (b) => {
    const s = invoking(b);
    const [numbersOnly, texts] = [s.open("counter.ovi"), s.open("collector.ovi")];
    s.set(numbersOnly, "a", 2.5);
    s.get(numbersOnly, "a", "rounded");
    s.set(numbersOnly, "a", "text", "textInNumber");
    s.set(numbersOnly, "a", true, "booleanInNumber");
    s.get(numbersOnly, "a", "kept");
    const [textName] = collectorNames;
    s.set(texts, textName, "one long enough text");
    s.set(texts, textName, 5, "numberInText");
    s.get(texts, textName, "text", { text: true });
    s.end();
  });
  const wrongType = failed("Control Value:Set", 91);
  assert.deepEqual(await run(), { rounded: 2, textInNumber: wrongType, booleanInNumber: wrongType, kept: 2, numberInText: wrongType, text: "one long enough text", error: NO_ERROR });
});
const collectorNames = collector().g.nodos.filter(({ tipo }) => CAT.bloque(tipo).panel).map(({ label }) => label.text);

test("a control is found by its whole name, capitals too; the error says which one is not there", async () => {
  const run = program({ "counter.ovi": counter() }, (b) => {
    const s = invoking(b);
    const reference = s.open("counter.ovi");
    s.set(reference, "A", 1, "capital");
    s.set(reference, "", 1, "empty");
    s.get(reference, "nothing", "got", { errorOf: "nothing" });
    s.end();
  });
  const { capital, empty, nothing, error } = await run();
  const errors = { capital, empty, nothing, error };
  assert.deepEqual(errors, {
    capital: failed("Control Value:Set", 1, '\n\n"A" not found'), empty: failed("Control Value:Set", 1, "\n\nno name provided"),
    nothing: failed("Control Value:Get", 1, '\n\n"nothing" not found'), error: NO_ERROR,
  });
});

const BUSY = failed("Run OVI", 1000, `\n\nOVI Path: <b>${FOLDER}counter.ovi</b>`);

test("Run OVI goes on by itself when it does not wait, and one that is running is not run again", async () => {
  for (const options of [{}, { pool }]) {
    const run = program({ "counter.ovi": counter(undefined, 100) }, (b) => {
      const s = invoking(b);
      const [one, other] = [s.open("counter.ovi"), s.open("counter.ovi")];
      s.set(one, "a", 4);
      s.run(one, { wait: false });
      s.run(other, { errorOf: "busy" });
      s.get(other, "count", "early");
      s.wait(400);
      s.get(other, "count", "late");
      s.run(other);
      s.get(one, "count", "after");
      s.end();
    });
    const results = await run(options);
    assert.deepEqual(results, { busy: BUSY, early: 0, late: 4, after: 8, error: NO_ERROR });
  }
});

test("Auto Dispose Ref closes the reference when the run ends, waited for or not", async () => {
  for (const wait of [true, false]) {
    const run = program({ "counter.ovi": counter(undefined, 100) }, (b) => {
      const s = invoking(b);
      const reference = s.open("counter.ovi");
      s.run(reference, { wait, dispose: true });
      if (!wait) s.set(reference, "a", 2, "while");
      s.wait(400);
      s.set(reference, "a", 3, "after");
      s.end();
    });
    const invalid = { status: true, code: 1026, source: "Invoke Node in top.ovi" };
    assert.deepEqual(await run(), { ...(!wait && { while: NO_ERROR }), after: invalid, error: NO_ERROR });
  }
});

test("each reference to a reentrant OVI has its values and its run", async () => {
  for (const execution of [REENTRANT.shared, REENTRANT.preallocated]) {
    const run = program({ "counter.ovi": counter(execution, 50) }, (b) => {
      const s = invoking(b);
      const [one, other] = [s.open("counter.ovi", { options: 8 }), s.open("counter.ovi", { options: 8 })];
      s.set(one, "a", 5);
      s.get(other, "a", "apart");
      s.run(one, { wait: false });
      s.run(other, { wait: false });
      s.wait(300);
      s.get(one, "count", "first");
      s.get(other, "count", "second");
      s.end();
    });
    for (let round = 0; round < 2; round++) assert.deepEqual(await run(), { apart: 1, first: 5, second: 1, error: NO_ERROR });
  }
});

test("an OVI that the program calls is not run by a reference, but its values are reached", async () => {
  const run = program({ "counter.ovi": counter() }, (b) => {
    b.node("called", "subvi", { vi: `${FOLDER}counter.ovi` });
    b.node("five", "const", { value: 5, ...I32 });
    b.node("direct", "indicator", I32);
    b.wire("five.result", "called.control_1");
    b.wire("called.indicator_1", "direct.value");
    const s = invoking(b);
    const reference = s.open("counter.ovi");
    s.wait(10); // the direct call is done
    s.run(reference, { errorOf: "busy" });
    s.get(reference, "a", "given");
    s.get(reference, "count", "count");
    s.end();
  });
  assert.deepEqual(await run(), { direct: 5, busy: BUSY, given: 5, count: 5, error: NO_ERROR });
});

test("a refnum that names nothing is error 1026, and an error that comes in passes with nothing done", async () => {
  const run = program({ "counter.ovi": counter() }, (b) => {
    const s = invoking(b);
    const reference = s.open("counter.ovi");
    s.close(reference);
    s.set(reference, "a", 3, "closed");
    const other = s.open("missing.ovi");
    s.run(other, { errorOf: "passed" });
    s.apart();
    b.node("dummy", "indicator", I32);
  });
  const { closed, passed } = await run();
  assert.deepEqual(closed, { status: true, code: 1026, source: "Invoke Node in top.ovi" });
  assert.equal(passed.code, 7);
  assert.match(passed.source, /^Open OVI Reference/);
});

test("the OVI that runs does not run itself nor reach its own panel by a reference: error 1000", async () => {
  // LabVIEW reaches it; Solder says where to go instead (DT-184, "What is left").
  const run = program({}, (b) => {
    const s = invoking(b);
    const reference = s.open("top.ovi");
    s.run(reference, { errorOf: "runs" });
    s.set(reference, "a", 3, "sets");
    s.end();
  });
  const { runs, sets, error } = await run();
  assert.deepEqual([runs, sets.code, error], [failed("Run OVI", 1000), 1000, NO_ERROR]);
});

test("Reinitialize To Default gives a control and an indicator of the diagram their defaults", async () => {
  const { g, id } = buildOVI(CAT, (b) => {
    b.node("n", "control", { type: "i32", value: 8 });
    b.node("out", "indicator", { type: "i32", value: 3 });
    b.node("write", "const", { value: 5, ...I32 });
    b.wire("write.result", "out.value");
    b.node("pause", "time-delay");
    b.node("s", "const", { value: 0.05, type: "number" });
    b.wire("s.result", "pause.delay-time");
    b.node("invoke", "invoke-node", { class: "Control", method: "Reinitialize To Default", link: "out" });
    b.wire("pause.error-out", "invoke.error-in");
    b.node("error", "cluster-indicator", { type: ERROR_TYPE });
    b.wire("invoke.error-out", "error.value");
  });
  g.nodos.find((node) => node.id === id.invoke).config.link = g.nodos.find((node) => node.id === id.out).name;
  const results = await ejecutar(compilar(g, CAT), {});
  assert.deepEqual([results[id.out], results[id.error]], [3, NO_ERROR]);
});

test("an Invoke Node with no method, with one that is not built or linked to nothing breaks the OVI", () => {
  for (const [config, words] of [[{ class: "OVI", method: null }, /no method is selected/], [{ class: "OVI", method: "Clear History" }, /cannot run yet/], [{ class: "Control", method: "Reinitialize To Default", link: "gone" }, /linked to no control/]]) {
    const { g } = buildOVI(CAT, (b) => {
      b.node("invoke", "invoke-node", config);
    });
    assert.equal(ejecutable(g, CAT, tipos(g, CAT)), false);
    assert.ok(compilar(g, CAT).errores.some(({ motivo }) => words.test(motivo)), JSON.stringify(compilar(g, CAT).errores));
  }
});

test("texts set from one loop while another calls the OVI never mix", async () => {
  // The lock that this is about (`withPanelHeld`, nodes/ovi-references.ts) could be taken out and this still passed: it only shows that nothing breaks.
  const run = program({ "echo.ovi": labelled(buildOVI(CAT, (b) => {
    b.node("given", "str-control", { value: "" });
    b.node("taken", "str-indicator");
    b.wire("given.result", "taken.value");
    b.connector(["given"], ["taken"]);
  })) }, (b) => {
    const s = invoking(b);
    const reference = s.open("echo.ovi");
    b.node("turns", "const", { value: 3000, ...I32 });
    for (const [loop, body] of [["sets", "set"], ["calls", "call"]]) {
      b.loop(loop, "for-loop");
      b.wire("turns.result", `${loop}:N.count`);
      if (body === "set") {
        b.node("setter", "invoke-node", { class: "OVI", method: "Control Value:Set" }, loop);
        b.node("given", "str-const", { value: "given" }, loop);
        b.node("long", "str-const", { value: "b".repeat(60000) }, loop);
        b.wire(reference, "setter.reference");
        b.wire("given.result", "setter.control-name");
        b.wire("long.result", "setter.value");
      } else {
        b.node("caller", "subvi", { vi: `${FOLDER}echo.ovi` }, loop);
        b.node("short", "str-const", { value: "a".repeat(50000) }, loop);
        b.wire("short.result", "caller.str-control_1");
        b.node("long2", "str-const", { value: "b".repeat(60000) }, loop);
        b.shiftRegister("whole", loop);
        b.node("isShort", "equal", null, loop);
        b.node("isLong", "equal", null, loop);
        b.node("either", "or-op", null, loop);
        b.node("all", "and-op", null, loop);
        b.node("begins", "bool-const", { value: true });
        b.node("result", "bool-indicator");
        for (const [from, to] of [["caller.str-indicator_1", "isShort.x"], ["short.result", "isShort.y"], ["caller.str-indicator_1", "isLong.x"], ["long2.result", "isLong.y"], ["isShort.result", "either.x"], ["isLong.result", "either.y"],
          ["either.result", "all.x"], ["begins.result", "whole.left.init"], ["whole.left.value", "all.y"], ["all.result", "whole.right.value"], ["whole.right.result", "result.value"]]) b.wire(from, to);
      }
    }
    s.end();
  });
  assert.deepEqual(await run({ pool }), { result: true, error: NO_ERROR });
});

test("a strict reference goes on through the node, and a Call By Reference takes it (not measured)", async () => {
  const type = connectorOf(counter());
  const run = program({ "counter.ovi": counter() }, (b) => {
    const s = invoking(b);
    const reference = s.open("counter.ovi", { specifier: type });
    const set = s.set(reference, "a", 10);
    const calls = sequence(b, type);
    calls.apart(s.lastError());
    calls.call(`${set}.reference-out`, 4, "called");
    s.apart(calls.lastError());
    s.get(reference, "count", "left");
    s.end();
  });
  const { called, left, error } = await run();
  assert.deepEqual([called, left, error], [4, 4, NO_ERROR]);
});
