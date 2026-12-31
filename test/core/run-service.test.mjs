// The run service of DT-134 over fake engine connections on a virtual host (DT-061 §6, rule 6): LabVIEW's rule for a
// VI in memory (labview-captures/reports/2026-12-18-window-close-labview-2.md: closing the last window of a running
// VI that nothing else holds aborts it and takes it out of memory), the order of events to every viewer, an Abort in
// every gap, an engine that dies, viewers that come and go in mid-Run, and Quit.

import assert from "node:assert/strict";
import { test } from "node:test";

import { createEngine, registerEngine } from "../../core/runtime/engine-interface.mjs";
import { createRunService } from "../../core/runtime/run-service.mjs";
import { serveHolderOnPort } from "../../core/runtime/run-service-port.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";

let lastFake = 0;

/**
 * A fake engine under a fresh name, whose every connection is recorded: `connections[i].sent` is what went in,
 * `receive(message)` is what the engine sends back, `killed` and `closed` its two ends. `gate`, when set, is a promise
 * the factory waits for, to hold a Run in the gap while its engine is created.
 */
function fakeEngine() {
  const name = `run-service-fake-${++lastFake}`;
  const fake = { name, connections: [], gate: null, failWith: null };
  registerEngine(name, async () => {
    if (fake.gate) await fake.gate;
    if (fake.failWith) throw new Error(fake.failWith);
    const connection = {
      onmessage: null,
      sent: [],
      killed: 0,
      closed: false,
      send: (message) => void connection.sent.push(message),
      kill: () => void (connection.killed++, (connection.closed = true)),
      close: () => void (connection.closed = true),
      receive: (message) => connection.onmessage?.({ data: message }),
    };
    fake.connections.push(connection);
    return connection;
  });
  return fake;
}

/** A service over a new fake engine on a virtual host. */
function serviceOnFake() {
  const host = createVirtualHost();
  const fake = fakeEngine();
  const service = createRunService({ engineName: fake.name, clock: host, createEngine });
  return { host, fake, service };
}

/** A viewer that keeps what it was sent. */
function viewer() {
  const seen = [];
  return { seen, onEvent: (message) => seen.push(message) };
}

const RUN = { compilado: { bytes: [] }, valores: { stop: false }, separador: "." };

