// Start Asynchronous Call and Wait On Asynchronous Call (DT-182). What each case gives was measured in LabVIEW 2026 Q3 for Linux on 2026-12-31
// (labview-captures/reports/2026-12-31-asynchronous-calls.md), unless the test says otherwise.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { connectorPortName } from "../../core/model/ovi-references.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";
import { buildOVI, callerCatalog } from "../helpers.mjs";
import { ERROR_TYPE, FOLDER, I32, NO_ERROR, REENTRANT, callee, connectorOf, counter, numbers, program, sequence } from "./ovi-reference-programs.mjs";

const pool = createNodePool(4);
after(() => pool.close());

const [MANY_AT_ONCE, FORGET, COLLECT, REENTRANT_RUN] = [0x40, 0x80, 0x100, 0x08];
const EXECUTIONS = [undefined, ...Object.values(REENTRANT)];

/** The program of the rows `steps` draws, whose last error it shows as `error`. */
const rows = (files, steps) => program(files, (b) => {
  const s = sequence(b, connectorOf(counter()));
  steps(s);
  s.end();
});
const onPool = () => ({ poolPorts: pool.connect() });

/** waited(ms) = ms, after waiting as long; and it counts the call in `counter.ovi`. */
const waiting = (execution) =>
  buildOVI(callerCatalog({ [`${FOLDER}counter.ovi`]: counter() }), (b) => {
    b.node("ms", "control", I32);
    b.node("wait", "wait-ms");
    b.node("zero", "const", { value: 0, ...I32 });
    b.node("after", "mul");
    b.node("one", "increment");
    b.node("waited", "indicator", I32);
    b.node("sum", "add");
    b.node("count", "subvi", { vi: `${FOLDER}counter.ovi` });
    b.wire("ms.result", "wait.ms");
    b.wire("wait.result", "after.a");
    b.wire("zero.result", "after.b");
    b.wire("after.result", "one.x");
    b.wire("one.result", "count.control_1");
    b.wire("after.result", "sum.a");
    b.wire("ms.result", "sum.b");
    b.wire("sum.result", "waited.value");
    b.connector(["ms"], ["waited"]);
    if (execution) b.execution(execution);
  });

test("a started call runs by itself, and Wait gives its outputs", async () => {
  for (const execution of EXECUTIONS) {
    const run = rows({ "counter.ovi": counter(execution) }, (s) => {
      const reference = s.open("counter.ovi", { options: COLLECT });
      s.start(reference, 5);
      s.wait(reference, "count");
    });
    assert.deepEqual(await run(), { count: 5, error: NO_ERROR });
    // A non-reentrant OVI keeps its state; a reference's clone is new in each Run.
    assert.deepEqual(await run(onPool()), { count: execution ? 5 : 10, error: NO_ERROR });
  }
});

test("an input left unwired takes the OVI's default", async () => {
  const run = rows({ "counter.ovi": counter() }, (s) => { const reference = s.open("counter.ovi", { options: COLLECT }); s.start(reference, null); s.wait(reference, "count"); });
  assert.equal((await run()).count, 1);
});

/** What three starts and then three waits by one reference give, in a Run on `host`'s clock; and how long it took. */
async function threeStarted(execution, options, name = "counter.ovi", values = [1, 10, 100]) {
  const run = rows({ "counter.ovi": counter(name === "counter.ovi" ? execution : undefined), "waiting.ovi": waiting(execution) }, (s) => {
    const reference = s.open(name, { options });
    values.forEach((value) => s.start(reference, value));
    values.forEach((_, index) => s.wait(reference, `w${index}`));
  });
  const host = createVirtualHost();
  const results = await run({ host });
  assert.deepEqual(results.error, NO_ERROR);
  return { given: numbers(results, ["w0", "w1", "w2"]), took: host.now() };
}

test("the calls started by one reference take turns, on one clone", async () => {
  for (const execution of EXECUTIONS) {
    const { given } = await threeStarted(execution, COLLECT);
    assert.equal(Math.max(...given), 111);
    assert.equal((await threeStarted(execution, COLLECT, "waiting.ovi", [30, 10, 20])).took, 60);
  }
});

test("with option 0x40 they go at once, each on a clone of its own, and are collected in the order in which they end", async () => {
  for (const execution of Object.values(REENTRANT)) {
    const { given } = await threeStarted(execution, COLLECT | MANY_AT_ONCE);
    assert.deepEqual(given.toSorted((one, other) => one - other), [1, 10, 100]);
    assert.deepEqual(await threeStarted(execution, COLLECT | MANY_AT_ONCE, "waiting.ovi", [30, 10, 20]), { given: [10, 20, 30], took: 30 });
  }
});

