// Stacked shift registers (DT-149): a left terminal of several elements, the first with the value of one turn ago, the
// second of two turns ago, and so on.

import assert from "node:assert/strict";
import { test } from "node:test";
import * as Gr from "../../core/model/graph.ts";
import { withRegisterElements } from "../../core/model/shift-register.ts";
import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { ErrorOvi, aTexto, leer } from "../../core/model/ovi-format.ts";
import { CAT, buildOVI } from "../helpers.mjs";

/** Runs `vi` with its memory `estado` from one Run to the next; what it shows comes back by the names `vi` gave its nodes. */
async function run(vi, { estado, compiled = compilar(vi.g, CAT) } = {}) {
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const nameOf = Object.fromEntries(Object.entries(vi.id).map(([name, nodeId]) => [nodeId, name]));
  const written = await ejecutar(compiled, {}, { estado });
  return Object.fromEntries(Object.entries(written).map(([nodeId, value]) => [nameOf[nodeId], value]));
}

const NUMBERS = { constant: "const", indicator: "indicator", collected: "arr-indicator", type: "i32" };
const STRINGS = { constant: "str-const", indicator: "str-indicator", collected: "arr-indicator", type: "string" };

/**
 * A For Loop of `turns` turns with the register `register` of `initials.length` elements, started with `initials` (null:
 * not wired). `produce` builds what each turn leaves in it and returns that output. The indicators `ago 1`, `ago 2`…
 * collect what each element gave, and `final` shows the register when the loop ends.
 */
function stackedLoop({ turns, initials, kind, produce }) {
  const vi = buildOVI(CAT, (b) => {
    b.loop("loop", "for-loop");
    b.node("turns", "const", { value: turns, type: "i32" });
    b.wire("turns.result", "loop:N.count");
    b.shiftRegister("register", "loop", initials.length);
    initials.forEach((initial, element) => {
      const suffix = element ? `-${element}` : "";
      if (initial !== null) {
        b.node(`initial ${element}`, kind.constant, { value: initial, type: kind.type });
        b.wire(`initial ${element}.result`, `register.left.init${suffix}`);
      }
    });
    b.wire(produce(b), "register.right.value");
    initials.forEach((_, element) => {
      b.tunnel(`tunnel ${element}`, "loop", "out");
      b.wire(`register.left.value${element ? `-${element}` : ""}`, `tunnel ${element}.x`);
      b.node(`ago ${element + 1}`, kind.collected, { type: { array: kind.type } });
      b.tunnelMode(`tunnel ${element}`, "indexing");
      b.wire(`tunnel ${element}.y`, `ago ${element + 1}.value`);
    });
    b.node("final", kind.indicator, { type: kind.type });
    b.wire("register.right.result", "final.value");
  });
  return vi;
}

/** Each turn leaves its number plus 100. */
function hundredPlusTurn(b) {
  b.node("hundred", "const", { value: 100, type: "i32" }, "loop");
  b.node("sum", "add", null, "loop");
  b.wire("loop:i.i", "sum.a");
  b.wire("hundred.result", "sum.b");
  return "sum.result";
}

/** Each turn leaves the string of the oldest element and a letter more: a new block every time. */
function oldestAndLetter(b) {
  b.node("letter", "str-const", { value: "x" }, "loop");
  b.node("joined", "concatenate-strings", null, "loop");
  b.wire("register.left.value-2", "joined.string-0");
  b.wire("letter.result", "joined.string-1");
  return "joined.concatenated-string";
}

test("each element gives the value of one more turn ago, started with its own initial value", async () => {
  const shown = await run(stackedLoop({ turns: 6, initials: [1, 2, 3], kind: NUMBERS, produce: hundredPlusTurn }));
  assert.deepEqual(shown, { "ago 1": [1, 100, 101, 102, 103, 104], "ago 2": [2, 1, 100, 101, 102, 103], "ago 3": [3, 2, 1, 100, 101, 102], final: 105 });
});

test("a loop that runs no turn gives the first element's initial value", async () => {
  assert.equal((await run(stackedLoop({ turns: 0, initials: [1, 2, 3], kind: NUMBERS, produce: hundredPlusTurn }))).final, 1);
});

test("strings move down the stack without being written over", async () => {
  const shown = await run(stackedLoop({ turns: 7, initials: ["a", "b", "c"], kind: STRINGS, produce: oldestAndLetter }));
  assert.deepEqual(shown["ago 1"], ["a", "cx", "bx", "ax", "cxx", "bxx", "axx"]);
  assert.deepEqual(shown["ago 2"], ["b", "a", "cx", "bx", "ax", "cxx", "bxx"]);
  assert.deepEqual(shown["ago 3"], ["c", "b", "a", "cx", "bx", "ax", "cxx"]);
  assert.equal(shown.final, "cxxx");
});

for (const { name, kind, produce, empty, first, second } of [
  { name: "numbers", kind: NUMBERS, produce: hundredPlusTurn, empty: 0, first: [100, 101, 102, 103], second: [103, 102, 101] },
  { name: "strings", kind: STRINGS, produce: oldestAndLetter, empty: "", first: ["x", "x", "x", "xx"], second: ["xx", "x", "x"] },
]) {
  test(`with no initial values, every element of ${name} keeps its own from one run to the next`, async () => {
    const vi = stackedLoop({ turns: 4, initials: [null, null, null], kind, produce });
    const compiled = compilar(vi.g, CAT);
    const estado = {};
    const started = await run(vi, { estado, compiled });
    assert.deepEqual([started["ago 1"][0], started["ago 2"][0], started["ago 3"][0], started.final], [empty, empty, empty, first.at(-1)]);
    const again = await run(vi, { estado, compiled });
    assert.deepEqual([again["ago 1"][0], again["ago 2"][0], again["ago 3"][0]], second);
  });
}

test("the file keeps the elements and which one each wire is on", () => {
  const vi = stackedLoop({ turns: 6, initials: [1, 2, 3], kind: NUMBERS, produce: hundredPlusTurn });
  const text = aTexto(vi.g, CAT);
  const file = JSON.parse(text);
  const [loop] = file["block-diagram"].structures;
  assert.equal(loop["shift-registers"][0].elements, 3);
  const register = loop["shift-registers"][0].name;
  assert.ok(file["block-diagram"].wires.some(({ to }) => to === `${loop.name}.${register}.3`));
  assert.ok(loop.body.wires.some(({ from }) => from === `${register}.left.2`));
  assert.equal(aTexto(leer(text, CAT), CAT), text);
  assert.throws(() => leer(text.replaceAll(`${register}.left.2`, `${register}.left.7`), CAT), ErrorOvi);
});

test("a left terminal of one element is written as it always was", () => {
  const vi = stackedLoop({ turns: 1, initials: [1], kind: NUMBERS, produce: hundredPlusTurn });
  const [loop] = JSON.parse(aTexto(vi.g, CAT))["block-diagram"].structures;
  assert.deepEqual(Object.keys(loop["shift-registers"][0]), ["name"]);
  assert.deepEqual(withRegisterElements({ id: "a", tipo: "shift-register-left", config: { par: "b", stack: 3 } }, 1).config, { par: "b" });
});
