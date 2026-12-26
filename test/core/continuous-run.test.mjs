// Run Continuously (DT-160) in the run service, over a fake engine on a virtual host: the engine makes the rounds and the service and its
// viewers see one Run (the rounds themselves: continuous-rounds.test.mjs).

import assert from "node:assert/strict";
import { test } from "node:test";

import { createEngine, registerEngine } from "../../core/runtime/engine-interface.mjs";
import { createRunService } from "../../core/runtime/run-service.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";

let lastEngine = 0;

/** An OVI held in a service whose engine is fake: what its viewer sees, the orders its engine got and what the engine sends. `connect` delays the engine. */
function heldOVI({ connect = Promise.resolve() } = {}) {
  const name = `continuous-fake-${++lastEngine}`;
  const connection = { onmessage: null, sent: [], closed: false, send: (message) => void connection.sent.push(message), kill: () => void (connection.closed = true), close: () => {} };
  registerEngine(name, () => connect.then(() => connection));
  const service = createRunService({ engineName: name, clock: createVirtualHost(), createEngine });
  const seen = [];
  const holder = service.open("Top.ovi", { onEvent: (message) => seen.push(message) });
  const orders = () => connection.sent.map(({ orden, continuous }) => (continuous ? `${orden} continuous` : orden));
  return { service, holder, seen, orders, receive: (message) => connection.onmessage({ data: message }) };
}

const REQUEST = { valores: { speed: 1 }, compilado: { bytes: [] } };

test("the engine is asked once for all the rounds, and the viewers see one Run", async () => {
  const { service, holder, seen, orders, receive } = heldOVI();
  await holder.run({ ...REQUEST, continuous: true });
  assert.deepEqual(orders(), ["run continuous"]);
  assert.deepEqual(seen.at(-1), { runStarted: true, continuous: true });
  receive({ fin: true });
  assert.deepEqual(orders(), ["run continuous"], "the end is the end of all of them");
  assert.equal(service.inMemory()[0].running, false);
});

test("pressed again, the engine is told that the round in progress is the last, once", async () => {
  const { service, holder, seen, orders } = heldOVI();
  await holder.run({ ...REQUEST, continuous: true });
  holder.stopContinuing();
  holder.stopContinuing();
  assert.deepEqual(orders(), ["run continuous", "stop-continuing"]);
  assert.deepEqual(seen.at(-1), { continuous: false });
  assert.equal(service.inMemory()[0].running, true, "it goes on to its end");
});

test("pressed again before the engine is there, one round is asked for", async () => {
  let connected;
  const { holder, orders } = heldOVI({ connect: new Promise((resolve) => (connected = resolve)) });
  const started = holder.run({ ...REQUEST, continuous: true });
  holder.stopContinuing();
  connected();
  await started;
  assert.deepEqual(orders(), ["run"]);
});

test("a Run made once is not continuous, and the button does nothing to it", async () => {
  const { holder, orders } = heldOVI();
  await holder.run(REQUEST);
  holder.stopContinuing();
  assert.deepEqual(orders(), ["run"]);
});

test("a window that attaches meanwhile sees a Run in progress, run continuously", async () => {
  const { service, holder } = heldOVI();
  await holder.run({ ...REQUEST, continuous: true });
  let session;
  service.open("Top.ovi", { onEvent: (message) => (session ??= message.session) });
  assert.deepEqual([session.running, session.continuous], [true, true]);
});
