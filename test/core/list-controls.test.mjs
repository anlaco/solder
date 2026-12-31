// Listbox, Multicolumn Listbox and Table in a Run (DT-186): their values, and the properties a program reads and writes.
// Measured in LabVIEW 2026 Q3: labview-captures/reports/2026-12-31-panel-lists.md.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createControlInbox, operationsBlock } from "../../core/runtime/panel-inbox-writer.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { listOperationKey, listProperties } from "../../core/model/list-controls.ts";
import { ERROR } from "../../core/model/types.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const pool = createNodePool(2);
after(() => pool.close());

const NO_ERROR = { status: false, code: 0, source: "" };
/** LabVIEW's error for a value out of a property's range (measured). */
const VALUE_REFUSED_ERROR = 1077;
const STRINGS = { array: "string" };
const STRING_ROWS = { array: "string", dims: 2 };
const NUMBERS = { array: "i32" };
const CELL = { cluster: [{ name: "Row", type: "u32" }, { name: "Column", type: "u32" }] };

async function run(vi, values = {}, options = {}) {
  const compiled = compilar(vi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const byId = Object.fromEntries(Object.entries(vi.id).map(([name, nodeId]) => [nodeId, name]));
  const valuesById = Object.fromEntries(Object.entries(values).map(([name, value]) => [vi.id[name], value]));
  const written = await ejecutar(compiled, valuesById, options);
  return Object.fromEntries(Object.entries(written).map(([nodeId, value]) => [byId[nodeId], value]));
}

/** An OVI with the list `block` and a Property Node of it with `rows`; `steps` adds the rest. */
const listOVI = ({ block, config, className, rows }, steps = () => {}) =>
  buildOVI(CAT, (b) => {
    b.node("list", block, config);
    b.node("node", "property-node", { class: className, link: `${block}_1`, rows });
    b.node("errorOut", "cluster-indicator", { type: ERROR, style: "error-out" });
    b.wire("node.error-out", "errorOut.value");
    steps(b);
  });

const INDICATOR_OF = { i32: "indicator", u32: "indicator", boolean: "bool-indicator", string: "str-indicator" };
/** Shows the row `index` of the node, of `type`, in an indicator `name`. */
function show(b, name, index, type) {
  const block = INDICATOR_OF[type] ?? (type.cluster ? "cluster-indicator" : "arr-indicator");
  b.node(name, block, { type });
  b.wire(`node.row-${index}`, `${name}.value`);
}

test("a Listbox's value is the row selected, or the rows when its mode takes several, and a Table's its cells", async () => {
  const vi = buildOVI(CAT, (b) => {
    for (const [name, block, indicator, type] of [
      ["one", "listbox-control", "listbox-indicator", "i32"], ["several", "listbox-control", "listbox-indicator", NUMBERS],
      ["columns", "multicolumn-listbox-control", "multicolumn-listbox-indicator", NUMBERS], ["cells", "table-control", "table-indicator", STRING_ROWS],
    ]) {
      b.node(name, block, block === "table-control" ? undefined : { type });
      b.node(`${name}Shown`, indicator, block === "table-control" ? undefined : { type });
      b.wire(`${name}.result`, `${name}Shown.value`);
    }
  });
  const shown = await run(vi, { one: 2, several: [2, 0], columns: [], cells: [["a", "b"], ["c", "d"]] });
  assert.deepEqual([shown.oneShown, shown.severalShown, shown.columnsShown, shown.cellsShown], [2, [2, 0], [], [["a", "b"], ["c", "d"]]]);
});

test("the properties an OVI saves for a list are what a Property Node reads, and LabVIEW's defaults for the rest", async () => {
  const list = { items: [["a", "b"], ["c", "d"]], "column-headers": ["X", "Y"], "top-left": [1, 0], "row-headers-visible": true };
  const properties = ["Item Names", "Column Header Strings[]", "Top Left Visible Cell", "Visible Items:Row Headers Visible", "Selection Mode", "Number of Rows", "Disabled Items"];
  const types = [STRING_ROWS, STRINGS, CELL, "boolean", "i32", "u32", NUMBERS];
  const vi = listOVI({ block: "multicolumn-listbox-control", config: { list }, className: "MulticolumnListbox", rows: properties.map((property) => ({ property })) }, (b) => types.forEach((type, index) => show(b, `shown${index}`, index, type)));
  const shown = await run(vi);
  assert.deepEqual(properties.map((_, index) => shown[`shown${index}`]), [list.items, ["X", "Y"], [1, 0], true, 1, 6, []]);
  assert.deepEqual(shown.errorOut, NO_ERROR);
});

const writeItems = () =>
  listOVI({ block: "listbox-control", className: "ListBox", rows: [{ property: "Item Names", write: true }, { property: "Item Names" }, { property: "Top Row", write: true }] }, (b) => {
    b.node("items", "arr-const", { type: STRINGS, value: ["uno", "", "tres"] });
    b.node("row", "const", { type: "i32", value: 2 });
    b.wire("items.result", "node.row-0");
    b.wire("row.result", "node.row-2");
    show(b, "read", 1, STRINGS);
  });

for (const [where, options] of [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]]) {
  test(`what a program writes to a list reaches the window, and the next row reads it, ${where}`, async () => {
    const vi = writeItems();
    const changes = [];
    const shown = await run(vi, {}, { ...options(), alCambiarPanel: ({ nodo, property, value }) => changes.push([nodo, property, value]) });
    assert.deepEqual(shown.read, ["uno", "", "tres"]);
    assert.deepEqual(changes, [[vi.id.list, "Item Names", ["uno", "", "tres"]], [vi.id.list, "Top Row", 2]]);
  });
}