/** Lets every pending promise job and the virtual host's turns run. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("a Run goes to the engine with the OVI's key, and every viewer sees the same events in the same order", async () => {
  const { fake, service } = serviceOnFake();
  const front = viewer();
  const block = viewer();
  const frontPanel = service.open("C:/Loop.ovi", front);
  service.open("C:/Loop.ovi", block);
  assert.equal(await frontPanel.run({ ...RUN, clave: "someone else's" }), true);
  const [connection] = fake.connections;
  assert.deepEqual(connection.sent, [{ orden: "run", ...RUN, clave: "C:/Loop.ovi" }]);
  connection.receive({ escritos: { i: 1 } });
  connection.receive({ escritos: { i: 2 } });
  connection.receive({ fin: true });
  const expected = [{ runStarted: true }, { escritos: { i: 1 } }, { escritos: { i: 2 } }, { fin: true }];
  assert.deepEqual(front.seen.slice(1), expected);
  assert.deepEqual(block.seen.slice(1), expected, "the window that did not press Run sees the same Run");
  assert.equal(front.seen[0].session.running, false, "each viewer first gets the session as it stood");
});

test("closing the last holder of a running OVI aborts its Run and takes it out of memory, as in LabVIEW", async () => {
  const { host, fake, service } = serviceOnFake();
  const frontPanel = service.open("Loop", viewer());
  const blockDiagram = service.open("Loop", viewer());
  await frontPanel.run(RUN);
  const [connection] = fake.connections;
  blockDiagram.close();
  assert.equal(connection.sent.some((message) => message.orden === "abort"), false, "one window left: it runs on");
  frontPanel.close();
  assert.deepEqual(service.inMemory(), [], "out of memory at once");
  assert.deepEqual(connection.sent.at(-1), { orden: "abort" });
  // An OVI that does not yield gets the abort of last resort at the virtual 500 ms, and its engine goes.
  while (!connection.closed) await settle();
  assert.equal(host.now(), 500);
  assert.equal(connection.killed, 1);
});

test("an aborted Run whose engine answers in time leaves no kill, and its engine is disposed", async () => {
  const { host, fake, service } = serviceOnFake();
  const window = service.open("Loop", viewer());
  await window.run(RUN);
  const [connection] = fake.connections;
  window.close();
  connection.receive({ fin: true, abortado: true });
  for (let turn = 0; turn < 5; turn++) await settle();
  assert.equal(connection.killed, 0);
  assert.equal(connection.closed, true, "the OVI left memory, so its engine was closed in order");
  assert.equal(host.now(), 0, "no timer was left behind");
});

test("a reference keeps a running OVI in memory with no window, and opening it again shows the same Run", async () => {
  const { fake, service } = serviceOnFake();
  const reference = service.open("Loop");
  const window = service.open("Loop", viewer());
  await window.run(RUN);
  const [connection] = fake.connections;
  connection.receive({ escritos: { i: 41 } });
  window.close();
  connection.receive({ escritos: { i: 42 } });
  assert.deepEqual(service.inMemory(), [{ key: "Loop", running: true, holders: 1 }]);
  assert.equal(connection.sent.some((message) => message.orden === "abort"), false, "held, it runs on");
  const reopened = viewer();
  service.open("Loop", reopened);
  assert.equal(reopened.seen[0].session.running, true);
  assert.deepEqual(reopened.seen[0].session.values, { i: 42 }, "it shows the Run's latest values");
  connection.receive({ escritos: { i: 43 } });
  assert.deepEqual(reopened.seen.at(-1), { escritos: { i: 43 } }, "and goes on seeing it live");
  reference.close();
  assert.equal(connection.sent.some((message) => message.orden === "abort"), false, "the reopened window holds it");
});

test("an idle OVI let go of leaves memory and closes its engine; opened again it is a new one", async () => {
  const { fake, service } = serviceOnFake();
  const first = service.open("Loop", viewer());
  await first.run(RUN);
  fake.connections[0].receive({ escritos: { i: 9 } });
  fake.connections[0].receive({ fin: true });
  first.close();
  assert.equal(fake.connections[0].closed, true);
  const again = viewer();
  service.open("Loop", again);
  assert.deepEqual(again.seen[0].session.values, {}, "nothing of the last Run is kept: it left memory (i = 0 on reopening)");
});

test("an Abort while the engine is still being created ends the Run before it starts", async () => {
  const { fake, service } = serviceOnFake();
  let openGate;
  fake.gate = new Promise((resolve) => (openGate = resolve));
  const front = viewer();
  const window = service.open("Loop", front);
  const running = window.run(RUN);
  window.abort();
  openGate();
  assert.equal(await running, false);
  assert.deepEqual(fake.connections[0].sent, [], "the run message never left");
  assert.deepEqual(front.seen.slice(1), [{ runStarted: true }, { fin: true, abortado: true }]);
  assert.equal(await window.run(RUN), true, "the next Run starts on the same engine");
  assert.equal(fake.connections.length, 1);
});

test("the last holder leaving while the engine is created: the OVI never runs and its engine is closed", async () => {
  const { fake, service } = serviceOnFake();
  let openGate;
  fake.gate = new Promise((resolve) => (openGate = resolve));
  const window = service.open("Loop", viewer());
  const running = window.run(RUN);
  window.close();
  openGate();
  assert.equal(await running, false);
  assert.deepEqual(fake.connections[0].sent, []);
  assert.equal(fake.connections[0].closed, true);
});

test("an Abort after the end, or with no Run, sends nothing", async () => {
  const { fake, service } = serviceOnFake();
  const window = service.open("Loop", viewer());
  window.abort();
  await window.run(RUN);
  const [connection] = fake.connections;
  connection.receive({ fin: true });
  window.abort();
  assert.deepEqual(connection.sent.map((message) => message.orden), ["run"]);
});

test("a second Run while one is in progress, from any window, is refused", async () => {
  const { fake, service } = serviceOnFake();
  const frontPanel = service.open("Loop", viewer());
  const blockDiagram = service.open("Loop", viewer());
  await frontPanel.run(RUN);
  assert.equal(await blockDiagram.run(RUN), false);
  assert.deepEqual(fake.connections[0].sent.map((message) => message.orden), ["run"]);
});

test("any viewer can abort the Run, not only the one that started it", async () => {
  const { fake, service } = serviceOnFake();
  const frontPanel = service.open("Loop", viewer());
  const blockDiagram = service.open("Loop", viewer());
  await frontPanel.run(RUN);
  blockDiagram.abort();
  assert.deepEqual(fake.connections[0].sent.at(-1), { orden: "abort" });
});

test("an engine that dies mid-Run ends the Run for every viewer, and the next Run gets a new engine", async () => {
  const { fake, service } = serviceOnFake();
  const front = viewer();
  const window = service.open("Loop", front);
  await window.run(RUN);
  const [dead] = fake.connections;
  // As a wasmtime connection does when its process ends: it is closed, and it sends the fin the session cannot.
  dead.closed = true;
  dead.receive({ fin: true, error: "The engine process stopped." });
  assert.deepEqual(front.seen.at(-1), { fin: true, error: "The engine process stopped." });
  assert.equal(await window.run(RUN), true);
  assert.equal(fake.connections.length, 2, "a new connection for the next Run");
});

test("an engine that died while idle is replaced at the next Run", async () => {
  const { fake, service } = serviceOnFake();
  const window = service.open("Loop", viewer());
  await window.run(RUN);
  fake.connections[0].receive({ fin: true });
  fake.connections[0].closed = true;
  await window.run(RUN);
  assert.equal(fake.connections.length, 2);
  assert.deepEqual(fake.connections[1].sent.map((message) => message.orden), ["run"]);
});

test("an engine that cannot start ends the Run with an error, and the OVI can run again", async () => {
  const { fake, service } = serviceOnFake();
  fake.failWith = "no wasmtime here";
  const front = viewer();
  const window = service.open("Loop", front);
  assert.equal(await window.run(RUN), false);
  assert.match(front.seen.at(-1).error, /could not start: no wasmtime here/);
  fake.failWith = null;
  assert.equal(await window.run(RUN), true);
});

test("a viewer that attaches mid-Run gets the Run as it stands, the question that waits included", async () => {
  const { fake, service } = serviceOnFake();
  const window = service.open("Loop", viewer());
  await window.run({ ...RUN, valores: { stop: false, gain: 2 } });
  const [connection] = fake.connections;
  connection.receive({ escritos: { i: 7 }, series: { chart: [1, 2] }, propiedades: [{ nodo: "i", property: "Visible", value: false }] });
  connection.receive({ series: { chart: [3] }, soltar: "stop" });
  window.writeControl("gain", 5);
  connection.receive({ debug: { paused: { node: "add", kind: "at" } } });
  connection.receive({ archivo: { id: 3, kind: "confirm", request: "Overwrite?" } });
  const late = viewer();
  service.open("Loop", late);
  assert.deepEqual(late.seen, [
    {
      session: {
        running: true,
        values: { i: 7 },
        controls: { stop: false, gain: 5 },
        properties: [{ nodo: "i", property: "Visible", value: false }],
        series: { chart: [1, 2, 3] },
        pending: [{ archivo: { id: 3, kind: "confirm", request: "Overwrite?" } }],
        paused: { node: "add", kind: "at" },
        locked: false, continuous: false,
      },
    },
  ]);
});

test("the first answer to a question wins; the other viewers are told to take it down", async () => {
  const { fake, service } = serviceOnFake();
  const front = viewer();
  const block = viewer();
  const frontPanel = service.open("Loop", front);
  const blockDiagram = service.open("Loop", block);
  await frontPanel.run(RUN);
  const [connection] = fake.connections;
  connection.receive({ dialogo: { id: 1, pregunta: "error-automatico" } });
  blockDiagram.answer(1, "continuar");
  frontPanel.answer(1, "parar");
  assert.deepEqual(
    connection.sent.filter((message) => message.orden === "respuesta"),
    [{ orden: "respuesta", id: 1, valor: "continuar" }],
  );
  assert.deepEqual(front.seen.at(-1), { answered: 1 });
  assert.equal(block.seen.some((message) => message.answered), false, "the one that answered is not told");
  const late = viewer();
  service.open("Loop", late);
  assert.deepEqual(late.seen[0].session.pending, [], "an answered question is not asked again");
});

test("a control one viewer changes reaches the engine and the other viewers", async () => {
  const { fake, service } = serviceOnFake();
  const front = viewer();
  const remote = viewer();
  const frontPanel = service.open("Loop", front);
  service.open("Loop", remote);
  frontPanel.writeControl("stop", true);
  assert.equal(fake.connections.length, 0, "with no Run, a control is the window's own business");
  await frontPanel.run(RUN);
  frontPanel.writeControl("stop", true);
  assert.deepEqual(fake.connections[0].sent.at(-1), { orden: "control", nodo: "stop", valor: true });
  assert.deepEqual(remote.seen.at(-1), { controlesEscritos: { stop: true }, byOperator: true });
  assert.equal(front.seen.some((message) => message.controlesEscritos), false);
});

test("the debugger's operations reach the engine from any viewer while it runs", async () => {
  const { fake, service } = serviceOnFake();
  const frontPanel = service.open("Loop", viewer());
  const blockDiagram = service.open("Loop", viewer());
  await frontPanel.run(RUN);
  blockDiagram.debugConfig({ highlight: true });
  blockDiagram.debugPause();
  frontPanel.debugResume("over");
  assert.deepEqual(fake.connections[0].sent.slice(1), [
    { orden: "debug-config", config: { highlight: true } },
    { orden: "debug-pause" },
    { orden: "debug-resume", modo: "over" },
  ]);
});

test("a holder that let go does nothing any more", async () => {
  const { fake, service } = serviceOnFake();
  const reference = service.open("Loop");
  const window = service.open("Loop", viewer());
  await reference.run(RUN);
  window.close();
  window.abort();
  window.writeControl("stop", true);
  window.close();
  assert.deepEqual(fake.connections[0].sent.map((message) => message.orden), ["run"]);
  assert.equal(await window.run(RUN), false);
});

test("Quit aborts every Run, takes every OVI out of memory, held or not, and waits for their engines", async () => {
  const { host, fake, service } = serviceOnFake();
  const loop = service.open("Loop", viewer());
  service.open("Loop");
  const other = service.open("Other", viewer());
  await loop.run(RUN);
  await other.run(RUN);
  const [loopEngine, otherEngine] = fake.connections;
  otherEngine.receive({ fin: true });
  const quitting = service.closeAll();
  assert.deepEqual(service.inMemory(), []);
  loopEngine.receive({ fin: true, abortado: true });
  await quitting;
  assert.equal(loopEngine.closed && otherEngine.closed, true);
  assert.equal(loopEngine.killed, 0);
  assert.equal(host.now(), 0);
});

test("Quit waits for an OVI that left memory before it and is still being aborted", async () => {
  const { host, fake, service } = serviceOnFake();
  const window = service.open("Loop", viewer());
  await window.run(RUN);
  window.close();
  await service.closeAll();
  assert.equal(fake.connections[0].killed, 1, "the Run that never yielded was killed");
  assert.equal(host.now(), 500);
});

test("the I/O process ending reaches the Runs in progress only", async () => {
  const { fake, service } = serviceOnFake();
  const running = service.open("Loop", viewer());
  service.open("Idle", viewer());
  await running.run(RUN);
  service.ioExited();
  assert.deepEqual(fake.connections[0].sent.at(-1), { orden: "io-exited" });
  assert.equal(fake.connections.length, 1, "the idle OVI got no engine for it");
});

/** Both ends of a fake message port, as run-service-port.mjs sees one: the window's end keeps what it got. */
function fakePort() {
  const listeners = { message: null, close: null };
  const received = [];
  return {
    received,
    port: {
      post: (message) => received.push(message),
      onMessage: (listener) => (listeners.message = listener),
      onClose: (listener) => (listeners.close = listener),
    },
    send: (message) => listeners.message(message),
    closeOtherEnd: () => listeners.close(),
  };
}

