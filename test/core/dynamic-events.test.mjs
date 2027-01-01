// User events and dynamic registration (DT-185), case by case as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2027-01-01-dynamic-events.md), each on one thread and on a pool of threads.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import { caseNames, eventFrames, offeredItems } from "../../core/model/event-structure.ts";
import { sourcesOf } from "../../core/model/dynamic-events.ts";
import { tipos } from "../../core/model/graph.ts";
import { ERROR } from "../../core/model/types.ts";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";

const NO_ERROR = { status: false, code: 0, source: "" };
const INCOMING = { status: true, code: 5000, source: "x" };
const GONE = 1;
const INVALID_REFNUM = 1055;
const NO_STRUCTURE = 1088;
const TIMEOUT = { event: "timeout" };
const TIMED_OUT = -1;
const RUN_LIMIT_MS = 10_000;

const pool = createNodePool(3);
after(() => pool.close());
const PLACES = [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]];

/** Runs `ovi`; the values shown come back by the names it gave its nodes. */
async function run(ovi, options = {}, cat = CAT) {
  const compiled = compilar(ovi.g, cat);
  assert.deepEqual(compiled.errores ?? [], []);
  const shown = await ejecutar(compiled, {}, { senal: AbortSignal.timeout(RUN_LIMIT_MS), ...options });
  return Object.fromEntries(Object.entries(ovi.id).filter(([, id]) => shown[id] !== undefined).map(([name, id]) => [name, shown[id]]));
}

/** The program of `build` run in both ways, each of which has to show what `check` says. */
function inEveryPlace(title, build, check) {
  for (const [place, options] of PLACES) test(`${title}, ${place}`, async () => check(await run(program(build), options())));
}

/** buildOVI with functions chained by their errors, each shown, and a loop that logs what a registration brings. */
const program = (build, cat = CAT) => buildOVI(cat, (b) => build(withSteps(b)));

