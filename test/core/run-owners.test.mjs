// Who owns a queue and a notifier (DT-190): the run in which they were obtained, the program's or that of an OVI that Run OVI or an asynchronous
// call runs, never a subOVI's. What each case gives was measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2027-01-02-queue-owners.md),
// but for Abort, which follows from it. On one thread and on a pool.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { buildOVI, callerCatalog } from "../helpers.mjs";
import { ERROR_TYPE, FOLDER, I32, callee, connectorOf, pathOf, program } from "./ovi-reference-programs.mjs";

const pool = createNodePool(4);
after(() => pool.close());

const [FORGET, COLLECT] = [0x80, 0x100];
/** Obtain by a name that nobody has, with create if not found? FALSE. */
const NOT_FOUND = 1100;
const THERE = 0;
const [MAKES_MS, LATER_MS] = [200, 500];

/** Nodes one after another by their error wires, each error shown or cleared, so that none keeps the next from running. */
function rowOf(b) {
  let [lastError, made] = [null, 0];
  const constant = (value) => {
    const id = `value${made++}`;
    b.node(id, typeof value === "boolean" ? "bool-const" : typeof value === "string" ? "str-const" : "const", typeof value === "number" ? { value, ...I32 } : { value });
    return `${id}.result`;
  };
  const step = (type, inputs = {}, config = null, shown = null) => {
    const [id, clear] = [`step${made++}`, `clear${made++}`];
    b.node(id, type, config);
    b.node(clear, "clear-errors");
    if (lastError) b.wire(lastError, `${id}.error-in`);
    for (const [port, source] of Object.entries(inputs)) b.wire(source, `${id}.${port}`);
    if (shown) {
      b.node(shown, "cluster-indicator", { type: ERROR_TYPE });
      b.wire(`${id}.error-out`, `${shown}.value`);
    }
    b.wire(`${id}.error-out`, `${clear}.error-in`);
    lastError = `${clear}.error-out`;
    return id;
  };
  const queue = (name, create, shown) => `${step("obtain-queue", { name: constant(name), "element-data-type": constant(0), "create-if-not-found": constant(create) }, null, shown)}.queue-out`;
  const notifier = (name, create, shown) => `${step("obtain-notifier", { name: constant(name), "notification-data-type": constant(0), "create-if-not-found": constant(create) }, null, shown)}.notifier-out`;
  return {
    step, constant, queue, notifier,
    /** Whether the queue and the notifier of the other OVI are there, as the error of looking for them; it leaves no refnum of its own. */
    look: (shown) => {
      step("release-queue", { queue: queue("Q", false, `${shown}Queue`) });
      step("release-notifier", { notifier: notifier("N", false, `${shown}Notifier`) });
    },
    pause: (ms) => step("time-delay", { "delay-time": seconds(b, `pause${made++}`, ms) }),
  };
}

function seconds(b, id, ms) {
  b.node(id, "const", { value: ms / 1000, type: "number" });
  return `${id}.result`;
}

/** Obtains the queue Q and the notifier N, and ends, at once or after MAKES_MS. */
const makes = (waits = false) =>
  callee([], [], (b) => {
    const row = rowOf(b);
    row.queue("Q", true);
    row.notifier("N", true);
    if (waits) row.pause(MAKES_MS);
  });

const MAKER = `${FOLDER}makes.ovi`;
/** Has `makes.ovi` as a subOVI, and puts an element in the queue R if Q is still there when it comes back. */
const middle = () =>
  buildOVI(callerCatalog({ [MAKER]: makes() }), (b) => {
    b.node("sub", "subvi", { vi: MAKER });
    const row = rowOf(b);
    row.pause(50);
    b.node("wait", "const", { value: 0, ...I32 });
    const again = row.step("obtain-queue", { name: row.constant("Q"), "element-data-type": row.constant(0), "create-if-not-found": row.constant(false) });
    const marks = row.queue("R", true);
    b.node("put", "enqueue-element");
    b.wire(marks, "put.queue");
    b.wire("wait.result", "put.element");
    b.wire(`${again}.error-out`, "put.error-in");
  });

const TYPE = connectorOf(makes());
const LOOSE = { refnum: "OVI" };

/** A reference to `name`, prepared with `options`. */
function open(row, b, name, { options = 0, type = TYPE } = {}) {
  const id = `type${name}${options}`;
  b.node(id, "refnum-constant", { type });
  b.node(`${id}path`, "path-constant", pathOf(name));
  return `${row.step("open-ovi-reference", { "ovi-path": `${id}path.result`, "type-specifier": `${id}.result`, options: row.constant(options) })}.ovi-reference`;
}
const invoke = (row, reference, method, inputs = {}) => row.step("invoke-node", { reference, ...inputs }, { class: "OVI", method });
const runOvi = (row, reference, waits) => invoke(row, reference, "Run OVI", { "wait-until-done": row.constant(waits) });

