// The rest of Programming ▸ Array (DT-154): what LabVIEW 2026 Q3 for Linux gives (labview-captures/reports/2026-12-25-array-rest.md §B), and the functions
// that move elements with elements of any type.

import assert from "node:assert/strict";
import { test } from "node:test";
import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import * as Gr from "../../core/model/graph.ts";
import { arrayOf, dimensionsOf } from "../../core/model/types.ts";
import { withRowAdded, withRowCount, withRowRemoved } from "../../core/model/growing-rows.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const NUMBERS = { array: "number" };
const STRINGS = { array: "string" };
const TABLE = { array: "number", dims: 2 };
const POINT = { cluster: [{ name: "x", type: "number" }, { name: "y", type: "number" }] };
const RECORD = { cluster: [{ name: "n", type: "i16" }, { name: "text", type: "string" }] };
const NAN = NaN;

const indicatorBlock = (type) => (type.array ? "arr-indicator" : type.cluster ? "cluster-indicator" : type === "string" ? "str-indicator" : type === "boolean" ? "bool-indicator" : "indicator");

/** The outputs of a node of `block`, its inputs `[type, value]` from controls; an input left out is not wired. */
async function outputsOf(block, inputs, config = null, { state } = {}) {
  let outputs;
  const ovi = buildOVI(CAT, (b) => {
    b.node("node", block, config);
    const ports = CAT.puertos({ tipo: block, config });
    inputs.forEach((input, index) => {
      if (!input) return;
      b.node(`in ${index}`, input[0].array ? "arr-control" : input[0].cluster ? "cluster-control" : input[0] === "string" ? "str-control" : input[0] === "boolean" ? "bool-control" : "control", typeof input[0] === "object" || !["string", "boolean"].includes(input[0]) ? { type: input[0] } : null);
      b.wire(`in ${index}.result`, `node.${ports.in[index].name}`);
    });
    outputs = ports.out.map(({ name }) => name);
  });
  const node = ovi.id.node;
  const types = Gr.tipos(ovi.g, CAT);
  let { g } = ovi;
  const shownIds = outputs.map((name) => {
    const type = types.salidas.get(`${node}.${name}`);
    const made = Gr.crearNodo(g, CAT, indicatorBlock(type), 0, 0);
    g = typeof type === "object" || !["string", "boolean"].includes(type) ? Gr.fijarConfig(made.g, made.id, { type }) : made.g;
    g = Gr.conectar(g, CAT, { nodo: node, puerto: name, dir: "out" }, { nodo: made.id, puerto: "value", dir: "in" }).g;
    return made.id;
  });
  const compiled = compilar(g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const shown = await ejecutar(compiled, Object.fromEntries(inputs.flatMap((input, index) => (input ? [[ovi.id[`in ${index}`], input[1]]] : []))), state ? { estado: state } : undefined);
  return shownIds.map((id) => shown[id]);
}

/** Each case: the inputs' values and the outputs expected. */
async function checkCases(block, types, cases, config) {
  for (const [values, ...expected] of cases) {
    const actual = await outputsOf(block, values.map((value, index) => (value === undefined ? undefined : [types[index], value])), config);
    assert.deepEqual(actual, expected, `${block} ${JSON.stringify(values)}`);
  }
}

const ONE_TO_SIX = [1, 2, 3, 4, 5, 6];

test("Reshape Array keeps the elements' order, fills what is missing and empties it all with a size of 0 or less", async () => {
  await checkCases("reshape-array", [NUMBERS, "i32"], [[[ONE_TO_SIX, 3], [1, 2, 3]], [[ONE_TO_SIX, 8], [1, 2, 3, 4, 5, 6, 0, 0]], [[ONE_TO_SIX, 0], []], [[ONE_TO_SIX, -1], []], [[[], 3], [0, 0, 0]]], { dims: 1 });
  await checkCases("reshape-array", [NUMBERS, "i32", "i32"], [[[ONE_TO_SIX, 3, 4], [[1, 2, 3, 4], [5, 6, 0, 0], [0, 0, 0, 0]]], [[ONE_TO_SIX, 3, 0], []], [[ONE_TO_SIX, -2, 3], []]], { dims: 2 });
  await checkCases("reshape-array", [TABLE, "i32"], [[[[[1, 2, 3], [4, 5, 6]], 8], [1, 2, 3, 4, 5, 6, 0, 0]]], { dims: 1 });
  await checkCases("reshape-array", [STRINGS, "i32"], [[[["a", "b"], 4], ["a", "b", "", ""]]], { dims: 1 });
  await checkCases("reshape-array", [{ array: "boolean" }, "i32"], [[[[true, true], 4], [true, true, false, false]]], { dims: 1 });
  await checkCases("reshape-array", [{ array: RECORD }, "i32"], [[[[[5, "x"]], 2], [[5, "x"], [0, ""]]]], { dims: 1 });
});

test("Reshape Array to more than fits ends the Run saying so, and does not take the memory", async () => {
  await assert.rejects(outputsOf("reshape-array", [[NUMBERS, [1]], ["i32", 2147483647], ["i32", 2147483647]], { dims: 2 }), /memory/i);
});

test("Transpose 2D Array", async () => {
  await checkCases("transpose-2d-array", [TABLE], [[[[[1, 2, 3], [4, 5, 6]]], [[1, 4], [2, 5], [3, 6]]], [[[[1, 2, 3]]], [[1], [2], [3]]], [[[]], []]]);
  await checkCases("transpose-2d-array", [{ array: "string", dims: 2 }], [[[[["a", "b"], ["c", ""]]], [["a", "c"], ["b", ""]]]]);
});

test("Sort 2D Array orders the rows by a column or the columns by a row, and says an index out of range", async () => {
  const table = [[3, 1, 2], [1, 5, 6], [2, 1, 9]];
  await checkCases("sort-2d-array", [TABLE, "u16", "i32"], [
    [[table, 0, 0], [[1, 5, 6], [2, 1, 9], [3, 1, 2]], false],
    [[table, 0, 1], [[3, 1, 2], [2, 1, 9], [1, 5, 6]], false], // Stable: the two with a 1 stay in their order.
    [[table, 1, 0], [[1, 2, 3], [5, 6, 1], [1, 9, 2]], false],
    [[table, undefined, 0], [[1, 5, 6], [2, 1, 9], [3, 1, 2]], false],
    [[table, 0, 3], table, true], [[table, 0, -1], table, true], [[[], 0, 0], [], true],
  ]);
  await checkCases("sort-2d-array", [{ array: "string", dims: 2 }, "u16", "i32"], [[[[["b", "1"], ["B", "2"], ["", "3"], ["10", "4"], ["9", "5"], ["ab", "6"], ["é", "7"]], 0, 0], [["", "3"], ["10", "4"], ["9", "5"], ["B", "2"], ["ab", "6"], ["b", "1"], ["é", "7"]], false]]);
});

test("Interpolate and Threshold 1D Array follow LabVIEW's rules, NaN and unsorted arrays too", async () => {
  await checkCases("interpolate-1d-array", [NUMBERS, "number"], [[[[10, 20, 40], 0.5], 15], [[[10, 20, 40], -3], 10], [[[10, 20, 40], 9], 40], [[[10, 20, 40], NAN], 10], [[[], 1], NAN], [[[1, Infinity, 3], 1], NAN], [[[1, NAN, 3], 0], 1], [[[7], 0.5], 7]]);
  await checkCases("interpolate-1d-array", [{ array: "i32" }, "number"], [[[[1, 2], 0.5], 1.5]]);
  const points = [[0, 10], [2, 20], [3, 0]];
  await checkCases("interpolate-1d-array", [{ array: POINT }, "number"], [[[points, 1], 15], [[points, -1], 10], [[points, 2.5], 10], [[points, 5], 0], [[[], 5], NAN]]);
  const ten = [10, 20, 30, 40];
  await checkCases("threshold-1d-array", [NUMBERS, "number", "i32"], [[[ten, 5], 0], [[ten, 25], 1.5], [[ten, 45], 3], [[ten, NAN], 0], [[ten, 25, 4], NAN], [[ten, 25, -2], 1.5], [[ten, 5, 2], 2], [[[40, 30, 20], 25], 0], [[[], 1], NAN]]);
  await checkCases("threshold-1d-array", [{ array: POINT }, "number", "i32"], [[[points, 15], 1], [[points, 99], 3]]);
});

test("Interleave cuts to the shortest and Decimate leaves a turn that is not whole", async () => {
  await checkCases("interleave-1d-arrays", [NUMBERS, NUMBERS], [[[[1, 2, 3, 4, 5], [10, 20]], [1, 10, 2, 20]], [[[1, 2], []], []]], { inputs: 2 });
  await checkCases("interleave-1d-arrays", [{ array: "i32" }, NUMBERS], [[[[1, 2], [0.5, 1.5]], [1, 0.5, 2, 1.5]]], { inputs: 2 });
  await checkCases("interleave-1d-arrays", [STRINGS, STRINGS, STRINGS], [[[["a", "b"], ["1", "2"], ["", "z"]], ["a", "1", "", "b", "2", "z"]]], { inputs: 3 });
  await checkCases("decimate-1d-array", [NUMBERS], [[[[1, 2, 3, 4, 5, 6, 7]], [1, 4], [2, 5], [3, 6]], [[[1, 2]], [], [], []]], { outputs: 3 });
  await checkCases("decimate-1d-array", [STRINGS], [[[["a", "b", "c", "d"]], ["a", "c"], ["b", "d"]]], { outputs: 2 });
});

test("Array To Cluster pads and cuts, and Cluster To Array takes elements of one type only", async () => {
  await checkCases("array-to-cluster", [NUMBERS], [[[[1, 2]], [1, 2, 0]], [[[1, 2, 3, 4]], [1, 2, 3]]], { "cluster-size": 3 });
  await checkCases("array-to-cluster", [{ array: "i8" }], [[[[-1, 2]], [-1, 2]]], { "cluster-size": 2 });
  await checkCases("array-to-cluster", [STRINGS], [[[["a"]], ["a", ""]]], { "cluster-size": 2 });
  const clusterOf = (...types) => ({ cluster: types.map((type, index) => ({ name: `e${index}`, type })) });
  await checkCases("cluster-to-array", [clusterOf("number", "number", "number")], [[[[3, 1, 2]], [3, 1, 2]]]);
  await checkCases("cluster-to-array", [clusterOf("i8", "i8")], [[[[-3, 100]], [-3, 100]]]);
  await checkCases("cluster-to-array", [clusterOf("boolean", "boolean")], [[[[true, false]], [true, false]]]);
  await checkCases("cluster-to-array", [clusterOf("string", "string")], [[[["b", "a"]], ["b", "a"]]]);
  await checkCases("cluster-to-array", [clusterOf(RECORD, RECORD)], [[[[[1, "u"], [-2, "v"]]], [[1, "u"], [-2, "v"]]]]);
  for (const mixed of [clusterOf("i32", "number"), clusterOf("number", "string"), clusterOf(NUMBERS, NUMBERS)]) {
    const ovi = buildOVI(CAT, (b) => { b.node("c", "cluster-control", { type: mixed }); b.node("node", "cluster-to-array"); b.wire("c.result", "node.cluster"); });
    assert.equal(Gr.ejecutable(ovi.g, CAT, Gr.tipos(ovi.g, CAT)), false, JSON.stringify(mixed));
  }
});

test("Remove Duplicates keeps the first of each; a NaN is another, and −0 is 0", async () => {
  await checkCases("remove-duplicates-from-1d-array", [NUMBERS], [[[[3, 1, 3, 2, 1]], [3, 1, 2]], [[[NAN, 1, NAN]], [NAN, 1]], [[[0, -0, 5]], [0, 5]], [[[]], []]]);
  await checkCases("remove-duplicates-from-1d-array", [STRINGS], [[[["b", "B", "b", "", "a", ""]], ["b", "B", "", "a"]]]);
  await checkCases("remove-duplicates-from-1d-array", [{ array: RECORD }], [[[[[1, "a"], [1, "b"], [1, "a"]]], [[1, "a"], [1, "b"]]]]);
  await checkCases("remove-duplicates-from-1d-array", [TABLE], [[[[[1, 2], [3, 4], [1, 2]]], [[1, 2], [3, 4]]]]);
});

test("Search Unsorted, Search Sorted and Insert Into Sorted Array", async () => {
  await checkCases("search-unsorted-1d-array", [NUMBERS, "number", "i32"], [[[[5, NAN, 5], NAN], 1], [[[5, 6, 5], 5, 1], 2], [[[5, 6], 5, -4], 0], [[[5, 6], 5, 9], -1], [[[5, 6], 7], -1]]);
  await checkCases("search-unsorted-1d-array", [{ array: RECORD }, RECORD, "i32"], [[[[[1, "a"], [2, "b"]], [2, "b"]], 1]]);
  const sorted = [10, 20, 20, 20, 30, 50];
  await checkCases("search-sorted-1d-array", [NUMBERS, "number"], [[[sorted, 20], true, 1], [[sorted, 25], false, 4], [[sorted, 60], false, 6], [[sorted, 5], false, 0], [[sorted, NAN], true, 5], [[[20, 20], 20], true, 1], [[[], 1], false, 0]]);
  await checkCases("search-sorted-1d-array", [STRINGS, "string"], [[[["a", "c", "e"], "c"], true, 1], [[["a", "c", "e"], "d"], false, 2]]);
  await checkCases("insert-into-sorted-array", [NUMBERS, "number"], [[[sorted, 25], [10, 20, 20, 20, 25, 30, 50]], [[sorted, 60], [...sorted, 60]], [[sorted, NAN], [NAN, ...sorted]], [[[], 4], [4]]]);
  await checkCases("insert-into-sorted-array", [STRINGS, "string"], [[[["a", "c"], "b"], ["a", "b", "c"]]]);
});

test("Shuffle gives the same elements, in another order each time and with every order as likely", async () => {
  const many = Array.from({ length: 200 }, (_, index) => index);
  const [first] = await outputsOf("shuffle-1d-array", [[NUMBERS, many]]);
  const [second] = await outputsOf("shuffle-1d-array", [[NUMBERS, many]]);
  assert.notDeepEqual(first, many);
  assert.notDeepEqual(first, second);
  assert.deepEqual([...first].sort((a, b) => a - b), many);
  const [table] = await outputsOf("shuffle-2d-array", [[{ array: "string", dims: 2 }, [["a", "b", "c"], ["d", "e", "f"]]]]);
  assert.deepEqual([table.length, table[0].length, table.flat().sort().join("")], [2, 3, "abcdef"]);
  const RUNS = 1200;
  const ovi = buildOVI(CAT, (b) => {
    b.node("runs", "num-const", { type: "i32", value: RUNS });
    b.loop("loop", "for-loop");
    b.wire("runs.result", "loop:N.count");
    b.node("three", "arr-const", { type: NUMBERS, value: [1, 2, 3] }, "loop");
    b.node("shuffled", "shuffle-1d-array", null, "loop");
    b.wire("three.result", "shuffled.array");
    b.node("orders", "arr-indicator", { type: TABLE });
    b.wire("shuffled.result", "orders.value");
  });
  const counts = {};
  for (const order of (await ejecutar(compilar(ovi.g, CAT)))[ovi.id.orders]) counts[order.join("")] = (counts[order.join("")] ?? 0) + 1;
  // Six orders, 200 each expected; five standard deviations are 65.
  assert.equal(Object.keys(counts).length, 6);
  for (const count of Object.values(counts)) assert.ok(Math.abs(count - RUNS / 6) < 65, JSON.stringify(counts));
});

/** What each function that moves elements gives, in JavaScript. */
const PIECES = {
  "replace-array-subset": ([array, index, subset]) => [array.map((element, place) => (place >= index && place < index + subset.length ? subset[place - index] : element))],
  "insert-into-array": ([array, index, added]) => [index < 0 || index > array.length ? array : [...array.slice(0, index), ...added, ...array.slice(index)]],
  "delete-from-array": ([array, length, index]) => {
    if (index < 0 || index >= array.length) return [array, []];
    const count = Math.max(0, length);
    return [[...array.slice(0, index), ...array.slice(index + count)], array.slice(index, index + count)];
  },
  "sort-1d-array": ([array]) => [[...array].sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0))],
  "rotate-1d-array": ([by, array]) => [array.map((_, place) => array[(((place - by) % array.length) + array.length) % array.length])],
  "split-1d-array": ([array, index]) => [array.slice(0, Math.max(0, index)), array.slice(Math.max(0, index))],
};
const keyOf = (element) => (Array.isArray(element) ? `${String(element[0] + 100).padStart(4, "0")}${element[1]}` : element);

