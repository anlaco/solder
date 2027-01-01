// The scheduler's protocol (DT-183) in every order its threads can take, on the very instructions the compiler emits (scheduler-model/).
// Each program is small and searched whole; what it checks is at the head of scheduler-model/explore.mjs. Then the faults the protocol
// had, or could have, are put back one by one, and the search has to find each: a check that finds nothing shows nothing.

import assert from "node:assert/strict";
import { test } from "node:test";

import { ins } from "../../core/compiler/instructions.ts";
import { SCHEDULER } from "../../core/compiler/memory-map.ts";
import { runtimeFunctionIndex } from "../../core/compiler/runtime-functions.ts";
import { CLUMP, HEADER, PARK_KIND_SHIFT } from "../../core/compiler/scheduler-layout.ts";
import { explore } from "./scheduler-model/explore.mjs";

/** The programs whose accesses without an atomic are steps too, so that a race of theirs is seen. */
const EVERY_ACCESS = {
  "two clumps that give up their turn": { threads: 2, groups: [[{ does: [["yield"]] }, { does: [["yield"]] }]], ends: ["done"] },
  "a clump that waits for another": { threads: 2, groups: [[{ does: [] }, { deps: [0], does: [["yield"]] }]], ends: ["done"] },
  "a wait": { threads: 2, groups: [[{ does: [["wait", 5]] }]], ends: ["done"] },
  "a subplan": { threads: 2, groups: [[{ does: [["join", 1]] }], [{ does: [] }]], ends: ["done"] },
  "a subOVI called twice at once": { threads: 2, locks: 1, groups: [[{ does: [["enter", 0], ["leave", 0]] }, { does: [["enter", 0], ["leave", 0]] }]], ends: ["done"] },
  "an answer from outside": { threads: 2, groups: [[{ does: [["ask"]] }]], coordinator: [["answer", 0]], ends: ["done"] },
  "an answer that never comes": { threads: 1, groups: [[{ does: [["ask"]] }]], ends: ["asleep"] },
  "an event while the last thread falls asleep": { threads: 1, queues: 1, groups: [[{ does: [["get", 0]] }]], coordinator: [["put", 0]], ends: ["done"] },
  "an event against the time of its wait": { threads: 1, queues: 1, groups: [[{ does: [["get", 0, 5]] }]], coordinator: [["put", 0]], ends: ["done"] },
  "a group of its own that the Run waits for": { threads: 2, detached: [1], groups: [[{ does: [["start", 1]] }], [{ does: [] }]], ends: ["done"] },
  "a run stopped while it waits for a time": { threads: 1, groups: [[{ does: [["run", 1], ["endRun", 1]] }], [{ does: [["wait", 5]] }]], coordinator: [["stop", 1]], ends: ["done"] },
  "a run stopped while it waits for an element": { threads: 1, queues: 1, groups: [[{ does: [["run", 1], ["endRun", 1]] }], [{ does: [["get", 0]] }]], coordinator: [["stop", 1]], ends: ["done"] },
  "an abort": { threads: 2, groups: [[{ does: [["yield"]] }]], coordinator: [["abort"]], ends: ["aborted", "done"] },
};