function withSteps(b) {
  let count = 0;
  let chain;
  const fresh = (name) => `${name}${count++}`;
  const constant = (value, type = "i32", { label, inside, frame } = {}) => {
    const name = fresh("constant");
    const block = typeof value === "string" ? "str-const" : typeof value === "boolean" ? "bool-const" : type === ERROR ? "error-cluster-constant" : type?.cluster ? "cluster-constant" : "num-const";
    b.node(name, block, typeof value === "string" || typeof value === "boolean" ? { value } : { value, type }, inside, frame);
    if (label) b.label(name, label);
    return `${name}.result`;
  };
  /**
   * The function `block`, after those before it. An input is the output of another or a number. `show` names the indicator of its error
   * out, which those after it do not get; `errorIn` is the error it gets instead of none.
   */
  const step = (block, inputs, { show, config, errorIn } = {}) => {
    const name = fresh(block);
    b.node(name, block, config);
    for (const [port, source] of Object.entries(inputs)) b.wire(typeof source === "string" ? source : constant(source, PORT_TYPES[port]), `${name}.${port}`);
    const before = errorIn && chain ? mergedWith(chain, constant(errorIn, ERROR)) : errorIn ? constant(errorIn, ERROR) : chain;
    if (before) b.wire(before, `${name}.error-in`);
    chain = `${name}.error-out`;
    if (show) {
      b.node(show, "cluster-indicator", { type: ERROR, style: "error-out" });
      b.wire(chain, `${show}.value`);
      const clear = fresh("clear");
      b.node(clear, "clear-errors");
      b.wire(chain, `${clear}.error-in`);
      chain = `${clear}.error-out`;
    }
    return name;
  };
  const mergedWith = (one, other) => {
    const merge = fresh("merge");
    b.node(merge, "merge-errors", { inputs: 2 });
    b.wire(one, `${merge}.error-in-0`);
    b.wire(other, `${merge}.error-in-1`);
    return `${merge}.error-out`;
  };
  /** A user event called `label`, of an I32 unless `data` gives another source. */
  const create = (label = "n", data = constant(0, "i32", { label })) => `${step("create-user-event", { "user-event-datatype": data })}.user-event`;
  const generate = (event, value, options) => step("generate-user-event", { "user-event": event, "event-data": value, ...options?.inputs }, options);
  /** A registration for `sources`, null for a row with nothing wired; `over` is the one it changes. */
  const register = (sources, { over, ...options } = {}) => {
    const wired = Object.fromEntries(sources.map((source, row) => [`event-source-${row}`, source]).filter(([, source]) => source));
    return `${step("register-for-events", { ...wired, ...(over && { registration: over }) }, { ...options, config: { ...options.config, inputs: sources.length } })}.registration-out`;
  };
  /**
   * A While Loop, after the functions so far, whose Event Structure takes from `registration` until it times out. `cases` are its
   * sources: case k + 1 logs k + 1 and its row `item`; its data node shows `others` after it. Shows the log as `log`.
   */
  const listen = (registration, cases, { log = "log", timeout = 30, after = chain, item = () => "data:n", others = [], more = () => {} } = {}) => {
    const [loop, structure] = [fresh("loop"), fresh("structure")];
    b.loop(loop, "while-loop");
    b.loop(structure, "event-structure");
    b.inside(structure, loop);
    b.registration(structure);
    b.frames(structure, [{ de: 0, eventos: [TIMEOUT] }, ...cases.map((events) => ({ eventos: [events].flat() }))]);
    b.tunnel(`${loop}After`, loop, "in");
    b.wire(after, `${loop}After.x`);
    b.wire(registration, `${structure}:registration.registration`);
    b.wire(constant(timeout, "i32", { inside: loop }), `${structure}:timeout.timeout`);
    b.shiftRegister(`${log}Kept`, loop);
    const empty = fresh("empty");
    b.node(empty, "arr-const", { type: { array: "number" }, value: [] });
    b.wire(`${empty}.result`, `${log}Kept.left.init`);
    b.tunnel(`${log}Out`, structure, "out");
    b.tunnel(`${log}Stop`, structure, "out");
    b.wire(`${log}Out.y`, `${log}Kept.right.value`);
    b.wire(`${log}Stop.y`, `${loop}:stop.stop`);
    ["", ...cases].forEach((_, frame) => {
      const place = { inside: structure, frame };
      const [row, data] = [fresh("row"), fresh("data")];
      b.node(row, "build-array", { inputs: 3 }, structure, frame);
      b.wire(`${log}Kept.left.value`, `${row}.element-0`);
      b.wire(constant(frame === 0 ? TIMED_OUT : frame, "number", place), `${row}.element-1`);
      if (frame === 0) b.wire(constant(0, "number", place), `${row}.element-2`);
      else {
        b.node(data, "event-data-node", { items: [item(frame), ...others] }, structure, frame);
        b.wire(`${data}.row-0`, `${row}.element-2`);
      }
      b.wire(`${row}.result`, `${log}Out.x-${frame}`);
      b.wire(constant(frame === 0, undefined, place), `${log}Stop.x-${frame}`);
      more({ structure, frame, data });
    });
    b.node(log, "arr-indicator", { type: { array: "number" } });
    b.wire(`${log}Kept.right.result`, `${log}.value`);
  };
  return { ...b, constant, step, create, generate, register, listen };
}

const PORT_TYPES = { "oldest-event-time": "u32", "event-data": "i32", "keep-most-recent": "i32" };
/** The case of a user event, or of the Value Change, of the source `dynamic`. */
const userEvent = (dynamic) => ({ event: "user-event", source: { dynamic } });
const changeOf = (dynamic) => ({ event: "value-change", source: { dynamic } });

/** The log without the turn that ends it: each case and what it read. */
const logged = (log) => {
  const pairs = Array.from({ length: log.length / 2 }, (_, turn) => [log[2 * turn], log[2 * turn + 1]]);
  assert.equal(pairs.at(-1)[0], TIMED_OUT);
  return pairs.slice(0, -1);
};
const codeOf = (error) => (error.status ? error.code : 0);

