// The Diagram Disable and the Conditional Disable Structures (DT-150), as measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-24-disable-structures.md).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as Gr from "../../core/model/graph.ts";
import { symbolsFor } from "../../core/model/conditional-symbols.ts";
import { activeFrameOf, disableStructureProblems } from "../../core/model/disable-structure.ts";
import { compilar } from "../../core/compiler/compiler.ts";
import { ErrorOvi, aTexto, leer } from "../../core/model/ovi-format.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const LINUX = { ...CAT, symbols: symbolsFor("linux") };

async function run(vi, values = {}, { cat = LINUX, ...options } = {}) {
  const compiled = compilar(vi.g, cat);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const nameOf = Object.fromEntries(Object.entries(vi.id).map(([name, nodeId]) => [nodeId, name]));
  const written = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([name, value]) => [vi.id[name], value])), options);
  return Object.fromEntries(Object.entries(written).map(([nodeId, value]) => [nameOf[nodeId], value]));
}

const DISABLED = 0;
const ENABLED = 1;

/** A Diagram Disable with an output tunnel to the indicator `r`; `wired` gives the I32 each frame gives it. `steps` adds what a case needs. */
const disabled = (wired, steps = () => {}) => buildOVI(CAT, (b) => {
  b.loop("s", "diagram-disable-structure");
  b.tunnel("out", "s", "out");
  for (const [frame, value] of Object.entries(wired)) {
    b.node(`k${frame}`, "const", { value, type: "i32" }, "s", Number(frame));
    b.wire(`k${frame}.result`, `out.x-${frame}`);
  }
  b.node("r", "indicator", { type: "i32" });
  b.wire("out.y", "r.value");
  steps(b);
});

test("a new Diagram Disable shows its Disabled frame, and runs the Enabled one", async () => {
  const vi = disabled({ [DISABLED]: 5, [ENABLED]: 7 });
  assert.deepEqual(vi.g.nodos.find((node) => node.id === vi.id.s).config, { marcos: [{}, { enabled: true }], activo: 0 });
  assert.equal((await run(vi)).r, 7);
});

test("an output that only a disabled frame wires gives the default of its type; without Use Default If Unwired it breaks the OVI", async () => {
  const vi = disabled({ [DISABLED]: 5 });
  assert.equal((await run(vi)).r, 0);
  const strict = { ...vi, g: Gr.fijarConfig(vi.g, vi.id.out, { "use-default": false }) };
  assert.ok(compilar(strict.g, LINUX).errores);
  assert.equal(Gr.ejecutable(strict.g, LINUX, Gr.tipos(strict.g, LINUX)), false);
});

test("a fault in a disabled frame does not break the OVI; the same in the enabled one does", async () => {
  for (const [frame, broken] of [[DISABLED, false], [ENABLED, true]]) {
    const vi = disabled({ [ENABLED]: 7 }, (b) => {
      b.node("nothing wired", "add", null, "s", frame);
      b.node("text", "str-const", { value: "a" }, "s", frame);
      b.node("wrong", "increment", null, "s", frame);
    });
    const wired = Gr.conectar(vi.g, CAT, { nodo: vi.id.text, puerto: "result", dir: "out" }, { nodo: vi.id.wrong, puerto: "x", dir: "in" });
    vi.g = wired.g;
    const types = Gr.tipos(vi.g, LINUX);
    assert.ok(types.cables.get(wired.id).roto, "the wire is drawn broken in either");
    assert.equal(Gr.ejecutable(vi.g, LINUX, types), !broken);
    assert.equal(Boolean(compilar(vi.g, LINUX).errores), broken);
    if (!broken) assert.equal((await run(vi)).r, 7);
  }
});

test("the enabled frame gives an output tunnel its type, whatever the disabled ones wire", async () => {
  const vi = disabled({ [ENABLED]: 7 }, (b) => b.node("text", "str-const", { value: "a" }, "s", DISABLED));
  const wired = Gr.conectar(vi.g, CAT, { nodo: vi.id.text, puerto: "result", dir: "out" }, { nodo: vi.id.out, puerto: "x-0", dir: "in" });
  const broken = [...Gr.tipos(wired.g, LINUX).cables].filter(([, wire]) => wire.roto).map(([id]) => id);
  assert.deepEqual(broken, [wired.id], "only the string's wire is broken");
  assert.equal((await run({ ...vi, g: wired.g })).r, 7);
});

