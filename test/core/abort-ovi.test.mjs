// Abort OVI (DT-189): what Run OVI runs is stopped and the rest of the program goes on. What each case gives was measured in LabVIEW 2026 Q3 for
// Linux (labview-captures/reports/2027-01-02-abort-vi.md, 2026-12-31-invoke-node.md), unless the test says otherwise. On one thread and on a pool.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";
import { ERROR_TYPE, FOLDER, I32, NO_ERROR, REENTRANT, callee, pathOf, program } from "./ovi-reference-programs.mjs";

const pool = createNodePool(4);
after(() => pool.close());
const RUN_LIMIT_MS = 15_000;
const LOOSE = { refnum: "OVI" };
const THIS_OVI = "this";
const STOPPED = (caller = "top.ovi") => ({ status: true, code: 1039, source: `Invoke Node in ${caller}\n<APPEND>\nOVI was aborted` });
const IDLE = { status: true, code: 1000, source: "Invoke Node in top.ovi\n<APPEND>\nMethod Name: <b>Abort OVI</b>" };

const panelLabels = (ovi) => {
  for (const [name, id] of Object.entries(ovi.id)) {
    const node = ovi.g.nodos.find((candidate) => candidate.id === id);
    if (node && CAT.bloque(node.tipo).panel) node.label = { text: name };
  }
  return ovi;
};
/** An OVI of the test with its panel objects labelled by their names, which is how a method finds them. */
const ovi = (build, { files = {}, execution } = {}) => panelLabels(buildOVI(Object.keys(files).length ? callerCatalog(Object.fromEntries(Object.entries(files).map(([name, file]) => [FOLDER + name, file]))) : CAT, (b) => {
  build(b);
  if (execution) b.execution(execution);
}));

/** Counts its turns in `i`, one every 10 ms, for ever; beside what `more` adds. */
const ticking = (b) => {
  b.loop("w", "while-loop");
  b.node("i", "indicator", I32, "w");
  b.node("ms", "const", { value: 10, type: "u32" }, "w");
  b.node("wait", "wait-ms", null, "w");
  b.node("never", "bool-const", { value: false }, "w");
  b.wire("w:i.i", "i.value");
  b.wire("ms.result", "wait.ms");
  b.wire("never.result", "w:stop.stop");
};

/** A row of nodes joined by their error wires, whose ids begin with `row`: two rows run side by side. */
function rowOf(b, row) {
  let [lastError, made] = [null, 0];
  const node = (type, config) => {
    const id = `${row}${type}${made++}`;
    b.node(id, type, config);
    if (lastError) b.wire(lastError, `${id}.error-in`);
    lastError = `${id}.error-out`;
    return id;
  };
  const constant = (value) => {
    const id = `${row}value${made++}`;
    b.node(id, typeof value === "boolean" ? "bool-const" : typeof value === "string" ? "str-const" : "const", typeof value === "number" ? { value, type: Number.isInteger(value) ? "i32" : "number" } : { value });
    return `${id}.result`;
  };
  const shown = (errorOf) => {
    b.node(errorOf, "cluster-indicator", { type: ERROR_TYPE });
    b.wire(lastError, `${errorOf}.value`);
    const clear = `${row}clear${made++}`;
    b.node(clear, "clear-errors");
    b.wire(lastError, `${clear}.error-in`);
    lastError = `${clear}.error-out`;
  };
  const invoke = (reference, method, inputs, errorOf) => {
    const source = reference === THIS_OVI ? `${row}self${made++}` : null;
    if (source) b.node(source, "vi-server-reference");
    const id = node("invoke-node", { class: "OVI", method });
    b.wire(source ? `${source}.reference` : reference, `${id}.reference`);
    for (const [port, value] of Object.entries(inputs)) b.wire(constant(value), `${id}.${port}`);
    if (errorOf) shown(errorOf);
    return id;
  };
  return {
    open: (name) => {
      const id = node("open-ovi-reference");
      b.node(`${id}path`, "path-constant", pathOf(name));
      b.node(`${id}type`, "refnum-constant", { type: LOOSE });
      b.wire(`${id}path.result`, `${id}.ovi-path`);
      b.wire(`${id}type.result`, `${id}.type-specifier`);
      return `${id}.ovi-reference`;
    },
    run: (reference, wait, errorOf) => invoke(reference, "Run OVI", { "wait-until-done": wait }, errorOf),
    abort: (reference, errorOf) => invoke(reference, "Abort OVI", {}, errorOf),
    get: (reference, name, indicator) => {
      const id = invoke(reference, "Control Value:Get", { "control-name": name });
      const convert = node("variant-to-data");
      b.node(indicator, "indicator", I32);
      b.wire(`${id}.method`, `${convert}.variant`);
      b.wire(constant(0), `${convert}.type`);
      b.wire(`${convert}.data`, `${indicator}.value`);
    },
    pause: (milliseconds) => b.wire(constant(milliseconds / 1000 + 1e-9), `${node("time-delay")}.delay-time`),
    /** An error that comes into what follows. */
    fail: () => {
      const id = `${row}error${made++}`;
      b.node(id, "error-cluster-constant", { value: { status: true, code: 5000, source: "x" } });
      lastError = `${id}.result`;
    },
    node, constant, shown, lastError: () => lastError,
  };
}

