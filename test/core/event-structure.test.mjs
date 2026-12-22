// The Event Structure (DT-146), case by case as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-22-event-structure-runtime-scripted.md and -operator.md). The operator is an inbox
// written at moments of the Run's clock: on one thread the virtual one, so nothing depends on the machine's load.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { createControlInbox } from "../../core/runtime/panel-inbox-writer.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import { ERROR } from "../../core/model/types.ts";
import { OPERATOR_EVENT } from "../../core/model/operator-events.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const pool = createNodePool(3);
after(() => pool.close());
const RUN_LIMIT_MS = 10_000;

const TIMEOUT = { event: "timeout" };
const TIMEOUT_TAG = 0;
/** What each case adds to the log: its tag, OldVal, NewVal and Time (a Timeout, no values). */
const ROW = 4;

/**
 * An OVI with the numeric controls `controls`, the switch `stop` and one While Loop for each structure of `structures`,
 * whose Event Structure has a case for Timeout, one for the Value Change of each control, tagged 1, 2…, which waits
 * `holds` ms, and one for `stop`, which ends the loop. Each loop shows its log, a list of ROW numbers a case.
 * `event(control)` gives what the case asks of its event (`lock`, `limit`); `extra(b)` adds to the diagram.
 */
function loggers({ controls = ["a", "b"], structures = [{}], event = () => ({}), locks = false, extra = () => {} }) {
  return buildOVI(CAT, (b) => {
    controls.forEach((name) => b.node(name, "control"));
    b.node("stop", "bool-control", { mechanical: "switch-when-pressed" });
    structures.forEach(({ timeout, holds = 0, delay }, index) => {
      const [loop, structure, log] = [`loop${index}`, `events${index}`, `log${index}`];
      b.loop(loop, "while-loop");
      b.loop(structure, "event-structure");
      b.inside(structure, loop);
      const change = (name) => ({ eventos: [{ event: "value-change", source: b.nodeName(name), ...(name === "stop" ? {} : event(name)), ...(locks ? { lock: true } : {}) }] });
      b.frames(structure, [{ de: 0, eventos: [TIMEOUT] }, ...controls.map(change), change("stop")]);
      b.shiftRegister(log, loop);
      b.node(`none${index}`, "arr-const", { type: { array: "number" }, value: [] });
      b.wire(`none${index}.result`, `${log}.left.init`);
      b.node(`${log}Shown`, "arr-indicator", { type: { array: "number" } });
      b.tunnel(`out${index}`, structure, "out");
      b.wire(`out${index}.y`, `${log}.right.value`);
      b.wire(`${log}.right.result`, `${log}Shown.value`);
      if (timeout !== undefined) {
        b.node(`ms${index}`, "const", { value: timeout, type: "i32" }, loop);
        b.wire(`ms${index}.result`, `${structure}:timeout.timeout`);
      }
      if (delay) {
        b.node(`wait${index}`, "wait-ms");
        b.node(`delay${index}`, "const", { value: delay });
        b.wire(`delay${index}.result`, `wait${index}.ms`);
        b.node(`reached${index}`, "increment", null, loop);
        b.wire(`wait${index}.result`, `reached${index}.x`);
      }
      ["timeout", ...controls, "stop"].forEach((name, frame) => logCase(b, { index, structure, log, name, frame, holds }));
    });
    extra(b);
  });
}

/** The case `frame` of a logger: its data node and the row it adds to the log. */
function logCase(b, { index, structure, log, name, frame, holds }) {
  const id = (part) => `${part}${index}${name}`;
  const isStop = name === "stop";
  const items = name === "timeout" ? ["Time"] : ["Time", "OldVal", "NewVal"];
  b.node(id("data"), "event-data-node", { items }, structure, frame);
  b.node(id("row"), "build-array", { inputs: 1 + ROW }, structure, frame);
  b.wire(`${log}.left.value`, `${id("row")}.element-0`);
  b.node(id("tag"), "const", { value: isStop ? -1 : frame }, structure, frame);
  b.wire(`${id("tag")}.result`, `${id("row")}.element-1`);
  const values = ["row-1", "row-2"].map((port, position) => {
    if (name === "timeout" || isStop) {
      b.node(id(`zero${position}`), "const", { value: 0 }, structure, frame);
      return `${id(`zero${position}`)}.result`;
    }
    return `${id("data")}.${port}`;
  });
  values.forEach((value, position) => b.wire(value, `${id("row")}.element-${2 + position}`));
  b.wire(`${id("data")}.row-0`, `${id("row")}.element-4`);
  b.wire(`${id("row")}.result`, `out${index}.x-${frame}`);
  if (isStop) b.wire(`${id("data")}.row-2`, `loop${index}:stop.stop`);
  if (holds && frame > 0 && !isStop) {
    b.node(id("hold"), "const", { value: holds }, structure, frame);
    b.node(id("holding"), "wait-ms", null, structure, frame);
    b.wire(`${id("hold")}.result`, `${id("holding")}.ms`);
  }
}

/** The log `values` as rows of `[tag, old, new, time]`. */
const rowsOf = (values) => Array.from({ length: values.length / ROW }, (_, row) => values.slice(row * ROW, (row + 1) * ROW));
const withoutTime = (rows) => rows.filter(([tag]) => tag >= 0).map(([tag, before, now]) => [tag, before, now]);

function compiled(ovi) {
  const result = compilar(ovi.g, CAT);
  assert.deepEqual(result.errores ?? [], []);
  return result;
}

/**
 * Runs `ovi` on the virtual clock while an operator does `script`: `[moment, control, value]` each, and `[moment, act]`
 * for anything else. Gives the rows of each log and what the Run showed.
 */
