// Occurrences (DT-170 §4), case by case as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-26-synchronization.md), each on one thread and on a pool of threads.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const GENERATE = "generate-occurrence";
const SET = "set-occurrence";
const WAIT = "wait-on-occurrence";
/** What a wait that must expire waits, in ms. */
const SHORT = 10;
/** A wait that ends by itself only if something is broken, in ms. */
const LONG = 20000;

const pool = createNodePool(2);
after(() => pool.close());
const PLACES = [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]];

function compiledOf(ovi) {
  const compiled = compilar(ovi.g, CAT);
  assert.deepEqual(compiled.errores ?? [], []);
  return compiled;
}

/** The values a Run showed, by the names `ovi` gave its nodes. */
const shownBy = (ovi, written) => Object.fromEntries(Object.entries(ovi.id).filter(([, id]) => written[id] !== undefined).map(([name, id]) => [name, written[id]]));
const run = async (ovi, options) => shownBy(ovi, await ejecutar(compiledOf(ovi), {}, options));

/**
 * buildOVI with what these diagrams repeat. The functions of occurrences have no error wires, so their order is that of the frames of a
 * Flat Sequence: `inFrames` runs each of `steps` in a frame of its own, one after another.
 */
function diagram(build) {
  return buildOVI(CAT, (b) => {
    let constants = 0;
    const constant = (value, inside, frame) => {
      const id = `constant${constants++}`;
      const isBoolean = typeof value === "boolean";
      b.node(id, isBoolean ? "bool-const" : "num-const", isBoolean ? { value } : { value, type: "i32" }, inside, frame);
      return `${id}.result`;
    };
    const place = (id, block, inputs = {}, { inside, frame, config } = {}) => {
      b.node(id, block, config, inside, frame);
      for (const [port, source] of Object.entries(inputs)) b.wire(typeof source === "string" ? source : constant(source, inside, frame), `${id}.${port}`);
      return id;
    };
    const show = (from, name, type = "boolean") => {
      b.node(name, type.array ? "arr-indicator" : "indicator", { type });
      b.wire(from, `${name}.value`);
    };
    const generate = (id, where) => `${place(id, GENERATE, {}, where)}.occurrence`;
    const inFrames = (id, ...steps) => {
      b.loop(id, "flat-sequence");
      b.frames(id, steps.map((_, index) => (index < steps.length - 1 ? { de: index } : {})));
      steps.forEach((step, frame) => step({ inside: id, frame }));
    };
    const pause = (id) => (where) => place(id, "wait-ms", { ms: 30 }, where);
    build({ b, place, show, generate, inFrames, pause });
  });
}

/** One Wait node, ignore previous F, in a For Loop: on a, b and c, set in that order, on d, never set, and on n, Not a Refnum. */
function turnsOf(order) {
  return diagram(({ b, place, show, generate, inFrames }) => {
    const occurrences = Object.fromEntries(["a", "b", "c", "d"].map((name) => [name, generate(name)]));
    // Past the end of an array, Index Array gives the default: Not a Refnum.
    place("one", "build-array", { "element-0": occurrences.a }, { config: { inputs: 1 } });
    occurrences.n = `${place("none", "index-array", { array: "one.result", index: 5 })}.element`;
    place("order", "build-array", Object.fromEntries([...order].map((name, turn) => [`element-${turn}`, occurrences[name]])), { config: { inputs: order.length } });
    const sets = ["a", "b", "c"].map((name) => (where) => place(`set-${name}`, SET, { occurrence: occurrences[name] }, where));
    inFrames("steps", ...sets, (where) => {
      b.loop("loop", "for-loop", where.inside, where.frame);
      place("wait", WAIT, { occurrence: "order.result", "ignore-previous": false, "ms-timeout": SHORT }, { inside: "loop" });
    });
    show("wait.timed-out", "timedOut", { array: "boolean" });
  });
}

/** The measured orders, with "s" where the node found the occurrence set and "-" where it timed out. */
const SEQUENCES = [
  ["caabbac", "ss-s-ss"],
  ["abcab", "sssss"],
  ["adab", "s-ss"],
  ["anab", "s-ss"],
];

