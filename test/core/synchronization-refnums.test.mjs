// The refnums of queues, notifiers and occurrences as controls, indicators and constants (DT-170): a subOVI's connector pane
// takes one and gives one, and one that names nothing is Not A Refnum. What each function does with a refnum that is not valid is
// measured (labview-captures/reports/2026-12-26-synchronization.md).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { blockForTerminal } from "../../core/model/create-on-terminal.ts";
import * as Gr from "../../core/model/graph.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import { ERROR } from "../../core/model/types.ts";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";

const INVALID_REFNUM = 1;
const NO_ERROR = { status: false, code: 0, source: "" };
const QUEUE = { refnum: "Queue", of: "number" };
const NOTIFIER = { refnum: "Notifier", of: "number" };
const OCCURRENCE = { refnum: "Occurrence" };

/** Runs `vi`; the values shown come back by the names `vi` gave its nodes. */
async function run(vi, cat = CAT) {
  const compiled = compilar(vi.g, cat);
  assert.deepEqual(compiled.errores ?? [], []);
  const written = await ejecutar(compiled, {});
  return Object.fromEntries(Object.entries(vi.id).filter(([, id]) => written[id] !== undefined).map(([name, id]) => [name, written[id]]));
}

const errorIndicator = (b, name, from) => {
  b.node(name, "cluster-indicator", { type: ERROR, style: "error-out" });
  b.wire(from, `${name}.value`);
};

/** A subOVI that puts `value` in the queue or the notifier it is given, and gives its refnum back. */
const putter = (type, block, [refnumIn, valueIn, refnumOut], value) =>
  buildOVI(CAT, (b) => {
    b.node("given", "refnum-control", { type });
    b.node("value", "const", { value });
    b.node("put", block);
    b.node("back", "refnum-indicator", { type });
    b.wire("given.result", `put.${refnumIn}`);
    b.wire("value.result", `put.${valueIn}`);
    b.wire(`put.${refnumOut}`, "back.value");
    b.connector(["given"], ["back"]);
  });

test("a subOVI puts an element in the queue whose refnum its connector pane takes, and gives the refnum back", async () => {
  const cat = callerCatalog({ "put.ovi": putter(QUEUE, "enqueue-element", ["queue", "element", "queue-out"], 7.5) });
  const caller = buildOVI(cat, (b) => {
    b.node("type", "const", { value: 0 });
    b.node("obtain", "obtain-queue");
    b.node("call", "subvi", { vi: "put.ovi" });
    b.node("take", "dequeue-element");
    b.node("element", "indicator", { type: "number" });
    b.wire("type.result", "obtain.element-data-type");
    b.wire("obtain.queue-out", "call.refnum-control_1");
    b.wire("call.refnum-indicator_1", "take.queue");
    b.wire("take.element", "element.value");
    errorIndicator(b, "error", "take.error-out");
  });
  const shown = await run(caller, cat);
  assert.equal(shown.element, 7.5);
  assert.deepEqual(shown.error, NO_ERROR);
});

test("a subOVI sends a notification by the refnum its connector pane takes", async () => {
  const cat = callerCatalog({ "send.ovi": putter(NOTIFIER, "send-notification", ["notifier", "notification", "notifier-out"], 2.5) });
  const caller = buildOVI(cat, (b) => {
    b.node("type", "const", { value: 0 });
    b.node("obtain", "obtain-notifier");
    b.node("call", "subvi", { vi: "send.ovi" });
    b.node("wait", "wait-on-notification");
    b.node("notification", "indicator", { type: "number" });
    b.wire("type.result", "obtain.notification-data-type");
    b.wire("obtain.notifier-out", "call.refnum-control_1");
    b.wire("call.refnum-indicator_1", "wait.notifier");
    b.wire("wait.notification", "notification.value");
  });
  assert.equal((await run(caller, cat)).notification, 2.5);
});

test("a subOVI sets the occurrence its connector pane takes, and the caller's wait ends", async () => {
  const setter = buildOVI(CAT, (b) => {
    b.node("given", "refnum-control", { type: OCCURRENCE });
    b.node("set", "set-occurrence");
    b.wire("given.result", "set.occurrence");
    b.connector(["given"], []);
  });
  const cat = callerCatalog({ "set.ovi": setter });
  const caller = buildOVI(cat, (b) => {
    b.node("generate", "generate-occurrence");
    b.node("call", "subvi", { vi: "set.ovi" });
    b.node("wait", "wait-on-occurrence");
    b.node("remember", "bool-const", { value: false });
    b.node("limit", "num-const", { type: "i32", value: 5000 });
    b.node("timedOut", "bool-indicator");
    b.wire("generate.occurrence", "call.refnum-control_1");
    b.wire("generate.occurrence", "wait.occurrence");
    b.wire("remember.result", "wait.ignore-previous");
    b.wire("limit.result", "wait.ms-timeout");
    b.wire("wait.timed-out", "timedOut.value");
  });
  assert.equal((await run(caller, cat)).timedOut, false);
});