/** `check` on what the program of `build` shows, run twice, on one thread and on a pool. */
function everywhere(title, files, build, check) {
  for (const [place, options] of [["on one thread", {}], ["on a pool", { pool }]]) {
    test(`${title}, ${place}`, async () => {
      const run = program(files, build);
      check(await run({ ...options, senal: AbortSignal.timeout(RUN_LIMIT_MS) }));
      check(await run({ ...options, senal: AbortSignal.timeout(RUN_LIMIT_MS) }));
    });
  }
}

everywhere("what runs on its own is stopped, keeps what it shows, and runs again from its beginning", { "clock.ovi": ovi(ticking) }, (b) => {
  const row = rowOf(b, "a");
  const [clock, other] = [row.open("clock.ovi"), row.open("clock.ovi")];
  row.run(clock, false);
  row.pause(300);
  row.abort(other, "stopped"); // by another reference to it: it is the OVI that is stopped
  row.get(clock, "i", "then");
  row.pause(150);
  row.get(clock, "i", "later");
  row.abort(clock, "idle");
  row.run(clock, false, "again");
  row.pause(50);
  row.get(clock, "i", "anew");
  row.abort(clock);
  row.shown("end");
}, ({ stopped, then, later, idle, again, anew, end }) => {
  assert.deepEqual([stopped, idle, again, end], [NO_ERROR, IDLE, NO_ERROR, NO_ERROR]);
  assert.ok(then > 5, `it ran: ${then}`);
  assert.equal(later, then, "it goes no further");
  assert.ok(anew < then, `it began again: ${anew}`);
});

everywhere("who waits for the run has error 1039, and with an error in nothing is stopped", { "clock.ovi": ovi(ticking) }, (b) => {
  const [waits, stops] = [rowOf(b, "a"), rowOf(b, "b")];
  waits.run(waits.open("clock.ovi"), true, "told");
  const clock = stops.open("clock.ovi");
  stops.pause(200);
  stops.pause(0);
  const rest = rowOf(b, "c");
  rest.fail();
  rest.abort(rest.open("clock.ovi"), "passed");
  stops.get(clock, "i", "before");
  stops.pause(100);
  stops.get(clock, "i", "after");
  stops.abort(clock, "stopped");
}, ({ told, before, after: later, stopped, passed }) => {
  assert.deepEqual([told, stopped, passed], [STOPPED(), NO_ERROR, { status: true, code: 5000, source: "x" }]);
  assert.ok(later > before, "it goes on until it is stopped");
});