async function operate(ovi, script, { host = createVirtualHost(), values = {}, ...options } = {}) {
  const inbox = createControlInbox();
  // The script starts with the Run: the virtual clock would run it all while the module is made ready.
  let started = false;
  const startScript = () => {
    if (started) return;
    started = true;
    for (const [moment, what, value] of script) host.setTimer(moment, () => (typeof what === "function" ? what(inbox) : inbox.write(ovi.id[what], value)));
  };
  const shown = await ejecutar(compiled(ovi), Object.fromEntries(Object.entries(values).map(([name, value]) => [ovi.id[name], value])), { host, inbox, alAcabarTurno: startScript, senal: AbortSignal.timeout(RUN_LIMIT_MS), ...options });
  const logs = Object.keys(ovi.id).filter((name) => /^log\d+Shown$/.test(name)).map((name) => rowsOf(shown[ovi.id[name]]));
  return { logs, shown, inbox };
}

test("events come out in the order they happened, across controls, each with its own old and new value", async () => {
  const ovi = loggers({ structures: [{ holds: 400 }] });
  const { logs: [log] } = await operate(ovi, [[10, "a", 1], [13, "a", 2], [16, "b", 3], [19, "a", 4], [22, "b", 5], [25, "a", 6], [3000, "stop", true]]);
  assert.deepEqual(withoutTime(log), [[1, 0, 1], [1, 1, 2], [2, 0, 3], [1, 2, 4], [2, 3, 5], [1, 4, 6]]);
  assert.deepEqual(log.slice(0, 6).map((row) => row[3]), [10, 13, 16, 19, 22, 25], "Time is when it happened, not when it was handled");
});

test("several changes between two turns are as many events, and a change to the same value is one", async () => {
  const ovi = loggers({});
  const { logs: [log] } = await operate(ovi, [[10, (inbox) => [1, 2, 2, 5].forEach((value) => inbox.write(ovi.id.a, value))], [20, "stop", true]]);
  assert.deepEqual(withoutTime(log), [[1, 0, 1], [1, 1, 2], [1, 2, 2], [1, 2, 5]]);
});

test("two structures that handle one event each get every one, at their own pace", async () => {
  const ovi = loggers({ controls: ["a"], structures: [{ holds: 200 }, { holds: 50 }] });
  const { logs } = await operate(ovi, [[10, "a", 1], [14, "a", 2], [18, "a", 3], [2000, "stop", true]]);
  for (const log of logs) assert.deepEqual(withoutTime(log), [[1, 0, 1], [1, 1, 2], [1, 2, 3]]);
});

test("an event before the structure is first reached waits for it, and none is left for the next Run", async () => {
  const ovi = loggers({ controls: ["a"], structures: [{ delay: 600 }] });
  const { logs: [log] } = await operate(ovi, [[100, "a", 1], [104, "a", 2], [1000, "stop", true]]);
  assert.deepEqual(log.slice(0, 2), [[1, 0, 1, 100], [1, 1, 2, 104]]);
  // A Run cut while two events wait, its memory kept for the next as the editor keeps it.
  const estado = {};
  const cut = new AbortController();
  await assert.rejects(operate(ovi, [[100, "a", 1], [104, "a", 2], [200, () => cut.abort()]], { estado, senal: cut.signal }), { abortado: true });
  const { logs: [next] } = await operate(ovi, [[1000, "stop", true]], { estado });
  assert.deepEqual(next, [[-1, 0, 0, 1000]]);
});

test("the values a Run starts with are no events, and lock nothing, in the first Run and in the next", async () => {
  const ovi = loggers({ locks: true });
  const estado = {};
  for (const values of [{ a: 5, b: 6 }, { a: 7, b: 8 }]) {
    const { logs: [log] } = await operate(ovi, [[10, "a", 1], [20, "b", 2], [30, "stop", true]], { values, estado });
    assert.deepEqual(withoutTime(log), [[1, values.a, 1], [2, values.b, 2]]);
  }
});

for (const [timeout, wanted] of [[-1, []], [-5, []], [100, [100, 200, 300, 400]]]) {
  test(`a timeout of ${timeout} ms`, async () => {
    const { logs: [log] } = await operate(loggers({ structures: [{ timeout }] }), [[450, "stop", true]]);
    assert.deepEqual(log.filter(([tag]) => tag === TIMEOUT_TAG).map((row) => row[3]), wanted);
  });
}

test("a timeout of 0 runs its case at once each time, but an event that waits goes first", async () => {
  const { logs: [log] } = await operate(loggers({ structures: [{ timeout: 0, delay: 50 }] }), [[10, "a", 7], [12, "stop", true]]);
  assert.deepEqual(log.map(([tag]) => tag), [1, -1]);
});

test("the timeout counts from zero each time the structure is reached", async () => {
  const events = [1, 2, 3, 4, 5, 6].map((value) => [value * 60, "a", value]);
  const { logs: [log] } = await operate(loggers({ structures: [{ timeout: 150 }] }), [...events, [600, "stop", true]]);
  assert.deepEqual(log.map(([tag, , , time]) => [tag, time]), [...events.map(([time]) => [1, time]), [TIMEOUT_TAG, 510], [-1, 600]]);
});

test("a limit keeps the newest of those that wait, with its own values", async () => {
  const ovi = loggers({ controls: ["a"], structures: [{ holds: 1000 }], event: () => ({ limit: 1 }) });
  const { logs: [log] } = await operate(ovi, [[10, "a", 1], [110, "a", 2], [210, "a", 3], [310, "a", 4], [410, "a", 5], [5000, "stop", true]]);
  assert.deepEqual(log.slice(0, -1), [[1, 0, 1, 10], [1, 4, 5, 410]]);
});

