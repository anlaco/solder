// The Tree in a Run (DT-187): its value, the properties a program reads and writes, and the methods that fill it.
// Measured in LabVIEW 2026 Q3: labview-captures/reports/2026-12-31-tree-methods.md. The rules of the methods, one by one, are
// tried in native/solder-library/src/tree_items_tests.rs; here, that a node reaches them over the panel's memory.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ins } from "../../core/compiler/instructions.ts";
import { NODE_EMITTERS } from "../../core/compiler/node-table.ts";
import { TREE_METHODS, treeMethod } from "../../core/compiler/nodes/tree-methods.ts";
import { clusterLayout } from "../../core/compiler/wasm-types.ts";
import { cargarCatalogo } from "../../core/model/graph.ts";
import { listProperty } from "../../core/model/list-controls.ts";
import { escribir, leer } from "../../core/model/ovi-format.ts";
import { displayedItems, storedTreeItems, treeItemsFrom, withoutItem } from "../../core/model/tree-items.ts";
import { ERROR } from "../../core/model/types.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const [BLOCKS, PROPERTIES] = ["blocks", "properties"].map((name) => JSON.parse(readFileSync(new URL(`../../docs/schema/${name}.json`, import.meta.url), "utf8")));

const NO_ERROR = { status: false, code: 0, source: "" };
const TAGS = { array: "string" };
const item = (text, indent = 0, more = {}) => ({ text, cells: [], tag: text, indent, childOnly: false, isDisabled: false, symbol: 0, ...more });
const ITEMS = [item("Alpha", 0, { cells: ["1"] }), item("Beta", 1, { symbol: 3 }), item("Gamma", 0, { isDisabled: true })];
const LIST = { items: storedTreeItems(ITEMS), closed: ["Alpha"] };

async function run(vi, values = {}, cat = CAT) {
  const compiled = compilar(vi.g, cat);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const written = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([name, value]) => [vi.id[name], value])));
  return Object.fromEntries(Object.entries(vi.id).map(([name, id]) => [name, written[id]]));
}

const INDICATOR_OF = { i32: "indicator", u32: "indicator", boolean: "bool-indicator", string: "str-indicator" };
const typeOf = (property) => listProperty("TreeControl", property).type;

/** What a Property Node of a Tree with `list` reads after the rows `writes` ([property, value]) and its error. */
async function properties(list, reads, writes = []) {
  const rows = [...writes.map(([property]) => ({ property, write: true })), ...reads.map((property) => ({ property }))];
  const vi = buildOVI(CAT, (b) => {
    b.node("tree", "tree-control", { list });
    b.node("node", "property-node", { class: "TreeControl", link: "tree-control_1", rows });
    b.node("error", "cluster-indicator", { type: ERROR, style: "error-out" });
    b.wire("node.error-out", "error.value");
    const nodeOf = (property, isInput) => {
      const type = typeOf(property);
      const kind = INDICATOR_OF[type] ?? (type.cluster ? "cluster-indicator" : type.enum ? "indicator" : "arr-indicator");
      return [isInput ? kind.replace("indicator", "control") : kind, { type }];
    };
    writes.forEach(([property], index) => { b.node(`w${index}`, ...nodeOf(property, true)); b.wire(`w${index}.result`, `node.row-${index}`); });
    reads.forEach((property, index) => { b.node(`r${index}`, ...nodeOf(property, false)); b.wire(`node.row-${writes.length + index}`, `r${index}.value`); });
  });
  const shown = await run(vi, Object.fromEntries(writes.map(([, value], index) => [`w${index}`, value])));
  return { values: reads.map((_, index) => shown[`r${index}`]), code: shown.error.code };
}

test("a Tree's value is the tag selected, or the tags, kept as they come", async () => {
  const vi = buildOVI(CAT, (b) => {
    for (const [name, type] of [["one", "string"], ["several", TAGS]]) {
      b.node(name, "tree-control", { type, list: LIST });
      b.node(`${name}Shown`, "tree-indicator", { type });
      b.wire(`${name}.result`, `${name}Shown.value`);
    }
  });
  const shown = await run(vi, { one: "nowhere", several: ["Gamma", "nowhere", "Gamma"] });
  assert.deepEqual([shown.oneShown, shown.severalShown], ["nowhere", ["Gamma", "nowhere", "Gamma"]]);
});

