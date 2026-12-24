// The frames of a Case whose values a double does not hold, as LabVIEW's 64-bit selectors have
// (labview-captures/reports/2026-12-24-case-wide-selectors.md), and the value of a frame added beside an open range.

import assert from "node:assert/strict";
import { test } from "node:test";

import { anadirMarco, leerMarco } from "../../editor/src/block-diagram/diagram-editing.mjs";
import { etiquetaMarco } from "../../editor/src/block-diagram/diagram-view.mjs";
import * as Gr from "../../core/model/graph.ts";
import { CAT } from "../helpers.mjs";

test("a selector label keeps every digit of a 64-bit value, alone and in a range", () => {
  for (const label of ["18446744073709551615", "-9223372036854775808", "9007199254740993..", "5..9007199254740993", "4294967301", "-1, 2..4"]) assert.equal(etiquetaMarco(leerMarco(label)), label);
  assert.deepEqual(leerMarco("5"), { valores: [5] }, "what a double holds stays a number");
});

/** The values of the frame that Add Case After puts beside the first of `frames`. */
function valuesAddedAfter(frames) {
  const made = Gr.crearEstructura(Gr.nuevo(), CAT, "case-structure", 0, 0, 200, 150);
  const g = Gr.fijarConfig(made.g, made.id, { marcos: [...frames, { default: true, valores: [] }], activo: 0 });
  return anadirMarco(g, { cat: CAT }, made.id, true).nodos.find((node) => node.id === made.id).config.marcos[1].valores;
}

test("a frame added after a range takes the first free integer past it, however long the range is", () => {
  assert.deepEqual(valuesAddedAfter([{ valores: [1] }, { valores: [2, { min: 3, max: 2000000000 }] }]), [2000000001]);
  assert.deepEqual(valuesAddedAfter([{ valores: [18446744073709551614n] }]), [18446744073709551615n]);
});

test("a frame added after a range with no upper end has no value, since none is free above it", () => {
  assert.deepEqual(valuesAddedAfter([{ valores: [{ min: 0 }] }]), []);
});