inEveryPlace("what is sent before the registration is lost, and the rest comes in order", (b) => {
  const event = b.create();
  b.generate(event, 1);
  const registration = b.register([event]);
  [2, 3, 4].forEach((value) => b.generate(event, value));
  b.listen(registration, [userEvent(0)]);
}, ({ log }) => assert.deepEqual(logged(log), [[1, 2], [1, 3], [1, 4]]));

inEveryPlace("two registrations of one event get every one each", (b) => {
  const event = b.create();
  const registrations = [b.register([event]), b.register([event])];
  [1, 2].forEach((value) => b.generate(event, value));
  registrations.forEach((registration, index) => b.listen(registration, [userEvent(0)], { log: `log${index}` }));
}, ({ log0, log1 }) => assert.deepEqual([log0, log1].map(logged), [[[1, 1], [1, 2]], [[1, 1], [1, 2]]]));

inEveryPlace("high priority goes first", (b) => {
  const event = b.create();
  const registration = b.register([event]);
  const high = { inputs: { priority: b.constant(0, "u16") } };
  b.generate(event, 1);
  b.generate(event, 3, high);
  b.generate(event, 2);
  b.generate(event, 5, high);
  b.listen(registration, [userEvent(0)]);
}, ({ log }) => assert.deepEqual(logged(log), [[1, 3], [1, 5], [1, 1], [1, 2]]));

inEveryPlace("sources of several kinds: one event, an array of them and a cluster", (b) => {
  const [one, two, three, four] = ["n", "n", "n", "n"].map((label) => b.create(label));
  b.node("array", "build-array", { inputs: 2 });
  b.wire(one, "array.element-0");
  b.wire(two, "array.element-1");
  b.node("cluster", "bundle", { inputs: 2 });
  b.wire(three, "cluster.campo-0");
  b.wire(four, "cluster.campo-1");
  const registration = b.register(["array.result", "cluster.result"]);
  [one, two, three, four, two].forEach((event, index) => b.generate(event, index + 1));
  b.listen(registration, [userEvent(0), userEvent(1), userEvent(2)]);
}, ({ log }) => assert.deepEqual(logged(log), [[1, 1], [1, 2], [2, 3], [3, 4], [1, 5]]));

inEveryPlace("an event with no case is lost, and the time of the structure goes on", (b) => {
  const [handled, unhandled] = [b.create(), b.create()];
  const registration = b.register([unhandled, handled]);
  b.generate(unhandled, 1);
  b.generate(handled, 2);
  b.listen(registration, [userEvent(1)]);
}, ({ log }) => assert.deepEqual(logged(log), [[1, 2]]));

inEveryPlace("registering again keeps what still listens and drops the rest, source by source", (b) => {
  const [one, two, three] = [b.create(), b.create(), b.create()];
  const registration = b.register([one, two]);
  b.generate(one, 1);
  b.generate(two, 2);
  b.register([three, null], { over: registration });
  [one, two, three].forEach((event, index) => b.generate(event, index + 3));
  b.listen(registration, [userEvent(0), userEvent(1)]);
}, ({ log }) => assert.deepEqual(logged(log), [[2, 2], [2, 4], [1, 5]]));

inEveryPlace("a registration that is gone gives no event, and makes another when it is registered again", (b) => {
  const event = b.create();
  const registration = b.register([event]);
  b.generate(event, 1);
  b.step("unregister-for-events", { registration }, { show: "first" });
  b.step("unregister-for-events", { registration }, { show: "second" });
  const again = b.register([event], { over: registration });
  b.generate(event, 2);
  b.listen(registration, [userEvent(0)], { log: "old" });
  b.listen(again, [userEvent(0)], { log: "new" });
}, (shown) => {
  assert.deepEqual([shown.first, shown.second].map(codeOf), [0, GONE]);
  assert.match(shown.second.source, /^Unregister For Events/);
  assert.deepEqual([shown.old, shown.new].map(logged), [[], [[1, 2]]]);
});

