// The Concatenating and Conditional modes of a loop's output tunnel (DT-119), as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-03-tunnel-modes-run.md, local evidence never committed; R1–R9 are its items).

import assert from "node:assert/strict";
import { test } from "node:test";
import Ajv2020 from "ajv/dist/2020.js";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { TUNNEL_MODES, setConditionalTunnel } from "../../core/model/loop-tunnels.mjs";
import * as Gr from "../../core/model/graph.mjs";
import { aTexto, leer } from "../../core/model/qvi-format.mjs";
import { CAT, buildOVI, leer as readJson } from "../helpers.mjs";

const { lastValue, indexing, concatenating } = TUNNEL_MODES;

/**
 * A For Loop of N `count` whose output tunnel "out" (mode `mode`) takes what `inside(b)` leaves on the port it returns,
 * shown on an indicator of type `outType`. With `condition(b)`, the tunnel is conditional and takes the port it returns.
 */
function forLoop({ count, mode, outType, inside, condition = null, loopKind = "for-loop" }) {
  return buildOVI(CAT, (b) => {
    b.loop("loop", loopKind);
    if (loopKind === "for-loop") {
      b.node("n", "const", { value: count, type: "i32" });
      b.wire("n.result", "loop:N.count");
    }
    b.tunnel("out", "loop", "out");
    b.tunnelMode("out", mode, condition !== null);
    b.wire(inside(b), "out.x");
    if (condition) b.wire(condition(b), "out.condition");
    b.node("shown", outType.array ? "arr-indicator" : outType === "string" ? "str-indicator" : "indicator", { type: outType });
    b.wire("out.y", "shown.value");
  });
}

/** i AND 1, and whether it is 0 (`even`) or not: the conditions of the measurements. */
function parityOfI(b, even) {
  b.node("one", "const", { value: 1, type: "i32" }, "loop");
  b.node("bit", "and-op", null, "loop");
  b.wire("loop:i.i", "bit.x");
  b.wire("one.result", "bit.y");
  b.node("test", even ? "equal-to-0" : "not-equal-to-0", null, "loop");
  b.wire("bit.result", "test.x");
  return "test.result";
}

function falseConstant(b) {
  b.node("never", "bool-const", { value: false }, "loop");
  return "never.result";
}

/** Build Array of i and i * 10, inside the loop (R1). */
function iAndTenI(b) {
  b.node("ten", "const", { value: 10, type: "i32" }, "loop");
  b.node("times", "mul", null, "loop");
  b.wire("loop:i.i", "times.a");
  b.wire("ten.result", "times.b");
  b.node("pair", "build-array", { inputs: 2 }, "loop");
  b.wire("loop:i.i", "pair.element-0");
  b.wire("times.result", "pair.element-1");
  return "pair.result";
}

/** Build Array of i and i, inside the loop (R6). */
function iTwice(b) {
  b.node("pair", "build-array", { inputs: 2 }, "loop");
  b.wire("loop:i.i", "pair.element-0");
  b.wire("loop:i.i", "pair.element-1");
  return "pair.result";
}

/** Initialize Array of element i: 1D of length i, or 2D of `rows` × `columns` (a port name, or a number). */
function filledWithI(b, sizes) {
  b.node("fill", "initialize-array", sizes.length === 2 ? { dims: 2 } : null, "loop");
  b.wire("loop:i.i", "fill.element");
  sizes.forEach((size, dimension) => {
    const port = dimension === 0 ? "fill.size" : `fill.size-${dimension}`;
    if (typeof size === "string") return b.wire(size, port);
    b.node(`size${dimension}`, "const", { value: size, type: "i32" }, "loop");
    b.wire(`size${dimension}.result`, port);
  });
  return "fill.result";
}

async function shown(ovi) {
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  return (await ejecutar(compiled, {}))[ovi.id.shown];
}

const I32_1D = { array: "i32" };
const I32_2D = { array: "i32", dims: 2 };

test("Concatenating joins the 1D arrays of each iteration into one 1D array; Indexing makes them rows (R1)", async () => {
  assert.deepEqual(await shown(forLoop({ count: 3, mode: concatenating, outType: I32_1D, inside: iAndTenI })), [0, 0, 1, 10, 2, 20]);
  assert.deepEqual(await shown(forLoop({ count: 3, mode: indexing, outType: I32_2D, inside: iAndTenI })), [[0, 0], [1, 10], [2, 20]]);
});

