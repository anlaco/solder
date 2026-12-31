// Notifier Operations (DT-170), case by case as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-26-synchronization.md), each on one thread and on a pool of threads.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ERROR, notifierRefnum } from "../../core/model/types.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const NO_ERROR = { status: false, code: 0, source: "" };
const INCOMING = { status: true, code: 5000, source: "x" };
const INVALID_REFNUM = 1;
const OTHER_TYPE = 1094;
const NOT_FOUND = 1100;
const RELEASED_WHILE_WAITING = 1122;
const raised = (code, source) => ({ status: true, code, source });

const WAIT = "wait-on-notification";
const WAIT_WITH_HISTORY = "wait-on-notification-with-notifier-history";
const FROM_MULTIPLE = "wait-on-notification-from-multiple";
const FROM_MULTIPLE_WITH_HISTORY = "wait-on-notification-from-multiple-with-notifier-history";

const FUNCTIONS_THAT_FAIL = [
  "Send Notification", "Wait on Notification", "Wait on Notification with Notifier History", "Wait on Notification from Multiple",
  "Wait on Notification from Multiple with Notifier History", "Cancel Notification", "Get Notifier Status", "Release Notifier",
];

const pool = createNodePool(2);
after(() => pool.close());
const PLACES = [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]];

function compiledOf(ovi) {
  const compiled = compilar(ovi.g, CAT);
  assert.deepEqual(compiled.errores ?? [], []);
  return compiled;
}

/** Runs `ovi`; the values shown come back by the names it gave its nodes. */
async function run(ovi, options) {
  const written = await ejecutar(compiledOf(ovi), {}, options);
  return Object.fromEntries(Object.entries(ovi.id).filter(([, id]) => written[id] !== undefined).map(([name, id]) => [name, written[id]]));
}

/** buildOVI with what these diagrams repeat: constants, indicators, and nodes with their inputs wired. */
function diagram(build) {
  return buildOVI(CAT, (b) => {
    let constants = 0;
    const constant = (value, type, inside, frame) => {
      const id = `constant${constants++}`;
      const [block, config] = typeof value === "string" ? ["str-const", { value }] : typeof value === "boolean" ? ["bool-const", { value }] : ["num-const", { value, type }];
      b.node(id, block, config, inside, frame);
      return `${id}.result`;
    };
    /** `inputs`: a wire's source, or a constant: a number (a DBL; an I32 for the timeout), a Boolean, or `{ text }`. */
    const place = (id, block, inputs = {}, { inside, frame, config } = {}) => {
      b.node(id, block, config, inside, frame);
      for (const [port, source] of Object.entries(inputs)) {
        const isWire = typeof source === "string";
        b.wire(isWire ? source : constant(source.text ?? source, port === "timeout" ? "i32" : "number", inside, frame), `${id}.${port}`);
      }
      return id;
    };
    const show = (from, name, type) => {
      const [block, config] = type === ERROR ? ["cluster-indicator", { type, style: "error-out" }] : [type?.array ? "arr-indicator" : "indicator", { type }];
      b.node(name, block, config);
      b.wire(from, `${name}.value`);
    };
    const obtain = (id, inputs = {}) => `${place(id, "obtain-notifier", { "notification-data-type": 0, ...inputs })}.notifier-out`;
    /** Two frames, the first a wait of 30 ms: what is placed in the second runs while the rest waits. */
    const later = () => {
      b.loop("later", "flat-sequence");
      b.frames("later", [{ de: 0 }, {}]);
      place("pause", "wait-ms", { ms: 30 }, { inside: "later", frame: 0 });
      return { inside: "later", frame: 1 };
    };
    build({ b, constant, place, show, obtain, later });
  });
}

/** Notifiers a, b and c, sent 1, 2 and 3 in that order; the last Send's error out. */
function threeSent({ place, obtain }) {
  let error;
  ["a", "b", "c"].forEach((name, index) => {
    place(`send-${name}`, "send-notification", { notifier: obtain(name), notification: index + 1, ...(error && { "error-in": error }) });
    error = `send-${name}.error-out`;
  });
  return error;
}