inEveryPlace("what was sent before a Destroy arrives; after it, Generate is an error and Destroy is none", (b) => {
  const event = b.create();
  const registration = b.register([event]);
  b.generate(event, 1);
  b.step("destroy-user-event", { "user-event": event }, { show: "destroyed" });
  b.step("destroy-user-event", { "user-event": event }, { show: "again" });
  b.generate(event, 2, { show: "generated" });
  const late = b.register([event], { show: "registered" });
  b.listen(registration, [userEvent(0)]);
  b.listen(late, [userEvent(0)], { log: "nothing" });
}, (shown) => {
  assert.deepEqual([shown.destroyed, shown.again, shown.generated, shown.registered].map(codeOf), [0, 0, GONE, 0]);
  assert.deepEqual([shown.log, shown.nothing].map(logged), [[[1, 1]], []]);
});

inEveryPlace("with an error in, Create, Generate and Register do nothing; Flush and Unregister do, and pass it on", (b) => {
  const event = b.create();
  const registration = b.register([event]);
  const bad = { errorIn: INCOMING };
  b.generate(event, 1);
  b.generate(event, 2, { ...bad, show: "generated" });
  const flushed = b.step("flush-event-queue", { registration, "keep-most-recent": 0 }, { ...bad, show: "flushed" });
  b.node("count", "indicator", { type: "u32" });
  b.wire(`${flushed}.events-discarded`, "count.value");
  b.generate(event, 3);
  b.step("unregister-for-events", { registration }, { ...bad, show: "unregistered" });
  b.listen(registration, [userEvent(0)]);
}, (shown) => {
  assert.deepEqual([shown.generated, shown.flushed, shown.unregistered], [INCOMING, INCOMING, INCOMING]);
  assert.equal(shown.count, 1);
  assert.deepEqual(logged(shown.log), []);
});

inEveryPlace("Flush by user event, by type and keeping the newest", (b) => {
  const [one, two] = [b.create(), b.create()];
  const registration = b.register([one, two]);
  [[one, 1], [two, 2], [one, 3], [two, 4], [one, 5]].forEach(([event, value]) => b.generate(event, value));
  const counts = [
    { "event-type": b.constant(1, "u16") }, // Timeout: no event of a program is one
    { "event-type": one, "keep-most-recent": 1 },
    { "event-type": b.constant(66, "u16"), "keep-most-recent": 2 },
  ].map((inputs) => b.step("flush-event-queue", { registration, ...inputs }));
  counts.forEach((flush, index) => {
    b.node(`count${index}`, "indicator", { type: "u32" });
    b.wire(`${flush}.events-discarded`, `count${index}.value`);
  });
  b.step("flush-event-queue", { registration, "include-static-events": b.constant(true) }, { show: "outside" });
  b.listen(registration, [userEvent(0), userEvent(1)]);
}, (shown) => {
  assert.deepEqual([shown.count0, shown.count1, shown.count2], [0, 2, 1]);
  assert.equal(codeOf(shown.outside), NO_STRUCTURE);
  assert.deepEqual(logged(shown.log), [[2, 4], [1, 5]]);
});

inEveryPlace("Flush of a registration that is gone", (b) => {
  const registration = b.register([b.create()]);
  b.step("unregister-for-events", { registration });
  b.step("flush-event-queue", { registration }, { show: "flushed" });
}, ({ flushed }) => assert.equal(codeOf(flushed), INVALID_REFNUM));

const DATA = { cluster: [{ name: "Time", type: "i32" }, { name: "text", type: "string" }, { name: "small", type: "i8" }, { name: "inner", type: { cluster: [{ name: "x", type: "number" }] } }] };