test("while an event locks the panel nothing the operator does is applied, and nothing is lost", async () => {
  const locked = [];
  const ovi = loggers({ structures: [{ holds: 2000 }], event: (name) => (name === "a" || name === "b" ? { lock: true } : {}) });
  const host = createVirtualHost();
  const moments = [];
  const { logs: [log] } = await operate(ovi, [[10, "a", 3], [353, "b", 8], [825, "a", 4], [1495, "stop", true]], { host, onPanelLocked: (on) => (locked.push(on), moments.push(host.now())) });
  assert.deepEqual(log.map(([tag, before, now, time]) => [tag, before, now, time]), [[1, 0, 3, 10], [2, 0, 8, 2010], [1, 3, 4, 4010], [-1, 0, 0, 6010]], "Time is when it was applied");
  assert.equal(locked[0], true);
  assert.equal(locked.at(-1), false);
});

test("a lock that is over before anybody looked is told all the same, so that no viewer waits for it", async () => {
  const told = [];
  const changes = [[100, "a", 1], [300, "a", 2], [500, "a", 3]];
  const host = createVirtualHost();
  await operate(loggers({ locks: true }), [...changes, [700, "stop", true]], { host, onPanelLocked: (on) => told.push([on, host.now()]) });
  for (const [time] of changes) assert.ok(told.some(([on, when]) => !on && when >= time && when < time + 200), `the change at ${time}`);
});

/**
 * An OVI whose Event Structure logs [tag, Button, Coords' first, VKey] of each event of `events` (the first is tag 1), and
 * ends with the switch `stop`.
 */
function operatorLogger(events, sourceOf = () => ({ scope: "pane" })) {
  return buildOVI(CAT, (b) => {
    b.node("a", "control");
    b.node("stop", "bool-control", { mechanical: "switch-when-pressed" });
    b.loop("loop0", "while-loop");
    b.loop("events0", "event-structure");
    b.inside("events0", "loop0");
    const source = (event) => { const at = sourceOf(event); return typeof at === "string" ? b.nodeName(at) : at; };
    b.frames("events0", [{ de: 0, eventos: [TIMEOUT] }, ...events.map(({ event, ...asks }) => ({ eventos: [{ event, source: source(event), ...asks }] })), { eventos: [{ event: "value-change", source: b.nodeName("stop") }] }]);
    b.shiftRegister("log0", "loop0");
    b.node("none0", "arr-const", { type: { array: "number" }, value: [] });
    b.wire("none0.result", "log0.left.init");
    b.node("log0Shown", "arr-indicator", { type: { array: "number" } });
    b.tunnel("out0", "events0", "out");
    b.wire("out0.y", "log0.right.value");
    b.wire("log0.right.result", "log0Shown.value");
    b.wire("log0.left.value", "out0.x-0");
    events.forEach(({ event }, index) => {
      const frame = index + 1;
      const id = (part) => `${part}${frame}`;
      const isKey = event.startsWith("key");
      b.node(id("data"), "event-data-node", { items: isKey ? ["Char", "ScanCode"] : ["Button", "Coords"] }, "events0", frame);
      b.node(id("row"), "build-array", { inputs: 1 + ROW }, "events0", frame);
      b.node(id("tag"), "const", { value: frame }, "events0", frame);
      b.wire("log0.left.value", `${id("row")}.element-0`);
      b.wire(`${id("tag")}.result`, `${id("row")}.element-1`);
      b.wire(`${id("data")}.row-0`, `${id("row")}.element-2`);
      if (isKey) ["element-3", "element-4"].forEach((port) => b.wire(`${id("data")}.row-1`, `${id("row")}.${port}`));
      else {
        b.node(id("point"), "unbundle", { type: OPERATOR_EVENT.cluster[0].type }, "events0", frame);
        b.wire(`${id("data")}.row-1`, `${id("point")}.value`);
        [0, 1].forEach((axis) => b.wire(`${id("point")}.campo-${axis}`, `${id("row")}.element-${3 + axis}`));
      }
      b.wire(`${id("row")}.result`, `out0.x-${frame}`);
    });
    const last = events.length + 1;
    b.node("ended", "event-data-node", { items: ["NewVal"] }, "events0", last);
    b.wire("ended.row-0", "loop0:stop.stop");
    b.wire("log0.left.value", `out0.x-${last}`);
  });
}

test("the mouse's and the keyboard's events come with their fields, in one order with the changes of the controls", async () => {
  const ovi = operatorLogger([{ event: "mouse-down" }, { event: "key-down" }, { event: "mouse-move" }], (event) => (event === "key-down" ? { scope: "this-ovi" } : event === "mouse-move" ? "a" : { scope: "pane" }));
  const press = { event: "mouse-down", scope: "pane", fields: { Button: 2, Coords: { Horizontal: 30, Vertical: -4 } } };
  const key = { event: "key-down", scope: "this-ovi", fields: { Char: 65, ScanCode: 38 } };
  const move = { event: "mouse-move", scope: "control", nodo: ovi.id.a, fields: { Coords: { Horizontal: 7, Vertical: 8 } } };
  const all = (inbox) => {
    [press, key, move, press].forEach((operatorEvent) => inbox.raise(operatorEvent));
    inbox.write(ovi.id.stop, true);
    inbox.raise(press);
  };
  const { logs: [log], inbox } = await operate(ovi, [[10, all]]);
  assert.deepEqual(log, [[1, 2, 30, -4], [2, 65, 38, 38], [3, 0, 7, 8], [1, 2, 30, -4]]);
  assert.equal(inbox.refused, 0);
});