/** Waits `ms` and gives its input plus one; not reentrant unless `execution` says so. */
const slow = (ms, execution) => panelLabels(callee(["a"], ["next"], (b) => {
  b.node("a", "control", I32);
  b.node("one", "const", { value: 1, ...I32 });
  b.node("sum", "add");
  b.loop("w", "while-loop");
  b.node("ms", "const", { value: ms, type: "u32" }, "w");
  b.node("wait", "wait-ms", null, "w");
  b.node("true", "bool-const", { value: true }, "w");
  b.node("next", "indicator", I32);
  b.wire("a.result", "sum.a");
  b.wire("one.result", "sum.b");
  b.wire("ms.result", "wait.ms");
  b.wire("true.result", "w:stop.stop");
  b.wire("sum.result", "next.value");
}, execution));

/** Calls the OVI `name` as its subOVI, for ever. */
const callingForEver = (name, file) => ovi((b) => {
  b.loop("w", "while-loop");
  b.node("call", "subvi", { vi: FOLDER + name }, "w");
  b.node("five", "const", { value: 5, ...I32 }, "w");
  b.node("never", "bool-const", { value: false }, "w");
  b.wire("five.result", "call.control_1");
  b.wire("never.result", "w:stop.stop");
}, { files: { [name]: file } });

for (const [kind, execution] of [["that is not reentrant", undefined], ["with shared clones", REENTRANT.shared], ["with a clone for each call", REENTRANT.preallocated]]) {
  const inner = slow(40, execution);
  everywhere(`stopped inside a subOVI ${kind}, which another then calls`, { "slow.ovi": inner, "caller.ovi": callingForEver("slow.ovi", inner) }, (b) => {
    const row = rowOf(b, "a");
    const caller = row.open("caller.ovi");
    for (let time = 0; time < 3; time++) {
      row.run(caller, false);
      row.pause(60 + 11 * time);
      row.abort(caller);
    }
    row.shown("end");
    b.node("call", "subvi", { vi: `${FOLDER}slow.ovi` });
    // After the row: its input comes from what the row ends with.
    b.node("code", "unbundle-by-name", { items: ["code"] });
    b.node("out", "indicator", I32);
    b.wire(row.lastError(), "code.cluster");
    b.wire("code.element-0", "call.control_1");
    b.wire("call.indicator_1", "out.value");
  }, ({ end, out }) => assert.deepEqual([end, out], [NO_ERROR, 1]));
}

/** Waits for ever on a queue or a notifier of its own, beside a loop that turns for ever. */
const waitsFor = (name) => ovi((b) => {
  b.node("data", "const", { value: 0, ...I32 });
  const [obtain, wait] = { queue: ["obtain-queue", "dequeue-element"], notifier: ["obtain-notifier", "wait-on-notification"] }[name];
  b.node("obtain", obtain);
  b.node("wait", wait);
  b.wire("data.result", `obtain.${name === "queue" ? "element-data-type" : "notification-data-type"}`);
  b.wire(`obtain.${name}-out`, `wait.${name}`);
  b.wire("obtain.error-out", "wait.error-in");
  b.node("out", "cluster-indicator", { type: ERROR_TYPE });
  b.wire("wait.error-out", "out.value");
  ticking(b);
});
for (const name of ["queue", "notifier"]) {
  everywhere(`a loop and a wait for ever on a ${name} are stopped together`, { "waits.ovi": waitsFor(name) }, (b) => {
    const [waits, stops] = [rowOf(b, "a"), rowOf(b, "b")];
    waits.run(waits.open("waits.ovi"), true, "told");
    const reference = stops.open("waits.ovi");
    stops.pause(120);
    stops.abort(reference, "stopped");
    stops.get(reference, "i", "then");
    stops.pause(60);
    stops.get(reference, "i", "later");
    stops.abort(reference, "idle");
  }, ({ told, stopped, then, later, idle }) => {
    assert.deepEqual([told, stopped, idle], [STOPPED(), NO_ERROR, IDLE]);
    assert.ok(then > 2 && later === then, `${then}, ${later}`);
  });
}