test("the functions that move elements do it with numbers, strings and clusters alike", async () => {
  const make = { string: (seed) => "abcdefgh".slice(seed % 5, (seed % 5) + (seed % 4)), number: (seed) => (seed % 7) - 3, record: (seed) => ([(seed % 5) - 2, "xyz".slice(0, seed % 4)]) };
  const types = { string: "string", number: "number", record: RECORD };
  let seed = 1;
  const next = () => (seed = (seed * 48271) % 2147483647);
  for (const [name, element] of Object.entries(types)) {
    const array = (length) => Array.from({ length }, () => make[name](next()));
    for (let round = 0; round < 12; round++) {
      const [source, index, other] = [array(next() % 7), (next() % 10) - 2, array(1 + (next() % 3))];
      const calls = { "replace-array-subset": [source, index, other], "insert-into-array": [source, index, other], "delete-from-array": [source, next() % 4, index], "sort-1d-array": [source], "rotate-1d-array": [index, source], "split-1d-array": [source, index] };
      for (const [block, values] of Object.entries(calls)) {
        const inputs = values.map((value) => [Array.isArray(value) ? { array: element } : "i32", value]);
        assert.deepEqual(await outputsOf(block, inputs), PIECES[block](values), `${block} of ${name} ${JSON.stringify(values)}`);
      }
    }
  }
});