test("the properties made of the items: all the tags, the ones displayed, and those of the active item", async () => {
  const active = ["Active Item:Row Number", "Active Item:Open?", "Active Item:Disabled?", "Active Item:Child-Only?", "Active Item:Indent Level", "Active Item:Symbol Index", "Active Cell:String"];
  assert.deepEqual(await properties(LIST, ["All Tags", "Displayed Items", "Top Left Visible Cell", "Selection Mode", "Expand/Contract Symbol:Symbol Type"]), { values: [["Alpha", "Beta", "Gamma"], ["Alpha", "Gamma"], ["Alpha", 0], 0, 4], code: 0 });
  assert.deepEqual(await properties(LIST, active, [["Active Item:Tag", "Beta"]]), { values: [1, true, false, false, 1, 3, "Beta"], code: 0 });
  assert.deepEqual((await properties(LIST, ["Active Cell:String"], [["Active Item:Row Number", 0], ["Active Cell:Active Column Number", 1]])).values, ["1"]);
  assert.deepEqual((await properties(LIST, ["Active Item:Tag", "Active Cell:String"])), { values: ["", ""], code: 0 });
});

test("what a program writes of the active item, and what LabVIEW refuses", async () => {
  const written = await properties(LIST, ["Displayed Items", "Active Cell:String", "Active Item:Indent Level"], [["Active Item:Tag", "Alpha"], ["Active Item:Open?", true], ["Active Cell:Active Column Number", 2], ["Active Cell:String", "new"], ["Active Item:Row Number", 2], ["Active Item:Indent Level", 2], ["Active Item:Row Number", 0]]);
  assert.deepEqual(written, { values: [["Alpha", "Beta", "Gamma"], "new", 0], code: 0 });
  const refused = [
    [[["Active Item:Tag", "nowhere"]], 1136], [[["Active Item:Open?", true]], 1135], [[["Active Item:Row Number", 9]], 1077], [[["Active Item:Tag", "Alpha"], ["Active Item:Child-Only?", true]], 1135],
    [[["Active Item:Tag", "Beta"], ["Active Item:Indent Level", 2]], 1077], [[["Selection Mode", 2]], 1077],
  ];
  for (const [writes, code] of refused) assert.equal((await properties(LIST, [], writes)).code, code, JSON.stringify(writes));
  assert.equal((await properties({}, ["Top Left Visible Cell"])).code, 1136, "of a Tree with no items");
});

// ——— The methods: the Invoke Node is not in this branch, so a node of the test's own calls them (nodes/tree-methods.ts) ———

const TEST_NODE = "tree-method-test";
/** The catalog with a node for `method`, whose ports are the method's: `in-0`…, `given` and the errors. */
function catalogWith(method) {
  const { parameters, gives } = TREE_METHODS[method];
  const error = { type: ERROR };
  return cargarCatalogo({ ...BLOCKS, blocks: { ...BLOCKS.blocks, [TEST_NODE]: {
    cat: "app-control", desc: "", in: [...parameters.map(({ type }, index) => ({ name: `in-${index}`, type })), { name: "error-in", ...error, default: {} }], out: [{ name: "error-out", ...error }, ...(gives ? [{ name: "given", type: gives }] : [])],
  } } }, PROPERTIES);
}
NODE_EMITTERS[TEST_NODE] = (e) => {
  const { method, link } = e.nodo.config;
  const count = TREE_METHODS[method].parameters.length;
  const errorOut = e.bufer(clusterLayout(ERROR).tam);
  const { run: code, given } = treeMethod(e, { method, link, reference: [ins("i32.const", 0)], arguments: Array.from({ length: count }, (_, index) => e.entrada(index)), errorIn: e.entrada(count), errorOut });
  return [...code, ins("i32.const", errorOut), ...given];
};
const CONTROL_OF = { string: "str-control", i32: "control", boolean: "bool-control" };

