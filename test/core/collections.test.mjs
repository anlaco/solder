// Maps and sets (DT-179): what each function gives, what breaks a wire and what a loop indexes, as LabVIEW 2026 Q3 has them
// (labview-captures/reports/2026-12-31-collections.md). A panel holds a set as the list of its elements and a map as that of its pairs [key, value].

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { GLOBAL_KIND } from "../../core/model/global-variable.ts";
import { tipos } from "../../core/model/graph.ts";
import { PATH_KIND } from "../../core/model/paths.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";

const pool = createNodePool(3);
after(() => pool.close());

const mapOf = (key, value) => ({ map: { key, value } });
const INT_MAP = mapOf("i32", "number");
const TEXT_MAP = mapOf("string", "i32");
const NOT_WIRED = undefined;

/** Runs the diagram of `build` on one thread and on a pool, which have to agree; what its indicators show, by name. */
async function run(build, inputs = {}) {
  const { g, id } = buildOVI(CAT, build);
  const module = compilar(g, CAT);
  assert.equal(module.errores, undefined, JSON.stringify(module.errores));
  const values = Object.fromEntries(Object.entries(inputs).map(([name, value]) => [id[name], value]));
  const shown = [];
  for (const options of [{}, { poolPorts: pool.connect() }]) shown.push(await ejecutar(module, values, { runHost: "javascript", ...options }));
  assert.deepEqual(shown[1], shown[0]);
  return Object.fromEntries(Object.keys(id).filter((name) => id[name] in shown[0]).map((name) => [name, shown[0][id[name]]]));
}

/** The reasons of the broken wires of a diagram. */
function broken(build) {
  const { g } = buildOVI(CAT, build);
  return [...tipos(g, CAT).cables.values()].map((wire) => wire.roto).filter(Boolean);
}

/** The block and the configuration of a control or an indicator of `type`. */
function panelObject(type, isControl) {
  const suffix = isControl ? "control" : "indicator";
  if (type.map) return [`map-${suffix}`, { type }];
  if (type.set) return [`set-${suffix}`, { type }];
  if (type.array) return [`arr-${suffix}`, { type }];
  if (type.cluster) return [`cluster-${suffix}`, { type }];
  if (type === "path") return [`path-${suffix}`];
  if (type === "variant") return [`variant-${suffix}`];
  if (type === "string") return [`str-${suffix}`];
  if (type === "boolean") return [`bool-${suffix}`];
  return [suffix, { type }];
}

/** One function with a control for each input, `[type, value]`, and an indicator for each output, `type`; what these show. */
async function call(block, inputs, outputs, config) {
  const values = {};
  const given = await run((b) => {
    b.node("node", block, config);
    for (const [port, wired] of Object.entries(inputs)) {
      if (wired === NOT_WIRED) continue;
      b.node(`in ${port}`, ...panelObject(wired[0], true));
      b.wire(`in ${port}.result`, `node.${port}`);
      values[`in ${port}`] = wired[1];
    }
    for (const [port, type] of Object.entries(outputs)) {
      b.node(port, ...panelObject(type, false));
      b.wire(`node.${port}`, `${port}.value`);
    }
  }, values);
  return Object.fromEntries(Object.keys(outputs).map((port) => [port, given[port]]));
}

test("Build Map puts the keys in order, and of those alike keeps the first key and the last value", async () => {
  const pairs = [[3, 1], [-0, 2], [NaN, 3], [0, 4], [-Infinity, 5], [NaN, 6]];
  const inputs = Object.fromEntries(pairs.flatMap(([key, value], row) => [[`key-${row}`, ["number", key]], [`value-${row}`, ["number", value]]]));
  const { map } = await call("build-map", inputs, { map: mapOf("number", "number") }, { inputs: pairs.length });
  assert.deepEqual(map, [[-Infinity, 5], [-0, 4], [3, 1], [NaN, 6]]);
});

test("Build Map and Build Set take the widest of the numbers wired", () => {
  for (const [block, prefix, output] of [["build-map", "key-", "map"], ["build-set", "element-", "set"]]) {
    const { g, id } = buildOVI(CAT, (b) => {
      b.node("int", "control", { type: "i32" });
      b.node("double", "control", { type: "number" });
      b.node("node", block, { inputs: 2 });
      b.wire("int.result", `node.${prefix}0`);
      b.wire("double.result", `node.${prefix}1`);
      if (block === "build-map") for (const row of [0, 1]) b.wire("int.result", `node.value-${row}`);
    });
    const type = tipos(g, CAT).salidas.get(`${id.node}.${output}`);
    assert.deepEqual(type, block === "build-map" ? mapOf("number", "i32") : { set: "number" });
  }
});