test("over a port, a window speaks the engine's messages to the service and gets every event", async () => {
  const { fake, service } = serviceOnFake();
  const window = fakePort();
  serveHolderOnPort(service, "Loop", window.port);
  window.send({ orden: "run", clave: "ignored", ...RUN });
  await settle();
  const [connection] = fake.connections;
  window.send({ orden: "control", nodo: "stop", valor: true });
  window.send({ orden: "debug-config", config: {} });
  window.send({ orden: "debug-pause" });
  window.send({ orden: "debug-resume", modo: "into" });
  connection.receive({ dialogo: { id: 4 } });
  window.send({ orden: "respuesta", id: 4, valor: "parar" });
  window.send({ orden: "no-such-thing" });
  window.send({ orden: "abort" });
  assert.deepEqual(
    connection.sent.map((message) => message.orden),
    ["run", "control", "debug-config", "debug-pause", "debug-resume", "respuesta", "abort"],
  );
  assert.equal(connection.sent[0].clave, "Loop", "the key is the port's, never the message's");
  assert.deepEqual(window.received.map((message) => Object.keys(message)[0]), ["session", "runStarted", "dialogo"]);
});

test("a window whose port closes without a word lets go of its OVI: a crash leaves no Run without an owner", async () => {
  const { fake, service } = serviceOnFake();
  const window = fakePort();
  serveHolderOnPort(service, "Loop", window.port);
  window.send({ orden: "run", ...RUN });
  await settle();
  window.closeOtherEnd();
  assert.deepEqual(service.inMemory(), []);
  assert.deepEqual(fake.connections[0].sent.at(-1), { orden: "abort" });
});