test("an event nobody handles, or whose fields are not its own, is refused and raises nothing", async () => {
  const ovi = operatorLogger([{ event: "mouse-down" }]);
  const wrong = [{ event: "mouse-up", scope: "pane", fields: {} }, { event: "mouse-down", scope: "control", nodo: ovi.id.a, fields: {} }, { event: "mouse-down", scope: "pane", fields: { Coords: "here" } }];
  const { logs: [log], inbox } = await operate(ovi, [[10, (box) => wrong.forEach((operatorEvent) => box.raise(operatorEvent))], [20, "stop", true]]);
  assert.deepEqual([log, inbox.refused], [[], wrong.length]);
});

test("an event of the mouse that locks the panel holds back what comes after it", async () => {
  const ovi = operatorLogger([{ event: "mouse-down", lock: true }]);
  const told = [];
  const press = { event: "mouse-down", scope: "pane", fields: { Button: 1 } };
  const { logs: [log] } = await operate(ovi, [[10, (box) => (box.raise(press), box.raise(press))], [20, "stop", true]], { onPanelLocked: (on) => told.push(on) });
  assert.equal(log.length, 2);
  assert.equal(told.at(-1), false);
});

const PANEL_CLOSE = { event: "panel-close?", scope: "this-ovi" };
const CLOSE_TAG = 9;

/**
 * An OVI with a While Loop for each of `answers`, whose Event Structure handles the change of `a` (tag 1, locked if `locks`, for
 * `holds` ms), Panel Close? (CLOSE_TAG, for 100 ms), which it answers with the loop's of `answers` or leaves unwired
 * with null, and `stop`, which ends the loop. Each logs `[tag, Time]`. Something else of the OVI runs for `goesOnFor` ms.
 */
function closers(answers, { locks = false, holds = 0, handles = true, goesOnFor = 0 } = {}) {
  return buildOVI(CAT, (b) => {
    if (goesOnFor) {
      b.node("rest", "const", { value: goesOnFor });
      b.node("goingOn", "wait-ms");
      b.wire("rest.result", "goingOn.ms");
    }
    b.node("a", "control");
    b.node("stop", "bool-control", { mechanical: "switch-when-pressed" });
    answers.forEach((answer, index) => {
      const at = (part) => `${part}${index}`;
      b.loop(at("loop"), "while-loop");
      b.loop(at("events"), "event-structure");
      b.inside(at("events"), at("loop"));
      const cases = [{ tag: 1, eventos: [{ event: "value-change", source: b.nodeName("a"), ...(locks && { lock: true }) }], waits: holds }];
      if (handles) cases.push({ tag: CLOSE_TAG, eventos: [{ event: PANEL_CLOSE.event, source: { scope: PANEL_CLOSE.scope } }], waits: 100 });
      const last = cases.length;
      b.frames(at("events"), [...cases.map(({ eventos }, frame) => ({ ...(frame === 0 && { de: 0 }), eventos })), { eventos: [{ event: "value-change", source: b.nodeName("stop") }] }]);
      b.shiftRegister(at("log"), at("loop"));
      b.node(at("none"), "arr-const", { type: { array: "number" }, value: [] });
      b.wire(`${at("none")}.result`, `${at("log")}.left.init`);
      b.node(`${at("log")}Shown`, "arr-indicator", { type: { array: "number" } });
      b.tunnel(at("out"), at("events"), "out");
      b.wire(`${at("out")}.y`, `${at("log")}.right.value`);
      b.wire(`${at("log")}.right.result`, `${at("log")}Shown.value`);
      cases.forEach(({ tag, waits }, frame) => {
        const id = (part) => `${part}${index}-${frame}`;
        const node = (name, tipo, config) => b.node(id(name), tipo, config, at("events"), frame);
        node("data", "event-data-node", { items: ["Time"] });
        node("tag", "const", { value: tag });
        node("row", "build-array", { inputs: 1 + CLOSE_ROW });
        b.wire(`${at("log")}.left.value`, `${id("row")}.element-0`);
        b.wire(`${id("tag")}.result`, `${id("row")}.element-1`);
        b.wire(`${id("data")}.row-0`, `${id("row")}.element-2`);
        b.wire(`${id("row")}.result`, `${at("out")}.x-${frame}`);
        node("ms", "const", { value: waits });
        node("wait", "wait-ms");
        b.wire(`${id("ms")}.result`, `${id("wait")}.ms`);
        if (tag !== CLOSE_TAG) return;
        node("filter", "event-filter-node", { items: ["Discard?"] });
        if (answer === null) return;
        node("answer", "bool-const", { value: answer });
        b.wire(`${id("answer")}.result`, `${id("filter")}.row-0`);
      });
      b.node(at("ended"), "event-data-node", { items: ["NewVal"] }, at("events"), last);
      b.wire(`${at("ended")}.row-0`, `${at("loop")}:stop.stop`);
      b.wire(`${at("log")}.left.value`, `${at("out")}.x-${last}`);
    });
  });
}
const CLOSE_ROW = 2;

/** Runs `ovi` while its window is asked to close at each of `asked` and `script` is done: the logs, and when it was let close. */
async function closeWindow(ovi, asked, script = [], stop = 5000) {
  const host = createVirtualHost();
  const [closed, locked] = [[], []];
  const requests = asked.map((moment) => [moment, (inbox) => inbox.raise(PANEL_CLOSE)]);
  const { shown, inbox } = await operate(ovi, [...requests, ...script, [stop, "stop", true]], { host, onMayClose: () => closed.push(host.now()), onPanelLocked: (on) => locked.push(on) });
  const logs = Object.keys(ovi.id).filter((name) => /^log\d+Shown$/.test(name)).map((name) => {
    const values = shown[ovi.id[name]];
    return Array.from({ length: values.length / CLOSE_ROW }, (_, row) => values.slice(row * CLOSE_ROW, (row + 1) * CLOSE_ROW));
  });
  assert.equal(inbox.refused, 0);
  return { logs, closed, locked, ended: host.now() };
}