/** One Wait node in a For Loop, on the notifiers each turn's letters name; `sums` adds up what each turn gives, 0 for a timeout. */
function turnsOf(block, order) {
  return diagram((d) => {
    const { b, place, show } = d;
    const isMultiple = block.includes("multiple");
    const error = threeSent(d);
    const turns = order.split(" ");
    const columns = [...turns[0]].map((_, column) => {
      const inputs = Object.fromEntries(turns.map((letters, turn) => [`element-${turn}`, `${letters[column]}.notifier-out`]));
      return place(`order${column}`, "build-array", inputs, { config: { inputs: turns.length } });
    });
    b.loop("loop", "for-loop");
    const within = { inside: "loop" };
    b.node("wait", block, null, "loop");
    if (isMultiple) {
      place("pair", "build-array", {}, { ...within, config: { inputs: columns.length } });
      columns.forEach((column, index) => b.wire(`${column}.result`, `pair.element-${index}`));
      b.wire("pair.result", "wait.notifiers");
      place("sum", "add-array-elements", { "numeric-array": "wait.notifications" }, within);
    } else b.wire(`${columns[0]}.result`, "wait.notifier");
    b.wire(d.constant(10, "i32", "loop"), "wait.timeout");
    b.wire(error, "wait.error-in");
    show(isMultiple ? "sum.sum" : "wait.notification", "answers", { array: "number" });
    show("wait.timed-out", "timedOut", { array: "boolean" });
  });
}

const SEQUENCES = [
  [WAIT, "c a a b b a c", [3, 0, 0, 2, 0, 0, 3]],
  [WAIT, "a b c a b", [1, 2, 3, 0, 2]],
  [WAIT_WITH_HISTORY, "c a a b b a c", [3, 1, 0, 2, 0, 0, 0]],
  [FROM_MULTIPLE, "bb aa ca ab bb cc", [4, 0, 3, 0, 0, 0]],
  [FROM_MULTIPLE_WITH_HISTORY, "bb aa ca ab bb cc", [4, 2, 3, 0, 0, 0]],
];