test("a window that closes in order over its port lets go the same way", async () => {
  const { service } = serviceOnFake();
  const window = fakePort();
  serveHolderOnPort(service, "Loop", window.port);
  window.send({ orden: "close" });
  assert.deepEqual(service.inMemory(), []);
});

test("a port that only holds hears only whether the OVI runs, and while it holds a viewer's port closing aborts nothing (DT-134 stage c §1)", async () => {
  const { fake, service } = serviceOnFake();
  const mainProcess = fakePort();
  serveHolderOnPort(service, "Loop", mainProcess.port, { view: false });
  const window = fakePort();
  serveHolderOnPort(service, "Loop", window.port);
  window.send({ orden: "run", ...RUN });
  await settle();
  fake.connections[0].receive({ escritos: { i: 1 } });
  window.closeOtherEnd();
  assert.deepEqual(mainProcess.received, [{ running: true }], "no snapshot, no event of the Run");
  assert.deepEqual(service.inMemory(), [{ key: "Loop", running: true, holders: 1 }]);
  assert.equal(fake.connections[0].sent.at(-1).orden, "run", "the Run goes on");
  mainProcess.closeOtherEnd();
  assert.deepEqual(service.inMemory(), []);
  assert.deepEqual(fake.connections[0].sent.at(-1), { orden: "abort" });
});

test("whoever listens hears the OVI start running when a Run is asked for and stop when it ends, once each", async () => {
  const { fake, service } = serviceOnFake();
  const heard = [];
  const window = service.open("Loop", { ...viewer(), onRunning: (running) => heard.push(running) });
  await window.run(RUN);
  fake.connections[0].receive({ escritos: { i: 1 } });
  assert.deepEqual(heard, [true], "the engine's start is no second change");
  fake.connections[0].receive({ fin: true });
  assert.deepEqual(heard, [true, false]);
  await window.run(RUN);
  window.abort();
  fake.connections[0].receive({ fin: true, abortado: true });
  assert.deepEqual(heard, [true, false, true, false]);
});

test("a Run that never reaches its engine still says the OVI stopped running", async () => {
  const { fake, service } = serviceOnFake();
  fake.failWith = "no engine";
  const heard = [];
  const holder = service.open("Loop", { onRunning: (running) => heard.push(running) });
  await holder.run(RUN);
  assert.deepEqual(heard, [true, false]);
});
