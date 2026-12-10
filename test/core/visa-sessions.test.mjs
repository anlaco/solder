// A VISA session outlives the Run that opened it, and a resource's name finds it (DT-128 §3, amended): LabVIEW leaves a
// session open when the VI stops, is aborted or leaves memory, and Close or Write with only the name, from another VI,
// use the session open on it (measured, labview-captures/reports/2026-12-10-visa-session-lifetime.md). Each Run here is
// a separate OVI, as the second VI of the measurement was.
//
// Which session Close reaches is told by a second Close: the warning 1073676418 says none was left open. An Open of a
// name already open gives its session (labview-captures/reports/2026-12-10-visa-open-on-open-name.md).

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ERROR } from "../../core/model/types.mjs";
import { startInstrument } from "../instrument.mjs";
import { loadSolderIo } from "../../native/solder-io-node/solder-io.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const VI_WARN_NULL_OBJECT = 1073676418;
const CLOSED = { status: false, code: 0, source: "" };
const NOTHING_TO_CLOSE = { status: false, code: VI_WARN_NULL_OBJECT, source: "VISA Close" };

const pool = createNodePool(2);
after(() => pool.close());

/** A resource name constant into one VISA function, with its error out shown; `extra` adds that function's inputs. */
const oneFunction = (resource, kind, extra = () => {}) =>
  buildOVI(CAT, (b) => {
    b.node("name", "visa-resource-constant", { value: resource });
    b.node("visa", kind);
    b.node("error", "cluster-indicator", { type: ERROR, style: "error-out" });
    b.wire("name.result", "visa.resource");
    b.wire("visa.error-out", "error.value");
    extra(b);
  });

const openOnly = (resource) => oneFunction(resource, "visa-open");
const closeByName = (resource) => oneFunction(resource, "visa-close");
const writeByName = (resource) =>
  oneFunction(resource, "visa-write", (b) => {
    b.node("query", "str-const", { value: "*IDN?\n" });
    b.wire("query.result", "visa.write-buffer");
  });

/** Runs `vi` alone and answers its error out. */
async function errorOut(vi, options) {
  const compiled = compilar(vi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const written = await ejecutar(compiled, {}, { io: loadSolderIo(), ...options });
  return written[vi.id.error];
}

/** Waits until the instrument holds `count` connections (a guard of a minute against a test that hangs). */
async function untilConnections(instrument, count) {
  const deadline = Date.now() + 60_000;
  while (instrument.openConnections() !== count) {
    assert.ok(Date.now() < deadline, `the instrument still holds ${instrument.openConnections()} connections, not ${count}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

for (const [where, options] of [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]]) {
  test(`a session a Run left open is closed by another Run's Close of the name alone ${where}`, async () => {
    const instrument = await startInstrument();
    try {
      assert.deepEqual(await errorOut(openOnly(instrument.resource), options()), CLOSED);
      await untilConnections(instrument, 1);
      assert.deepEqual(await errorOut(closeByName(instrument.resource), options()), CLOSED, "the name found the open session");
      await untilConnections(instrument, 0);
      assert.deepEqual(await errorOut(closeByName(instrument.resource), options()), NOTHING_TO_CLOSE);
    } finally {
      instrument.stop();
    }
  });

  test(`a Write on the name of a session left open uses it instead of opening another ${where}`, async () => {
    const instrument = await startInstrument();
    try {
      await errorOut(openOnly(instrument.resource), options());
      assert.deepEqual(await errorOut(writeByName(instrument.resource), options()), CLOSED);
      assert.deepEqual(await errorOut(closeByName(instrument.resource), options()), CLOSED);
      assert.deepEqual(await errorOut(closeByName(instrument.resource), options()), NOTHING_TO_CLOSE, "only one session was open");
    } finally {
      instrument.stop();
    }
  });

  test(`running an OVI that opens and never closes twice leaves one session ${where}`, async () => {
    const instrument = await startInstrument();
    try {
      await errorOut(openOnly(instrument.resource), options());
      assert.deepEqual(await errorOut(openOnly(instrument.resource), options()), CLOSED);
      assert.deepEqual(await errorOut(closeByName(instrument.resource), options()), CLOSED);
      assert.deepEqual(await errorOut(closeByName(instrument.resource), options()), NOTHING_TO_CLOSE, "the second Open gave the first session");
      await untilConnections(instrument, 0);
    } finally {
      instrument.stop();
    }
  });
}
