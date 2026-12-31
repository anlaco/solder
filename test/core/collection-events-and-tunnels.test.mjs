// Maps and sets (DT-179) where they meet other pieces: the value of an event, a While Loop's indexed tunnel, and a variant next to a
// number in Build Map. None of the three is measured in LabVIEW with a map: each does with it what it does with the types that are.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { tipos } from "../../core/model/graph.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { createControlInbox } from "../../core/runtime/panel-inbox-writer.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const pool = createNodePool(3);
after(() => pool.close());

const TEXT_MAP = { map: { key: "string", value: "i32" } };
const NUMBER_SET = { set: "number" };

/** Compiles `ovi`; what `options` make a Run of it show, by name. */
async function shownBy(ovi, values, options) {
  const compiled = compilar(ovi.g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const shown = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([name, value]) => [ovi.id[name], value])), options);
  return Object.fromEntries(Object.entries(ovi.id).filter(([, id]) => id in shown).map(([name, id]) => [name, shown[id]]));
}

/** The options of a Run while `changes`, `[control, value]`, come one after another: on one thread and virtual time, or on a pool. */
function whileChanging(ovi, changes, onPool) {
  const inbox = createControlInbox();
  const send = () => changes.forEach(([control, value]) => inbox.write(ovi.id[control], value));
  if (onPool) {
    setTimeout(send, 50);
    return { inbox, poolPorts: pool.connect() };
  }
  const host = createVirtualHost();
  host.setTimer(10, send);
  return { inbox, host };
}

test("an event carries the old and the new value of a map and of a set, each whole", async () => {
  for (const [kind, type, before, now] of [["map", TEXT_MAP, [["a", 1]], [["a", 2], ["b", 3]]], ["set", NUMBER_SET, [1, 2], []]]) {
    const ovi = buildOVI(CAT, (b) => {
      b.node("held", `${kind}-control`, { type });
      b.loop("events", "event-structure");
      b.frames("events", [{ de: 0, eventos: [{ event: "value-change", source: b.nodeName("held") }] }]);
      b.node("data", "event-data-node", { items: ["OldVal", "NewVal"] }, "events", 0);
      for (const [row, name] of ["old", "new"].entries()) {
        b.node(name, `${kind}-indicator`, { type }, "events", 0);
        b.wire(`data.row-${row}`, `${name}.value`);
      }
    });
    for (const onPool of [false, true]) {
      const shown = await shownBy(ovi, { held: before }, whileChanging(ovi, [["held", now]], onPool));
      assert.deepEqual([shown.old, shown.new], [before, now]);
    }
  }
});

test("a While Loop's indexed tunnel gives the pairs of a map in order, and past the last one an empty key and value", async () => {
  // As an array's past its end; the While Loop goes on for as long as its condition says, not for what it indexes.
  const TURNS = 4;
  const ovi = buildOVI(CAT, (b) => {
    b.node("map", "map-control", { type: TEXT_MAP });
    b.loop("loop", "while-loop");
    b.tunnel("in", "loop", "in");
    b.tunnelMode("in", "indexing");
    b.wire("map.result", "in.x");
    b.tunnel("out", "loop", "out");
    b.tunnelMode("out", "indexing");
    b.wire("in.y", "out.x");
    b.node("last", "const", { value: TURNS - 1, type: "i32" }, "loop");
    b.node("ends", "equal", null, "loop");
    b.wire("loop:i.i", "ends.x");
    b.wire("last.result", "ends.y");
    b.wire("ends.result", "loop:stop.stop");
    b.node("pairs", "arr-indicator", { type: { array: { cluster: [{ name: "key", type: "string" }, { name: "value", type: "i32" }] } } });
    b.wire("out.y", "pairs.value");
  });
  for (const options of [{}, { poolPorts: pool.connect() }]) {
    const { pairs } = await shownBy(ovi, { map: [["b", 2], ["c", 3]] }, options);
    assert.deepEqual(pairs, [["b", 2], ["c", 3], ["", 0], ["", 0]]);
  }
});

test("Build Map with a number and a variant among its keys or its values makes them all variants", async () => {
  // Unverified in LabVIEW, whose Build Array does so with a number and a variant.
  for (const part of ["key", "value"]) {
    const other = part === "key" ? "value" : "key";
    const ovi = buildOVI(CAT, (b) => {
      b.node("number", "control", { type: "i32" });
      b.node("text", "str-control");
      b.node("variant", "to-variant");
      b.wire("text.result", "variant.anything");
      b.node("build", "build-map", { inputs: 2 });
      b.node("zero", "num-const", { value: 0, type: "i32" });
      b.node("one", "num-const", { value: 1, type: "i32" });
      b.wire("number.result", `build.${part}-0`);
      b.wire("variant.variant", `build.${part}-1`);
      b.wire("zero.result", `build.${other}-0`);
      b.wire("one.result", `build.${other}-1`);
      b.node("size", "collection-size");
      b.wire("build.map", "size.collection");
      b.node("shown", "indicator", { type: "i32" });
      b.wire("size.size", "shown.value");
    });
    const { map } = tipos(ovi.g, CAT).salidas.get(`${ovi.id.build}.map`);
    assert.deepEqual([map[part], map[other]], ["variant", "i32"]);
    assert.equal((await shownBy(ovi, { number: 5, text: "x" }, {})).shown, 2);
  }
});