test("Panel Close? with Discard? TRUE keeps the window, and with FALSE or unwired lets it close when its case ends", async () => {
  const kept = await closeWindow(closers([true]), [10]);
  assert.deepEqual([kept.logs, kept.closed], [[[[CLOSE_TAG, 10]]], []]);
  for (const answer of [false, null]) {
    const { logs, closed } = await closeWindow(closers([answer]), [10]);
    assert.deepEqual(logs, [[[CLOSE_TAG, 10]]]);
    assert.equal(closed.length, 1);
    assert.ok(closed[0] >= 110, `the window waited for the case: ${closed[0]}`);
  }
});

test("the window asked to close three times while a case runs gives three Panel Close?, one after another", async () => {
  const { logs: [log], closed } = await closeWindow(closers([true], { holds: 300 }), [20, 30, 40], [[10, "a", 1]]);
  assert.deepEqual(log.map(([tag]) => tag), [1, CLOSE_TAG, CLOSE_TAG, CLOSE_TAG]);
  assert.equal(log[1][1], 20, "it happened when it was asked: the case that ran did not lock the panel");
  assert.ok(log[2][1] >= 410, "the next one waited for the lock of the first");
  assert.deepEqual(closed, []);
});

test("two structures that handle Panel Close? are asked one after another, and the first TRUE ends it", async () => {
  const tags = ({ logs }) => logs.map((log) => log.map(([tag]) => tag));
  const [first, second, neither] = [await closeWindow(closers([true, false]), [10]), await closeWindow(closers([false, true]), [10]), await closeWindow(closers([false, false]), [10])];
  assert.deepEqual([tags(first), first.closed], [[[CLOSE_TAG], []], []]);
  assert.deepEqual([tags(second), second.closed], [[[CLOSE_TAG], [CLOSE_TAG]], []]);
  assert.deepEqual(tags(neither), [[CLOSE_TAG], [CLOSE_TAG]]);
  assert.ok(neither.closed.length === 1 && neither.closed[0] >= 210);
});

test("a panel locked by another event keeps the window until its case ends, Panel Close? handled or not", async () => {
  const handled = await closeWindow(closers([null], { locks: true, holds: 300 }), [50], [[10, "a", 1]]);
  assert.ok(handled.logs[0][1][1] >= 310, "Panel Close? happens as the panel opens");
  assert.ok(handled.closed[0] >= 410);
  const unhandled = await closeWindow(closers([null], { locks: true, holds: 300, handles: false }), [50], [[10, "a", 1]]);
  assert.ok(unhandled.closed.length === 1 && unhandled.closed[0] >= 310);
});

test("a Panel Close? that no structure will reach any more keeps the window and the panel locked while the OVI runs", async () => {
  const { closed, logs, locked, ended } = await closeWindow(closers([null], { goesOnFor: 1000 }), [100], [[50, "stop", true]]);
  assert.deepEqual([closed, logs], [[], [[]]]);
  assert.equal(locked.at(-1), true);
  assert.ok(ended >= 1000, "the OVI ran on");
});

test("Abort ends the Run at once while an event locks the panel, with operations held back", async () => {
  const host = createVirtualHost();
  const abort = new AbortController();
  const ovi = loggers({ structures: [{ holds: 60_000 }], locks: true });
  let ended;
  const script = [[10, "a", 1], [20, "b", 2], [30, () => abort.abort()]];
  await assert.rejects(operate(ovi, script, { host, senal: abort.signal }).finally(() => (ended = host.now())), { abortado: true });
  assert.equal(ended, 30);
});

test("a viewer that floods a structure's Run is refused what passes the limit, and what came before is kept", () => {
  const inbox = createControlInbox();
  inbox.everyWrite = true;
  for (let value = 0; value < 10_005; value++) inbox.write("a", value);
  assert.equal(inbox.refused, 5);
  const ENTRY_BYTES = 8 + 8;
  assert.equal(inbox.take([{ nodo: "a", tipo: "number" }]).length, 10_000 * ENTRY_BYTES);
});

test("an Event Structure is saved with its events by name, and opens as it was", () => {
  const { g } = loggers({ event: (name) => (name === "a" ? { lock: true, limit: 3 } : {}), structures: [{ timeout: 100 }] });
  const text = aTexto(g, CAT);
  const [structure] = JSON.parse(text)["block-diagram"].structures[0].body.structures;
  assert.deepEqual(structure.frames.map((frame) => frame.events), [
    [{ event: "timeout" }],
    [{ source: "control_1", event: "value-change", lock: true, limit: 3 }],
    [{ source: "control_2", event: "value-change" }],
    [{ source: "bool-control_1", event: "value-change" }],
  ]);
  assert.equal(aTexto(leer(text, CAT), CAT), text);
});

// ——— Who raises a Value Change ———