test("the elements given are copies: writing the source again leaves them, and going round takes no more memory", async () => {
  const text = "a text longer than the smallest block of the heap";
  const last = async (turns) => {
    const ovi = buildOVI(CAT, (b) => {
      b.node("turns", "num-const", { type: "i32", value: turns });
      b.loop("loop", "for-loop");
      b.wire("turns.result", "loop:N.count");
      b.node("array", "arr-const", { type: { array: RECORD }, value: Array.from({ length: 20 }, (_, n) => ([n % 6, text + (n % 6)])) }, "loop");
      b.node("shuffled", "shuffle-1d-array", null, "loop");
      b.node("fewer", "remove-duplicates-from-1d-array", null, "loop");
      b.node("shaped", "reshape-array", { dims: 1 }, "loop");
      b.node("sorted", "sort-1d-array", null, "loop");
      b.node("size", "array-size", null, "loop");
      b.wire("array.result", "shuffled.array"); b.wire("shuffled.result", "fewer.array"); b.wire("fewer.result", "shaped.array"); b.wire("loop:i.i", "shaped.size-0");
      b.wire("shaped.result", "sorted.array"); b.wire("sorted.result", "size.array");
      b.node("shown", "indicator", { type: "i32" }, "loop");
      b.wire("size.size", "shown.value");
    });
    const compiled = compilar(ovi.g, CAT);
    assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
    const state = {};
    const shown = await ejecutar(compiled, {}, { estado: state });
    assert.equal(shown[ovi.id.shown], turns - 1);
    return state.memory.buffer.byteLength;
  };
  await last(40);
  // Reshape grows to 40 elements in both: the other turns must find their blocks again.
  assert.ok((await last(41)) <= (await last(40)) + 65536);
});