inEveryPlace("a cluster gives a row for each element, called as it may be, with Source, Type and the user event's refnum", (b) => {
  const value = (Time, text, small, x) => b.constant({ Time, text, small, inner: { x } }, DATA, { label: "message" });
  const event = b.create("message", value(0, "", 0, 0));
  const registration = b.register([event]);
  b.generate(event, value(7, "seven", -7, 7.5));
  b.generate(event, value(8, "eight", -8, 8.5));
  b.listen(registration, [userEvent(0)], { item: () => "data:Time", others: ["Source", "Type", "UsrEvtRef", "data:text", "data:small", "data:inner"], more: ({ structure, frame, data }) => {
    if (frame === 0) return;
    const shown = [["source", "indicator", "u32"], ["type", "indicator", "u32"], null, ["text", "str-indicator"], ["small", "indicator", "i8"], ["inner", "cluster-indicator", DATA.cluster[3].type]];
    shown.forEach((row, place) => {
      if (!row) return;
      const [name, block, type] = row;
      b.node(name, block, type && { type }, structure, frame);
      b.wire(`${data}.row-${place + 1}`, `${name}.value`);
    });
    // The refnum of the row is the event's own: destroyed by it, the event is gone.
    b.node("destroy", "destroy-user-event", null, structure, frame);
    b.wire(`${data}.row-3`, "destroy.user-event");
    b.node("after", "generate-user-event", null, structure, frame);
    b.wire(event, "after.user-event");
    b.wire("destroy.error-out", "after.error-in");
    b.wire(value(9, "nine", 9, 9), "after.event-data");
    b.node("afterError", "cluster-indicator", { type: ERROR, style: "error-out" }, structure, frame);
    b.wire("after.error-out", "afterError.value");
  } });
}, (shown) => {
  assert.deepEqual(logged(shown.log), [[1, 7], [1, 8]]);
  assert.deepEqual([shown.source, shown.type, shown.text, shown.small, shown.inner], [25, 1000, "eight", -8, [8.5]]);
  assert.equal(codeOf(shown.afterError), GONE);
});

inEveryPlace("Flush inside a case discards what waits in the structure's own queue too, unless it is told not to", (b) => {
  b.node("a", "control");
  const event = b.create();
  const registration = b.register([event]);
  [1, 2, 3].forEach((value) => b.generate(event, value));
  b.step("property-node", { "row-0": b.constant(4, "number") }, { config: { class: "Control", link: b.nodeName("a"), rows: [{ property: "Value (Signaling)", write: true }] } });
  const changed = { event: "value-change", source: b.nodeName("a") };
  b.listen(registration, [userEvent(0), changed], { item: (frame) => (frame === 1 ? "data:n" : "NewVal"), more: ({ structure, frame }) => {
    if (frame !== 1) return;
    b.node("flush", "flush-event-queue", null, structure, frame);
    b.wire(registration, "flush.registration");
    b.node("count", "indicator", { type: "u32" }, structure, frame);
    b.wire("flush.events-discarded", "count.value");
  } });
}, ({ log, count }) => {
  assert.deepEqual(logged(log), [[1, 1]]);
  assert.equal(count, 3);
});

// ——— A control's Value Change, by its reference ———

/** Registers for the changes of the control `a` by a reference to it, and signals the values of `values` with a Property Node. */
function changesOf(b, values, wired = (reference) => reference) {
  b.node("a", "control");
  b.node("reference", "control-reference", { type: { refnum: "Numeric" }, link: b.nodeName("a") });
  const registration = b.register([wired("reference.reference")]);
  for (const value of values) b.step("property-node", { "row-0": b.constant(value, "number") }, { config: { class: "Control", link: b.nodeName("a"), rows: [{ property: "Value (Signaling)", write: true }] } });
  return registration;
}

inEveryPlace("a registered control gives its changes, after the structure's own of the same change", (b) => {
  const registration = changesOf(b, [5, 6]);
  b.listen(registration, [{ event: "value-change", source: b.nodeName("a") }, changeOf(0)], { item: (frame) => (frame === 1 ? "NewVal" : "OldVal") });
}, ({ log }) => assert.deepEqual(logged(log), [[1, 5], [2, 0], [1, 6], [2, 5]]));