/** A Property Node of the control `target` that writes `value` to `property` once the constant is there. */
function writeByProperty(b, name, target, property, type, value) {
  const block = type === "string" ? "str-const" : type === "boolean" ? "bool-const" : type?.array ? "arr-const" : type?.cluster ? "cluster-constant" : "const";
  b.node(name, "property-node", { class: "Control", link: b.nodeName(target), rows: [{ property, write: true }] });
  b.node(`${name}Value`, block, { value, ...(block === "str-const" || block === "bool-const" ? {} : { type }) });
  b.wire(`${name}Value.result`, `${name}.row-0`);
  b.node(`${name}Error`, "cluster-indicator", { type: ERROR, style: "error-out" });
  b.wire(`${name}.error-out`, `${name}Error.value`);
}
const local = (b, name, target, value) => {
  b.node(name, "local-variable", { link: b.nodeName(target), write: true });
  b.node(`${name}Value`, "const", { value });
  b.wire(`${name}Value.result`, `${name}.value`);
};

test("a Local Variable and Value change a control with no event, and the next event's OldVal knows it", async () => {
  const ovi = loggers({ extra: (b) => {
    local(b, "local", "a", 42);
    writeByProperty(b, "byValue", "b", "Value", "number", 7);
  } });
  const { logs: [log] } = await operate(ovi, [[50, "a", 50], [60, "b", 8], [70, "stop", true]]);
  assert.deepEqual(withoutTime(log), [[1, 42, 50], [2, 7, 8]]);
});

test("Value (Signaling) changes a control with its event, and the panel shows it", async () => {
  const told = [];
  const ovi = loggers({ controls: ["a"], extra: (b) => writeByProperty(b, "signal", "a", "Value (Signaling)", "number", 12) });
  const { logs: [log] } = await operate(ovi, [[50, "stop", true]], { alEscribirControl: (nodo, value) => told.push([nodo, value]) });
  assert.deepEqual(withoutTime(log), [[1, 0, 12]]);
  assert.deepEqual(told, [[ovi.id.a, 12]]);
});

test("Value (Signaling) on a Boolean with a latch is error 1193, and raises nothing", async () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("latch", "bool-control", { mechanical: "latch-when-released" });
    writeByProperty(b, "signal", "latch", "Value (Signaling)", "boolean", true);
    b.loop("es", "event-structure");
    b.node("ms", "const", { value: 100, type: "i32" });
    b.wire("ms.result", "es:timeout.timeout");
    b.frames("es", [{ de: 0, eventos: [TIMEOUT] }, { eventos: [{ event: "value-change", source: b.nodeName("latch") }] }]);
    b.node("which", "indicator");
    [0, 1].forEach((frame) => b.node(`tag${frame}`, "const", { value: 10 + frame }, "es", frame));
    b.tunnel("out", "es", "out");
    [0, 1].forEach((frame) => b.wire(`tag${frame}.result`, `out.x-${frame}`));
    b.wire("out.y", "which.value");
  });
  const { shown } = await operate(ovi, []);
  assert.equal(shown[ovi.id.signalError].code, 1193);
  assert.equal(shown[ovi.id.which], 10, "the Timeout ran");
});

test("a latch raises its event when it is pressed, and none as the diagram reads it", async () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("latch", "bool-control", { mechanical: "latch-when-released" });
    b.loop("loop", "for-loop");
    b.node("three", "const", { value: 3, type: "i32" });
    b.wire("three.result", "loop:N.count");
    b.loop("es", "event-structure");
    b.inside("es", "loop");
    b.node("ms", "const", { value: 200, type: "i32" }, "loop");
    b.wire("ms.result", "es:timeout.timeout");
    b.frames("es", [{ de: 0, eventos: [TIMEOUT] }, { eventos: [{ event: "value-change", source: b.nodeName("latch") }] }]);
    b.node("minus", "bool-const", { value: false }, "es", 0);
    b.node("read", "bool-indicator", null, "es", 1);
    b.inside("latch", "es");
  });
  // The control's terminal is read inside the case that handles it, as LabVIEW asks for.
  const latch = ovi.id.latch;
  ovi.g = { ...ovi.g, nodos: ovi.g.nodos.map((node) => (node.id === latch ? { ...node, dentro: ovi.id.es, marco: 1 } : node)), cables: [...ovi.g.cables, { id: "read", de: { nodo: latch, puerto: "result" }, a: { nodo: ovi.id.read, puerto: "value" } }] };
  const [reads, releases] = [[], []];
  await operate(ovi, [[10, "latch", true]], { alEscribir: (nodo, value) => nodo === ovi.id.read && reads.push(value), alSoltar: (nodo) => releases.push(nodo) });
  assert.deepEqual(reads, [true], "its case ran once");
  assert.deepEqual(releases, [latch]);
});

// ——— What OldVal and NewVal carry ———

const POINT = { cluster: [{ name: "n", type: "i32" }, { name: "text", type: "string" }] };
const VALUES = [
  ["a DBL", "control", "indicator", undefined, 1.5, -2.25],
  ["an I32", "control", "indicator", "i32", -7, 2147483647],
  ["an I64", "control", "indicator", "i64", 5n, -9007199254740993n],
  ["a SGL", "control", "indicator", "sgl", 0.5, 0.25],
  ["a Boolean", "bool-control", "bool-indicator", undefined, true, false],
  ["a string", "str-control", "str-indicator", undefined, "one", "ñ and more"],
  ["an array of strings", "arr-control", "arr-indicator", { array: "string" }, ["a", "b"], []],
  ["a cluster", "cluster-control", "cluster-indicator", POINT, [1, "x"], [2, ""]],
];