test("a control and an indicator in a disabled frame are on the panel, neither read nor written", async () => {
  const vi = disabled({}, (b) => {
    b.node("c", "control", { type: "i32", value: 3 }, "s", DISABLED);
    b.node("i", "indicator", { type: "i32" }, "s", DISABLED);
    b.wire("c.result", "out.x-0");
    b.wire("c.result", "i.value");
  });
  const compiled = compilar(vi.g, LINUX);
  assert.ok(compiled.controles.some((control) => control.nodo === vi.id.c || control.id === vi.id.c), "the control has its place on the panel");
  const shown = await run(vi, { c: 3 });
  assert.deepEqual([shown.r, shown.i], [0, undefined]);
});

// Reading a latched Boolean releases it, so what reads one shows.
test("a latched Boolean in a disabled frame stays pressed; in the enabled one it is read and released", async () => {
  for (const [frame, releases] of [[DISABLED, 0], [ENABLED, 1]]) {
    const vi = disabled({ [ENABLED]: 7 }, (b) => b.node("button", "bool-control", { mechanical: "latch-when-released" }, "s", frame));
    const released = [];
    await run(vi, { button: true }, { alSoltar: (node) => released.push(node) });
    assert.equal(released.length, releases);
  }
});

test("a structure inside a disabled frame goes with it, and one inside the enabled frame runs", async () => {
  for (const [frame, expected] of [[DISABLED, 7], [ENABLED, 9]]) {
    const vi = disabled({ [ENABLED]: 7 }, (b) => {
      b.loop("inner", "diagram-disable-structure");
      b.tunnel("inner out", "inner", "out");
      b.node("nine", "const", { value: 9, type: "i32" }, "inner", ENABLED);
      b.wire("nine.result", "inner out.x-1");
    });
    vi.g = Gr.meter(vi.g, CAT, [vi.id.inner], vi.id.s, frame);
    vi.g = { ...vi.g, cables: vi.g.cables.filter((wire) => wire.a.puerto !== `x-${frame}` || wire.a.nodo !== vi.id.out) };
    vi.g = Gr.conectar(vi.g, CAT, { nodo: vi.id["inner out"], puerto: "y", dir: "out" }, { nodo: vi.id.out, puerto: `x-${frame}`, dir: "in" }).g;
    assert.equal((await run(vi)).r, expected);
  }
});

test("its outputs come out when the whole frame has finished, and a Wait in a disabled frame takes no time", async () => {
  const timed = (frame) => disabled({ [ENABLED]: 7 }, (b) => {
    b.node("ms", "const", { value: 2000, type: "u32" }, "s", frame);
    b.node("wait", "wait-ms", null, "s", frame);
    b.wire("ms.result", "wait.ms");
    b.node("clock", "tick-count-ms");
    b.loop("after", "flat-sequence");
    b.tunnel("into", "after", "in");
    b.wire("out.y", "into.x");
    b.node("sink", "increment", null, "after", 0);
    b.wire("into.y", "sink.x");
    b.inside("clock", "after");
    b.node("before", "tick-count-ms");
    b.loop("first", "flat-sequence");
    b.inside("before", "first");
    b.node("t0", "indicator", { type: "u32" });
    b.node("t1", "indicator", { type: "u32" });
    b.wire("before.result", "t0.value");
    b.wire("clock.result", "t1.value");
  });
  for (const [frame, wait] of [[ENABLED, 2000], [DISABLED, 0]]) {
    const shown = await run(timed(frame), {}, { host: createVirtualHost() });
    assert.equal(shown.t1 - shown.t0, wait);
  }
});

// ——— Conditional Disable ———

const is = (symbol, value, join) => ({ symbol, operator: "==", value, ...(join && { join }) });
const isNot = (symbol, value) => ({ symbol, operator: "!=", value });
const conditional = (frames) => ({ id: "s", tipo: "conditional-disable-structure", config: { marcos: frames } });
const activeWith = (conditions, symbols = symbolsFor("linux")) => activeFrameOf(conditional([{ default: true }, { conditions }]), symbols) === 1;

