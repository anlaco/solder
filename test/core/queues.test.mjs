// Queue Operations (DT-130), case by case as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-10-queue-behaviour.md, §n below), each on one thread and on a pool of threads.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ERROR } from "../../core/model/types.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const NO_ERROR = { status: false, code: 0, source: "" };
const INVALID_REFNUM = 1;
const RELEASED_WHILE_WAITING = 1122;
const NOT_FOUND = 1100;
const OTHER_TYPE = 1094;
const ZERO_SIZE = 1548;
const INCOMING = { status: true, code: 5000, source: "x" };

const pool = createNodePool(2);
after(() => pool.close());

/** Runs `vi`; the values shown come back by the names `vi` gave its nodes. */
async function run(vi, options) {
  const compiled = compilar(vi.g, CAT);
  assert.deepEqual(compiled.errores ?? [], []);
  const written = await ejecutar(compiled, {}, options);
  return Object.fromEntries(Object.entries(vi.id).filter(([, id]) => written[id] !== undefined).map(([name, id]) => [name, written[id]]));
}

/** A diagram with a builder of chained queue nodes: each `step` takes the queue and error from the one before. */
function chain(build, { name = "", elementType = "number", maxSize } = {}) {
  return buildOVI(CAT, (b) => {
    let at = 0;
    const constant = (value, type = "number") => {
      const id = `c${at++}`;
      if (type === "boolean") b.node(id, "bool-const", { value });
      else if (type === "string") b.node(id, "str-const", { value });
      else b.node(id, type === "number" ? "const" : "num-const", { value, type });
      return `${id}.result`;
    };
    b.node("obtain", "obtain-queue");
    b.wire(constant(elementType === "string" ? "" : 0, elementType), "obtain.element-data-type");
    if (name) b.wire(constant(name, "string"), "obtain.name");
    if (maxSize !== undefined) b.wire(constant(maxSize, "i32"), "obtain.max-queue-size");
    let last = "obtain";
    const step = (id, kind, inputs = {}) => {
      b.node(id, kind);
      b.wire(`${last}.queue-out`, `${id}.queue`);
      b.wire(`${last}.error-out`, `${id}.error-in`);
      for (const [port, [value, type]] of Object.entries(inputs)) b.wire(constant(value, type), `${id}.${port}`);
      if (kind !== "release-queue") last = id;
      return id;
    };
    const show = (from, name, type) => {
      if (type === ERROR) b.node(name, "cluster-indicator", { type: ERROR, style: "error-out" });
      else if (type?.array) b.node(name, "arr-indicator", { type });
      else b.node(name, "indicator", { type });
      b.wire(from, `${name}.value`);
    };
    build({ b, step, show, constant });
  });
}