for (const [where, options] of PLACES) {
  for (const [block, order, answers] of SEQUENCES) {
    test(`what one ${block} remembers, turn by turn over ${order} ${where}`, async () => {
      assert.deepEqual(await run(turnsOf(block, order), options()), { answers, timedOut: answers.map((answer) => answer === 0) });
    });
  }

  test(`a notifier ends with its Run, a named one and its notification too, though the memory is kept for the next ${where}`, async () => {
    const ovi = diagram(({ place, show, obtain }) => {
      const notifier = obtain("obtain", { name: { text: "N" } });
      place("before", WAIT, { notifier, timeout: 0 });
      place("send", "send-notification", { notifier, notification: 1, "error-in": "before.error-out" });
      show("obtain.created-new", "created", "boolean");
      show("before.timed-out", "nothingBefore", "boolean");
    });
    const compiled = compiledOf(ovi);
    const estado = {};
    for (let turn = 0; turn < 2; turn++) {
      const written = await ejecutar(compiled, {}, { ...options(), estado });
      assert.deepEqual([written[ovi.id.created], written[ovi.id.nothingBefore]], [true, true], `Run ${turn + 1}`);
    }
  });

  test(`a wait on two notifiers answered by one leaves the other, whose Send does not end the node's next wait ${where}`, async () => {
    const ovi = diagram(({ b, place, show, obtain, later }) => {
      const [left, right, third] = ["left", "right", "third"].map((name) => obtain(name));
      // The node's first turn waits on left and right, its second on third alone.
      place("firsts", "build-array", { "element-0": left, "element-1": third }, { config: { inputs: 2 } });
      place("seconds", "build-array", { "element-0": right, "element-1": third }, { config: { inputs: 2 } });
      b.loop("loop", "for-loop");
      place("both", "build-array", { "element-0": "firsts.result", "element-1": "seconds.result" }, { inside: "loop", config: { inputs: 2 } });
      place("either", FROM_MULTIPLE, { notifiers: "both.result" }, { inside: "loop" });
      place("sum", "add-array-elements", { "numeric-array": "either.notifications" }, { inside: "loop" });
      const then = later();
      let last;
      for (const [name, notifier, notification] of [["sendLeft", left, 1], ["sendRight", right, 2], ["sendThird", third, 3]]) {
        place(name, "send-notification", { notifier, notification, ...(last && { "error-in": last }) }, then);
        place(`${name}Pause`, "time-delay", { "delay-time": 0.03, "error-in": `${name}.error-out` }, then);
        last = `${name}Pause.error-out`;
      }
      show("sum.sum", "answers", { array: "number" });
    });
    assert.deepEqual(await run(ovi, options()), { answers: [1, 3] });
  });

  test(`two Waits both get the notification sent last, and a Cancel takes it out ${where}`, async () => {
    const ovi = diagram(({ place, show, obtain }) => {
      const notifier = obtain("obtain", { name: { text: "N" } });
      place("one", "send-notification", { notifier, notification: 1.5 });
      place("two", "send-notification", { notifier, notification: 2.5, "error-in": "one.error-out" });
      let last = "two";
      const next = (id, block, inputs) => { last = place(id, block, { notifier, "error-in": `${last}.error-out`, ...inputs }); };
      next("status", "get-notifier-status");
      next("first", WAIT, { timeout: 0 });
      next("second", WAIT, { timeout: 0 });
      next("ignores", WAIT, { timeout: 5, "ignore-previous": true });
      next("cancel", "cancel-notification");
      next("again", "cancel-notification");
      next("empty", WAIT, { timeout: 0 });
      next("release", "release-notifier");
      show("status.notifier-name", "name", "string");
      show("status.current-notification", "current", "number");
      for (const id of ["first", "second", "ignores", "empty"]) show(`${id}.notification`, `${id}Value`, "number");
      show("ignores.timed-out", "ignoresTimedOut", "boolean");
      show("cancel.canceled-notification", "cancelled", "number");
      show("again.canceled-notification", "cancelledAgain", "number");
      show("release.error-out", "error", ERROR);
    });
    assert.deepEqual(await run(ovi, options()), {
      name: "N", current: 2.5, firstValue: 2.5, secondValue: 2.5, ignoresValue: 0, emptyValue: 0, ignoresTimedOut: true, cancelled: 2.5, cancelledAgain: 0, error: NO_ERROR,
    });
  });

  test(`one Send wakes every node that waits, of the four functions ${where}`, async () => {
    const ovi = diagram(({ b, place, show, obtain, later }) => {
      const notifier = obtain("obtain");
      const others = obtain("other");
      place("refnums", "build-array", { "element-0": others, "element-1": notifier, "element-2": notifier }, { config: { inputs: 3 } });
      for (const [id, block] of [["plain", WAIT], ["history", WAIT_WITH_HISTORY]]) {
        place(id, block, { notifier });
        show(`${id}.notification`, `${id}Value`, "number");
      }
      for (const [id, block] of [["multiple", FROM_MULTIPLE], ["multipleHistory", FROM_MULTIPLE_WITH_HISTORY]]) {
        place(id, block, { notifiers: "refnums.result" });
        show(`${id}.notifications`, `${id}Values`, { array: "number" });
      }
      place("answered", "index-array", { array: "multiple.notifiers-out" });
      place("status", "get-notifier-status", { notifier: "answered.element" });
      show("status.current-notification", "answeredHolds", "number");
      const second = later();
      place("waiting", "get-notifier-status", { notifier }, second);
      place("send", "send-notification", { notifier, notification: 6.5, "error-in": "waiting.error-out" }, second);
      show("waiting.waiting", "howMany", "i32");
    });
    assert.deepEqual(await run(ovi, options()), { plainValue: 6.5, historyValue: 6.5, multipleValues: [6.5], multipleHistoryValues: [6.5], answeredHolds: 6.5, howMany: 4 });
  });

  test(`a Wait whose notifier is released ends with error 1122, by its refnum though another keeps the notifier ${where}`, async () => {
    const ovi = diagram(({ place, show, obtain, later }) => {
      const first = obtain("first", { name: { text: "N" } });
      const second = obtain("second", { name: { text: "N" }, "error-in": "first.error-out" });
      place("refnums", "build-array", { "element-0": obtain("other"), "element-1": first }, { config: { inputs: 2 } });
      place("byReleased", WAIT, { notifier: first, "error-in": "second.error-out" });
      place("several", FROM_MULTIPLE, { notifiers: "refnums.result", "error-in": "second.error-out" });
      place("byOther", WAIT, { notifier: second });
      const then = later();
      place("release", "release-notifier", { notifier: first }, then);
      place("send", "send-notification", { notifier: second, notification: 4.5, "error-in": "release.error-out" }, then);
      show("byReleased.timed-out", "timedOut", "boolean");
      show("byReleased.error-out", "error", ERROR);
      show("several.error-out", "severalError", ERROR);
      show("byOther.notification", "otherValue", "number");
    });
    assert.deepEqual(await run(ovi, options()), {
      timedOut: true, error: raised(RELEASED_WHILE_WAITING, "Wait on Notification"), severalError: raised(RELEASED_WHILE_WAITING, "Wait on Notification from Multiple"), otherValue: 4.5,
    });
  });

  test(`a released refnum is error 1 to every function, and so is an array with one or with none ${where}`, async () => {
    const ovi = diagram(({ b, place, show, obtain }) => {
      const notifier = obtain("obtain");
      const good = obtain("good");
      place("sent", "send-notification", { notifier: good, notification: 3 });
      place("gone", "release-notifier", { notifier, "error-in": "sent.error-out" });
      place("mixed", "build-array", { "element-0": good, "element-1": notifier }, { config: { inputs: 2 } });
      b.node("none", "arr-const", { type: { array: notifierRefnum("number") }, value: [] });
      const after = { "error-in": "gone.error-out" };
      place("Send Notification", "send-notification", { notifier, notification: 1, ...after });
      place("Wait on Notification", WAIT, { notifier, ...after });
      place("Wait on Notification with Notifier History", WAIT_WITH_HISTORY, { notifier, ...after });
      place("Wait on Notification from Multiple", FROM_MULTIPLE, { notifiers: "mixed.result", ...after });
      place("Wait on Notification from Multiple with Notifier History", FROM_MULTIPLE_WITH_HISTORY, { notifiers: "none.result", ...after });
      place("Cancel Notification", "cancel-notification", { notifier, ...after });
      place("Get Notifier Status", "get-notifier-status", { notifier, ...after });
      place("Release Notifier", "release-notifier", { notifier, ...after });
      show("Wait on Notification from Multiple.notifications", "noNotifications", { array: "number" });
      show("Wait on Notification from Multiple.timed-out", "timedOut", "boolean");
      for (const name of FUNCTIONS_THAT_FAIL) show(`${name}.error-out`, `${name}!`, ERROR);
    });
    const { noNotifications, timedOut, ...errors } = await run(ovi, options());
    assert.deepEqual([noNotifications, timedOut], [[], true]);
    assert.deepEqual(errors, Object.fromEntries(FUNCTIONS_THAT_FAIL.map((name) => [`${name}!`, raised(INVALID_REFNUM, name)])));
  });

  test(`an error in stops every function but Release Notifier, which still releases ${where}`, async () => {
    const ovi = diagram(({ b, place, show, obtain }) => {
      const notifier = obtain("obtain");
      b.node("incoming", "error-cluster-constant", { value: INCOMING });
      place("sent", "send-notification", { notifier, notification: 4.5 });
      place("joined", "merge-errors", { "error-in-0": "sent.error-out", "error-in-1": "incoming.result" });
      place("send", "send-notification", { notifier, notification: 9, "error-in": "joined.error-out" });
      place("wait", WAIT, { notifier, "error-in": "send.error-out" });
      place("release", "release-notifier", { notifier, "error-in": "wait.error-out" });
      show("wait.notification", "waited", "number");
      show("wait.timed-out", "timedOut", "boolean");
      show("release.last-notification", "last", "number");
      show("release.error-out", "error", ERROR);
    });
    assert.deepEqual(await run(ovi, options()), { waited: 0, timedOut: false, last: 4.5, error: INCOMING });
  });

  test(`Obtain Notifier: a named one twice, another type, a name not found, and a queue of the same name apart ${where}`, async () => {
    const ovi = diagram(({ b, place, show, obtain }) => {
      const name = { text: "N" };
      place("queue", "obtain-queue", { name, "element-data-type": { text: "" } });
      const first = obtain("first", { name, "error-in": "queue.error-out" });
      const second = obtain("second", { name, "error-in": "first.error-out" });
      obtain("otherType", { name, "notification-data-type": { text: "" }, "error-in": "second.error-out" });
      obtain("missing", { name: { text: "M" }, "create-if-not-found": false });
      place("send", "send-notification", { notifier: first, notification: 7.5, "error-in": "second.error-out" });
      place("one", "release-notifier", { notifier: first, "error-in": "send.error-out" });
      place("two", "release-notifier", { notifier: second, "error-in": "one.error-out" });
      for (const id of ["first", "second"]) show(`${id}.created-new`, `${id}Created`, "boolean");
      for (const id of ["one", "two"]) show(`${id}.last-notification`, `${id}Last`, "number");
      for (const id of ["otherType", "missing", "two"]) show(`${id}.error-out`, `${id}Error`, ERROR);
    });
    assert.deepEqual(await run(ovi, options()), {
      firstCreated: true, secondCreated: false, oneLast: 7.5, twoLast: 7.5,
      otherTypeError: raised(OTHER_TYPE, "Obtain Notifier"), missingError: raised(NOT_FOUND, "Obtain Notifier"), twoError: NO_ERROR,
    });
  });

  test(`a notification of any type arrives whole, a string and a cluster too ${where}`, async () => {
    const pair = { cluster: [{ name: "text", type: "string" }, { name: "on", type: "boolean" }] };
    const ovi = diagram(({ b, place, show, obtain }) => {
      b.node("message", "cluster-constant", { type: pair, value: { text: "Acquire: 10 V", on: true } });
      const words = obtain("words", { "notification-data-type": { text: "" } });
      const pairs = obtain("pairs", { "notification-data-type": "message.result" });
      place("sendWord", "send-notification", { notifier: words, notification: { text: "Stop" } });
      place("sendPair", "send-notification", { notifier: pairs, notification: "message.result" });
      place("word", WAIT, { notifier: words, "error-in": "sendWord.error-out" });
      place("several", "build-array", { "element-0": pairs, "element-1": pairs }, { config: { inputs: 2 } });
      place("both", FROM_MULTIPLE, { notifiers: "several.result", "error-in": "sendPair.error-out" });
      show("word.notification", "wordValue", "string");
      show("both.notifications", "pairValues", { array: pair });
    });
    // The runtime gives the clusters of an array as the lists of their elements.
    const message = ["Acquire: 10 V", true];
    assert.deepEqual(await run(ovi, options()), { wordValue: "Stop", pairValues: [message, message] });
  });
}