test("the conditions LabVIEW was asked on Linux give what it answered", () => {
  for (const [condition, active] of [
    [is("OS", "Linux"), true], [isNot("OS", "Linux"), false], [is("TARGET_TYPE", "Unix"), true], [is("TARGET_BITNESS", "64"), true],
    [is("RUN_TIME_ENGINE", "False"), true], [is("RUN_TIME_ENGINE", "True"), false], [is("CPU", "x64"), true], [is("FOO", "1"), false],
  ]) assert.equal(activeWith([condition]), active, JSON.stringify(condition));
  assert.equal(activeWith([is("OS", "linux")]), false, "upper and lower case are told apart");
  assert.ok(activeWith([isNot("FOO", "1")]), "a symbol nobody defined equals nothing");
  assert.ok(activeWith([is("OS", "Linux"), is("FOO", "1", "or"), is("FOO", "2")]), "AND joins before OR");
  assert.ok(activeWith([is("FOO", "1"), is("FOO", "2"), is("OS", "Linux", "or")]));
  assert.ok(activeWith([is("RUN_TIME_ENGINE", "True")], symbolsFor("linux", true)), "a built application says it is one");
});

test("the first frame whose conditions hold is the active one, and the Default when none does", () => {
  const frames = [{ default: true }, { conditions: [is("OS", "Linux")] }, { conditions: [is("CPU", "x64")] }];
  assert.equal(activeFrameOf(conditional(frames), symbolsFor("linux")), 1);
  assert.equal(activeFrameOf(conditional([frames[0], frames[2], frames[1]]), symbolsFor("linux")), 1);
  assert.equal(activeFrameOf(conditional([{ conditions: [is("OS", "Win")] }, { default: true }]), symbolsFor("linux")), 1);
});

test("a structure with nothing to run, an empty condition or no Default breaks the OVI", () => {
  const problems = (tipo, marcos) => disableStructureProblems({ nodos: [{ id: "s", tipo, config: { marcos } }], cables: [] }).length;
  assert.equal(problems("diagram-disable-structure", [{}, {}]), 1);
  assert.equal(problems("conditional-disable-structure", [{ default: true }, {}]), 1);
  assert.equal(problems("conditional-disable-structure", [{ conditions: [is("OS", "Linux")] }]), 1, "even when its condition holds");
  assert.equal(problems("conditional-disable-structure", [{ conditions: [is("OS", "Linux")], default: true }]), 0);
  const none = disabled({ [ENABLED]: 7 });
  none.g = Gr.fijarConfig(none.g, none.id.s, { marcos: [{}, {}] });
  assert.match(compilar(none.g, LINUX).errores[0].motivo, /no subdiagram is enabled/);
});

test("the same OVI runs another frame on another system", async () => {
  const vi = buildOVI(CAT, (b) => {
    b.loop("s", "conditional-disable-structure");
    b.frames("s", [{ de: 0, default: true }, { conditions: [is("OS", "Win")] }]);
    b.tunnel("out", "s", "out");
    for (const frame of [0, 1]) {
      b.node(`k${frame}`, "const", { value: frame + 1, type: "i32" }, "s", frame);
      b.wire(`k${frame}.result`, `out.x-${frame}`);
    }
    b.node("r", "indicator", { type: "i32" });
    b.wire("out.y", "r.value");
  });
  assert.equal((await run(vi)).r, 1);
  assert.equal((await run(vi, {}, { cat: { ...CAT, symbols: symbolsFor("win32") } })).r, 2);
  const text = aTexto(vi.g, CAT);
  assert.equal(aTexto(leer(text, CAT), CAT), text, "and it is saved as it is");
  assert.deepEqual(JSON.parse(text)["block-diagram"].structures[0].frames.map(({ body, ...frame }) => frame), [{ default: true }, { conditions: [is("OS", "Win")] }]);
});

test("the file of a Diagram Disable says which frame is enabled, and no more than one is", () => {
  const vi = disabled({ [DISABLED]: 5, [ENABLED]: 7 });
  const text = aTexto(vi.g, CAT);
  assert.equal(aTexto(leer(text, CAT), CAT), text);
  const file = JSON.parse(text);
  const [structure] = file["block-diagram"].structures;
  assert.deepEqual(structure.frames.map((frame) => frame.enabled), [undefined, true]);
  structure.frames[0].enabled = true;
  assert.throws(() => leer(JSON.stringify(file), CAT), ErrorOvi);
});