for (const [what, control, indicator, type, first, second] of VALUES) {
  for (const by of ["the operator", "Value (Signaling)"]) {
    test(`OldVal and NewVal of ${what} changed by ${by}`, async () => {
      const config = type === undefined ? (control === "bool-control" ? { mechanical: "switch-when-pressed" } : undefined) : { type };
      const ovi = buildOVI(CAT, (b) => {
        b.node("a", control, config);
        b.loop("loop", "for-loop");
        b.node("two", "const", { value: 2, type: "i32" });
        b.wire("two.result", "loop:N.count");
        b.loop("es", "event-structure");
        b.inside("es", "loop");
        b.frames("es", [{ de: 0, eventos: [{ event: "value-change", source: b.nodeName("a") }] }]);
        b.node("data", "event-data-node", { items: ["OldVal", "NewVal"] }, "es", 0);
        const { mechanical: _, ...shownConfig } = config ?? {};
        for (const [row, name] of [[0, "old"], [1, "new"]]) {
          b.node(name, indicator, shownConfig, "es", 0);
          b.wire(`data.row-${row}`, `${name}.value`);
        }
      });
      const [olds, news] = [[], []];
      const options = { alEscribir: (nodo, value) => (nodo === ovi.id.old ? olds.push(value) : news.push(value)) };
      if (by !== "the operator") return signalTwice(ovi, { control, config, first, second });
      await operate(ovi, [[10, "a", first], [20, "a", second]], options);
      assert.deepEqual(news, [first, second]);
      assert.deepEqual(olds.at(-1), first);
    });
  }
}

/** Adds to `ovi` two Value (Signaling) rows on its control, one after the other, runs it and checks the last event. */
async function signalTwice(ovi, { control, config, first, second }) {
  const type = config?.type;
  const constant = { control: type ? "num-const" : "const", "bool-control": "bool-const", "str-control": "str-const", "arr-control": "arr-const", "cluster-control": "cluster-constant" }[control];
  const withSignals = buildOVI(CAT, (b) => {
    b.node("a", control, config);
    b.node("node", "property-node", { class: "Control", link: b.nodeName("a"), rows: [{ property: "Value (Signaling)", write: true }, { property: "Value (Signaling)", write: true }] });
    for (const [row, value] of [first, second].entries()) {
      // An I64 constant holds its digits, which a Number would round (DT-122).
      b.node(`v${row}`, constant, { value: typeof value === "bigint" ? String(value) : value, ...(type ? { type } : {}) });
      b.wire(`v${row}.result`, `node.row-${row}`);
    }
    b.loop("loop", "for-loop");
    b.node("two", "const", { value: 2, type: "i32" });
    b.wire("two.result", "loop:N.count");
    b.loop("es", "event-structure");
    b.inside("es", "loop");
    b.frames("es", [{ de: 0, eventos: [{ event: "value-change", source: b.nodeName("a") }] }]);
    b.node("data", "event-data-node", { items: ["OldVal", "NewVal"] }, "es", 0);
    const { mechanical: _, ...shownConfig } = config ?? {};
    const indicator = control.replace("control", "indicator");
    for (const [row, name] of [[0, "old"], [1, "new"]]) {
      b.node(name, indicator, shownConfig, "es", 0);
      b.wire(`data.row-${row}`, `${name}.value`);
    }
  });
  const { shown } = await operate(withSignals, []);
  assert.deepEqual(shown[withSignals.id.new], second);
  assert.deepEqual(shown[withSignals.id.old], first);
}

// ——— What breaks it ———

/** The reasons an OVI with one Event Structure of the cases `cases(name)` does not compile. */
function reasons(cases, { timeout = false } = {}) {
  const ovi = buildOVI(CAT, (b) => {
    b.node("a", "control");
    b.loop("es", "event-structure");
    b.frames("es", cases(b.nodeName("a")).map((eventos) => ({ eventos })));
    if (!timeout) return;
    b.node("ms", "const", { value: 100, type: "i32" });
    b.wire("ms.result", "es:timeout.timeout");
  });
  return (compilar(ovi.g, CAT).errores ?? []).map((error) => error.motivo);
}

test("a case with no event, an event in two cases, a control that is gone, an unknown event and a timeout nobody handles break it", () => {
  const change = (source) => ({ event: "value-change", source });
  assert.deepEqual(reasons((a) => [[TIMEOUT], [change(a)]]), []);
  assert.deepEqual(reasons((a) => [[change(a)]]), [], "it needs no Timeout case");
  assert.match(reasons((a) => [[change(a)]], { timeout: true }).join(), /no case handles Timeout/);
  assert.match(reasons(() => [[TIMEOUT], []]).join(), /case \[1\] has no event/);
  assert.match(reasons((a) => [[change(a)], [TIMEOUT, change(a)]]).join(), /"Value Change" is handled by cases \[0\] and \[1\]/);
  assert.match(reasons(() => [[change("gone_1")]]).join(), /not on the panel/);
  assert.match(reasons((a) => [[{ event: "tree-drop", source: a }]]).join(), /does not have/);
  assert.match(reasons(() => [[{ event: "value-change", source: { scope: "pane" } }]]).join(), /source that does not give it/);
});

// ——— On every host, one thread and a pool: the real clock, so nothing here depends on when ———

const WAYS_TO_RUN = [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]];

/** Runs `ovi` on the real host while `act(inbox)`, called again and again, operates its panel. */
async function runForReal(ovi, act, options) {
  const inbox = createControlInbox();
  const operator = act && setInterval(() => act(inbox), 1);
  try {
    return { shown: await ejecutar(compiled(ovi), {}, { inbox, senal: AbortSignal.timeout(RUN_LIMIT_MS), ...options }), inbox };
  } finally {
    clearInterval(operator);
  }
}

/**
 * A producer loop that signals the control `target` `count` times with offset + 1, offset + 2…, and a structure in a loop of
 * its own that keeps the OldVal and NewVal of its events until `total` have come.
 */