/** Longer ones, where only the atomics are steps: all there are, since the ones above show that the other accesses do not race. */
const ATOMICS_ONLY = {
  "a subOVI held across a yield": { threads: 2, locks: 1, groups: [[{ does: [["enter", 0], ["yield"], ["leave", 0]] }, { does: [["enter", 0], ["leave", 0]] }]], ends: ["done"] },
  "a clump that waits for a subOVI after its subplan": { threads: 2, locks: 1, groups: [[{ does: [["enter", 0], ["join", 1], ["leave", 0]] }], [{ does: [] }]], ends: ["done"] },
  "a subOVI that calls itself is stuck": { threads: 2, locks: 1, groups: [[{ does: [["enter", 0], ["enter", 0]] }, { does: [["yield"]] }]], ends: ["deadlock"] },
  "two subOVIs taken in opposite orders": { threads: 2, locks: 2, groups: [[{ does: [["enter", 0], ["enter", 1], ["leave", 1], ["leave", 0]] }, { does: [["enter", 1], ["enter", 0], ["leave", 0], ["leave", 1]] }]], ends: ["deadlock", "done"] },
  "an element from one clump to another": { threads: 2, queues: 1, groups: [[{ does: [["get", 0]] }, { does: [["put", 0]] }]], ends: ["done"] },
  "a run of two clumps stopped": { threads: 1, queues: 1, groups: [[{ does: [["run", 1], ["endRun", 1]] }], [{ does: [["get", 0]] }, { deps: [0], does: [["yield"]] }]], coordinator: [["stop", 1]], ends: ["done"] },
  "a run stopped in its subplan": { threads: 1, queues: 1, groups: [[{ does: [["run", 1], ["endRun", 1]] }], [{ does: [["join", 2]] }], [{ does: [["get", 0]] }]], coordinator: [["stop", 1]], ends: ["done"] },
  "a run stopped with another inside": { threads: 1, queues: 1, groups: [[{ does: [["run", 1], ["endRun", 1]] }], [{ does: [["run", 2], ["endRun", 2]] }], [{ does: [["get", 0]] }]], coordinator: [["stop", 1]], ends: ["done"] },
  "a run stopped while its element comes": { threads: 1, queues: 1, groups: [[{ does: [["run", 1], ["endRun", 1]] }], [{ does: [["get", 0]] }]], coordinator: [["put", 0], ["stop", 1]], ends: ["done"] },
  "a run stopped in the line of a subOVI, or inside it": {
    threads: 1, locks: 1, groups: [[{ does: [["run", 1], ["endRun", 1]] }, { does: [["enter", 0], ["yield"], ["leave", 0]] }], [{ does: [["enter", 0], ["hold", 0], ["yield"], ["letGo", 0], ["leave", 0]] }]], coordinator: [["stop", 1]], ends: ["done"],
  },
  "an answer from outside, then a stuck Run": { threads: 2, locks: 1, groups: [[{ does: [["ask"], ["enter", 0], ["enter", 0]] }]], coordinator: [["answer", 0]], ends: ["deadlock"] },
};

// The code is the same on every engine, so the pass on V8 is enough.
const skip = process.env.SOLDER_ENGINE === "wasmtime";
const longSearch = process.env.SOLDER_SCHEDULER_SEARCH === "long";
/** Up to six minutes and 4 GB each: `SOLDER_SCHEDULER_SEARCH=long`, one at a time, after a change of the protocol. Those `partly` searched have more states than there is room for. */
const LONG = {
  "three threads": { threads: 3, groups: [[{ does: [] }, { deps: [0], does: [] }]], ends: ["done"] },
  "two waits that end together": { partly: true, threads: 2, groups: [[{ does: [["wait", 5]] }, { does: [["wait", 5]] }]], ends: ["done"] },
  "a wait and a clump that ends": { threads: 2, groups: [[{ does: [["wait", 5]] }, { does: [] }]], ends: ["done"] },
  "a subplan called twice": { threads: 2, groups: [[{ does: [["join", 1], ["join", 1]] }], [{ does: [] }]], ends: ["done"] },
  "three threads and a subOVI": { threads: 3, locks: 1, groups: [[{ does: [["enter", 0], ["leave", 0]] }, { does: [["enter", 0], ["leave", 0]] }]], ends: ["done"] },
  "a run stopped while it gives up its turn": { threads: 2, groups: [[{ does: [["run", 1], ["endRun", 1]] }], [{ does: [["yield"]] }]], coordinator: [["stop", 1]], ends: ["done"] },
  "two threads and a run of two clumps stopped": { partly: true, threads: 2, queues: 1, groups: [[{ does: [["run", 1], ["endRun", 1]] }], [{ does: [["get", 0]] }, { deps: [0], does: [["yield"]] }]], coordinator: [["stop", 1]], ends: ["done"] },
  "three threads and a wait": { partly: true, threads: 3, groups: [[{ does: [["wait", 5]] }, { does: [] }]], ends: ["done"] },
};

