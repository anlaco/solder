// The functions of dates of Programming ▸ Timing in the editor (DT-158), as measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-25-time-and-compare.md §2).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as Gr from "../../core/model/graph.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as ElapsedTime from "../../editor/src/block-diagram/elapsed-time-dialog.mjs";
import * as MN from "../../editor/src/block-diagram/measured-nodes.mjs";
import * as XD from "../../editor/src/block-diagram/express-dialog.mjs";
import { TIME_NODES } from "../../editor/src/block-diagram/time-node-places.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = { cat: CAT, glifos: D.glifosPorBloque(INV), medir: (text) => text.length * 6, panelSize: { ancho: 600, alto: 400 } };
const TIMING = "palette.functions.programming.timing";
const placed = (block, config) => {
  const { g, id } = Gr.crearNodo(Gr.nuevo(), CAT, block, 100, 100);
  return { d: { ...ED.inicial(), g: config ? Gr.fijarConfig(g, id, config) : g }, id };
};
const nodeOf = ({ d, id }) => d.g.nodos.find((node) => node.id === id);

test("every function of dates goes on the diagram with the size and the terminals LabVIEW gives it", () => {
  const inPalette = new Set(INV.entradas.map(({ bloque }) => bloque));
  for (const [block, places] of Object.entries(TIME_NODES)) {
    assert.ok(inPalette.has(block), `${block} is in the palette`);
    const at = placed(block);
    const box = D.caja(nodeOf(at), CTX);
    assert.deepEqual([[box.ancho, box.alto], MN.terminalPlaces(nodeOf(at), "in", box, CAT), MN.terminalPlaces(nodeOf(at), "out", box, CAT)], [places.size, places.in, places.out], block);
    assert.match(D.contenido(at.d, CTX, Gr.tipos(at.d.g, CAT)), /<div class="glifo-nodo"[^>]*><svg/, `${block} has an icon`);
  }
});

test("the palette Timing has LabVIEW's items, and only Stall Data Flow is greyed", () => {
  const items = INV.hijos(TIMING).filter(({ id }) => !id.endsWith(".thumbtack"));
  assert.equal(items.length, 15);
  assert.deepEqual(items.filter(esHueco).map(({ etiqueta }) => etiqueta), ["Stall Data Flow.vim"]);
});

test("Elapsed Time is an Express OVI with LabVIEW's terminals", () => {
  const at = placed("elapsed-time");
  const node = nodeOf(at);
  const box = D.caja(node, CTX);
  assert.deepEqual([box.ancho, box.alto], [96, 103]);
  const middles = (dir) => D.terminales(node, CTX).filter((terminal) => terminal.dir === dir).map(({ y }) => Math.round(y - 100));
  // The report gives the top of each 8 px terminal.
  const near = (actual, tops) => actual.every((middle, index) => Math.abs(middle - (tops[index] + 4)) <= 2);
  assert.ok(near(middles("in"), [3, 19, 35, 51, 67]), middles("in").join());
  assert.ok(near(middles("out"), [3, 12, 21, 30, 39, 48, 57, 66]), middles("out").join());
  assert.equal(XD.hasDialog("elapsed-time"), true);
});

test("Elapsed Time's dialog sets the target and the automatic reset", () => {
  const block = CAT.bloque("elapsed-time");
  const opened = ElapsedTime.open({ config: {} }, block);
  assert.deepEqual(ElapsedTime.changes(opened), { target: 1, "auto-reset": true });
  const typed = [..."2.5"].reduce(ElapsedTime.key, opened);
  assert.deepEqual(ElapsedTime.changes(ElapsedTime.click(typed, "auto-reset").body), { target: 2.5, "auto-reset": false });
  assert.equal(ElapsedTime.changes(ElapsedTime.click(opened, "spin-up").body).target, 2);
  assert.match(ElapsedTime.view(opened), /pv-check marcada[^>]*data-id="dialog\.express-vi\.auto-reset"/);
});

test("a wire of a time stamp is LabVIEW's red, white inside with a speck every four pixels", () => {
  const source = placed("get-date-time-in-seconds");
  const made = Gr.crearNodo(source.d.g, CAT, "time-stamp-indicator", 200, 100);
  const g = Gr.conectar(made.g, CAT, { nodo: source.id, puerto: "result", dir: "out" }, { nodo: made.id, puerto: "value", dir: "in" }).g;
  assert.match(D.contenido({ ...ED.inicial(), g }, CTX, Gr.tipos(g, CAT)), /stroke="#990000" stroke-width="3"[^>]*\/><polyline[^>]*stroke="#fff" stroke-width="1" stroke-dasharray="3 1"/);
});