test("the types: what an array input takes, and what comes out", () => {
  const outputType = (block, type, config = null) => {
    const ovi = buildOVI(CAT, (b) => { b.node("a", "arr-control", { type }); b.node("node", block, config); b.wire("a.result", `node.${CAT.puertos({ tipo: block, config }).in[0].name}`); });
    const types = Gr.tipos(ovi.g, CAT);
    return { isWhole: !types.cables.values().next().value.roto, type: types.salidas.get(`${ovi.id.node}.${CAT.puertos({ tipo: block, config }).out[0].name}`) };
  };
  assert.deepEqual(outputType("transpose-2d-array", { array: "string", dims: 2 }), { isWhole: true, type: { array: "string", dims: 2 } });
  assert.equal(outputType("transpose-2d-array", STRINGS).isWhole, false, "one dimension only");
  assert.equal(outputType("shuffle-1d-array", TABLE).isWhole, false);
  assert.equal(outputType("interpolate-1d-array", STRINGS).isWhole, false);
  assert.equal(outputType("interpolate-1d-array", { array: POINT }).isWhole, true);
  assert.deepEqual(outputType("reshape-array", STRINGS, { dims: 2 }).type, arrayOf("string", 2));
  assert.equal(dimensionsOf(outputType("remove-duplicates-from-1d-array", TABLE).type), 2);
  assert.equal(outputType("array-to-cluster", { array: "i32" }).type.cluster.length, 9, "LabVIEW's size with none chosen");
});