function searchWhole(name, { ends, partly = false, ...program }, options) {
  test(`every order of ${name}`, { skip }, () => {
    const { violation, whole, endings, states } = explore(program, options);
    assert.equal(violation, null, violation && `${violation.message} (${violation.describe}), after ${violation.trail.length} steps`);
    if (partly) return;
    assert.ok(whole, `the search stopped at ${states} states`);
    assert.deepEqual(Object.keys(endings).sort(), ends);
  });
}
for (const [name, program] of Object.entries(EVERY_ACCESS)) searchWhole(name, program);
for (const [name, program] of Object.entries(ATOMICS_ONLY)) searchWhole(name, program, { plainSteps: false });
if (longSearch) for (const [name, program] of Object.entries(LONG)) searchWhole(name, program, { plainSteps: false });

// ——— The faults, put back ———

const k = (value) => ins("i32.const", value);
const get = (local) => ins("local.get", local);
const header = (field) => SCHEDULER + HEADER[field];
const isAt = (field) => ({ op, arg }) => op.startsWith("i32.atomic") && arg === header(field);
/** The function `name` with another body; the fault has to have where to go in it. */
const faultIn = (name, change) => (called, body) => {
  if (called !== name) return body;
  const changed = change([...body]);
  assert.notDeepEqual(changed, body, `the fault finds no place in ${name}`);
  return changed;
};
const callOf = (name) => { const index = runtimeFunctionIndex(name); return ({ op, arg }) => op === "call" && arg === index; };

