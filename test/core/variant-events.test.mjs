// An event case that handles controls of different types (DT-146, DT-147): OldVal and NewVal are variants, each event's with the type and
// the label of its own control and no attributes, as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-23-variant-events.md). And the label that a variant keeps of a control wired into it.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ERROR } from "../../core/model/types.ts";
import * as Gr from "../../core/model/graph.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { createControlInbox } from "../../core/runtime/panel-inbox-writer.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const pool = createNodePool(3);
after(() => pool.close());

const COUNTING = { enum: ["one", "two", "three"] };
const COLORS = { enum: ["red", "blue", "green", "black"] };
const BLOCKS = { boolean: ["bool-control", { mechanical: "switch-when-pressed" }], string: ["str-control", {}] };

/**
 * An OVI with the controls "first" and "second", of the types `types`, and an Event Structure with one case for both, which
 * gathers OldVal and NewVal, until as many events as `count`. `extra(b, structure)` adds to the case.
 */
function handlingBoth(types, count, { order = ["first", "second"], extra = () => {} } = {}) {
  return buildOVI(CAT, (b) => {
    ["first", "second"].forEach((name, index) => {
      const [block, config] = BLOCKS[types[index]] ?? ["control", { type: types[index] }];
      b.node(name, block, config);
    });
    b.loop("loop", "for-loop");
    b.node("count", "num-const", { type: "i32", value: count });
    b.wire("count.result", "loop:N.count");
    b.loop("events", "event-structure");
    b.inside("events", "loop");
    b.frames("events", [{ de: 0, eventos: order.map((name) => ({ event: "value-change", source: b.nodeName(name) })) }]);
    b.node("data", "event-data-node", { items: ["OldVal", "NewVal"] }, "events", 0);
    for (const [row, name] of ["old", "new"].entries()) {
      b.tunnel(name, "events", "out");
      b.wire(`data.row-${row}`, `${name}.x-0`);
      b.node(`${name} values`, "arr-indicator", { type: { array: "variant" } });
      b.wire(`${name}.y`, `${name} values.value`);
    }
    extra(b);
  });
}