test("Concatenating takes arrays of any length, an empty one adding nothing (R2)", async () => {
  const lengthI = (count) => forLoop({ count, mode: concatenating, outType: I32_1D, inside: (b) => filledWithI(b, ["loop:i.i"]) });
  assert.deepEqual(await shown(lengthI(3)), [1, 2, 2]);
  assert.deepEqual(await shown(lengthI(4)), [1, 2, 2, 3, 3, 3]);
});

test("Concatenating 2D arrays stacks their rows, the shorter ones padded with 0 on the right (R3)", async () => {
  const square = forLoop({ count: 3, mode: concatenating, outType: I32_2D, inside: (b) => filledWithI(b, [2, 2]) });
  assert.deepEqual(await shown(square), [[0, 0], [0, 0], [1, 1], [1, 1], [2, 2], [2, 2]]);
  const ragged = forLoop({
    count: 3, mode: concatenating, outType: I32_2D,
    inside: (b) => {
      b.node("width", "increment", null, "loop");
      b.wire("loop:i.i", "width.x");
      return filledWithI(b, [1, "width.result"]);
    },
  });
  assert.deepEqual(await shown(ragged), [[0, 0, 0], [1, 1, 0], [2, 2, 2]]);
});

test("Concatenating with N = 0 gives an empty array (R4)", async () => {
  assert.deepEqual(await shown(forLoop({ count: 0, mode: concatenating, outType: I32_1D, inside: iAndTenI })), []);
});

test("Conditional Indexing keeps only the iterations whose condition is true (R5)", async () => {
  const iOut = (condition) => forLoop({ count: 5, mode: indexing, outType: I32_1D, inside: () => "loop:i.i", condition });
  assert.deepEqual(await shown(iOut((b) => parityOfI(b, true))), [0, 2, 4]);
  assert.deepEqual(await shown(iOut(falseConstant)), []);
});

test("Conditional Concatenating joins only the arrays of the iterations whose condition is true (R6)", async () => {
  assert.deepEqual(await shown(forLoop({ count: 5, mode: concatenating, outType: I32_1D, inside: iTwice, condition: (b) => parityOfI(b, false) })), [1, 1, 3, 3]);
});

test("Conditional Last Value gives the value of the last iteration taken, or the default when none is (R7)", async () => {
  const tenI = (condition, count = 5) => forLoop({
    count, mode: lastValue, outType: "i32", condition,
    inside: (b) => {
      b.node("ten", "const", { value: 10, type: "i32" }, "loop");
      b.node("times", "mul", null, "loop");
      b.wire("loop:i.i", "times.a");
      b.wire("ten.result", "times.b");
      return "times.result";
    },
  });
  assert.equal(await shown(tenI((b) => parityOfI(b, false))), 30);
  assert.equal(await shown(tenI(falseConstant)), 0);
  assert.equal(await shown(tenI((b) => parityOfI(b, false), 0)), 0);
});

test("Conditional Last Value keeps a string of an earlier iteration whole while later ones rewrite theirs", async () => {
  // A wire carries a value, never a place: Number To Decimal String writes each iteration into the same buffer.
  const ovi = forLoop({
    count: 5, mode: lastValue, outType: "string",
    inside: (b) => {
      b.node("text", "number-to-decimal-string", null, "loop");
      b.wire("loop:i.i", "text.number");
      return "text.decimal-integer-string";
    },
    condition: (b) => {
      b.node("one", "const", { value: 1, type: "i32" }, "loop");
      b.node("isOne", "equal", null, "loop");
      b.wire("loop:i.i", "isOne.x");
      b.wire("one.result", "isOne.y");
      return "isOne.result";
    },
  });
  assert.equal(await shown(ovi), "1");
});

