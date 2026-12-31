// The terminals of the editor's functions against LabVIEW 2026 Q3's, measured on 2026-12-29 (test/fixtures/measured/labview-terminals.json): the box of each,
// [x, y, width, height], from the corner of the function's drawing. Where a terminal is says where its wire ends.

import assert from "node:assert/strict";
import { test } from "node:test";

import { crearNodo, nuevo } from "../../core/model/graph.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import { CAT, INV, leer } from "../helpers.mjs";

const LABVIEW = leer("test/fixtures/measured/labview-terminals.json");
const CONTEXT = D.contexto(CAT, D.glifosPorBloque(INV), ".");
/** A terminal of an odd height has its middle between two pixels, and either may be drawn. */
const HALF_PIXEL = 0.5;

/** How far down each terminal of `block` is from LabVIEW's, for the ones at its sides: `{ port: pixels }`. */
function terminalDifferences(block, { size: [width], terminals }) {
  const { g, id } = crearNodo(nuevo(), CAT, block, 0, 0);
  const own = D.terminales(g.nodos.find((node) => node.id === id), CONTEXT, undefined, g);
  return Object.fromEntries(Object.entries(terminals).flatMap(([name, [left, top, zoneWidth, height]]) => {
    const [dir, port] = name.split(":");
    const isAtSide = dir === "in" ? left === 0 : left + zoneWidth === width;
    const difference = own.find((terminal) => terminal.puerto === port && terminal.dir === dir).y - (top + height / 2);
    return isAtSide && Math.abs(difference) > HALF_PIXEL ? [[port, Number(difference.toFixed(1))]] : [];
  }));
}

test("the terminals of 204 functions are where LabVIEW's are", () => {
  const different = Object.entries(LABVIEW).map(([block, labview]) => [block, terminalDifferences(block, labview)]).filter(([, differences]) => Object.keys(differences).length);
  assert.deepEqual(different, []);
  assert.equal(Object.keys(LABVIEW).length, 204);
});