test("a clone that a started call left serves the next one of its reference as it is, and another reference's begin again", async () => {
  const run = rows({ "counter.ovi": counter(REENTRANT.shared) }, (s) => {
    const [one, other] = [0, 1].map(() => s.open("counter.ovi", { options: COLLECT | MANY_AT_ONCE }));
    [one, other, one].forEach((reference, index) => { s.start(reference, 10 ** index); s.wait(reference, `w${index}`); });
  });
  for (let turn = 0; turn < 2; turn++) assert.deepEqual(numbers(await run(), ["w0", "w1", "w2"]), [1, 10, 101]);
});

test("with option 0x40 Call By Reference takes the clones that direct calls take, of a shared-clone OVI, and the reference's own of a preallocated one", async () => {
  for (const [execution, secondRun] of [[REENTRANT.shared, [3000, 4000]], [REENTRANT.preallocated, [1000, 2000]]]) {
    const run = rows({ "counter.ovi": counter(execution) }, (s) => {
      const reference = s.open("counter.ovi", { options: COLLECT | MANY_AT_ONCE });
      s.start(reference, 1);
      s.wait(reference, "w");
      s.call(reference, 1000, "x");
      s.call(reference, 1000, "y");
    });
    assert.deepEqual(numbers(await run(), ["w", "x", "y"]), [1, 1000, 2000]);
    assert.deepEqual(numbers(await run(), ["w", "x", "y"]), [1, ...secondRun]);
  }
});

/** What the counter of `waiting.ovi` has after a Run that starts it with `options`, and closes the reference or not; and how long that Run took. */
async function countedAfter(options, closes) {
  const counted = {};
  const files = { "counter.ovi": counter(), "waiting.ovi": waiting(REENTRANT.shared) };
  const run = program(files, (b) => {
    const s = sequence(b, connectorOf(counter()));
    s.call(s.static("counter.ovi"), 100, "count");
    const reference = s.open("waiting.ovi", { options });
    s.start(reference, 500);
    if (closes) s.close(reference);
    s.end();
  });
  const host = createVirtualHost();
  assert.deepEqual(await run({ host }), { count: 100, error: NO_ERROR });
  counted.took = host.now();
  counted.calls = (await run({ host: createVirtualHost() })).count - 200;
  return counted;
}

test("a forgotten call goes on when the diagram that started it has ended, and the Run lasts as long", async () => {
  // LabVIEW's top-level VI stops and the call goes on behind; here the Run is the program's.
  for (const closes of [false, true]) assert.deepEqual(await countedAfter(FORGET, closes), { took: 500, calls: 1 });
});

test("a call that nobody collected stops when the program ends", async () => {
  assert.deepEqual(await countedAfter(COLLECT, false), { took: 0, calls: 0 });
});

test("a Run on a pool waits for the forgotten calls too, and Abort stops them", async () => {
  const files = { "counter.ovi": counter(), "waiting.ovi": waiting(REENTRANT.shared) };
  const run = (ms) => rows(files, (s) => { const reference = s.open("waiting.ovi", { options: FORGET | MANY_AT_ONCE }); for (let call = 0; call < 20; call++) s.start(reference, ms); s.call(s.static("counter.ovi"), 0, "count"); });
  const short = run(5);
  await short(onPool());
  assert.equal((await short(onPool())).count >= 20, true);
  await assert.rejects(run(60_000)({ ...onPool(), senal: AbortSignal.timeout(200) }));
});

test("Open OVI Reference's options for asynchronous calls", async () => {
  const codeOf = async (options, execution, how = {}) => (await rows({ "counter.ovi": counter(execution) }, (s) => { s.call(s.static("counter.ovi"), 1, "x"); s.open("counter.ovi", { options, ...how }); })()).error.code;
  for (const [options, execution, code] of [
    [FORGET | REENTRANT_RUN, REENTRANT.shared, 1603], [COLLECT | REENTRANT_RUN, undefined, 1603], [FORGET | COLLECT, REENTRANT.shared, 1593], [FORGET | COLLECT | MANY_AT_ONCE, REENTRANT.shared, 1593],
    [COLLECT | MANY_AT_ONCE, undefined, 1591], [MANY_AT_ONCE, REENTRANT.preallocated, 1591], [MANY_AT_ONCE, REENTRANT.shared, 0], [COLLECT | MANY_AT_ONCE, REENTRANT.preallocated, 0],
  ]) assert.equal(await codeOf(options, execution), code, `options ${options}, ${execution?.reentrancy}`);
  assert.equal(await codeOf(COLLECT, REENTRANT.shared, { specifier: { refnum: "OVI" } }), 1592);
});

