// A window as a viewer of the run service (editor/src/window/run-viewer.mjs, DT-134 stage c): its operations are the
// messages the service's port understands, over a real message port, and a window that attaches in mid-Run takes the
// Run in as the engine's own messages.

import assert from "node:assert/strict";
import { test } from "node:test";
import { MessageChannel } from "node:worker_threads";

import { createEngine, registerEngine } from "../../core/runtime/engine-interface.mjs";
import { createRunService } from "../../core/runtime/run-service.mjs";
import { serveHolderOnPort } from "../../core/runtime/run-service-port.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";
import { createRunViewer, snapshotMessages } from "../../editor/src/window/run-viewer.mjs";

const ENGINE = "run-viewer-fake";
/** Every connection the fake engine made: `sent` is what reached it, `receive(message)` what it sends back. */
const connections = [];
registerEngine(ENGINE, async () => {
  const connection = {
    onmessage: null,
    sent: [],
    send: (message) => void connection.sent.push(message),
    kill: () => {},
    close: () => {},
    receive: (message) => connection.onmessage?.({ data: message }),
  };
  connections.push(connection);
  return connection;
});

/** A window of `key` attached to `service` over a real port pair: `seen` is what reached it. */
function attachWindow(service, key) {
  const { port1: serviceEnd, port2: windowEnd } = new MessageChannel();
  serveHolderOnPort(service, key, {
    post: (message) => serviceEnd.postMessage(message),
    onMessage: (listener) => serviceEnd.on("message", listener),
    onClose: (listener) => serviceEnd.on("close", listener),
  });
  const seen = [];
  const viewer = createRunViewer(windowEnd, (message) => seen.push(message));
  return { seen, viewer, close: () => viewer.close() };
}

/** Waits for the ports to deliver until `condition()` holds; a patience, never a time the test depends on (rule 6). */
async function until(condition, what) {
  const giveUpAt = Date.now() + 10_000;
  while (!condition()) {
    if (Date.now() > giveUpAt) throw new Error(`${what} never happened`);
    await new Promise((resolve) => setImmediate(resolve));
  }
}

test("each of a window's operations reaches the engine as the run client would send it", async () => {
  connections.length = 0;
  const service = createRunService({ engineName: ENGINE, clock: createVirtualHost(), createEngine });
  const window = attachWindow(service, "7");
  window.viewer.run({ compilado: { bytes: [] }, valores: { stop: false }, separador: "." });
  await until(() => connections[0]?.sent.length === 1, "the run");
  connections[0].receive({ dialogo: { id: 4 } });
  window.viewer.writeControl("stop", true);
  window.viewer.answer(4, "parar");
  window.viewer.debugConfig({ highlight: true });
  window.viewer.debugPause();
  window.viewer.debugResume("over");
  window.viewer.abort();
  await until(() => connections[0].sent.length === 7, "every operation");
  assert.deepEqual(connections[0].sent.slice(1), [
    { orden: "control", nodo: "stop", valor: true },
    { orden: "respuesta", id: 4, valor: "parar" },
    { orden: "debug-config", config: { highlight: true } },
    { orden: "debug-pause" },
    { orden: "debug-resume", modo: "over" },
    { orden: "abort" },
  ]);
  assert.equal(connections[0].sent[0].clave, "7", "the OVI is the port's");
  window.close();
});

test("a window that attaches in mid-Run gets the Run as messages: Run mode, values, controls, the question and the pause", async () => {
  connections.length = 0;
  const service = createRunService({ engineName: ENGINE, clock: createVirtualHost(), createEngine });
  const frontPanel = attachWindow(service, "7");
  frontPanel.viewer.run({ compilado: { bytes: [] }, valores: { stop: false }, separador: "." });
  await until(() => connections[0]?.sent.length === 1, "the run");
  connections[0].receive({ escritos: { count: 3 }, series: { chart: [1, 2] } });
  connections[0].receive({ archivo: { id: 9, kind: "confirm", request: {} } });
  connections[0].receive({ debug: { paused: { node: "add" } } });
  const blockDiagram = attachWindow(service, "7");
  await until(() => blockDiagram.seen.length === 5, "the snapshot");
  assert.deepEqual(blockDiagram.seen, [
    { runStarted: true },
    { escritos: { count: 3 }, series: { chart: [1, 2] } },
    { controlesEscritos: { stop: false } },
    { archivo: { id: 9, kind: "confirm", request: {} } },
    { debug: { paused: { node: "add" } } },
  ]);
  connections[0].receive({ escritos: { count: 4 } });
  await until(() => blockDiagram.seen.length === 6, "the live value");
  assert.deepEqual(blockDiagram.seen.at(-1), { escritos: { count: 4 } }, "then the Run live");
  frontPanel.close();
  blockDiagram.close();
});

test("an OVI that is not running gives a window that attaches nothing to take in", () => {
  assert.deepEqual(snapshotMessages({ running: false, values: { count: 3 }, controls: {}, properties: [], series: {}, pending: [], paused: null }), []);
});