const running = (name, file, wait) => ovi((b) => {
  const row = rowOf(b, "a");
  row.run(row.open(name), wait, "told");
  b.loop("w", "while-loop");
  b.node("never", "bool-const", { value: false }, "w");
  b.node("ms", "const", { value: 5, type: "u32" }, "w");
  b.node("wait", "wait-ms", null, "w");
  b.wire("ms.result", "wait.ms");
  b.wire("never.result", "w:stop.stop");
}, { files: { [name]: file } });

for (const [wait, goesOn] of [[true, false], [false, true]]) {
  everywhere(`what the one stopped runs in its turn ${goesOn ? "goes on when it did not wait for it" : "is stopped with it when it waited for it"}`, { "clock.ovi": ovi(ticking), "runner.ovi": running("clock.ovi", ovi(ticking), wait) }, (b) => {
    const row = rowOf(b, "a");
    const [runner, clock] = [row.open("runner.ovi"), row.open("clock.ovi")];
    row.run(runner, false);
    row.pause(150);
    row.abort(runner, "stopped");
    row.get(clock, "i", "then");
    row.pause(100);
    row.get(clock, "i", "later");
    row.abort(clock, "clock");
  }, ({ stopped, then, later, clock }) => {
    assert.deepEqual([stopped, clock], [NO_ERROR, goesOn ? NO_ERROR : IDLE]);
    assert.ok(then > 2, `it ran: ${then}`);
    assert.equal(later > then, goesOn, `${then}, ${later}`);
  });
}

/** Stops itself, and writes `after` if it goes on. */
const stopsItself = () => ovi((b) => {
  const row = rowOf(b, "a");
  row.pause(20);
  row.abort(THIS_OVI);
  b.node("code", "unbundle-by-name", { items: ["code"] });
  b.node("one", "const", { value: 1, ...I32 });
  b.node("sum", "add");
  b.node("after", "indicator", I32);
  b.wire(row.lastError(), "code.cluster");
  b.wire("code.element-0", "sum.a");
  b.wire("one.result", "sum.b");
  b.wire("sum.result", "after.value");
});
everywhere("one that stops itself goes no further", { "itself.ovi": stopsItself() }, (b) => {
  const row = rowOf(b, "a");
  const reference = row.open("itself.ovi");
  row.run(reference, true, "told");
  row.get(reference, "after", "after");
}, ({ told, after: written }) => assert.deepEqual([told, written], [STOPPED(), 0]));

test("the program that stops itself ends there, aborted", async () => {
  const run = program({ "clock.ovi": ovi(ticking) }, (b) => {
    const row = rowOf(b, "a");
    row.abort(THIS_OVI, "after");
  });
  for (const options of [{}, { pool }]) await assert.rejects(run(options), (error) => error.abortado === true);
});

everywhere("one that is only called by another is not stopped: error 1000", { "slow.ovi": slow(150) }, (b) => {
  const row = rowOf(b, "a");
  const reference = row.open("slow.ovi");
  row.pause(50);
  row.abort(reference, "refused");
  b.node("call", "subvi", { vi: `${FOLDER}slow.ovi` });
  b.node("five", "const", { value: 5, ...I32 });
  b.node("out", "indicator", I32);
  b.wire("five.result", "call.control_1");
  b.wire("call.indicator_1", "out.value");
}, ({ refused, out }) => assert.deepEqual([refused, out], [IDLE, 6]));