test("the errors of Start and Wait", async () => {
  const files = { "counter.ovi": counter() };
  const start = "Start Asynchronous Call in top.ovi";
  const wait = "Wait On Asynchronous Call in top.ovi";
  const errorOf = async (steps) => { const { error, w } = await rows(files, steps)(); assert.equal(w ?? 0, 0); return [error.code, error.source]; };
  for (const options of [0, REENTRANT_RUN & 0]) assert.deepEqual(await errorOf((s) => { s.start(s.open("counter.ovi", { options }), 1); }), [1576, start]);
  assert.deepEqual(await errorOf((s) => { s.start(s.static("counter.ovi"), 1); }), [1576, start]);
  assert.deepEqual(await errorOf((s) => { s.wait(s.static("counter.ovi"), "w"); }), [1577, wait]);
  assert.deepEqual(await errorOf((s) => { s.wait(s.open("counter.ovi", { options: FORGET }), "w"); }), [1577, wait]);
  assert.deepEqual(await errorOf((s) => { const reference = s.open("counter.ovi", { options: COLLECT }); s.close(reference); s.start(reference, 1); }), [1026, start]);
  assert.deepEqual(await errorOf((s) => { const reference = s.open("counter.ovi", { options: COLLECT }); s.start(reference, 1); s.close(reference); s.wait(reference, "w"); }), [1026, wait]);
  // An error that comes in passes on: nothing is started, and a Wait does not wait.
  assert.equal((await errorOf((s) => { const reference = s.open("counter.ovi", { options: COLLECT }); s.open("nothing.ovi"); s.start(reference, 1); s.wait(reference, "w"); }))[0], 7);
});

test("a Wait has the timeout of its menu: error 123, and the call goes on", async () => {
  const files = { "counter.ovi": counter(), "waiting.ovi": waiting() };
  for (const timeout of [0, 200]) {
    const run = program(files, (b) => {
      const s = sequence(b, connectorOf(counter()));
      const reference = s.open("waiting.ovi", { options: COLLECT });
      s.start(reference, 600);
      const started = s.lastError();
      s.wait(reference, "w", { timeout });
      s.end("timedOut");
      s.apart(started);
      s.wait(reference, "collected");
      s.end();
    });
    const host = createVirtualHost();
    const { w, timedOut, collected, error } = await run({ host });
    assert.deepEqual([w, timedOut, collected, error, host.now()], [0, { status: true, code: 123, source: "Wait On Asynchronous Call in top.ovi" }, 600, NO_ERROR, 600]);
  }
});

test("a reference that is closed lets go of who waits by it, error 1039", async () => {
  // LabVIEW stops the call as well; here it goes on to its end, and its outputs go nowhere.
  const run = program({ "counter.ovi": counter(), "waiting.ovi": waiting(REENTRANT.shared) }, (b) => {
    const s = sequence(b, connectorOf(counter()));
    const reference = s.open("waiting.ovi", { options: COLLECT });
    s.start(reference, 900);
    const started = s.lastError();
    s.wait(reference, "w");
    s.end();
    s.apart(started);
    s.call(s.static("waiting.ovi"), 250, "pause");
    s.close(reference);
    s.end("closed");
  });
  const host = createVirtualHost();
  assert.deepEqual(await run({ host }), { w: 0, error: { status: true, code: 1039, source: "Wait On Asynchronous Call in top.ovi" }, pause: 250, closed: NO_ERROR });
  assert.equal(host.now(), 250);
});

test("the OVI that runs, when it is not reentrant, is not opened by a strict reference: error 1000", async () => {
  // Its connector is the counter's, so the type specifier is the counter's too.
  const run = rows({ "counter.ovi": counter() }, (s) => { s.static("counter.ovi"); s.open("top.ovi", { options: COLLECT, specifier: { refnum: "OVI", connector: { terminals: [] } } }); });
  assert.equal((await run()).error.code, 1000);
});

/** Gives back all it takes: a string, an array and a cluster beside a number. */
const TYPES = { text: ["str", "string"], list: ["arr", { array: "number" }], number: ["", "i32"], pair: ["cluster", { cluster: [{ name: "n", type: "i32" }, { name: "s", type: "string" }] }], flag: ["bool", "boolean"] };
const blockOf = (kind, direction) => (kind ? `${kind}-${direction}` : direction);
const echo = callee(Object.keys(TYPES), Object.keys(TYPES).map((name) => `${name}Out`), (b) => {
  for (const [name, [kind, type]] of Object.entries(TYPES)) {
    b.node(name, blockOf(kind, "control"), { type });
    b.node(`${name}Out`, blockOf(kind, "indicator"), { type });
    b.wire(`${name}.result`, `${name}Out.value`);
  }
}, REENTRANT.shared);