/** Runs `ovi` while the operator makes each of `changes`, `[control, value]`, one after another; what it shows, by name. */
async function operate(ovi, changes, { onPool = false } = {}) {
  const compiled = compilar(ovi.g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const inbox = createControlInbox();
  const host = onPool ? undefined : createVirtualHost();
  const send = () => changes.forEach(([control, value]) => inbox.write(ovi.id[control], value));
  if (host) host.setTimer(10, send);
  else setTimeout(send, 50);
  const shown = await ejecutar(compiled, {}, { inbox, ...(host ? { host } : { poolPorts: pool.connect() }) });
  return Object.fromEntries(Object.entries(ovi.id).filter(([, id]) => id in shown).map(([name, id]) => [name, shown[id]]));
}

const labelOf = (ovi, control) => ovi.g.nodos.find(({ id }) => id === ovi.id[control]).name;

const PAIRS = [
  ["a DBL and a Boolean", ["number", "boolean"], [[0, 2.5], [false, true]]],
  ["a DBL and an I32", ["number", "i32"], [[0, 2.5], [0, 7]]],
  ["two enums with other items", [COUNTING, COLORS], [[0, 1], [0, 1]]],
  // Not a row of its own: the rule for any other two.
  ["a string and a DBL", ["string", "number"], [["", "hi"], [0, -7.25]]],
];

for (const [what, types, values] of PAIRS) {
  for (const onPool of [false, true]) {
    test(`${what}: OldVal and NewVal are variants of each control's own type, ${onPool ? "on a pool" : "on one thread"}`, async () => {
      for (const order of onPool ? [["first", "second"]] : [["first", "second"], ["second", "first"]]) {
        const ovi = handlingBoth(types, 2, { order });
        const shown = await operate(ovi, [["first", values[0][1]], ["second", values[1][1]]], { onPool });
        const expected = (moment) => ["first", "second"].map((control, index) => ({ type: types[index], label: labelOf(ovi, control), value: values[index][moment], attributes: [] }));
        assert.deepEqual([shown["old values"], shown["new values"]], [expected(0), expected(1)]);
      }
    });
  }
}

test("controls of one type keep it, enums of the same items among them", () => {
  for (const type of ["number", "string", COUNTING]) {
    const ovi = buildOVI(CAT, (b) => {
      for (const name of ["first", "second"]) b.node(name, BLOCKS[type]?.[0] ?? "control", BLOCKS[type] ? {} : { type });
      b.loop("events", "event-structure");
      b.frames("events", [{ de: 0, eventos: ["first", "second"].map((name) => ({ event: "value-change", source: b.nodeName(name) })) }]);
      b.node("data", "event-data-node", { items: ["OldVal", "NewVal"] }, "events", 0);
    });
    const types = Gr.tipos(ovi.g, CAT).salidas;
    for (const row of [0, 1]) assert.deepEqual(types.get(`${ovi.id.data}.row-${row}`), type);
  }
});

test("Variant To Data takes NewVal out in the type of its control, and gives error 91 for the other's", async () => {
  const ovi = handlingBoth(["number", "boolean"], 2, {
    extra(b) {
      b.node("zero", "const", { value: 0 }, "events", 0);
      b.node("taken", "variant-to-data", null, "events", 0);
      b.wire("data.row-1", "taken.variant");
      b.wire("zero.result", "taken.type");
      b.node("number", "indicator", { type: "number" }, "events", 0);
      b.wire("taken.data", "number.value");
      b.node("error", "cluster-indicator", { type: ERROR }, "events", 0);
      b.wire("taken.error-out", "error.value");
    },
  });
  const [last, other] = [await operate(ovi, [["second", true], ["first", 2.5]]), await operate(ovi, [["first", 2.5], ["second", true]])];
  assert.deepEqual([last.number, last.error.code], [2.5, 0]);
  assert.deepEqual([other.number, other.error.code], [0, 91]);
});

test("one event handled apart and together with another control's gives its value plain here and as a variant there", async () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("first", "control");
    b.node("second", "bool-control", { mechanical: "switch-when-pressed" });
    for (const [structure, controls] of [["alone", ["first"]], ["both", ["first", "second"]]]) {
      b.loop(structure, "event-structure");
      b.frames(structure, [{ de: 0, eventos: controls.map((name) => ({ event: "value-change", source: b.nodeName(name) })) }]);
      b.node(`${structure} data`, "event-data-node", { items: ["NewVal"] }, structure, 0);
    }
    b.node("plain", "indicator", { type: "number" }, "alone", 0);
    b.wire("alone data.row-0", "plain.value");
    b.node("variant", "variant-indicator", null, "both", 0);
    b.wire("both data.row-0", "variant.value");
  });
  const shown = await operate(ovi, [["first", 4]]);
  assert.deepEqual([shown.plain, shown.variant], [4, { type: "number", label: labelOf(ovi, "first"), value: 4, attributes: [] }]);
});

test("a variant keeps the label of the control wired into it, a constant's has none, and Equal? does not look at it", async () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("control", "control", { type: "i32" });
    b.node("constant", "num-const", { type: "i32", value: 0 });
    for (const from of ["control", "constant"]) {
      b.node(`${from} variant`, "to-variant");
      b.wire(`${from}.result`, `${from} variant.anything`);
      b.node(`${from} shown`, "variant-indicator");
      b.wire(`${from} variant.variant`, `${from} shown.value`);
      b.node(`${from} dot`, "variant-indicator");
      b.wire(`${from}.result`, `${from} dot.value`);
    }
    b.node("equal", "equal");
    b.wire("control variant.variant", "equal.x");
    b.wire("constant variant.variant", "equal.y");
    b.node("same", "bool-indicator");
    b.wire("equal.result", "same.value");
  });
  const shown = await operate(ovi, []);
  const zero = { type: "i32", value: 0, attributes: [] };
  const labelled = { ...zero, label: labelOf(ovi, "control") };
  assert.deepEqual([shown["control shown"], shown["control dot"], shown["constant shown"], shown["constant dot"], shown.same], [labelled, labelled, zero, zero, true]);
});