for (const [where, options] of [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]]) {
  test(`elements come out in order, one put at the opposite end first ${where} (§1)`, async () => {
    const vi = chain(({ step, show }) => {
      for (const [index, value] of [1.5, 2].entries()) step(`in${index}`, "enqueue-element", { element: [value, "number"] });
      step("front", "enqueue-element-at-opposite-end", { element: [9, "number"] });
      for (const index of [0, 1, 2]) show(`${step(`out${index}`, "dequeue-element")}.element`, `value${index}`, "number");
      show("out2.error-out", "error", ERROR);
    });
    assert.deepEqual(await run(vi, options()), { value0: 9, value1: 1.5, value2: 2, error: NO_ERROR });
  });

  test(`a queue of strings, the messages of a queued message handler, keeps each one whole ${where}`, async () => {
    const vi = chain(({ step, show }) => {
      for (const [index, message] of ["Initialize", "", "Acquire: 10 V"].entries()) step(`in${index}`, "enqueue-element", { element: [message, "string"] });
      step("status", "get-queue-status", { "return-elements": [true, "boolean"] });
      show("status.elements", "pending", { array: "string" });
      for (const index of [0, 1, 2]) show(`${step(`out${index}`, "dequeue-element")}.element`, `message${index}`, "string");
      show("out0.timed-out", "timedOut", "boolean");
    }, { elementType: "string" });
    assert.deepEqual(await run(vi, options()), { pending: ["Initialize", "", "Acquire: 10 V"], message0: "Initialize", message1: "", message2: "Acquire: 10 V", timedOut: false });
  });

  test(`a Dequeue on an empty queue times out with the default element and no error ${where} (§2)`, async () => {
    const vi = chain(({ step, show }) => {
      step("now", "dequeue-element", { timeout: [0, "i32"] });
      step("later", "dequeue-element", { timeout: [50, "i32"] });
      show("now.element", "element", "number");
      show("now.timed-out", "nowTimedOut", "boolean");
      show("later.timed-out", "laterTimedOut", "boolean");
      show("later.error-out", "error", ERROR);
    });
    assert.deepEqual(await run(vi, options()), { element: 0, nowTimedOut: true, laterTimedOut: true, error: NO_ERROR });
  });

  test(`a full queue times out an Enqueue, and a Lossy Enqueue pushes out the oldest ${where} (§3)`, async () => {
    const vi = chain(({ step, show }) => {
      step("one", "enqueue-element", { element: [1, "number"], timeout: [0, "i32"] });
      step("two", "enqueue-element", { element: [2, "number"], timeout: [0, "i32"] });
      step("three", "enqueue-element", { element: [3, "number"], timeout: [0, "i32"] });
      step("lossy", "lossy-enqueue-element", { element: [30, "number"] });
      step("flush", "flush-queue");
      show("three.timed-out", "fullTimedOut", "boolean");
      show("lossy.overflow-element", "overflowElement", "number");
      show("lossy.overflow", "overflow", "boolean");
      show("flush.remaining-elements", "remaining", { array: "number" });
      show("flush.error-out", "error", ERROR);
    }, { maxSize: 2 });
    assert.deepEqual(await run(vi, options()), { fullTimedOut: true, overflowElement: 1, overflow: true, remaining: [2, 30], error: NO_ERROR });
  });

  test(`Preview leaves the element in and Get Queue Status reads the queue ${where} (§4)`, async () => {
    const vi = chain(({ step, show }) => {
      step("five", "enqueue-element", { element: [5, "number"] });
      step("six", "enqueue-element", { element: [6, "number"] });
      step("preview", "preview-queue-element");
      step("status", "get-queue-status", { "return-elements": [true, "boolean"] });
      step("bare", "get-queue-status");
      show("preview.element", "previewed", "number");
      for (const port of ["max-queue-size", "element-count", "pending-remove", "pending-insert"]) show(`status.${port}`, port, "i32");
      show("status.elements", "elements", { array: "number" });
      show("status.queue-name", "name", "string");
      show("bare.elements", "noElements", { array: "number" });
    });
    assert.deepEqual(await run(vi, options()), {
      previewed: 5, "max-queue-size": -1, "element-count": 2, "pending-remove": 0, "pending-insert": 0, elements: [5, 6], name: "", noElements: [],
    });
  });

  test(`a released refnum is error 1 to every function, timed out with it ${where} (§5)`, async () => {
    const vi = chain(({ b, step, show }) => {
      step("seven", "enqueue-element", { element: [7, "number"] });
      step("release", "release-queue");
      b.node("dequeue", "dequeue-element");
      b.wire("seven.queue-out", "dequeue.queue");
      b.wire("release.error-out", "dequeue.error-in");
      show("release.remaining-elements", "remaining", { array: "number" });
      show("dequeue.timed-out", "timedOut", "boolean");
      show("dequeue.error-out", "error", ERROR);
    });
    assert.deepEqual(await run(vi, options()), { remaining: [7], timedOut: true, error: { status: true, code: INVALID_REFNUM, source: "Dequeue Element" } });
  });

  test(`an error in stops every function but Release Queue, which still destroys the queue ${where} (§6)`, async () => {
    const vi = chain(({ b, step, show }) => {
      step("one", "enqueue-element", { element: [1, "number"] });
      b.node("incoming", "error-cluster-constant", { value: INCOMING });
      for (const [id, kind] of [["enqueue", "enqueue-element"], ["release", "release-queue"]]) {
        b.node(id, kind);
        b.wire("one.queue-out", `${id}.queue`);
        b.wire("incoming.result", `${id}.error-in`);
      }
      b.node("two", "const", { value: 2, type: "number" });
      b.wire("two.result", "enqueue.element");
      show("enqueue.error-out", "enqueueError", ERROR);
      show("release.remaining-elements", "remaining", { array: "number" });
      show("release.error-out", "releaseError", ERROR);
    });
    const shown = await run(vi, options());
    assert.deepEqual(shown, { enqueueError: INCOMING, remaining: [1], releaseError: INCOMING });
  });

  test(`a named queue is one queue under two refnums until the last is released ${where} (§7)`, async () => {
    const vi = buildOVI(CAT, (b) => {
      b.node("type", "const", { value: 0, type: "number" });
      b.node("name", "str-const", { value: "Q" });
      b.node("value", "const", { value: 7, type: "number" });
      for (const id of ["first", "second"]) {
        b.node(id, "obtain-queue");
        b.wire("type.result", `${id}.element-data-type`);
        b.wire("name.result", `${id}.name`);
      }
      b.wire("first.error-out", "second.error-in");
      b.node("enqueue", "enqueue-element");
      b.wire("first.queue-out", "enqueue.queue");
      b.wire("value.result", "enqueue.element");
      b.wire("second.error-out", "enqueue.error-in");
      b.node("release", "release-queue");
      b.wire("first.queue-out", "release.queue");
      b.wire("enqueue.error-out", "release.error-in");
      b.node("dequeue", "dequeue-element");
      b.wire("second.queue-out", "dequeue.queue");
      b.wire("release.error-out", "dequeue.error-in");
      for (const [from, name, type] of [["first.created-new", "firstCreated", "boolean"], ["second.created-new", "secondCreated", "boolean"], ["release.queue-name", "name", "string"], ["dequeue.element", "element", "number"]]) {
        b.node(name, "indicator", { type });
        b.wire(from, `${name}.value`);
      }
      b.node("error", "cluster-indicator", { type: ERROR, style: "error-out" });
      b.wire("dequeue.error-out", "error.value");
    });
    assert.deepEqual(await run(vi, options()), { firstCreated: true, secondCreated: false, name: "Q", element: 7, error: NO_ERROR });
  });

  test(`Obtain Queue's errors: a name not found, another type, a size of 0 ${where} (§7, §10)`, async () => {
    const obtainError = (configure) => buildOVI(CAT, (b) => {
      b.node("obtain", "obtain-queue");
      b.node("error", "cluster-indicator", { type: ERROR, style: "error-out" });
      b.wire("obtain.error-out", "error.value");
      configure(b);
    });
    const typed = (b, type, id = "obtain") => {
      b.node(`${id}Type`, type === "number" ? "const" : "num-const", { value: 0, type });
      b.wire(`${id}Type.result`, `${id}.element-data-type`);
    };
    const notFound = obtainError((b) => {
      typed(b, "number");
      b.node("no", "bool-const", { value: false });
      b.wire("no.result", "obtain.create-if-not-found");
    });
    const zero = obtainError((b) => {
      typed(b, "number");
      b.node("size", "num-const", { value: 0, type: "i32" });
      b.wire("size.result", "obtain.max-queue-size");
    });
    const otherType = obtainError((b) => {
      b.node("name", "str-const", { value: "Q" });
      b.node("first", "obtain-queue");
      typed(b, "number", "first");
      typed(b, "i32");
      b.wire("name.result", "first.name");
      b.wire("name.result", "obtain.name");
      b.wire("first.error-out", "obtain.error-in");
    });
    const raised = (code) => ({ error: { status: true, code, source: "Obtain Queue" } });
    assert.deepEqual(await run(notFound, options()), raised(NOT_FOUND));
    assert.deepEqual(await run(zero, options()), raised(ZERO_SIZE));
    assert.deepEqual(await run(otherType, options()), raised(OTHER_TYPE));
  });

  test(`a Dequeue waiting on an empty queue takes the element enqueued later ${where}`, async () => {
    const vi = buildOVI(CAT, (b) => {
      b.node("type", "const", { value: 0, type: "number" });
      b.node("obtain", "obtain-queue");
      b.wire("type.result", "obtain.element-data-type");
      b.node("dequeue", "dequeue-element");
      b.wire("obtain.queue-out", "dequeue.queue");
      b.loop("sequence", "flat-sequence");
      b.frames("sequence", [{ de: 0 }, {}]);
      b.node("ms", "const", { value: 20 }, "sequence", 0);
      b.node("wait", "wait-ms", null, "sequence", 0);
      b.wire("ms.result", "wait.ms");
      b.node("value", "const", { value: 4.5, type: "number" }, "sequence", 1);
      b.node("enqueue", "enqueue-element", null, "sequence", 1);
      b.wire("obtain.queue-out", "enqueue.queue");
      b.wire("value.result", "enqueue.element");
      b.node("element", "indicator", { type: "number" });
      b.wire("dequeue.element", "element.value");
      b.node("timedOut", "indicator", { type: "boolean" });
      b.wire("dequeue.timed-out", "timedOut.value");
    });
    assert.deepEqual(await run(vi, options()), { element: 4.5, timedOut: false });
  });

  test(`a Dequeue waiting when its queue is released ends with error 1122 ${where} (§8)`, async () => {
    const vi = buildOVI(CAT, (b) => {
      b.node("type", "const", { value: 0, type: "number" });
      b.node("obtain", "obtain-queue");
      b.wire("type.result", "obtain.element-data-type");
      b.node("dequeue", "dequeue-element");
      b.wire("obtain.queue-out", "dequeue.queue");
      b.loop("sequence", "flat-sequence");
      b.frames("sequence", [{ de: 0 }, {}]);
      b.node("ms", "const", { value: 20 }, "sequence", 0);
      b.node("wait", "wait-ms", null, "sequence", 0);
      b.wire("ms.result", "wait.ms");
      b.node("release", "release-queue", null, "sequence", 1);
      b.wire("obtain.queue-out", "release.queue");
      b.node("timedOut", "indicator", { type: "boolean" });
      b.wire("dequeue.timed-out", "timedOut.value");
      b.node("error", "cluster-indicator", { type: ERROR, style: "error-out" });
      b.wire("dequeue.error-out", "error.value");
    });
    assert.deepEqual(await run(vi, options()), { timedOut: true, error: { status: true, code: RELEASED_WHILE_WAITING, source: "Dequeue Element" } });
  });
}

