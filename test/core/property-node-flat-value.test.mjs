// Value of a panel object that holds an array (a Table, a listbox of several rows), in the rows the runtime library runs:
// beside another property, or through a reference. Only the module knows the type, so the value goes as flat bytes
// (core/compiler/flat-panel-values.ts).

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ERROR } from "../../core/model/types.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const pool = createNodePool(2);
after(() => pool.close());

const CELLS = { array: "string", dims: 2 };
const NO_ERROR = { status: false, code: 0, source: "" };
const ERROR_IN = { status: true, code: 5000, source: "src" };
const VALUE_THEN_VISIBLE = [{ property: "Value", write: true }, { property: "Value" }, { property: "Visible" }];

/** A Table whose Value a node writes from the control `given` and reads back beside Visible; `byReference` reaches it through a refnum. */
const tableOVI = ({ byReference, errorIn = NO_ERROR }) =>
  buildOVI(CAT, (b) => {
    b.node("table", "table-control");
    b.node("given", "arr-control", { type: CELLS });
    b.node("incoming", "error-cluster-constant", { value: errorIn });
    b.node("node", "property-node", { class: "Table", link: byReference ? null : "table-control_1", rows: VALUE_THEN_VISIBLE });
    b.node("readBack", "arr-indicator", { type: CELLS });
    b.node("visible", "bool-indicator");
    b.node("errorOut", "cluster-indicator", { type: ERROR, style: "error-out" });
    if (byReference) {
      b.node("reference", "control-reference", { type: { refnum: "Table" }, link: "table-control_1" });
      b.wire("reference.reference", "node.reference");
    }
    b.wire("incoming.result", "node.error-in");
    b.wire("given.result", "node.row-0");
    b.wire("node.row-1", "readBack.value");
    b.wire("node.row-2", "visible.value");
    b.wire("node.error-out", "errorOut.value");
  });

const WRITTEN = [["a", "bb"], ["", "ñ"], ["last", "row"]];

async function run(ovi, given, options) {
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const told = [];
  const shown = await ejecutar(compiled, { [ovi.id.given]: given, [ovi.id.table]: [["old"]] }, { ...options, alEscribirControl: (id, value) => id === ovi.id.table && told.push(value) });
  return { told, readBack: shown[ovi.id.readBack], visible: shown[ovi.id.visible], errorOut: shown[ovi.id.errorOut] };
}

for (const byReference of [false, true]) {
  const how = byReference ? "through a reference" : "of a linked node";
  for (const [where, options] of [["V8", () => ({})], ["V8, on a pool", () => ({ poolPorts: pool.connect() })], ["wasmtime", () => ({ engine: "wasmtime" })]]) {
    test(`Value of a Table ${how}, beside Visible, is written and read back (${where})`, async () => {
      const result = await run(tableOVI({ byReference }), WRITTEN, options());
      assert.deepEqual(result, { told: [WRITTEN], readBack: WRITTEN, visible: true, errorOut: NO_ERROR });
    });
  }

  test(`with an error in, Value of a Table ${how} is not written and reads an empty array`, async () => {
    const { told, readBack, errorOut } = await run(tableOVI({ byReference, errorIn: ERROR_IN }), WRITTEN, {});
    assert.deepEqual([told, readBack.flat(), errorOut], [[], [], ERROR_IN]);
  });
}
