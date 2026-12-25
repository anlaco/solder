// The functions of one element over whole arrays (DT-155): each gives what a For Loop with the function inside gives, which the older tests check.

import assert from "node:assert/strict";
import { test } from "node:test";
import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import * as Gr from "../../core/model/graph.ts";
import { arrayOf, dimensionsOf } from "../../core/model/types.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const ELEMENTWISE = Object.entries(CAT.datos.blocks).filter(([, block]) => block.elementwise).map(([name]) => name);
/** Its numbers are not the same twice. */
const AT_RANDOM = "random-number-range";
const NUMBERS = [3, -2.5, 0, 7, 0.25, 100];
const OTHERS = [2, 4, 1, -3, 8, 5];

/** The type and six values for an input of a block; an integer where its function wants one. */
function valuesFor(port, position, isInteger) {
  const { type } = port;
  if (type === "boolean" || (typeof type === "object" && "logico" in type)) return ["boolean", position ? [true, false, false, true, true, false] : [true, true, false, false, true, false]];
  if (type === "string" || (typeof type === "object" && ("texto" in type || "pathOrString" in type))) return ["string", ["12", "a", " ", "0x1F", "7.5", ""]];
  const numbers = position ? OTHERS : NUMBERS;
  return isInteger || type === "i32" ? ["i32", numbers.map((number) => Math.trunc(number) % 6)] : ["number", numbers];
}
const isOfIntegers = (block) => block.in.some(({ type }) => type.entero);

const compiledOf = (g) => { const compiled = compilar(g, CAT); assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores)); return compiled; };

/** The graph with an indicator of its type on each output of the node `name`, and their ids. */
function withIndicators(ovi, name, block) {
  let { g } = ovi;
  const types = Gr.tipos(g, CAT);
  const ids = CAT.puertos({ tipo: block }).out.map((port) => {
    const made = Gr.crearNodo(g, CAT, "arr-indicator", 0, 0);
    g = Gr.fijarConfig(made.g, made.id, { type: types.salidas.get(`${ovi.id[name]}.${port.name}`) });
    g = Gr.conectar(g, CAT, { nodo: ovi.id[name], puerto: port.name, dir: "out" }, { nodo: made.id, puerto: "value", dir: "in" }).g;
    return made.id;
  });
  return { g, ids };
}

for (const block of ELEMENTWISE.filter((name) => name !== AT_RANDOM)) {
  test(`${block} over arrays gives what a loop gives`, async () => {
    const ports = CAT.puertos({ tipo: block });
    const inputs = ports.in.map((port, index) => valuesFor(port, index, isOfIntegers({ in: ports.in })));
    const sources = (b) => inputs.forEach(([type, value], index) => b.node(`in ${index}`, "arr-const", { type: { array: type }, value }));
    const whole = buildOVI(CAT, (b) => { sources(b); b.node("node", block); ports.in.forEach((port, index) => b.wire(`in ${index}.result`, `node.${port.name}`)); });
    const shownWhole = withIndicators(whole, "node", block);
    const looped = buildOVI(CAT, (b) => {
      sources(b);
      b.loop("each", "for-loop");
      b.node("node", block, null, "each");
      ports.in.forEach((port, index) => b.wire(`in ${index}.result`, `node.${port.name}`));
      const types = Gr.tipos(whole.g, CAT);
      ports.out.forEach((port, index) => { b.node(`out ${index}`, "arr-indicator", { type: types.salidas.get(`${whole.id.node}.${port.name}`) }); b.wire(`node.${port.name}`, `out ${index}.value`); });
    });
    const [actual, expected] = [await ejecutar(compiledOf(shownWhole.g)), await ejecutar(compiledOf(looped.g))];
    shownWhole.ids.forEach((id, index) => assert.deepEqual(actual[id], expected[looped.id[`out ${index}`]], ports.out[index].name));
  });
}

/** What `block` gives with these `[type, value]` inputs. */
async function resultOf(block, ...inputs) {
  const ports = CAT.puertos({ tipo: block });
  const ovi = buildOVI(CAT, (b) => {
    b.node("node", block);
    inputs.forEach(([type, value], index) => { b.node(`in ${index}`, type.array ? "arr-control" : "control", { type }); b.wire(`in ${index}.result`, `node.${ports.in[index].name}`); });
  });
  const { g, ids } = withIndicators(ovi, "node", block);
  return (await ejecutar(compiledOf(g), Object.fromEntries(inputs.map(([, value], index) => [ovi.id[`in ${index}`], value]))))[ids[0]];
}
const LIST = { array: "number" };
const TABLE = arrayOf("number", 2);

test("a number goes with every element, on either side, and two arrays go up to the shorter in each dimension", async () => {
  assert.deepEqual(await resultOf("sub", [LIST, [1, 2, 3]], ["number", 1]), [0, 1, 2]);
  assert.deepEqual(await resultOf("sub", ["number", 1], [LIST, [1, 2, 3]]), [0, -1, -2]);
  assert.deepEqual(await resultOf("add", [LIST, [1, 2, 3]], [LIST, [10, 20]]), [11, 22]);
  assert.deepEqual(await resultOf("add", [LIST, []], [LIST, [10, 20]]), []);
  assert.deepEqual(await resultOf("mul", [TABLE, [[1, 2, 3], [4, 5, 6]]], ["number", 2]), [[2, 4, 6], [8, 10, 12]]);
  assert.deepEqual(await resultOf("add", [TABLE, [[1, 2, 3], [4, 5, 6], [7, 8, 9]]], [TABLE, [[10, 20], [30, 40]]]), [[11, 22], [34, 45]]);
  assert.deepEqual(await resultOf("add", [{ array: "u8" }, [250, 5]], [{ array: "u8" }, [10, 5]]), [4, 10], "in the elements' type");
  assert.deepEqual(await resultOf("add", [{ array: "i32" }, [1, 2]], ["number", 0.5]), [1.5, 2.5], "or in the common one");
});

test("the types: arrays of the common element, and a list with a table breaks its wire", () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("list", "arr-control", { type: LIST }); b.node("table", "arr-control", { type: TABLE });
    b.node("sum", "add"); b.wire("table.result", "sum.a"); b.wire("list.result", "sum.b");
    b.node("zero", "equal-to-0"); b.wire("table.result", "zero.x");
  });
  const types = Gr.tipos(ovi.g, CAT);
  assert.equal(dimensionsOf(types.salidas.get(`${ovi.id.sum}.result`)), 2);
  assert.deepEqual(ovi.g.cables.map((wire) => !!types.cables.get(wire.id).roto), [false, true, false]);
  assert.deepEqual(types.salidas.get(`${ovi.id.zero}.${CAT.puertos({ tipo: "equal-to-0" }).out[0].name}`), arrayOf("boolean", 2));
});