/** Every 20 ms, in its Timeout case, calls an OVI that waits; it is stopped in the middle of a case. */
const inAnEventCase = (inner) => ovi((b) => {
  b.loop("w", "while-loop");
  b.loop("events", "event-structure", "w");
  b.node("limit", "const", { value: 20, ...I32 }, "w");
  b.wire("limit.result", "events:timeout.timeout");
  b.node("call", "subvi", { vi: `${FOLDER}slow.ovi` }, "events", 0);
  b.node("five", "const", { value: 5, ...I32 }, "events", 0);
  b.node("i", "indicator", I32, "events", 0);
  b.node("never", "bool-const", { value: false }, "w");
  b.wire("five.result", "call.control_1");
  b.wire("call.indicator_1", "i.value");
  b.wire("never.result", "w:stop.stop");
}, { files: { "slow.ovi": inner } });
const TIMES = 40;
const inner = slow(3, REENTRANT.shared);
const alone = slow(3);
everywhere("runs stopped at any moment leave nothing taken: the next one always begins", {
  "slow.ovi": inner, "alone.ovi": alone, "cases.ovi": inAnEventCase(inner), "clones.ovi": callingForEver("slow.ovi", inner), "turns.ovi": callingForEver("alone.ovi", alone),
}, (b) => {
  ["cases.ovi", "clones.ovi", "turns.ovi"].forEach((name, index) => {
    const row = rowOf(b, `r${index}`);
    const reference = row.open(name);
    for (let time = 0; time < TIMES; time++) {
      row.run(reference, false);
      row.pause((time * 7) % 11);
      row.abort(reference);
    }
    row.shown(`end${index}`);
  });
}, ({ end0, end1, end2 }) => assert.deepEqual([end0, end1, end2], [NO_ERROR, NO_ERROR, NO_ERROR]));

/** A dialog nobody answers: what was asked, and how many of those questions were taken back. */
function unanswered() {
  const seen = { asked: 0, takenBack: 0 };
  const ask = (_question, takenBack) => {
    seen.asked++;
    takenBack.addEventListener("abort", () => seen.takenBack++);
    return new Promise(() => {});
  };
  return { seen, ask };
}

const showsDialog = ovi((b) => {
  b.node("message", "str-const", { value: "Go on?" });
  b.node("dialog", "two-button-dialog");
  b.wire("message.result", "dialog.message");
});
/** Simple Error Handler's with a Stop button, which ends the whole Run when it is pressed. */
const showsError = ovi((b) => {
  b.node("error", "error-cluster-constant", { value: { status: true, code: 7, source: "x" } });
  b.node("type", "const", { value: 2, type: "i32" });
  b.node("handler", "simple-error-handler");
  b.wire("error.result", "handler.error-in");
  b.wire("type.result", "handler.dialog-type");
});

for (const [what, asking, option] of [["a dialog of buttons", showsDialog, "onButtonDialog"], ["an error's dialog with a Stop button", showsError, "alDialogoError"]]) {
  for (const [place, options] of [["on one thread", {}], ["on a pool", { pool }]]) {
    // Better than LabVIEW, whose dialog stays on the screen with nobody behind it (measured, decided on 2027-01-02).
    test(`${what} of the OVI that is stopped is taken back, and the program goes on without an answer, ${place}`, async () => {
      const run = program({ "asks.ovi": asking }, (b) => {
        const row = rowOf(b, "a");
        const asks = row.open("asks.ovi");
        for (const turn of [1, 2]) {
          row.run(asks, false, `started${turn}`);
          row.pause(100);
          row.abort(asks, `stopped${turn}`);
        }
        row.abort(asks, "idle");
      });
      const { seen, ask } = unanswered();
      const shown = await run({ ...options, [option]: ask, senal: AbortSignal.timeout(RUN_LIMIT_MS) });
      assert.deepEqual([shown.started1, shown.stopped1, shown.started2, shown.stopped2, shown.idle], [NO_ERROR, NO_ERROR, NO_ERROR, NO_ERROR, IDLE]);
      assert.deepEqual(seen, { asked: 2, takenBack: 2 });
    });
  }
}