test("a write of what the list already shows is told to nobody", async () => {
  const vi = writeItems();
  const changes = [];
  const panel = { objects: { [vi.id.list]: { list: { "Item Names": ["uno", "", "tres"], "Top Row": 2 } } } };
  await run(vi, {}, { estadoPanel: panel, alCambiarPanel: (change) => changes.push(change) });
  assert.deepEqual(changes, []);
});

test("a Run starts from the lists of its window, not from what the last one left in memory", async () => {
  const vi = listOVI({ block: "listbox-control", config: { list: { items: ["saved"] } }, className: "ListBox", rows: [{ property: "Item Names" }] }, (b) => show(b, "read", 0, STRINGS));
  assert.deepEqual((await run(vi, {}, { estadoPanel: { objects: { [vi.id.list]: { list: { "Item Names": ["shown"] } } } } })).read, ["shown"]);
  assert.deepEqual((await run(vi)).read, ["saved"]);
});

test("a list of one row takes no Selection Mode of several, and the rows after it do not run (error 1077)", async () => {
  const vi = listOVI({ block: "listbox-control", className: "ListBox", rows: [{ property: "Selection Mode", write: true }, { property: "Number of Rows" }] }, (b) => {
    b.node("several", "const", { type: "i32", value: 2 });
    b.wire("several.result", "node.row-0");
    show(b, "rows", 1, "u32");
  });
  const shown = await run(vi);
  assert.equal(shown.errorOut.code, VALUE_REFUSED_ERROR);
  assert.match(shown.errorOut.source, /^Property Node \(arg 1\)<APPEND>\nProperty Name: <b>Selection Mode<\/b>$/s);
  assert.equal(shown.rows, 0, "a row that does not run gives its type's default");
});