test("Insert Into Map says whether the key was there and whether its value was the same", async () => {
  const outputs = { "map-out": INT_MAP, included: "boolean", unchanged: "boolean" };
  const insert = (key, value) => call("insert-into-map", { map: [INT_MAP, [[1, NaN], [5, -0]]], key: ["i32", key], value: ["number", value] }, outputs);
  assert.deepEqual(await insert(3, 7), { "map-out": [[1, NaN], [3, 7], [5, -0]], included: false, unchanged: false });
  assert.deepEqual(await insert(5, 7), { "map-out": [[1, NaN], [5, 7]], included: true, unchanged: false });
  assert.deepEqual(await insert(1, NaN), { "map-out": [[1, NaN], [5, -0]], included: true, unchanged: true });
  assert.deepEqual(await insert(5, 0), { "map-out": [[1, NaN], [5, -0]], included: true, unchanged: true });
});

test("the key and the value are taken to the types of the map", async () => {
  const { "map-out": map } = await call("insert-into-map", { map: [mapOf("i32", "u8"), []], key: ["number", 2.6], value: ["i32", 7] }, { "map-out": mapOf("i32", "u8") });
  assert.deepEqual(map, [[3, 7]]);
});

test("Remove From Map and Look In Map give the value of the key, and the default when it is not there", async () => {
  const map = [TEXT_MAP, [["", 1], ["a\0b", 2], ["é", 3]]];
  const remove = (key) => call("remove-from-map", { map, key: ["string", key] }, { "map-out": TEXT_MAP, "not-found": "boolean", value: "i32" });
  assert.deepEqual(await remove("a\0b"), { "map-out": [["", 1], ["é", 3]], "not-found": false, value: 2 });
  assert.deepEqual(await remove("a"), { "map-out": map[1], "not-found": true, value: 0 });
  const look = (key, otherwise) => call("look-in-map", { map, key: ["string", key], "default-value": otherwise }, { "not-found": "boolean", value: "i32" });
  assert.deepEqual(await look("é", ["i32", 9]), { "not-found": false, value: 3 });
  assert.deepEqual(await look("z", ["i32", 9]), { "not-found": true, value: 9 });
  assert.deepEqual(await look("z", NOT_WIRED), { "not-found": true, value: 0 });
});

test("the functions of a set", async () => {
  const set = [{ set: "string" }, ["B", "a", "ab"]];
  const outputs = { "set-out": { set: "string" } };
  assert.deepEqual(await call("insert-into-set", { set, element: ["string", "aa"] }, { ...outputs, included: "boolean" }), { "set-out": ["B", "a", "aa", "ab"], included: false });
  assert.deepEqual(await call("insert-into-set", { set, element: ["string", "a"] }, { ...outputs, included: "boolean" }), { "set-out": set[1], included: true });
  assert.deepEqual(await call("remove-from-set", { set, element: ["string", "B"] }, { ...outputs, "not-included": "boolean" }), { "set-out": ["a", "ab"], "not-included": false });
  assert.deepEqual(await call("remove-from-set", { set, element: ["string", ""] }, { ...outputs, "not-included": "boolean" }), { "set-out": set[1], "not-included": true });
  assert.deepEqual([await call("element-of-set", { set, element: ["string", "ab"] }, { found: "boolean" }), await call("element-of-set", { set, element: ["string", "b"] }, { found: "boolean" })], [{ found: true }, { found: false }]);
});

test("the maximum and the minimum, the size and whether it is empty, of an empty one too", async () => {
  const outputs = { maximum: "i32", minimum: "i32" };
  assert.deepEqual(await call("read-map-max-and-min-keys", { map: [INT_MAP, [[-4, 1], [2, 1], [9, 1]]] }, outputs), { maximum: 9, minimum: -4 });
  assert.deepEqual(await call("read-map-max-and-min-keys", { map: [INT_MAP, []] }, outputs), { maximum: 0, minimum: 0 });
  assert.deepEqual(await call("read-set-max-and-min", { set: [{ set: "string" }, ["a", "b"]] }, { maximum: "string", minimum: "string" }), { maximum: "b", minimum: "a" });
  for (const items of [[], [4, 5, 6]]) {
    assert.deepEqual(await call("collection-size", { collection: [{ set: "i32" }, items] }, { size: "i32" }), { size: items.length });
    assert.deepEqual(await call("empty-collection", { collection: [{ set: "i32" }, items] }, { empty: "boolean" }), { empty: items.length === 0 });
  }
});

