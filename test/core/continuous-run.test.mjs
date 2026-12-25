// Run Continuously (DT-160) in the run service, over a fake engine on a virtual host: a round is a whole Run that starts from what the one
// before left (measured in LabVIEW 2026 Q3 for Linux, labview-captures/reports/2026-12-25-errors-and-run.md, "Run Continuously").

import assert from "node:assert/strict";
import { test } from "node:test";

import { createEngine, registerEngine } from "../../core/runtime/engine-interface.mjs";
import { createRunService } from "../../core/runtime/run-service.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";

let lastEngine = 0;
const REQUEST = {
  valores: { speed: 1, stop: false, shown: 0 }, estadoPanel: { objects: { speed: { bounds: { Width: 5, Height: 5 } } }, keyFocus: null },
  compilado: { bytes: [], panelObjects: [{ nodo: "speed", label: "Speed", position: { Left: 1, Top: 2 } }] }, depuracion: { stepFirst: true },
};

/** An OVI held in a service whose engine is fake: what its viewer sees, the runs its engine was asked for and what the engine sends. */
async function runningContinuously(continuous = true) {
  const name = `continuous-fake-${++lastEngine}`;
  const connection = { onmessage: null, sent: [], closed: false, send: (message) => void connection.sent.push(message), kill: () => void (connection.closed = true), close: () => {} };
  registerEngine(name, async () => connection);
  const service = createRunService({ engineName: name, clock: createVirtualHost(), createEngine });
  const seen = [];
  const holder = service.open("Top.ovi", { onEvent: (message) => seen.push(message) });
  await holder.run({ ...REQUEST, continuous });
  seen.shift();
  return { service, holder, seen, connection, receive: (message) => connection.onmessage({ data: message }), rounds: () => connection.sent.filter(({ orden }) => orden === "run") };
}

test("each round is a Run that starts from what the one before left, and the viewers see one Run", async () => {
  const { holder, seen, receive, rounds, service } = await runningContinuously();
  holder.writeControl("speed", 5);
  receive({ escritos: { shown: 42, other: 1 } });
  receive({ soltar: "stop" });
  receive({ propiedades: [{ nodo: "speed", property: "Visible", value: false }, { nodo: "speed", property: "Disabled", value: 2 }, { nodo: "speed", property: "Key Focus", value: true }, { nodo: "speed", property: "Label:Text", value: "Fast" }, { nodo: "speed", property: "Position", value: { Left: 9, Top: 8 } }] });
  receive({ fin: true });
  assert.equal(rounds().length, 2);
  const [first, second] = rounds();
  assert.equal(first.depuracion.stepFirst, true);
  assert.equal(second.depuracion.stepFirst, false, "only the first starts stopped");
  assert.equal(second.clave, "Top.ovi");
  assert.deepEqual(second.valores, { speed: 5, stop: false, shown: 42 }, "an indicator that the diagram does not read is not given");
  assert.deepEqual(second.estadoPanel, { objects: { speed: { bounds: { Width: 5, Height: 5 }, visible: false, disabled: 2 } }, keyFocus: "speed" });
  assert.deepEqual(second.compilado.panelObjects, [{ nodo: "speed", label: "Fast", position: { Left: 9, Top: 8 } }]);
  assert.deepEqual(seen[0], { runStarted: true, continuous: true });
  assert.equal(seen.filter(({ runStarted, fin }) => runStarted || fin).length, 1, "no end and no other start");
  assert.equal(service.inMemory()[0].running, true);
});

test("pressed again, the round in progress is the last", async () => {
  const { holder, seen, receive, rounds, service } = await runningContinuously();
  receive({ fin: true });
  holder.stopContinuing();
  assert.deepEqual(seen.at(-1), { continuous: false });
  assert.equal(service.inMemory()[0].running, true, "it goes on to its end");
  receive({ fin: true });
  assert.deepEqual(seen.at(-1), { fin: true });
  assert.equal(rounds().length, 2);
  assert.equal(service.inMemory()[0].running, false);
});

test("an Abort, an error and a dead engine end the rounds, and a Run made once is not made again", async () => {
  for (const end of [{ fin: true, abortado: true }, { fin: true, error: "no memory" }]) {
    const { seen, receive, rounds } = await runningContinuously();
    receive(end);
    assert.deepEqual([rounds().length, seen.at(-1)], [1, end]);
  }
  const once = await runningContinuously(false);
  once.receive({ fin: true });
  assert.deepEqual([once.rounds().length, once.seen.at(-1)], [1, { fin: true }]);
  const dead = await runningContinuously();
  dead.connection.closed = true;
  dead.receive({ fin: true });
  assert.equal(dead.rounds().length, 1);
});

test("an Abort that reaches the engine between two rounds, where there is no Run to abort, still ends them", async () => {
  const { holder, seen, receive, rounds } = await runningContinuously();
  receive({ fin: true });
  holder.abort();
  receive({ fin: true });
  assert.deepEqual([rounds().length, seen.at(-1)], [2, { fin: true }]);
});

test("a window that attaches between rounds sees a Run in progress, run continuously", async () => {
  const { service, receive } = await runningContinuously();
  receive({ fin: true });
  let session;
  service.open("Top.ovi", { onEvent: (message) => (session ??= message.session) });
  assert.deepEqual([session.running, session.continuous], [true, true]);
});