inEveryPlace("an array of references is one source, and CtlRef is the control that changed", (b) => {
  b.node("other", "control");
  b.node("otherReference", "control-reference", { type: { refnum: "Numeric" }, link: b.nodeName("other") });
  const registration = changesOf(b, [5], (reference) => {
    b.node("both", "build-array", { inputs: 2 });
    b.wire("otherReference.reference", "both.element-0");
    b.wire(reference, "both.element-1");
    return "both.result";
  });
  b.listen(registration, [changeOf(0)], { item: () => "NewVal", others: ["CtlRef"], more: ({ structure, frame, data }) => {
    if (frame !== 1) return;
    b.node("read", "property-node", { class: "Numeric", rows: [{ property: "Label:Text" }] }, structure, frame);
    b.wire(`${data}.row-1`, "read.reference");
    b.node("changed", "str-indicator", null, structure, frame);
    b.wire("read.row-0", "changed.value");
  } });
  b.label("a", "the one that changes");
}, ({ log, changed }) => {
  assert.deepEqual(logged(log), [[1, 5]]);
  assert.equal(changed, "the one that changes");
});

// ——— Inside a subOVI ———

/** Gives back `n` by way of a user event of its own, sent while its structure waits for it. */
const throughAnEvent = (execution) => buildOVI(CAT, (plain) => {
  const b = withSteps(plain);
  b.node("n", "control", { type: "i32" });
  b.node("out", "indicator", { type: "i32" });
  const event = b.create();
  const registration = b.register([event]);
  b.loop("structure", "event-structure");
  b.registration("structure");
  b.frames("structure", [{ de: 0, eventos: [userEvent(0)] }]);
  b.wire(registration, "structure:registration.registration");
  b.node("data", "event-data-node", { items: ["data:n"] }, "structure", 0);
  b.wire("data.row-0", "out.value");
  b.loop("later", "flat-sequence");
  b.frames("later", [{ de: 0 }, {}]);
  b.node("ms", "const", { value: 15, type: "u32" }, "later", 0);
  b.node("wait", "wait-ms", null, "later", 0);
  b.wire("ms.result", "wait.ms");
  b.node("send", "generate-user-event", null, "later", 1);
  b.wire(event, "send.user-event");
  b.wire("n.result", "send.event-data");
  b.connector(["n"], ["out"]);
  b.execution(execution);
});

for (const reentrancy of ["shared-clone", "preallocated"]) {
  for (const [place, options] of PLACES) {
    test(`each call of a ${reentrancy} subOVI has its structure's events apart, ${place}`, async () => {
      const cat = callerCatalog({ "echo.ovi": throughAnEvent({ reentrancy }) });
      const values = [1, 2, 3, 4];
      const ovi = buildOVI(cat, (b) => values.forEach((value) => {
        b.node(`value${value}`, "num-const", { value, type: "i32" });
        b.node(`call${value}`, "subvi", { vi: "echo.ovi" });
        b.node(`out${value}`, "indicator", { type: "i32" });
        b.wire(`value${value}.result`, `call${value}.control_1`);
        b.wire(`call${value}.indicator_1`, `out${value}.value`);
      }));
      const shown = await run(ovi, options(), cat);
      assert.deepEqual(values.map((value) => shown[`out${value}`]), values);
    });
  }
}

// ——— Between threads ———

const SENT = 400;

test("no event is lost nor doubled between threads, whatever meets a timeout", async () => {
  const producers = 2;
  const ovi = program((b) => {
    const event = b.create();
    const registration = b.register([event]);
    for (let producer = 0; producer < producers; producer++) {
      const loop = `producer${producer}`;
      b.loop(loop, "for-loop");
      b.wire(b.constant(SENT), `${loop}:N.count`);
      b.node(`send${producer}`, "generate-user-event", null, loop);
      b.wire(event, `send${producer}.user-event`);
      b.wire(`${loop}:i.i`, `send${producer}.event-data`);
    }
    // One structure times out all the time; the log of the other ends when nothing has come for longer than any pause of the producers.
    b.listen(registration, [userEvent(0)], { timeout: 300 });
  });
  const { log } = await run(ovi, { poolPorts: pool.connect() });
  const values = logged(log).map(([, value]) => value).sort((one, other) => one - other);
  assert.deepEqual(values, Array.from({ length: SENT * producers }, (_, index) => Math.floor(index / producers)));
});

// ——— The diagram: types, names, what breaks it, the file ———