const PAIR = { cluster: [{ name: "a", type: "i16" }, { name: "b", type: "string" }] };
const variantOf = (type, value) => ({ type, value, attributes: [] });
const path = (...components) => ({ kind: PATH_KIND.ABSOLUTE, components });
/** Values of a type in the order they take as keys (measured). */
const IN_ORDER = [
  ["i8", [-128, -1, 0, 127]], ["u8", [0, 127, 128, 255]], ["i16", [-300, 300]], ["u32", [1, 4294967295]], ["i64", [-(2n ** 60n), 5n]], ["u64", [5n, 2n ** 63n + 1n]], ["sgl", [-1.5, 0.25, NaN]],
  ["boolean", [false, true]], [{ enum: ["x", "y", "z"] }, [0, 2]], ["path", [path("a"), path("a", "b"), path("b")]], [{ array: "i32" }, [[], [1], [1, 2], [2]]], [{ array: "boolean" }, [[false, true], [true]]],
  [{ array: "u16", dims: 2 }, [[[1, 9], [1, 1]], [[2, 0], [0, 0]]]], [{ array: "string" }, [["a"], ["a", ""], ["ab"]]], [PAIR, [[1, "z"], [2, "a"], [2, "b"]]], [{ set: "i32" }, [[], [1], [1, 5], [2]]],
  [mapOf("string", "i32"), [[["a", 1]], [["a", 2]], [["b", 0]]]], ["variant", [variantOf("i32", 7), variantOf("number", 1), variantOf("string", "a")]],
];

for (const [type, keys] of IN_ORDER) {
  test(`a value of ${JSON.stringify(type)} is a key and a value, in a set, in a map and out again`, async () => {
    const backwards = [...keys].reverse();
    const elements = Object.fromEntries(backwards.map((key, row) => [`element-${row}`, [type, key]]));
    assert.deepEqual((await call("build-set", elements, { set: { set: type } }, { inputs: keys.length })).set, keys);
    const held = Object.fromEntries(backwards.flatMap((key, row) => [[`key-${row}`, [type, key]], [`value-${row}`, [type, key]]]));
    assert.deepEqual((await call("build-map", held, { map: mapOf(type, type) }, { inputs: keys.length })).map, keys.map((key) => [key, key]));
    const last = keys.at(-1);
    const map = [mapOf(type, type), keys.map((key) => [key, key])];
    assert.deepEqual(await call("look-in-map", { map, key: [type, last] }, { "not-found": "boolean", value: type }), { "not-found": false, value: last });
    assert.deepEqual((await call("read-map-max-and-min-keys", { map }, { maximum: type })).maximum, last);
    assert.deepEqual((await call("to-variant", { anything: map }, { variant: "variant" })).variant.value, map[1]);
  });
}

test("a For Loop indexes a map by its pairs and a set by its elements, and takes N from them", async () => {
  const pairs = [["a", 1], ["b", 5], ["c", 0]];
  const given = await run((b) => {
    b.node("map", "map-control", { type: TEXT_MAP });
    b.node("set", "set-control", { type: { set: "u8" } });
    b.loop("loop", "for-loop");
    for (const name of ["map", "set"]) {
      b.tunnel(`${name} in`, "loop", "in");
      b.tunnelMode(`${name} in`, "indexing");
      b.wire(`${name}.result`, `${name} in.x`);
      b.tunnel(`${name} out`, "loop", "out");
      b.tunnelMode(`${name} out`, "indexing");
      b.wire(`${name} in.y`, `${name} out.x`);
    }
    b.node("pairs", "arr-indicator", { type: { array: { cluster: [{ name: "key", type: "string" }, { name: "value", type: "i32" }] } } });
    b.wire("map out.y", "pairs.value");
    b.node("elements", "arr-indicator", { type: { array: "u8" } });
    b.wire("set out.y", "elements.value");
  }, { map: pairs, set: [2, 9, 200, 255] });
  assert.deepEqual(given.pairs, pairs);
  assert.deepEqual(given.elements, [2, 9, 200]);
});