const FAULTS = {
  "why a clump parked read after it is parked, in every beta from 0.10.0 to 0.26.2": {
    program: { threads: 2, locks: 1, groups: [[{ does: [["join", 1], ["yield"]] }], [{ does: [] }]] },
    // What the thread keeps for itself is read again of the clump's record, once the clump is parked.
    mutate: faultIn("after_park", (body) => {
      const end = body.findIndex(({ op, arg }, index) => op === "return" && body[index - 1].op === "call" && index > body.findIndex(({ op: other }) => other === "i32.atomic.rmw.cmpxchg")) + 2;
      return [...body.slice(0, end), get(3), ins("i32.atomic.load", CLUMP.state), k(PARK_KIND_SHIFT), ins("i32.shr_u"), ins("local.set", 2), ...body.slice(end)];
    }),
  },
  "a clump that gives its place up before it says it waits": {
    program: { threads: 1, queues: 1, groups: [[{ does: [["get", 0]] }]], coordinator: [["put", 0]] },
    mutate: faultIn("begin_wait", (body) => [...body.slice(0, -1), ins("call", runtimeFunctionIndex("cannot_go_on")), ...body.slice(-1)]),
  },
  "a woken clump that is not counted again": {
    program: { threads: 2, groups: [[{ does: [["join", 1]] }], [{ does: [["yield"]] }]] },
    mutate: faultIn("make_ready", (body) => { const at = body.findIndex(isAt("ableToGoOn")); return [...body.slice(0, at - 1), k(0), ...body.slice(at)]; }),
  },
  "a clump put in the queue of a subOVI without looking again whether it was left": {
    program: { threads: 2, locks: 1, groups: [[{ does: [["enter", 0], ["leave", 0]] }, { does: [["enter", 0], ["leave", 0]] }]] },
    mutate: faultIn("wait_for_subvi", (body) => { const at = body.findIndex(({ op }) => op === "i32.eqz"); return [...body.slice(0, at), ins("drop"), k(0), ...body.slice(at + 1)]; }),
  },
  "a clump woken while it returns, and nobody told": {
    program: { threads: 2, groups: [[{ does: [["join", 1]] }], [{ does: [] }]] },
    mutate: faultIn("after_park", (body) => { const at = body.findIndex(({ op }) => op === "i32.atomic.rmw.cmpxchg"); const push = body.findIndex((instruction, index) => index > at && callOf("push")(instruction)); return [...body.slice(0, push), ins("drop"), ins("drop"), ...body.slice(push + 1)]; }),
  },
  "a clump parked for an element, and nobody looks again whether it was stopped": {
    ends: ["done"],
    program: { threads: 1, queues: 1, groups: [[{ does: [["run", 1], ["endRun", 1]] }], [{ does: [["get", 0]] }]], coordinator: [["stop", 1]] },
    mutate: faultIn("after_park", (body) => { const at = body.findIndex(callOf("look_at_scope")); return [...body.slice(0, at), ins("drop"), ins("drop"), ...body.slice(at + 1)]; }),
  },
  "a clump woken to end whose timer somebody else had taken": {
    program: { threads: 1, groups: [[{ does: [["run", 1], ["endRun", 1]] }], [{ does: [["wait", 5]] }]], coordinator: [["stop", 1]] },
    mutate: faultIn("claim_listed", (body) => { const at = body.findIndex(callOf("timer_remove")); return [...body.slice(0, at + 1), ins("drop"), k(1), ...body.slice(at + 1)]; }),
  },
  "a run stopped by who does not count as one that can go on": {
    program: { threads: 1, locks: 1, groups: [[{ does: [["run", 1], ["endRun", 1]] }, { does: [["enter", 0], ["yield"], ["leave", 0]] }], [{ does: [["enter", 0], ["hold", 0], ["yield"], ["letGo", 0], ["leave", 0]] }]], coordinator: [["stop", 1]] },
    mutate: faultIn("abort_scope", (body) => body.slice(body.findIndex(({ op }) => op === "drop") + 1, -1)),
  },
  "a clump that is stopped and keeps its subOVI": {
    ends: ["done"],
    program: { threads: 1, locks: 1, groups: [[{ does: [["run", 1], ["endRun", 1]] }, { does: [["yield"], ["yield"], ["enter", 0], ["leave", 0]] }], [{ does: [["enter", 0], ["hold", 0], ["yield"], ["letGo", 0], ["leave", 0]] }]], coordinator: [["stop", 1]] },
    mutate: faultIn("end_aborted", (body) => { const at = body.findLastIndex(callOf("leave_subvi")); return [...body.slice(0, at), ins("drop"), ...body.slice(at + 1)]; }),
  },
  "a thread that reads the epoch after looking for work": {
    program: { threads: 1, groups: [[{ does: [["ask"]] }]], coordinator: [["answer", 0]] },
    mutate: faultIn("run_thread", (body) => { const at = body.findIndex(({ op }) => op === "memory.atomic.wait32"); return [...body.slice(0, at - 2), k(0), ins("i32.atomic.load", header("workEpoch")), ...body.slice(at - 1)]; }),
  },
  "a thief that takes the last clump without winning it": {
    program: { threads: 2, groups: [[{ does: [] }, { does: [] }]] },
    mutate: faultIn("take_own", (body) => { const at = body.findIndex(({ op }) => op === "i64.ne"); return [...body.slice(0, at), ins("drop"), ins("drop"), k(0), ...body.slice(at + 1)]; }),
  },
  "a wait that both its element and its time win": {
    program: { threads: 1, queues: 1, groups: [[{ does: [["get", 0, 5]] }]], coordinator: [["put", 0]] },
    mutate: faultIn("claim_wait", (body) => { const at = body.findIndex(({ op }) => op === "i32.eq"); return [...body.slice(0, at), ins("drop"), ins("drop"), k(1), ...body.slice(at + 1)]; }),
  },
};
for (const [name, { program, mutate, ends }] of Object.entries(FAULTS)) {
  test(`the search finds ${name}`, { skip }, () => {
    const { violation, endings } = explore(program, { mutate });
    // A clump that nobody wakes is no violation by itself: the Run then ends as it should not.
    const otherEnding = ends && Object.keys(endings).some((ending) => !ends.includes(ending));
    assert.ok(violation || otherEnding, "it found nothing");
  });
}
