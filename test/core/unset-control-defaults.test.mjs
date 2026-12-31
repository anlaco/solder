// The default of a control that nobody sets: one inside a subOVI, one whose terminal the caller leaves unwired, one that a Local Variable reads
// there, and a global's item. A path, a variant, a VISA resource name, a DAQ task, a map or a set is not laid out in the module's data as
// the panel shows it (held-default.ts): until 2026-12-31 a path came out as garbage and the others empty.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { GLOBAL_KIND } from "../../core/model/global-variable.ts";
import { PATH_KIND } from "../../core/model/paths.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";
import { blocksInUse } from "./heap-census.mjs";

const pool = createNodePool(3);
after(() => pool.close());

const FOLDER = { kind: PATH_KIND.ABSOLUTE, components: ["C:", "data"] };
const NUMBER_VARIANT = { type: "i32", value: 7, attributes: [] };
const MIXED = { cluster: [{ name: "where", type: "path" }, { name: "names", type: { set: "string" } }, { name: "count", type: "i32" }] };

/** The kind of panel object, its configuration, and the default it has. */
const DEFAULTS = {
  "a path": ["path", {}, FOLDER],
  "a variant": ["variant", {}, NUMBER_VARIANT],
  "a VISA resource name": ["visa", {}, "ASRL1::INSTR"],
  "a DAQ task": ["daq-name", { type: { "daq-name": "task" } }, "Pressure"],
  "a set of wide integers": ["set", { type: { set: "i64" } }, [-5n, 2n ** 60n]],
  "a set with NaN and Inf": ["set", { type: { set: "number" } }, [1.5, Infinity, NaN]],
  "a map to paths": ["map", { type: { map: { key: "string", value: "path" } } }, [["a", FOLDER], ["b", FOLDER]]],
  "an array of paths": ["arr", { type: { array: "path" } }, [FOLDER, FOLDER]],
  "a 2D array of variants": ["arr", { type: { array: "variant", dims: 2 } }, [[NUMBER_VARIANT], [NUMBER_VARIANT]]],
  "a cluster of a path, a set and a number": ["cluster", { type: MIXED }, [FOLDER, ["x", "y"], 5]],
};

const connectorName = (entry) => (typeof entry === "string" ? entry : entry.name);

/** What `caller` shows in "out" on one thread and on a pool, with the subOVI or the global `library` loaded. */
async function shownBy(library, caller) {
  const cat = callerCatalog(library);
  const { g, id } = buildOVI(cat, caller);
  const module = compilar(g, cat);
  assert.equal(module.errores, undefined, JSON.stringify(module.errores));
  const shown = [];
  for (const options of [{}, { poolPorts: pool.connect() }]) shown.push((await ejecutar(module, {}, { runHost: "javascript", ...options }))[id.out]);
  assert.deepEqual(shown[1], shown[0]);
  return shown[0];
}

/** A subOVI that gives its control's value, which a Local Variable reads with `byLocal`; it is written to a file and read back. */
function calledOVI([kind, config, value], { isOnConnector, byLocal }) {
  const { g } = buildOVI(CAT, (b) => {
    b.node("in", `${kind}-control`, { ...config, value });
    b.node("out", `${kind}-indicator`, config);
    if (byLocal) b.node("local", "local-variable", { link: b.nodeName("in"), write: false });
    b.wire(byLocal ? "local.value" : "in.result", "out.value");
    b.connector(isOnConnector ? ["in"] : [], ["out"]);
  });
  return { g: leer(aTexto(g, CAT), CAT) };
}

const callOf = (called, [kind, config], loop) => (b) => {
  b.node("call", "subvi", { vi: "called.ovi" }, loop);
  b.node("out", `${kind}-indicator`, config, loop);
  b.wire(`call.${connectorName(called.g.vi.connector.outputs[0])}`, "out.value");
};

for (const [name, made] of Object.entries(DEFAULTS)) {
  test(`${name}: the default of a control inside a subOVI, by its terminal or a local, and of a terminal left unwired`, async () => {
    for (const isOnConnector of [false, true]) for (const byLocal of [false, true]) {
      const called = calledOVI(made, { isOnConnector, byLocal });
      assert.deepEqual(await shownBy({ "called.ovi": called }, callOf(called, made)), made[2], JSON.stringify({ isOnConnector, byLocal }));
    }
  });

  test(`${name}: the default of a global's item`, async () => {
    const [kind, config, value] = made;
    const path = `defaults/${kind} ${name}.ovi`;
    const { g } = buildOVI(CAT, (b) => b.node("kept", `${kind}-control`, { ...config, value }));
    const global = { g: { ...g, vi: { kind: GLOBAL_KIND }, nodos: g.nodos.map((node) => ({ ...node, label: { text: "kept" } })) } };
    const shown = await shownBy({ [path]: global }, (b) => {
      b.node("global", "global-variable", { global: path, item: "kept", write: false });
      b.node("out", `${kind}-indicator`, config);
      b.wire("global.value", "out.value");
    });
    assert.deepEqual(shown, value);
  });
}

test("many calls leave as many blocks as few", async () => {
  for (const [name, made] of Object.entries(DEFAULTS)) {
    const called = calledOVI(made, { isOnConnector: true, byLocal: false });
    const cat = callerCatalog({ "called.ovi": called });
    const inUse = [];
    for (const turns of [5, 200]) {
      const { g } = buildOVI(cat, (b) => {
        b.node("turns", "num-const", { type: "i32", value: turns });
        b.loop("loop", "for-loop");
        b.wire("turns.result", "loop:N.count");
        callOf(called, made, "loop")(b);
      });
      const [module, state] = [compilar(g, cat), {}];
      await ejecutar(module, {}, { runHost: "javascript", estado: state });
      const { buffer, byteOffset, byteLength } = state.memory;
      inUse.push(blocksInUse(module, new DataView(buffer, byteOffset, byteLength)).size);
    }
    assert.equal(inUse[1], inUse[0], name);
  }
});

test("a default that is no list of pairs is refused when its file is read", () => {
  const { g } = buildOVI(CAT, (b) => b.node("in", "map-control", { type: { map: { key: "string", value: "i32" } }, value: [["a", 1]] }));
  const text = aTexto(g, CAT);
  assert.deepEqual(leer(text, CAT).nodos[0].config.value, [["a", 1]]);
  const withPair = (pair) => JSON.stringify(JSON.parse(text), (key, value) => (key === "default" ? [pair] : value));
  for (const pair of [["a"], ["a", "one"], [1, 1], "a"]) assert.throws(() => leer(withPair(pair), CAT), /which must be a list/);
});