/** Runs `method` on a Tree with `list` and gives what it gives, the code of its error, and the Tree's tags and values then. */
async function call(list, method, inputs) {
  const cat = catalogWith(method);
  const { parameters, gives } = TREE_METHODS[method];
  const vi = buildOVI(cat, (b) => {
    b.node("tree", "tree-control", { list });
    b.node("call", TEST_NODE, { method, link: "tree-control_1" });
    parameters.forEach(({ type }, index) => { b.node(`i${index}`, CONTROL_OF[type] ?? "arr-control", { type }); b.wire(`i${index}.result`, `call.in-${index}`); });
    b.node("error", "cluster-indicator", { type: ERROR, style: "error-out" });
    b.wire("call.error-out", "error.value");
    if (gives) { b.node("given", INDICATOR_OF[gives] ?? "arr-indicator", { type: gives }); b.wire("call.given", "given.value"); }
    b.node("node", "property-node", { class: "TreeControl", link: "tree-control_1", rows: [{ property: "All Tags" }, { property: "Displayed Items" }] });
    b.wire("call.error-out", "node.error-in");
    b.node("nodeError", "cluster-indicator", { type: ERROR, style: "error-out" });
    b.wire("node.error-out", "nodeError.value");
    b.node("tags", "arr-indicator", { type: TAGS });
    b.node("displayed", "arr-indicator", { type: TAGS });
    b.wire("node.row-0", "tags.value");
    b.wire("node.row-1", "displayed.value");
  });
  const shown = await run(vi, Object.fromEntries(inputs.map((value, index) => [`i${index}`, value])), cat);
  return { given: shown.given, code: shown.error.code, tags: shown.tags, displayed: shown.displayed };
}

test("Add Item, Add Item to End, Add Multiple Items to End and Delete Item fill and empty a Tree", async () => {
  assert.deepEqual(await call(LIST, "Edit Tree Items:Add Item", ["Alpha", -1, "Beta", ["x"], "", false]), { given: "Beta_1", code: 0, tags: ["Alpha", "Beta", "Beta_1", "Gamma"], displayed: ["Alpha", "Gamma"] });
  assert.deepEqual(await call({}, "Edit Tree Items:Add Item to End", ["First", [], "f", 0, false]), { given: "f", code: 0, tags: ["f"], displayed: ["f"] });
  const several = [["One", ["1"], "", 0, false, 0], ["Two", [], "t", 1, true, 5], ["One", [], "", 0, false, 0]];
  assert.deepEqual(await call({}, "Edit Tree Items:Add Multiple Items to End", [several]), { given: ["One", "t", "One_1"], code: 0, tags: ["One", "t", "One_1"], displayed: ["One", "t", "One_1"] });
  assert.deepEqual((await call(LIST, "Edit Tree Items:Delete Item", ["Alpha", false])).tags, ["Beta", "Gamma"]);
  assert.deepEqual((await call(LIST, "Edit Tree Items:Delete Item", ["Alpha", true])).tags, ["Gamma"]);
  assert.deepEqual((await call(LIST, "Edit Tree Items:Delete Item", ["", false])).tags, []);
});

test("a method that fails gives nothing and its error", async () => {
  assert.deepEqual(await call(LIST, "Edit Tree Items:Add Item", ["nowhere", 0, "x", [], "", false]), { given: "", code: 1088, tags: [], displayed: [] });
  assert.equal((await call(LIST, "Edit Tree Items:Delete Item", ["nowhere", false])).code, 1136);
  assert.deepEqual(await call(LIST, "Open/Close:Item", ["Alpha", true]), { given: undefined, code: 0, tags: ["Alpha", "Beta", "Gamma"], displayed: ["Alpha", "Beta", "Gamma"] });
  assert.deepEqual((await call(LIST, "Navigate Tree:Get Path", ["Beta"])).given, ["Alpha", "Beta"]);
});

test("the file keeps the items by the names of their fields, and mends tags and levels written by hand", () => {
  const vi = buildOVI(CAT, (b) => b.node("tree", "tree-control", { list: LIST }));
  const file = escribir(vi.g, CAT);
  assert.deepEqual(file["front-panel"][0].list, { items: [{ text: "Alpha", cells: ["1"] }, { text: "Beta", indent: 1, symbol: 3 }, { text: "Gamma", disabled: true }], closed: ["Alpha"] });
  assert.deepEqual(leer(file, CAT).nodos[0].config.list, LIST);
  file["front-panel"][0].list = { items: [{ text: "a", indent: 3 }, { text: "a", indent: 9, "child-only": true }, { text: "", indent: 9 }] };
  assert.deepEqual(treeItemsFrom(leer(file, CAT).nodos[0].config.list.items).map(({ tag, indent }) => [tag, indent]), [["a", 0], ["a_1", 1], ["_1", 1]]);
});

test("the editor's rules are the library's: what a closed item hides, and what a deleted one leaves", () => {
  assert.deepEqual(displayedItems(ITEMS, new Set(["Alpha"])), [0, 2]);
  assert.deepEqual(withoutItem(ITEMS, 0, { withChildren: false }).map(({ tag, indent }) => [tag, indent]), [["Beta", 0], ["Gamma", 0]]);
  assert.deepEqual(withoutItem(ITEMS, 0, { withChildren: true }).map(({ tag }) => tag), ["Gamma"]);
});