for (const [where, options] of [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]]) {
  // Measured on 2026-12-26 (labview-captures/reports/2026-12-26-synchronization.md): the wait by the other refnum goes on.
  test(`releasing a refnum ends the Dequeue that waits by it with error 1122, though another refnum keeps the queue ${where}`, async () => {
    const vi = buildOVI(CAT, (b) => {
      b.node("type", "const", { value: 0, type: "number" });
      b.node("name", "str-const", { value: "Q" });
      for (const id of ["first", "second"]) {
        b.node(id, "obtain-queue");
        b.wire("type.result", `${id}.element-data-type`);
        b.wire("name.result", `${id}.name`);
      }
      b.wire("first.error-out", "second.error-in");
      for (const [id, queue] of [["byReleased", "first"], ["byOther", "second"]]) {
        b.node(id, "dequeue-element");
        b.wire(`${queue}.queue-out`, `${id}.queue`);
        b.wire("second.error-out", `${id}.error-in`);
      }
      b.loop("sequence", "flat-sequence");
      b.frames("sequence", [{ de: 0 }, {}]);
      b.node("ms", "const", { value: 20 }, "sequence", 0);
      b.node("wait", "wait-ms", null, "sequence", 0);
      b.wire("ms.result", "wait.ms");
      b.node("release", "release-queue", null, "sequence", 1);
      b.wire("first.queue-out", "release.queue");
      b.node("value", "const", { value: 4.5, type: "number" }, "sequence", 1);
      b.node("enqueue", "enqueue-element", null, "sequence", 1);
      b.wire("second.queue-out", "enqueue.queue");
      b.wire("release.error-out", "enqueue.error-in");
      b.wire("value.result", "enqueue.element");
      b.node("element", "indicator", { type: "number" });
      b.wire("byOther.element", "element.value");
      b.node("error", "cluster-indicator", { type: ERROR, style: "error-out" });
      b.wire("byReleased.error-out", "error.value");
    });
    assert.deepEqual(await run(vi, options()), { element: 4.5, error: { status: true, code: RELEASED_WHILE_WAITING, source: "Dequeue Element" } });
  });
}