const SIGNALS = 300;
function producersAndConsumers({ producers, consumers, viewerWrites = 0, lock = false }) {
  const total = producers * SIGNALS + viewerWrites;
  return buildOVI(CAT, (b) => {
    b.node("target", "control");
    const link = b.nodeName("target");
    for (let producer = 0; producer < producers; producer++) {
      const id = (part) => `${part}P${producer}`;
      b.loop(id("loop"), "for-loop");
      b.node(id("count"), "const", { value: SIGNALS, type: "i32" });
      b.wire(`${id("count")}.result`, `${id("loop")}:N.count`);
      b.node(id("offset"), "const", { value: 1 + producer * 1000 }, id("loop"));
      b.node(id("sum"), "add", null, id("loop"));
      b.wire(`${id("loop")}:i.i`, `${id("sum")}.a`);
      b.wire(`${id("offset")}.result`, `${id("sum")}.b`);
      b.node(id("signal"), "property-node", { class: "Control", link, rows: [{ property: "Value (Signaling)", write: true }] }, id("loop"));
      b.wire(`${id("sum")}.result`, `${id("signal")}.row-0`);
    }
    for (let consumer = 0; consumer < consumers; consumer++) {
      const id = (part) => `${part}C${consumer}`;
      b.loop(id("loop"), "for-loop");
      b.node(id("count"), "const", { value: total, type: "i32" });
      b.wire(`${id("count")}.result`, `${id("loop")}:N.count`);
      b.loop(id("es"), "event-structure");
      b.inside(id("es"), id("loop"));
      b.frames(id("es"), [{ de: 0, eventos: [{ event: "value-change", source: link, ...(lock ? { lock: true } : {}) }] }]);
      b.node(id("data"), "event-data-node", { items: ["OldVal", "NewVal"] }, id("es"), 0);
      for (const [row, name] of [[0, "olds"], [1, "news"]]) {
        b.node(id(name), "arr-indicator", { type: { array: "number" } });
        b.wire(`${id("data")}.row-${row}`, `${id(name)}.value`);
      }
    }
  });
}

for (const [where, runOptions] of WAYS_TO_RUN) {
  for (const lock of [false, true]) {
    test(`no event is lost, doubled or out of order between threads${lock ? ", each locking the panel," : ""} ${where}`, async () => {
      const viewerWrites = 40;
      const ovi = producersAndConsumers({ producers: 2, consumers: 2, viewerWrites, lock });
      let written = 0;
      const { shown } = await runForReal(ovi, (inbox) => {
        for (let burst = 0; burst < 5 && written < viewerWrites; burst++) inbox.write(ovi.id.target, 100_000 + written++);
      }, runOptions());
      const wanted = [...[0, 1].flatMap((producer) => Array.from({ length: SIGNALS }, (_, i) => i + 1 + producer * 1000)), ...Array.from({ length: viewerWrites }, (_, i) => 100_000 + i)];
      const [first, second] = [0, 1].map((consumer) => ({ olds: shown[ovi.id[`oldsC${consumer}`]], news: shown[ovi.id[`newsC${consumer}`]] }));
      assert.deepEqual([...first.news].sort((a, b) => a - b), wanted, "every change once");
      assert.deepEqual(first.olds.slice(1), first.news.slice(0, -1), "each OldVal is the NewVal before it");
      assert.deepEqual(second, first, "both structures get the same events in the same order");
      for (const from of [1, 1001, 100_000]) {
        const ofOne = first.news.filter((value) => value >= from && value < from + 900);
        assert.deepEqual(ofOne, [...ofOne].sort((a, b) => a - b), "what one source did stays in its order");
      }
    });
  }

  test(`an event and a timeout that meet wake the structure once ${where}`, async () => {
    // A timeout of 1 ms against signals that come without a pause: a structure woken twice would run a case too many or trap.
    const turns = 200;
    const ovi = buildOVI(CAT, (b) => {
      b.node("target", "control");
      const link = b.nodeName("target");
      b.loop("producer", "for-loop");
      b.node("count", "const", { value: turns, type: "i32" });
      b.wire("count.result", "producer:N.count");
      b.node("one", "const", { value: 1 }, "producer");
      b.node("pause", "wait-ms", null, "producer");
      b.wire("one.result", "pause.ms");
      b.node("signal", "property-node", { class: "Control", link, rows: [{ property: "Value (Signaling)", write: true }] }, "producer");
      b.wire("pause.result", "signal.row-0");
      b.loop("consumer", "while-loop");
      b.loop("es", "event-structure");
      b.inside("es", "consumer");
      b.node("ms", "const", { value: 1, type: "i32" }, "consumer");
      b.wire("ms.result", "es:timeout.timeout");
      b.frames("es", [{ de: 0, eventos: [TIMEOUT] }, { eventos: [{ event: "value-change", source: link }] }]);
      b.shiftRegister("events", "consumer");
      b.node("zero", "const", { value: 0 });
      b.wire("zero.result", "events.left.init");
      b.tunnel("out", "es", "out");
      b.node("more", "increment", null, "es", 1);
      b.wire("events.left.value", "more.x");
      b.wire("more.result", "out.x-1");
      b.wire("events.left.value", "out.x-0");
      b.wire("out.y", "events.right.value");
      b.node("all", "greater-or-equal", null, "consumer");
      b.node("wanted", "const", { value: turns }, "consumer");
      b.wire("out.y", "all.x");
      b.wire("wanted.result", "all.y");
      b.wire("all.result", "consumer:stop.stop");
      b.node("seen", "indicator");
      b.wire("events.right.result", "seen.value");
    });
    const { shown } = await runForReal(ovi, null, runOptions());
    assert.equal(shown[ovi.id.seen], turns);
  });
}