test("values of every kind go into the call and come out of it, and calls at once do not mix them", async () => {
  const type = connectorOf(echo);
  const names = type.connector.terminals.map(({ name }) => name);
  const CALLS = 6;
  const run = program({ "echo.ovi": echo }, (b) => {
    const s = sequence(b, type);
    const reference = s.open("echo.ovi", { options: COLLECT | MANY_AT_ONCE });
    const opened = s.lastError();
    b.node("error", "cluster-indicator", { type: ERROR_TYPE });
    b.wire(opened, "error.value");
    for (let call = 0; call < CALLS; call++) {
      const [start, wait] = [`start ${call}`, `wait ${call}`];
      b.node(start, "start-asynchronous-call", { type });
      b.node(wait, "wait-on-asynchronous-call", { type });
      b.wire(reference, `${start}.reference`);
      b.wire(reference, `${wait}.reference`);
      b.wire(`${start}.error-out`, `${wait}.error-in`);
      const values = { text: `t${call}`, list: [call, call + 0.5], number: call, flag: call % 2 === 1 };
      Object.keys(TYPES).forEach((name, index) => {
        const [kind, valueType] = TYPES[name];
        b.node(`${name} ${call}`, { "": "const", str: "str-const", bool: "bool-const", arr: "arr-const", cluster: "bundle" }[kind], kind === "cluster" ? { type: valueType } : { type: valueType, value: values[name] });
        if (kind === "cluster") {
          b.wire(`number ${call}.result`, `${name} ${call}.campo-0`);
          b.wire(`text ${call}.result`, `${name} ${call}.campo-1`);
        }
        b.wire(`${name} ${call}.result`, `${start}.${connectorPortName(index)}`);
        b.node(`${name}Out ${call}`, blockOf(kind, "indicator"), { type: valueType });
        b.wire(`${wait}.${connectorPortName(index + Object.keys(TYPES).length)}`, `${name}Out ${call}.value`);
      });
    }
  });
  assert.equal(names.length, 2 * Object.keys(TYPES).length);
  for (const options of [{}, onPool()]) {
    const results = await run(options);
    const calls = Array.from({ length: CALLS }, (_, call) => Object.keys(TYPES).map((name) => results[`${name}Out ${call}`]));
    calls.sort((one, other) => one[2] - other[2]);
    calls.forEach((given, call) => assert.deepEqual(given, [`t${call}`, [call, call + 0.5], call, [call, `t${call}`], call % 2 === 1]));
  }
});

/** Opens "nothing.ovi" and gives the source of its error. */
const failing = callee(["n"], ["source"], (b) => {
  b.node("n", "control", I32);
  b.node("path", "path-constant", { value: { kind: 0, components: ["nothing.ovi"] } });
  b.node("open", "open-ovi-reference");
  b.node("fields", "unbundle-by-name", { items: ["source"] });
  b.node("source", "str-indicator");
  b.wire("path.result", "open.ovi-path");
  b.wire("open.error-out", "fields.cluster");
  b.wire("fields.element-0", "source.value");
});

test("an error inside a started call names the OVIs up to the one that was started", async () => {
  // LabVIEW adds one of its own behind it, "Failing.vi.ACBRProxyCaller" and a number, which here makes the call as well and is not said.
  const type = connectorOf(failing);
  const run = program({ "failing.ovi": failing }, (b) => {
    const s = sequence(b, type);
    const reference = s.open("failing.ovi", { options: COLLECT });
    s.start(reference, 1);
    b.node("wait", "wait-on-asynchronous-call", { type });
    b.wire(reference, "wait.reference");
    b.wire(s.lastError(), "wait.error-in");
    b.node("source", "str-indicator");
    b.wire("wait.terminal-1", "source.value");
  });
  assert.match((await run()).source, /^Open OVI Reference in failing\.ovi<APPEND>/);
});

test("the clones made while the Run goes on begin with nothing of what the heap held before", async () => {
  // The scheduler's record of a clone's clumps once kept what was in its block: a call that somebody waited for was taken for one that nobody does.
  const run = rows({ "counter.ovi": counter(REENTRANT.shared, 0) }, (s) => {
    const references = Array.from({ length: 40 }, () => s.open("counter.ovi", { options: COLLECT }));
    references.forEach((reference, index) => { s.start(reference, index); s.wait(reference, `w${index}`); s.call(reference, 1, `c${index}`); });
  });
  for (let turn = 0; turn < 10; turn++) {
    const results = await run(onPool());
    assert.deepEqual(results.error, NO_ERROR);
    for (let index = 0; index < 40; index++) assert.equal(results[`c${index}`], index + 1);
  }
});