for (const [where, options] of PLACES) {
  for (const [order, found] of SEQUENCES) {
    test(`what one Wait on Occurrence remembers, turn by turn over ${order} ${where}`, async () => {
      assert.deepEqual(await run(turnsOf(order), options()), { timedOut: [...found].map((turn) => turn === "-") });
    });
  }

  test(`an occurrence not set times out, two Sets are one, every node gets it, and by default what was set before is ignored ${where}`, async () => {
    const ovi = diagram(({ place, show, generate, inFrames }) => {
      const occurrence = generate("generate");
      const set = (id) => (at) => place(id, SET, { occurrence }, at);
      const wait = (id, inputs) => (at) => place(id, WAIT, { occurrence, "ms-timeout": SHORT, ...inputs }, at);
      const notIgnoring = { "ignore-previous": false };
      inFrames("steps", wait("unset", notIgnoring), set("one"), set("two"), wait("first", notIgnoring), wait("second", { ...notIgnoring, "ms-timeout": 0 }), wait("ignores", {}));
      for (const id of ["unset", "first", "second", "ignores"]) show(`${id}.timed-out`, `${id}TimedOut`);
    });
    assert.deepEqual(await run(ovi, options()), { unsetTimedOut: true, firstTimedOut: false, secondTimedOut: false, ignoresTimedOut: true });
  });

  test(`one Set wakes every node that waits, with a timeout or without ${where}`, async () => {
    const ovi = diagram(({ place, show, generate, inFrames, pause }) => {
      const occurrence = generate("generate");
      place("forEver", WAIT, { occurrence });
      place("upToATime", WAIT, { occurrence, "ignore-previous": false, "ms-timeout": LONG });
      inFrames("later", pause("pause"), (at) => place("set", SET, { occurrence }, at));
      for (const id of ["forEver", "upToATime"]) show(`${id}.timed-out`, `${id}TimedOut`);
    });
    assert.deepEqual(await run(ovi, options()), { forEverTimedOut: false, upToATimeTimedOut: false });
  });

  test(`a Generate Occurrence gives the same occurrence in every turn of a loop ${where}`, async () => {
    const ovi = diagram(({ b, place, show, generate, inFrames }) => {
      b.loop("loop", "for-loop");
      place("turns", "num-const", {}, { config: { value: 2, type: "i32" } });
      b.wire("turns.result", "loop:N.count");
      const everyTurn = generate("generate", { inside: "loop" });
      place("first", "index-array", { array: everyTurn, index: 0 });
      place("second", "index-array", { array: everyTurn, index: 1 });
      const waitOn = (id, occurrence) => (at) => place(id, WAIT, { occurrence, "ignore-previous": false, "ms-timeout": SHORT }, at);
      const other = generate("other");
      inFrames("steps", (at) => place("set", SET, { occurrence: "first.element" }, at), waitOn("onSecond", "second.element"), waitOn("onOther", other));
      for (const id of ["onSecond", "onOther"]) show(`${id}.timed-out`, `${id}TimedOut`);
    });
    assert.deepEqual(await run(ovi, options()), { onSecondTimedOut: false, onOtherTimedOut: true });
  });

  test(`Not a Refnum times out at once whatever the timeout, and its Set does nothing ${where}`, async () => {
    const ovi = diagram(({ place, show, generate, inFrames }) => {
      place("one", "build-array", { "element-0": generate("generate") }, { config: { inputs: 1 } });
      const nothing = `${place("none", "index-array", { array: "one.result", index: 5 })}.element`;
      inFrames("steps", (at) => place("set", SET, { occurrence: nothing }, at), (at) => place("wait", WAIT, { occurrence: nothing, "ignore-previous": false }, at));
      show("wait.timed-out", "timedOut");
    });
    // The wait has no timeout: were it to wait, the Run would never end.
    assert.deepEqual(await run(ovi, options()), { timedOut: true });
  });

  test(`each Run begins with no occurrence set, though the memory is kept from the last ${where}`, async () => {
    const ovi = diagram(({ place, show, generate, inFrames }) => {
      const occurrence = generate("generate");
      inFrames("steps", (at) => place("before", WAIT, { occurrence, "ignore-previous": false, "ms-timeout": SHORT }, at), (at) => place("set", SET, { occurrence }, at));
      show("before.timed-out", "timedOut");
    });
    const compiled = compiledOf(ovi);
    const estado = {};
    for (let turn = 1; turn <= 2; turn++) {
      const written = await ejecutar(compiled, {}, { ...options(), estado });
      assert.deepEqual(shownBy(ovi, written), { timedOut: true }, `Run ${turn}`);
    }
  });
}

test("the refnum of another kind breaks its wire to an occurrence", () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("data", "num-const", { value: 0, type: "i32" });
    b.node("obtain", "obtain-notifier");
    b.node("set", SET);
    b.wire("data.result", "obtain.notification-data-type");
    b.wire("obtain.notifier-out", "set.occurrence");
  });
  const errors = compilar(ovi.g, CAT).errores ?? [];
  assert.equal(errors.length, 1);
  // Context Help calls it so, in small letters (measured, reports/2026-12-27-synchronization-look.md §6).
  assert.match(errors[0].motivo, /expects occurrence and the wire carries Notifier Refnum/);
});
