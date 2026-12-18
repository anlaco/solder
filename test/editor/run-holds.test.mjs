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