test("the symbols are as many as the items, the disabled ones in order, and one that is no item is refused", async () => {
  const rows = [{ property: "Item Symbols", write: true }, { property: "Item Symbols" }, { property: "Disabled Items", write: true }, { property: "Disabled Items" }];
  const written = (disabled) => listOVI({ block: "listbox-control", config: { list: { items: ["a", "b", "c"] } }, className: "ListBox", rows }, (b) => {
    b.node("symbols", "arr-const", { type: NUMBERS, value: [1, 2] });
    b.node("disabled", "arr-const", { type: NUMBERS, value: disabled });
    b.wire("symbols.result", "node.row-0");
    b.wire("disabled.result", "node.row-2");
    show(b, "symbolsRead", 1, NUMBERS);
    show(b, "disabledRead", 3, NUMBERS);
  });
  const shown = await run(written([2, 0]));
  assert.deepEqual([shown.symbolsRead, shown.disabledRead, shown.errorOut], [[1, 2, 0], [0, 2], NO_ERROR]);
  assert.equal((await run(written([3]))).errorOut.code, VALUE_REFUSED_ERROR);
});

test("with an error in, a list's rows give empty values", async () => {
  const properties = ["Item Names", "Column Header String", "Visible Items:Vertical Scrollbar Visible"];
  const types = [STRINGS, "string", "boolean"];
  const vi = listOVI({ block: "listbox-control", config: { list: { items: ["a"], "column-header": "H" } }, className: "ListBox", rows: properties.map((property) => ({ property })) }, (b) => {
    b.node("incoming", "error-cluster-constant", { value: { status: true, code: 5000, source: "src" } });
    b.wire("incoming.result", "node.error-in");
    types.forEach((type, index) => show(b, `shown${index}`, index, type));
  });
  const shown = await run(vi);
  assert.deepEqual([shown.shown0, shown.shown1, shown.shown2, shown.errorOut.code], [[], "", false, 5000]);
});

test("the row the operator scrolled to reaches the program, and what is not a row is refused", async () => {
  // It turns until the row arrives, since a host may take the inbox once the program is under way.
  const vi = buildOVI(CAT, (b) => {
    b.node("list", "listbox-control");
    b.loop("w", "while-loop");
    b.node("node", "property-node", { class: "ListBox", link: "listbox-control_1", rows: [{ property: "Top Row" }] }, "w");
    b.node("row", "indicator", { type: "i32" }, "w");
    b.node("seven", "const", { type: "i32", value: 7 }, "w");
    b.node("arrived", "equal", null, "w");
    b.node("ms", "const", { value: 1 }, "w");
    b.node("wait", "wait-ms", null, "w");
    b.wire("ms.result", "wait.ms");
    b.wire("node.row-0", "row.value");
    b.wire("node.row-0", "arrived.x");
    b.wire("seven.result", "arrived.y");
    b.wire("arrived.result", "w:stop.stop");
  });
  const key = listOperationKey(vi.id.list, "Top Row");
  const { controles, operatorEvents, operatedSlots } = compilar(vi.g, CAT);
  assert.equal(operatedSlots.find(({ nodo }) => nodo === key)?.tipo, "i32");
  assert.equal(operationsBlock([{ nodo: key, value: "seven" }], controles, operatorEvents, operatedSlots).length, 0, "a text is not a row");
  const inbox = createControlInbox();
  inbox.write(listOperationKey(vi.id.list, "Item Names"), ["forged"]);
  inbox.write(key, 7);
  assert.equal((await run(vi, {}, { inbox })).row, 7);
  assert.equal(inbox.refused, 1);
});

test("every property the Run keeps is in the catalog with the same type, and the catalog has no other done", () => {
  for (const className of ["ListBox", "MulticolumnListbox", "Table"]) {
    const kept = listProperties(className);
    for (const { name, type } of kept) assert.deepEqual([name, CAT.properties.find(className, name)?.type, CAT.properties.find(className, name)?.done], [name, type, true]);
    const doneIn = (items, path = []) => items.flatMap((item) => (item.submenu ? doneIn(item.submenu, [...path, item.name]) : item.done && !item.name.startsWith("Value") ? [[...path, item.name].join(":")] : []));
    assert.deepEqual(doneIn(CAT.properties.classes[className].groups.flat()).sort(), kept.map(({ name }) => name).sort());
  }
});
