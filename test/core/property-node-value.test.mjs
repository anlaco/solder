// A Property Node of Value rows alone, linked to a control or indicator of the top-level OVI, computed inside the module
// (DT-126 §6): it never calls the host but to wait for the drawing while a window draws the panel, and keeps every rule
// the host's rows keep (property-node-run.test.mjs, measured in LabVIEW 2026 Q3, DT-072 §6).

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ERROR } from "../../core/model/types.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const ENGINES = ["v8", "wasmtime"];
/** A write that never asks for the drawing would leave the test waiting for ever: it fails instead. */
const DRAW_TIMEOUT_MS = 10_000;
const pool = createNodePool(2);
after(() => pool.close());

/** An OVI whose Property Node, linked to an I32 `target`, has `rows`; `steps` adds the rest with the builder. */
const valueOVI = ({ target = "indicator", rows }, steps) =>
  buildOVI(CAT, (b) => {
    b.node("target", target, { type: "i32" });
    b.node("node", "property-node", { class: "Numeric", link: `${target}_1`, rows });
    b.node("errorOut", "cluster-indicator", { type: ERROR, style: "error-out" });
    b.wire("node.error-out", "errorOut.value");
    steps(b);
  });

/** Value written with 7, then read back by the next row. */
const writeThenRead = () =>
  valueOVI({ rows: [{ property: "Value", write: true }, { property: "Value" }] }, (b) => {
    b.node("seven", "const", { value: 7, type: "i32" });
    b.node("readBack", "indicator", { type: "i32" });
    b.wire("seven.result", "node.row-0");
    b.wire("node.row-1", "readBack.value");
  });

function compiled(ovi) {
  const result = compilar(ovi.g, CAT);
  assert.ok(!result.errores, JSON.stringify(result.errores));
  return result;
}

test("a node of Value rows is not handed to the host, and a node with another property is", () => {
  assert.deepEqual(compiled(writeThenRead()).propertyNodes, []);
  const withVisible = valueOVI({ rows: [{ property: "Value", write: true }, { property: "Visible" }] }, (b) => {
    b.node("seven", "const", { value: 7, type: "i32" });
    b.wire("seven.result", "node.row-0");
  });
  assert.equal(compiled(withVisible).propertyNodes.length, 1);
});

for (const engine of ENGINES) {
  test(`${engine}: with an error in, a node of Value rows writes nothing, reads the default and passes the error`, async () => {
    const errorIn = { status: true, code: 5000, source: "src" };
    const ovi = valueOVI({ target: "control", rows: [{ property: "Value", write: true }, { property: "Value" }] }, (b) => {
      b.node("incoming", "error-cluster-constant", { value: errorIn });
      b.node("nine", "const", { value: 9, type: "i32" });
      b.node("value", "indicator", { type: "i32" });
      b.wire("incoming.result", "node.error-in");
      b.wire("nine.result", "node.row-0");
      b.wire("node.row-1", "value.value");
    });
    const told = [];
    const written = await ejecutar(compiled(ovi), { [ovi.id.target]: 3 }, { engine, alEscribirControl: (...args) => told.push(args) });
    assert.equal(written[ovi.id.value], 0);
    assert.deepEqual(written[ovi.id.errorOut], errorIn);
    assert.deepEqual(told, [], "the control was not written");
  });

  test(`${engine}: a Value write on a pool thread waits until the coordinator's window has drawn it`, { timeout: DRAW_TIMEOUT_MS }, async () => {
    const ovi = writeThenRead();
    const events = [];
    let drawn = null;
    const running = ejecutar(compiled(ovi), {}, {
      engine,
      poolPorts: pool.connect(),
      alEscribir: (node, value) => node === ovi.id.target && events.push(`shown ${value}`),
      alDibujar: () => new Promise((resolve) => (drawn = () => (events.push("drawn"), resolve()))),
    });
    while (!drawn) await new Promise((resolve) => setImmediate(resolve));
    events.push("before drawing");
    drawn();
    const written = await running;
    assert.deepEqual(events.slice(0, 3), ["shown 7", "before drawing", "drawn"]);
    assert.equal(written[ovi.id.readBack], 7);
  });

  test(`${engine}: without a window a Value write does not wait, and Value (Signaling) writes as Value does`, async () => {
    const ovi = valueOVI({ rows: [{ property: "Value (Signaling)", write: true }] }, (b) => {
      b.node("seven", "const", { value: 7, type: "i32" });
      b.wire("seven.result", "node.row-0");
    });
    const written = await ejecutar(compiled(ovi), {}, { engine });
    assert.equal(written[ovi.id.target], 7);
  });
}