test("a queue's refnum of another element type does not go into the connector pane: the wire breaks", () => {
  const ofStrings = buildOVI(CAT, (b) => {
    b.node("given", "refnum-control", { type: { refnum: "Queue", of: "string" } });
    b.connector(["given"], []);
  });
  const cat = callerCatalog({ "strings.ovi": ofStrings });
  const caller = buildOVI(cat, (b) => {
    b.node("type", "const", { value: 0 });
    b.node("obtain", "obtain-queue");
    b.node("call", "subvi", { vi: "strings.ovi" });
    b.wire("type.result", "obtain.element-data-type");
    b.wire("obtain.queue-out", "call.refnum-control_1");
  });
  const wires = [...Gr.tipos(caller.g, cat).cables.values()];
  assert.equal(wires.filter((wire) => wire.roto).length, 1);
});

for (const kind of ["constant", "control"]) {
  test(`a refnum ${kind} names nothing until it is given one: error 1 of a queue and a notifier, and a wait on it times out`, async () => {
    const made = (type) => blockForTerminal(type, kind);
    const vi = buildOVI(CAT, (b) => {
      for (const [name, type, block, port] of [["queue", QUEUE, "flush-queue", "queue"], ["notifier", NOTIFIER, "cancel-notification", "notifier"], ["occurrence", OCCURRENCE, "wait-on-occurrence", "occurrence"]]) {
        b.node(`${name}Refnum`, made(type).tipo, made(type).config);
        b.node(name, block);
        b.wire(`${name}Refnum.result`, `${name}.${port}`);
      }
      errorIndicator(b, "queueError", "queue.error-out");
      errorIndicator(b, "notifierError", "notifier.error-out");
      b.node("timedOut", "bool-indicator");
      b.wire("occurrence.timed-out", "timedOut.value");
    });
    const shown = await run(vi);
    assert.equal(shown.queueError.code, INVALID_REFNUM);
    assert.equal(shown.notifierError.code, INVALID_REFNUM);
    assert.equal(shown.timedOut, true);
  });
}

test("a refnum constant and a refnum control are the same after saving and opening", () => {
  const vi = buildOVI(CAT, (b) => {
    b.node("constant", "refnum-constant", { type: NOTIFIER });
    b.node("control", "refnum-control", { type: QUEUE });
  });
  const types = leer(aTexto(vi.g, CAT), CAT).nodos.map((node) => [node.tipo, node.config.type]);
  assert.deepEqual(types, [["refnum-constant", NOTIFIER], ["refnum-control", QUEUE]]);
});

/** An OVI whose loop reads the state of what its shift register kept from the Run before, once this Run has obtained its own. */
const keeper = ([obtain, dataTypeIn, refnumOut], [status, refnumIn]) =>
  buildOVI(CAT, (b) => {
    b.node("type", "const", { value: 0 });
    b.node("once", "num-const", { type: "i32", value: 1 });
    b.node("obtain", obtain);
    b.loop("loop", "for-loop");
    b.shiftRegister("kept", "loop");
    b.node("status", status, undefined, "loop");
    b.node("error", "cluster-indicator", { type: ERROR, style: "error-out" }, "loop");
    b.wire("type.result", `obtain.${dataTypeIn}`);
    b.wire("once.result", "loop:N.count");
    b.wire(`obtain.${refnumOut}`, "kept.right.value");
    b.wire("kept.left.value", `status.${refnumIn}`);
    b.wire("status.error-out", "error.value");
  });

for (const [kind, obtain, status] of [
  ["queue", ["obtain-queue", "element-data-type", "queue-out"], ["get-queue-status", "queue"]],
  ["notifier", ["obtain-notifier", "notification-data-type", "notifier-out"], ["get-notifier-status", "notifier"]],
]) {
  test(`a ${kind}'s refnum that a shift register kept from the Run before names nothing, not what the new Run obtained`, async () => {
    const vi = keeper(obtain, status);
    const compiled = compilar(vi.g, CAT);
    assert.deepEqual(compiled.errores ?? [], []);
    const estado = {};
    for (let turn = 1; turn <= 3; turn++) {
      const written = await ejecutar(compiled, {}, { estado });
      assert.equal(written[vi.id.error].code, INVALID_REFNUM, `Run ${turn}`);
    }
  });
}

test("an occurrence that a shift register kept from the Run before is still its node's, and this Run's Set ends a wait on it", async () => {
  const vi = buildOVI(CAT, (b) => {
    b.node("once", "num-const", { type: "i32", value: 1 });
    b.node("other", "generate-occurrence");
    b.node("generate", "generate-occurrence");
    b.node("set", "set-occurrence");
    b.loop("loop", "for-loop");
    b.shiftRegister("kept", "loop");
    b.node("remember", "bool-const", { value: false }, "loop");
    b.node("limit", "num-const", { type: "i32", value: 300 }, "loop");
    b.node("wait", "wait-on-occurrence", undefined, "loop");
    b.node("timedOut", "bool-indicator", undefined, "loop");
    b.wire("once.result", "loop:N.count");
    b.wire("generate.occurrence", "set.occurrence");
    b.wire("generate.occurrence", "kept.right.value");
    b.wire("kept.left.value", "wait.occurrence");
    b.wire("remember.result", "wait.ignore-previous");
    b.wire("limit.result", "wait.ms-timeout");
    b.wire("wait.timed-out", "timedOut.value");
  });
  const compiled = compilar(vi.g, CAT);
  assert.deepEqual(compiled.errores ?? [], []);
  const estado = {};
  const timedOut = [];
  for (let turn = 0; turn < 3; turn++) timedOut.push((await ejecutar(compiled, {}, { estado }))[vi.id.timedOut]);
  assert.deepEqual(timedOut, [true, false, false]);
});