const TURNS = 500;

/**
 * Each turn, `go` lets two loops send at once on a notifier of their own, and a third loop waits on both of them, so its one wait is
 * claimed by one of two Sends that race; the two Waits after it must get every number. It looks for what a race might break and
 * proves no single claim: what holds whatever the timing is in notifier_table_tests.rs.
 */
function racingSends() {
  return diagram(({ b, constant, place, show, obtain }) => {
    b.node("integer", "num-const", { value: 0, type: "i32" });
    const integers = { "notification-data-type": "integer.result" };
    const [go, left, right] = ["go", "left", "right"].map((name) => obtain(name, integers));
    const loop = (name) => {
      b.loop(name, "for-loop");
      b.wire(constant(TURNS, "i32"), `${name}:N.count`);
      return { inside: name };
    };
    for (const [name, notifier] of [["sendsLeft", left], ["sendsRight", right]]) {
      const within = loop(name);
      place(`${name}Wait`, WAIT, { notifier: go }, within);
      place(`${name}Send`, "send-notification", { notifier, notification: `${name}Wait.notification` }, within);
    }
    const within = loop("receives");
    place("both", "build-array", { "element-0": left, "element-1": right }, { ...within, config: { inputs: 2 } });
    place("start", "send-notification", { notifier: go, notification: "receives:i.i" }, within);
    place("either", FROM_MULTIPLE_WITH_HISTORY, { notifiers: "both.result", "error-in": "start.error-out" }, within);
    place("fromLeft", WAIT, { notifier: left, "error-in": "either.error-out" }, within);
    place("fromRight", WAIT, { notifier: right, "error-in": "fromLeft.error-out" }, within);
    show("fromLeft.notification", "leftValues", { array: "i32" });
    show("fromRight.notification", "rightValues", { array: "i32" });
    show("either.timed-out", "timedOut", { array: "boolean" });
  });
}

for (const [where, options] of PLACES) {
  test(`a wait on two notifiers is woken once when two Sends race for it ${where}`, async () => {
    const { leftValues, rightValues, timedOut } = await run(racingSends(), options());
    const everyTurn = Array.from({ length: TURNS }, (_, turn) => turn);
    assert.deepEqual([leftValues, rightValues], [everyTurn, everyTurn]);
    assert.ok(timedOut.every((late) => !late));
  });
}