/** `cases`, name → what the indicators `<look>Queue` and `<look>Notifier` have to say, checked twice on each place. */
function owned(title, files, build, looks) {
  for (const [place, options] of [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]]) {
    test(`${title}, ${place}`, async () => {
      const run = program(files, build);
      for (const turn of [1, 2]) {
        const shown = await run(options());
        const found = Object.fromEntries(Object.keys(looks).map((look) => [look, [shown[`${look}Queue`].code, shown[`${look}Notifier`].code]]));
        assert.deepEqual(found, Object.fromEntries(Object.entries(looks).map(([look, code]) => [look, [code, code]])), `turn ${turn}`);
      }
    });
  }
}

owned("what a subOVI called by reference obtains is its caller's", { "makes.ovi": makes() }, (b) => {
  const row = rowOf(b);
  row.look("before");
  row.step("call-by-reference", { reference: open(row, b, "makes.ovi") }, { type: TYPE });
  row.look("after");
}, { before: NOT_FOUND, after: THERE });

owned("what an OVI that Run OVI runs obtains goes when it ends, and what its caller has by the same name stays", { "makes.ovi": makes() }, (b) => {
  const row = rowOf(b);
  const reference = open(row, b, "makes.ovi", { type: LOOSE });
  runOvi(row, reference, true);
  row.look("after");
  row.queue("Q", true);
  row.notifier("N", true);
  runOvi(row, reference, true);
  row.look("ours");
}, { after: NOT_FOUND, ours: THERE });

owned("a call to forget owns what it obtains", { "makes.ovi": makes(true) }, (b) => {
  const row = rowOf(b);
  row.step("start-asynchronous-call", { reference: open(row, b, "makes.ovi", { options: FORGET }) }, { type: TYPE });
  row.pause(MAKES_MS / 2);
  row.look("during");
  row.pause(LATER_MS);
  row.look("after");
}, { during: THERE, after: NOT_FOUND });

owned("what a call to collect obtains lasts until its reference is closed", { "makes.ovi": makes() }, (b) => {
  const row = rowOf(b);
  const reference = open(row, b, "makes.ovi", { options: COLLECT });
  row.step("start-asynchronous-call", { reference }, { type: TYPE });
  row.step("wait-on-asynchronous-call", { reference }, { type: TYPE });
  row.look("collected");
  row.step("close-reference", { reference });
  row.look("closed");
}, { collected: THERE, closed: NOT_FOUND });

/** The end of the heap after `calls` calls to collect, one after another, of an OVI that obtains nothing. */
async function heapEndAfter(calls) {
  const nothing = callee([], [], () => {});
  const type = connectorOf(nothing);
  const run = program({ "nothing.ovi": nothing }, (b) => {
    const row = rowOf(b);
    const reference = open(row, b, "nothing.ovi", { options: COLLECT, type });
    b.node("calls", "const", { value: calls, ...I32 });
    b.loop("each", "for-loop");
    b.wire("calls.result", "each:N.count");
    b.node("start", "start-asynchronous-call", { type }, "each");
    b.node("wait", "wait-on-asynchronous-call", { type }, "each");
    b.wire(reference, "start.reference");
    b.wire("start.reference-out", "wait.reference");
    b.wire("start.error-out", "wait.error-in");
  });
  const state = {};
  await run({ estado: state });
  const HEAP_END = 4; // the address of the heap's end, as heap.test.mjs reads it
  return new DataView(Uint8Array.from(state.memory instanceof Uint8Array ? state.memory : new Uint8Array(state.memory.buffer ?? state.memory)).buffer).getUint32(HEAP_END, true);
}

test("a reference called to collect again and again does not remember the runs that obtained nothing", async () => {
  const [FEW, MANY] = [1000, 60_000];
  assert.equal(await heapEndAfter(MANY), await heapEndAfter(FEW));
});

owned("what Abort OVI stops leaves nothing that it obtained", { "makes.ovi": makes(true) }, (b) => {
  const row = rowOf(b);
  const reference = open(row, b, "makes.ovi", { type: LOOSE });
  runOvi(row, reference, false);
  row.pause(MAKES_MS / 2);
  row.look("during");
  invoke(row, reference, "Abort OVI");
  row.look("stopped");
}, { during: THERE, stopped: NOT_FOUND });

test("what the subOVI of an OVI that Run OVI runs obtains is that OVI's: there until it ends, gone then", async () => {
  const run = program({ "makes.ovi": makes(), "middle.ovi": middle() }, (b) => {
    const row = rowOf(b);
    const marks = row.queue("R", true);
    runOvi(row, open(row, b, "middle.ovi", { type: LOOSE }), true);
    row.look("after");
    const status = row.step("get-queue-status", { queue: marks });
    b.node("marked", "indicator", I32);
    b.wire(`${status}.element-count`, "marked.value");
  });
  for (const options of [{}, { poolPorts: pool.connect() }]) {
    const { marked, afterQueue } = await run(options);
    assert.deepEqual([marked, afterQueue.code], [1, NOT_FOUND]);
  }
});