/** The program of two user events, `first` and `second` of a cluster, and a structure of the cases `cases`. */
const described = (cases) => program((b) => {
  const elements = [{ tipo: "str-control", label: { text: "text" }, x: 4, y: 19 }, { tipo: "control", label: { text: "x" }, config: { type: "number" }, x: 4, y: 48 }];
  b.node("message", "cluster-constant", { elements, type: { cluster: [{ name: "text", type: "string" }, { name: "x", type: "number" }] } });
  b.label("message", "second");
  const registration = b.register([b.create("first"), b.create("second", "message.result")]);
  b.loop("structure", "event-structure");
  b.registration("structure");
  b.frames("structure", cases.map((eventos) => ({ eventos })));
  b.wire(registration, "structure:registration.registration");
});
const reasons = (ovi) => (compilar(ovi.g, CAT).errores ?? []).map(({ motivo }) => motivo).join("\n");

test("a case is called after the label of the data, and offers what the event carries", () => {
  const ovi = described([[userEvent(0)], [userEvent(1)], [userEvent(0), userEvent(1)]].slice(0, 2));
  const sources = sourcesOf(tipos(ovi.g, CAT).entradas.get(`${ovi.id["structure:registration"]}.registration`));
  const frames = eventFrames(ovi.g.nodos.find(({ id }) => id === ovi.id.structure));
  assert.deepEqual(caseNames(ovi.g, frames, sources), ["<first>: User Event", "<second>: User Event"]);
  const common = ["Source", "Type", "Time"];
  assert.deepEqual(frames.map((frame) => offeredItems(frame, sources)), [[...common, "UsrEvtRef", "data:first"], [...common, "UsrEvtRef", "data:text", "data:x"]]);
  assert.deepEqual(offeredItems({ eventos: [userEvent(0), userEvent(1)] }, sources), common, "two that carry other things share nothing");
});

test("what breaks it: a source that is not there, data with no label, other data and another type of registration", () => {
  assert.equal(reasons(described([[userEvent(0)], [userEvent(1)]])), "");
  assert.match(reasons(described([[userEvent(2)]])), /case \[0\] handles an event that the registration wired to it does not have/);
  assert.match(reasons(described([[changeOf(0)]])), /does not have/);
  assert.match(reasons(program((b) => b.create("n", b.constant(0)))), /has no label/);
  assert.match(reasons(program((b) => b.register([null]))), /event source/);
  assert.match(reasons(program((b) => b.register([b.constant(0)]))), /cannot be determined/);
  const registeredAgain = (type, label) => program((b) => {
    const registration = b.register([b.create("n")]);
    b.register([b.create(label, b.constant(0, type, { label }))], { over: registration });
  });
  assert.equal(reasons(registeredAgain("i32", "other")), "", "another label is no other type");
  assert.match(reasons(registeredAgain("number", "n")), /Incompatible types/);
  assert.match(reasons(program((b) => b.generate(b.create(), b.constant("text")))), /Incompatible types/);
});

test("it is saved and opened as it was", () => {
  const { g } = described([[userEvent(0)], [userEvent(1)]]);
  const text = aTexto(g, CAT);
  const opened = leer(text, CAT);
  assert.equal(aTexto(opened, CAT), text);
  assert.equal(reasons({ g: opened }), "");
});

test("an event of a Run is not in the next, and its refnums name nothing there", async () => {
  const ovi = program((b) => {
    const event = b.create();
    b.generate(event, 1);
    b.loop("once", "while-loop");
    b.shiftRegister("kept", "once");
    b.node("before", "generate-user-event", null, "once");
    b.wire("kept.left.value", "before.user-event");
    b.wire(event, "kept.right.value");
    b.wire(b.constant(1, "i32", { inside: "once" }), "before.event-data");
    b.wire(b.constant(true, undefined, { inside: "once" }), "once:stop.stop");
    b.node("error", "cluster-indicator", { type: ERROR, style: "error-out" }, "once");
    b.wire("before.error-out", "error.value");
  });
  const estado = {};
  for (let round = 0; round < 2; round++) assert.equal(codeOf((await run(ovi, { estado })).error), GONE);
});