const ELEMENTS = 2000;

/**
 * A producer and a consumer loop in parallel on a queue of one element, so nearly every Enqueue and Dequeue waits for
 * the other side: on a pool each loop runs on its own thread, and every element must come out once, in order.
 */
function producerAndConsumer() {
  return buildOVI(CAT, (b) => {
    b.node("type", "num-const", { value: 0, type: "i32" });
    b.node("size", "num-const", { value: 1, type: "i32" });
    b.node("obtain", "obtain-queue");
    b.wire("type.result", "obtain.element-data-type");
    b.wire("size.result", "obtain.max-queue-size");
    b.node("count", "num-const", { value: ELEMENTS, type: "i32" });
    b.loop("producer", "for-loop");
    b.wire("count.result", "producer:N.count");
    b.node("enqueue", "enqueue-element", null, "producer");
    b.wire("obtain.queue-out", "enqueue.queue");
    b.wire("producer:i.i", "enqueue.element");
    b.loop("consumer", "for-loop");
    b.wire("count.result", "consumer:N.count");
    b.node("dequeue", "dequeue-element", null, "consumer");
    b.wire("obtain.queue-out", "dequeue.queue");
    b.node("received", "arr-indicator", { type: { array: "i32" } });
    b.wire("dequeue.element", "received.value");
  });
}

for (const [where, options] of [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]]) {
  test(`every element a producer enqueues comes out once and in order ${where}`, async () => {
    const { received } = await run(producerAndConsumer(), options());
    assert.deepEqual(received, Array.from({ length: ELEMENTS }, (_, index) => index));
  });
}
