// Variant To Data gives what it gave in LabVIEW 2026 Q3 for every pair of types measured
// (labview-captures/reports/2026-12-22-variant-conversions.md §2): test/fixtures/variant-conversions.json has each value,
// each type asked for and the data LabVIEW gave, null where it gave error 91 and the type's default.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { EMPTY_PATH, pathFromText } from "../../core/model/paths.ts";
import { ERROR, esArray, esCluster, esError } from "../../core/model/types.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI, leer } from "../helpers.mjs";

const GRIDS = leer("test/fixtures/variant-conversions.json");
const OTHER_TYPE = 91;
const isWide = (type) => ["i64", "u64"].includes(type);

/** An error cluster's value goes by name, any other's is a list (cluster-values.ts). */
const clusterValue = (type, elements) => (esError(type) ? Object.fromEntries(type.cluster.map(({ name }, index) => [name, elements[index]])) : elements);

/** A value of the fixture, whose JSON has no NaN, no infinities, no path and no integers past 2^53, as the runtime has it. */
function valueOf(value, type) {
  if (esArray(type)) return value.map((element) => valueOf(element, type.dims > 1 ? { ...type, dims: type.dims - 1 } : type.array));
  if (esCluster(type)) return clusterValue(type, value.map((element, index) => valueOf(element, type.cluster[index].type)));
  if (type === "path") return pathFromText(value, "posix");
  if (isWide(type)) return BigInt(value);
  return ["boolean", "string"].includes(type) ? value : Number(value);
}

/** The default of `type`, which Variant To Data gives with an error (measured, §3). */
function defaultOf(type) {
  if (esArray(type)) return [];
  if (esCluster(type)) return clusterValue(type, type.cluster.map((field) => defaultOf(field.type)));
  if (type === "path") return EMPTY_PATH;
  if (isWide(type)) return 0n;
  return type === "boolean" ? false : type === "string" ? "" : 0;
}

const kindOf = (type) => (esArray(type) ? "arr" : esCluster(type) ? "cluster" : type === "boolean" ? "bool" : type === "string" ? "str" : type === "path" ? "path" : "");
const block = (type, role) => [kindOf(type), role].filter(Boolean).join("-");

/** An OVI that turns one control into a variant and asks for it as each of `targets`. */
function conversionsOf(source, targets) {
  return buildOVI(CAT, (b) => {
    b.node("source", block(source.type, "control"), { type: source.type });
    b.node("made", "to-variant");
    b.wire("source.result", "made.anything");
    targets.forEach(({ type }, index) => {
      b.node(`type${index}`, block(type, "control"), { type });
      b.node(`asked${index}`, "variant-to-data");
      b.wire("made.variant", `asked${index}.variant`);
      b.wire(`type${index}.result`, `asked${index}.type`);
      b.node(`data${index}`, block(type, "indicator"), { type });
      b.wire(`asked${index}.data`, `data${index}.value`);
      b.node(`error${index}`, "cluster-indicator", { type: ERROR });
      b.wire(`asked${index}.error-out`, `error${index}.value`);
    });
  });
}

for (const { targets, sources } of GRIDS) {
  for (const source of sources) {
    test(`a variant of ${source.name} as ${targets.length} types gives LabVIEW's data or error 91`, async () => {
      const ovi = conversionsOf(source, targets);
      const compiled = compilar(ovi.g, CAT);
      assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
      const values = { [ovi.id.source]: valueOf(source.value, source.type), ...Object.fromEntries(targets.map(({ type }, index) => [ovi.id[`type${index}`], defaultOf(type)])) };
      const shown = await ejecutar(compiled, values);
      targets.forEach(({ name, type }, index) => {
        const expected = source.gives[index];
        const { code } = shown[ovi.id[`error${index}`]];
        assert.equal(code, expected ? 0 : OTHER_TYPE, `${name}: error ${code}`);
        assert.deepEqual(shown[ovi.id[`data${index}`]], expected ? valueOf(expected.is, type) : defaultOf(type), name);
      });
    });
  }
}
