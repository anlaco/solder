// The main process's hold on every OVI in memory (editor/electron/run-holds.mjs, DT-134 stage c §1).

import assert from "node:assert/strict";
import { test } from "node:test";

import { createRunHolds } from "../../editor/electron/run-holds.mjs";

/** Holds over fake ports: `opened` lists every port given, each with whether it was closed. */
function fakeHolds() {
  const opened = [];
  const holds = createRunHolds({
    hold: (key) => {
      const port = { key, closed: false, close: () => void (port.closed = true) };
      opened.push(port);
      return port;
    },
  });
  return { holds, opened };
}

test("an OVI is held once while in memory, and its port closes when it leaves", () => {
  const { holds, opened } = fakeHolds();
  holds.hold("3");
  holds.hold("3");
  assert.equal(opened.length, 1);
  holds.release("3");
  assert.equal(opened[0].closed, true);
  assert.deepEqual(holds.held(), []);
  holds.release("3");
});

test("after the run process ends, every OVI in memory is held again in the new one, and only those", () => {
  const { holds, opened } = fakeHolds();
  holds.hold("1");
  holds.hold("2");
  holds.release("1");
  holds.holdAgain();
  assert.deepEqual(opened.map((port) => port.key), ["1", "2", "2"]);
  holds.release("2");
  assert.equal(opened[2].closed, true, "the release closes the new port");
});

/** Holds whose ports can be spoken through: `say(key, message)` is the run service sending over the newest port of `key`. */
function talkingHolds() {
  const listeners = new Map();
  const changed = [];
  const holds = createRunHolds({
    hold: (key, onMessage) => {
      listeners.set(key, onMessage);
      return { close: () => {} };
    },
    onRunningChanged: (key) => changed.push(key),
  });
  return { holds, changed, say: (key, message) => listeners.get(key)(message) };
}

test("the run service's word that an OVI runs or stops is kept, and each change is told once", () => {
  const { holds, changed, say } = talkingHolds();
  holds.hold("1");
  holds.hold("2");
  say("1", { running: true });
  say("1", { running: true });
  assert.deepEqual(holds.running(), ["1"]);
  assert.equal(holds.isRunning("2"), false);
  say("1", { running: false });
  assert.deepEqual(changed, ["1", "1"]);
  assert.deepEqual(holds.running(), []);
});

test("an OVI that leaves memory, or whose run process ended, no longer runs", () => {
  const { holds, changed, say } = talkingHolds();
  holds.hold("1");
  holds.hold("2");
  say("1", { running: true });
  say("2", { running: true });
  holds.release("1");
  say("1", { running: true });
  assert.deepEqual(holds.running(), ["2"], "a word that comes after the release is not taken");
  holds.holdAgain();
  assert.deepEqual(holds.running(), []);
  assert.deepEqual(changed, ["1", "2", "1", "2"]);
});