test("two maps or two sets are compared whole, a NaN the same as another", async () => {
  const compare = async (block, x, y, type = { set: "number" }) => (await call(block, { x: [type, x], y: [type, y] }, { result: "boolean" })).result;
  assert.equal(await compare("equal", [0, NaN], [-0, NaN]), true);
  assert.equal(await compare("not-equal", [0, NaN], [-0, NaN]), false);
  assert.equal(await compare("less", [1], [1, 2]), true);
  assert.equal(await compare("greater", [2], [1, 2]), true);
  assert.equal(await compare("less-or-equal", [], []), true);
  assert.equal(await compare("greater-or-equal", [[1, 2]], [[1, 3]], INT_MAP), false);
  assert.deepEqual(await call("max-and-min", { x: [{ set: "i32" }, [1]], y: [{ set: "i32" }, [1, 2]] }, { max: { set: "i32" }, min: { set: "i32" } }), { max: [1, 2], min: [1] });
  const clusters = { cluster: [{ name: "s", type: { set: "number" } }] };
  assert.deepEqual((await call("equal", { x: [clusters, [[NaN]]], y: [clusters, [[NaN]]] }, { result: "boolean" }, { "compare-aggregates": true })).result, true);
});

test("Sort 1D Array orders an array of sets as the comparisons do", async () => {
  const type = { array: { set: "i32" } };
  const { result } = await call("sort-1d-array", { array: [type, [[2], [1, 3], [], [1, 2], [1]]] }, { result: type });
  assert.deepEqual(result, [[], [1], [1, 2], [1, 3], [2]]);
});

test("what goes into no map breaks its wire", () => {
  const wires = (type, block, port, config) => broken((b) => {
    b.node("map", "map-control", { type: INT_MAP });
    b.node("other", ...panelObject(type, true));
    b.node("node", block, config);
    b.wire("map.result", `node.${block === "insert-into-map" ? "map" : "x"}`);
    b.wire("other.result", `node.${port}`);
  }).length;
  assert.equal(wires("string", "insert-into-map", "key"), 1);
  assert.equal(wires("i32", "insert-into-map", "key"), 0);
  assert.equal(wires(mapOf("i32", "i32"), "equal", "y"), 1);
  assert.equal(wires(INT_MAP, "equal", "y"), 0);
  const size = broken((b) => {
    b.node("array", "arr-control", { type: { array: "i32" } });
    b.node("node", "collection-size");
    b.wire("array.result", "node.collection");
  });
  assert.equal(size.length, 1);
});

test("Variant To Data gives a map back only as its own type, and error 91 as any other", async () => {
  const back = (type) => run((b) => {
    b.node("map", "map-control", { type: INT_MAP });
    b.node("variant", "to-variant");
    b.wire("map.result", "variant.anything");
    b.node("type", "map-constant", { type });
    b.node("data", "variant-to-data");
    b.wire("variant.variant", "data.variant");
    b.wire("type.result", "data.type");
    b.node("shown", "map-indicator", { type });
    b.wire("data.data", "shown.value");
    b.node("error", "cluster-indicator", { type: { cluster: [{ name: "status", type: "boolean" }, { name: "code", type: "i32" }, { name: "source", type: "string" }] } });
    b.wire("data.error-out", "error.value");
  }, { map: [[1, 2]] });
  const [same, other] = [await back(INT_MAP), await back(mapOf("number", "number"))];
  assert.deepEqual([same.shown, same.error.code], [[[1, 2]], 0]);
  assert.deepEqual([other.shown, other.error.code], [[], 91]);
});