test("Conditional Indexing on a While Loop includes the iteration that stops it (R8)", async () => {
  const ovi = buildOVI(CAT, (b) => {
    b.loop("loop", "while-loop");
    b.node("four", "const", { value: 4, type: "i32" }, "loop");
    b.node("atFour", "equal", null, "loop");
    b.wire("loop:i.i", "atFour.x");
    b.wire("four.result", "atFour.y");
    b.wire("atFour.result", "loop:stop.stop");
    b.tunnel("out", "loop", "out");
    b.tunnelMode("out", indexing, true);
    b.wire("loop:i.i", "out.x");
    b.wire(parityOfI(b, true), "out.condition");
    b.node("shown", "arr-indicator", { type: I32_1D });
    b.wire("out.y", "shown.value");
  });
  assert.deepEqual(await shown(ovi), [0, 2, 4]);
});

test("Concatenating strings copies each one: the result keeps every iteration's text", async () => {
  const ovi = forLoop({
    count: 3, mode: concatenating, outType: { array: "string" },
    inside: (b) => {
      b.node("text", "number-to-decimal-string", null, "loop");
      b.wire("loop:i.i", "text.number");
      b.node("pair", "build-array", { inputs: 2 }, "loop");
      b.wire("text.decimal-integer-string", "pair.element-0");
      b.wire("text.decimal-integer-string", "pair.element-1");
      return "pair.result";
    },
  });
  assert.deepEqual(await shown(ovi), ["0", "0", "1", "1", "2", "2"]);
});

test("an unwired conditional terminal breaks the OVI with LabVIEW's text, on the tunnel (R9)", () => {
  const ovi = buildOVI(CAT, (b) => {
    b.loop("loop", "for-loop");
    b.node("n", "const", { value: 3, type: "i32" });
    b.wire("n.result", "loop:N.count");
    b.tunnel("out", "loop", "out");
    b.tunnelMode("out", indexing, true);
    b.wire("loop:i.i", "out.x");
  });
  const { errores } = compilar(ovi.g, CAT);
  assert.deepEqual(errores, [{ nodo: ovi.id.out, motivo: "Loop Tunnel: Condition terminal is not wired." }]);
});

test("a file keeps a tunnel's Concatenating and Conditional modes and its condition's wire, and reads them back", async () => {
  const ovi = forLoop({ count: 5, mode: concatenating, outType: I32_1D, inside: iTwice, condition: (b) => parityOfI(b, false) });
  const text = aTexto(ovi.g, CAT);
  const validate = new Ajv2020({ allErrors: true, strict: false }).compile(readJson("docs/schema/qvi.schema.json"));
  assert.ok(validate(JSON.parse(text)), JSON.stringify(validate.errors));
  const loop = JSON.parse(text)["block-diagram"].structures[0];
  assert.deepEqual(loop.tunnels.map(({ concatenating, conditional }) => ({ concatenating, conditional })), [{ concatenating: true, conditional: true }]);
  assert.ok(loop.body.wires.some((wire) => wire.to === `${loop.name}.${loop.tunnels[0].name}.condition`), "the condition's wire");
  const reread = leer(text, CAT);
  assert.equal(aTexto(reread, CAT), text);
  const compiled = compilar(reread, CAT);
  const shownId = reread.nodos.find((node) => node.tipo === "arr-indicator").id;
  assert.deepEqual((await ejecutar(compiled, {}))[shownId], [1, 1, 3, 3]);
});

test("Concatenating with a scalar inside breaks the wires on both sides, not the compiler (look report L4)", () => {
  const ovi = forLoop({ count: 3, mode: concatenating, outType: I32_1D, inside: () => "loop:i.i" });
  const broken = [...Gr.tipos(ovi.g, CAT).cables.values()].filter((wire) => wire.roto);
  assert.equal(broken.length, 2, "the wire inside and the wire outside");
  assert.ok(compilar(ovi.g, CAT).errores?.length > 0, "the OVI does not run");
});

test("removing the conditional terminal leaves its wire broken with a loose end, as LabVIEW does (look report L3)", () => {
  const ovi = forLoop({ count: 5, mode: indexing, outType: I32_1D, inside: () => "loop:i.i", condition: falseConstant });
  const removed = setConditionalTunnel(ovi.g, CAT, ovi.id.out, false);
  const wire = removed.cables.find((candidate) => candidate.de.nodo === ovi.id.never);
  assert.ok(Array.isArray(wire?.a.suelto), "kept, with a loose end");
  assert.ok(Gr.tipos(removed, CAT).cables.get(wire.id).roto, "and broken");
});
