// The run client of the engine interface (DT-126 §8, amendment of 2026-12-13) over a fake connection: the message
// each named operation sends, the event stream with its attach and detach, and the abort of last resort on a clock
// the test owns —a virtual host's or a manual one— never the wall clock (DT-061 §6, rule 6).

import assert from "node:assert/strict";
import { test } from "node:test";

import { createEngine, registerEngine } from "../../core/runtime/engine-interface.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";

let lastFake = 0;

/**
 * A fake connection registered under a fresh engine name, and what went through it. `killed` counts the calls to
 * `kill()`, `closed` is set by `close()`, and `receive(message)` is what the engine sends back.
 */
function fakeEngine() {
  const name = `fake-${++lastFake}`;
  const sent = [];
  const fake = {
    onmessage: null,
    killed: 0,
    closed: false,
    send: (message) => void sent.push(message),
    kill: () => void fake.killed++,
    close: () => void (fake.closed = true),
    receive: (message) => fake.onmessage?.({ data: message }),
  };
  registerEngine(name, () => fake);
  return { name, fake, sent };
}

/** A clock the test moves by hand, to check the boundary of the 500 ms of the abort of last resort. */
function manualClock(start = 1000) {
  let now = start;
  const timers = [];
  return {
    now: () => now,
    setTimer: (at, wake) => {
      const timer = { at, wake };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => {
      const index = timers.indexOf(timer);
      if (index >= 0) timers.splice(index, 1);
    },
    advance: (milliseconds) => {
      now += milliseconds;
      for (const timer of [...timers]) {
        if (timer.at > now) continue;
        timers.splice(timers.indexOf(timer), 1);
        timer.wake();
      }
    },
  };
}

test("each operation of the client sends its message of the protocol", async () => {
  const { name, sent } = fakeEngine();
  const engine = await createEngine(name, { clock: manualClock() });
  await engine.run({ clave: "k", compilado: { bytes: [] }, valores: { a: 1 }, separador: "." });
  engine.writeControl("n", true);
  engine.answer(7, "parar");
  engine.debugConfig({ highlight: true });
  engine.debugPause();
  engine.debugResume("into");
  engine.ioExited();
  engine.abort();
  assert.deepEqual(sent, [
    { orden: "run", clave: "k", compilado: { bytes: [] }, valores: { a: 1 }, separador: "." },
    { orden: "control", nodo: "n", valor: true },
    { orden: "respuesta", id: 7, valor: "parar" },
    { orden: "debug-config", config: { highlight: true } },
    { orden: "debug-pause" },
    { orden: "debug-resume", modo: "into" },
    { orden: "io-exited" },
    { orden: "abort" },
  ]);
  await engine.dispose();
});

test("an unknown engine is refused, and a name is registered once", async () => {
  await assert.rejects(() => createEngine("no-such-engine"), /There is no engine "no-such-engine"/);
  const { name } = fakeEngine();
  assert.throws(() => registerEngine(name, () => ({})), /already has a connection factory/);
});

test("every message that comes back reaches every attached viewer, fin included, until it detaches", async () => {
  const { name, fake } = fakeEngine();
  const engine = await createEngine(name, { clock: manualClock() });
  const seenA = [];
  const seenB = [];
  const detachA = engine.attach((message) => seenA.push(message));
  engine.attach((message) => seenB.push(message));
  fake.receive({ escritos: { i: 1 } });
  fake.receive({ fin: true });
  detachA();
  fake.receive({ soltar: "latch" });
  assert.deepEqual(seenA, [{ escritos: { i: 1 } }, { fin: true }], "A heard the two first messages and then nothing");
  assert.deepEqual(seenB, [{ escritos: { i: 1 } }, { fin: true }, { soltar: "latch" }], "B heard all three");
  await engine.dispose();
});

test("the abort of last resort kills the connection after 500 ms and not before, and sends the fin itself", async () => {
  const { name, fake, sent } = fakeEngine();
  const clock = manualClock();
  const engine = await createEngine(name, { clock });
  const events = [];
  engine.attach((message) => events.push(message));
  await engine.run({ clave: "k", compilado: {}, valores: {}, separador: "." });
  engine.abort();
  assert.deepEqual(sent.at(-1), { orden: "abort" });
  clock.advance(499);
  assert.equal(fake.killed, 0, "not before 500 ms");
  assert.deepEqual(events, [], "and no fin yet");
  clock.advance(1);
  assert.equal(fake.killed, 1, "killed at 500 ms");
  assert.deepEqual(events, [{ fin: true, abortado: true }], "the dead connection cannot send a fin, so the client does");
  assert.equal(engine.closed, true);
  await engine.dispose();
});

test("an abort while the connection still holds the run message arms the kill all the same", async () => {
  // V8's connection waits for the I/O port before the run message leaves, and the window is in Run mode meanwhile.
  const { name, fake } = fakeEngine();
  let sendRun;
  fake.send = (message) => (message.orden === "run" ? new Promise((resolve) => (sendRun = resolve)) : undefined);
  const clock = manualClock();
  const engine = await createEngine(name, { clock });
  const running = engine.run({ clave: "k", compilado: {}, valores: {}, separador: "." });
  engine.abort();
  clock.advance(500);
  assert.equal(fake.killed, 1, "the Run was asked for, so the abort of last resort applies to it");
  sendRun();
  await running;
  await engine.dispose();
});

test("a Run on a connection that ended by itself ends at once with an error instead of waiting", async () => {
  // As a wasmtime session does when the I/O process ends while nothing runs: no fin, only `closed`.
  const { name, fake, sent } = fakeEngine();
  const engine = await createEngine(name, { clock: manualClock() });
  const events = [];
  engine.attach((message) => events.push(message));
  fake.closed = true;
  await engine.run({ clave: "k", compilado: {}, valores: {}, separador: "." });
  assert.deepEqual(sent, [], "nothing goes to a dead connection");
  assert.equal(events.length, 1);
  assert.equal(events[0].fin, true);
  assert.match(events[0].error, /closed/);
  await engine.dispose();
});

test("a fin that comes first cancels the kill of the abort of last resort", async () => {
  const { name, fake } = fakeEngine();
  const clock = manualClock();
  const engine = await createEngine(name, { clock });
  const events = [];
  engine.attach((message) => events.push(message));
  await engine.run({ clave: "k", compilado: {}, valores: {}, separador: "." });
  engine.abort();
  fake.receive({ fin: true, abortado: true });
  clock.advance(10_000);
  assert.equal(fake.killed, 0, "the fin came first, so the connection is not killed");
  assert.deepEqual(events, [{ fin: true, abortado: true }], "only the engine's own fin, not the client's");
  assert.equal(engine.closed, false, "the connection lives on for the next Run");
  await engine.dispose();
});

test("an abort with no Run in progress does not arm the kill", async () => {
  const { name, fake } = fakeEngine();
  const clock = manualClock();
  const engine = await createEngine(name, { clock });
  engine.abort();
  clock.advance(10_000);
  assert.equal(fake.killed, 0);
  await engine.dispose();
});

test("on a virtual host the abort of last resort kills at the virtual deadline (DT-061 §6)", async () => {
  const host = createVirtualHost({ start: 0 });
  const { name, fake } = fakeEngine();
  const engine = await createEngine(name, { clock: host });
  const events = [];
  engine.attach((message) => events.push(message));
  await engine.run({ clave: "k", compilado: {}, valores: {}, separador: "." });
  engine.abort();
  // The virtual host jumps to the earliest timer when nothing else is left to do.
  while (!fake.killed) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(host.now(), 500, "the clock jumped to the deadline, not to the wall clock");
  assert.deepEqual(events, [{ fin: true, abortado: true }]);
  await engine.dispose();
});

test("dispose closes the connection and no event reaches a viewer after it", async () => {
  const { name, fake } = fakeEngine();
  const engine = await createEngine(name, { clock: manualClock() });
  const events = [];
  engine.attach((message) => events.push(message));
  await engine.run({ clave: "k", compilado: {}, valores: {}, separador: "." });
  await engine.dispose();
  assert.equal(fake.closed, true);
  assert.equal(engine.closed, true);
  fake.receive({ fin: true });
  assert.deepEqual(events, [], "the session is over: nothing is emitted any more");
});