test("a map goes whole through a queue, a Local Variable and a subOVI", async () => {
  const map = [["a", 1], ["b", 2]];
  const type = TEXT_MAP;
  const given = await run((b) => {
    b.node("in", "map-control", { type });
    b.node("queue", "obtain-queue");
    b.wire("in.result", "queue.element-data-type");
    b.node("put", "enqueue-element");
    b.wire("queue.queue-out", "put.queue");
    b.wire("in.result", "put.element");
    b.node("take", "dequeue-element");
    b.wire("put.queue-out", "take.queue");
    b.wire("put.error-out", "take.error-in");
    b.node("queued", "map-indicator", { type });
    b.wire("take.element", "queued.value");
    b.node("local", "local-variable", { link: b.nodeName("in"), write: false });
    b.node("read", "map-indicator", { type });
    b.wire("local.value", "read.value");
  }, { in: map });
  assert.deepEqual([given.queued, given.read], [map, map]);

  const called = buildOVI(CAT, (b) => {
    b.node("in", "map-control", { type });
    b.node("key", "str-const", { value: "a" });
    b.node("less", "remove-from-map");
    b.wire("in.result", "less.map");
    b.wire("key.result", "less.key");
    b.node("out", "map-indicator", { type });
    b.wire("less.map-out", "out.value");
    b.connector(["in"], ["out"]);
  });
  const { inputs, outputs } = called.g.vi.connector;
  const portOf = (entry) => (typeof entry === "string" ? entry : entry.name);
  const cat = callerCatalog({ "called.ovi": called });
  const { g, id } = buildOVI(cat, (b) => {
    b.node("in", "map-control", { type });
    b.node("call", "subvi", { vi: "called.ovi" });
    b.wire("in.result", `call.${portOf(inputs[0])}`);
    b.node("out", "map-indicator", { type });
    b.wire(`call.${portOf(outputs[0])}`, "out.value");
  });
  const module = compilar(g, cat);
  assert.equal(module.errores, undefined, JSON.stringify(module.errores));
  assert.deepEqual((await ejecutar(module, { [id.in]: map }, { runHost: "javascript" }))[id.out], [["b", 2]]);
});

test("a map goes whole through a notifier and a Global Variable", async () => {
  const map = [["a", 1], ["b", 2]];
  const type = TEXT_MAP;
  const { notified } = await run((b) => {
    b.node("in", "map-control", { type });
    b.node("notifier", "obtain-notifier");
    b.wire("in.result", "notifier.notification-data-type");
    b.node("send", "send-notification");
    b.wire("notifier.notifier-out", "send.notifier");
    b.wire("in.result", "send.notification");
    b.node("wait", "wait-on-notification");
    b.wire("send.notifier-out", "wait.notifier");
    b.wire("send.error-out", "wait.error-in");
    b.node("notified", "map-indicator", { type });
    b.wire("wait.notification", "notified.value");
  }, { in: map });
  assert.deepEqual(notified, map);

  const path = "collections/Globals.ovi";
  const labelled = (graph) => ({ ...graph, vi: { kind: GLOBAL_KIND }, nodos: graph.nodos.map((node) => ({ ...node, label: { text: "kept" } })) });
  const built = buildOVI(CAT, (b) => b.node("kept", "map-control", { type }));
  const cat = callerCatalog({ [path]: { ...built, g: labelled(built.g) } });
  const alone = async (build, values = () => ({})) => {
    const { g, id } = buildOVI(cat, build);
    const module = compilar(g, cat);
    assert.equal(module.errores, undefined, JSON.stringify(module.errores));
    return (await ejecutar(module, values(id), { runHost: "javascript" }))[id.out];
  };
  const read = (b) => {
    b.node("global", "global-variable", { global: path, item: "kept", write: false });
    b.node("out", "map-indicator", { type });
    b.wire("global.value", "out.value");
  };
  assert.deepEqual(await alone(read), []);
  await alone((b) => {
    b.node("in", "map-control", { type });
    b.node("global", "global-variable", { global: path, item: "kept", write: true });
    b.wire("in.result", "global.value");
  }, (id) => ({ [id.in]: map }));
  for (const time of ["first", "second"]) assert.deepEqual(await alone(read), map, `the ${time} OVI that reads it`);
});

test("a file keeps the types of maps and sets", () => {
  const { g } = buildOVI(CAT, (b) => {
    b.node("map", "map-constant", { type: mapOf("string", { set: "path" }) });
    b.node("shown", "map-indicator", { type: mapOf("string", { set: "path" }) });
    b.wire("map.result", "shown.value");
    b.node("new", "set-control");
    b.node("built", "build-map", { inputs: 2 });
  });
  const text = aTexto(g, CAT);
  assert.equal(aTexto(leer(text, CAT), CAT), text);
});

test("a panel's bytes with keys out of order or twice are taken for no value", async () => {
  for (const set of [[2, 1], [1, 1]]) assert.deepEqual((await call("collection-size", { collection: [{ set: "i32" }, set] }, { size: "i32" })).size, 0);
});