test("a row that comes or goes renumbers the wires after it, on either side of the node", () => {
  const grown = buildOVI(CAT, (b) => {
    b.node("node", "decimate-1d-array", { outputs: 3 });
    for (const row of [0, 1, 2]) { b.node(`shown ${row}`, "arr-indicator", { type: NUMBERS }); b.wire(`node.decimated-${row}`, `shown ${row}.value`); }
  });
  const portsOf = (g) => g.cables.map((wire) => wire.de.puerto);
  assert.deepEqual(portsOf(withRowAdded(grown.g, CAT, grown.id.node, "decimated-0")), ["decimated-0", "decimated-2", "decimated-3"]);
  assert.deepEqual(portsOf(withRowRemoved(grown.g, CAT, grown.id.node, "decimated-1")), ["decimated-0", "decimated-1"]);
  assert.deepEqual(portsOf(withRowCount(grown.g, CAT, grown.id.node, 0)), ["decimated-0"], "one at least");
  assert.deepEqual(portsOf(withRowCount(grown.g, CAT, grown.id.node, 5, true)), ["decimated-2", "decimated-3", "decimated-4"], "from above");
  const shape = buildOVI(CAT, (b) => b.node("node", "reshape-array", { dims: 2 }));
  assert.equal(withRowAdded(shape.g, CAT, shape.id.node, "size-1"), shape.g, "two dimensions at most, for now");
});
