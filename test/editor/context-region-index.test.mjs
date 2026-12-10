// The Context Region index (DT-131 §6): its row in the View menu, the tree it shows, and what a click does.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as RI from "../../editor/src/block-diagram/context-region-index.mjs";
import { CONTEXT_REGION_INDEX_ID, experimentalLabels, inventoryWithExtensions } from "../../editor/src/common/solder-extensions.mjs";
import { cargarInventario } from "../../editor/src/common/labview-inventory.mjs";
import { menuBarModel } from "../../editor/src/common/native-menu-model.mjs";
import * as Gr from "../../core/model/graph.mjs";
import { CONTEXT_REGION, createContextRegion, joinRegions, setRegionLabel } from "../../core/model/context-region.mjs";
import { MEDIDAS, ventana } from "../../editor/src/window/window-view.mjs";
import { inicial } from "../../editor/src/window/window-state.mjs";
import { CAT, DATOS, INV } from "../helpers.mjs";

const VIEW_MENU = "window.block-diagram.menu.view";
const VISIBLE = { ancho: 600, alto: 400 };

/** A graph with "UI" (200, 100, 500 × 300) holding "Plot" (220, 130, 100 × 80), and "Acquisition" apart, lower down. */
function threeRegions() {
  let g = Gr.nuevo();
  const make = (x, y, w, h, label) => {
    const created = createContextRegion(g, CAT, x, y, w, h);
    g = setRegionLabel(created.g, created.id, label);
    return created.id;
  };
  const ui = make(200, 100, 500, 300, "UI");
  const plot = make(220, 130, 100, 80, "Plot");
  const acquisition = make(200, 600, 150, 100, "Acquisition");
  g = joinRegions(g, [plot], (node) => ({ x: node.x, y: node.y, ancho: node.tam?.ancho ?? 20, alto: node.tam?.alto ?? 20 })).g;
  return { g, ui, plot, acquisition };
}
const stateOf = (g) => ({ ...ED.inicial(), g });

test("the View menu offers the index only with Experimental on, marked as Solder's own", () => {
  const off = cargarInventario(inventoryWithExtensions(DATOS, false));
  const on = cargarInventario(inventoryWithExtensions(DATOS, true));
  const rowsOf = (inventory) => menuBarModel(inventory, "window.block-diagram", { variantOf: (id) => ({ rotulos: experimentalLabels(inventory, id) }) }).find((menu) => menu.id === VIEW_MENU).rows;
  assert.ok(!rowsOf(off).some((row) => row.id === CONTEXT_REGION_INDEX_ID), "off: not there");
  const row = rowsOf(on).find((candidate) => candidate.id === CONTEXT_REGION_INDEX_ID);
  assert.equal(row.label, "Context Region Index (Experimental)");
  assert.equal(row.hole, false, "and it works: it is no hole");
  assert.ok(!DATOS.entradas.some((entry) => entry.id === CONTEXT_REGION_INDEX_ID), "LabVIEW's inventory is not changed");
});

test("the tree lists the regions nested, in reading order, and a collapsed branch hides its children", () => {
  const { g, ui, plot, acquisition } = threeRegions();
  let state = RI.initialState();
  assert.deepEqual(RI.visibleRows(g, state).map((row) => [row.id, row.label, row.depth, row.hasChildren]), [[ui, "UI", 0, true], [plot, "Plot", 1, false], [acquisition, "Acquisition", 0, false]]);
  const html = RI.indexHtml(g, state, []);
  assert.match(html, /Context Regions<\/span><span class="etiqueta-experimental">Experimental<\/span>/);
  assert.match(html, /data-region-index-close/);
  assert.match(html, /▾<\/span><span class="texto-indice">UI/);
  assert.ok(html.indexOf("UI") < html.indexOf("Plot") && html.indexOf("Plot") < html.indexOf("Acquisition"));
  state = RI.toggleBranch(state, ui);
  assert.deepEqual(RI.visibleRows(g, state).map((row) => row.label), ["UI", "Acquisition"], "Plot is folded away");
  assert.match(RI.indexHtml(g, state, []), /▸<\/span><span class="texto-indice">UI/);
  assert.deepEqual(RI.visibleRows(g, RI.toggleBranch(state, ui)).map((row) => row.label), ["UI", "Plot", "Acquisition"], "and the toggle unfolds it");
});

test("the list follows the graph: a rename shows at once, and no regions says so in one line", () => {
  const { g, plot } = threeRegions();
  assert.match(RI.indexHtml(setRegionLabel(g, plot, "Chart"), RI.initialState(), []), /texto-indice">Chart</);
  const empty = RI.indexHtml(Gr.nuevo(), RI.initialState(), []);
  assert.match(empty, /There are no Context Regions in this diagram\./);
  assert.doesNotMatch(empty, /fila-indice/);
});

test("a click selects the region and gives the origin that centres it", () => {
  const { g, ui } = threeRegions();
  const { d, origin } = RI.reveal(stateOf(g), ui, { ancho: 900, alto: 600 });
  assert.deepEqual(d.seleccion, [ui]);
  assert.deepEqual(origin, { x: 200 + 250 - 450, y: 100 + 150 - 300 });
  assert.match(RI.indexHtml(d.g, RI.initialState(), d.seleccion), /fila-indice seleccionada" data-region-index-row="n1"/);
});

test("a region larger than the visible canvas aligns its top left corner, so its title stays in view", () => {
  const { g, ui } = threeRegions();
  const { origin } = RI.reveal(stateOf(g), ui, { ancho: 400, alto: 250 });
  assert.deepEqual(origin, { x: 200, y: 100 });
  assert.deepEqual(RI.revealOrigin({ x: 50, y: 60, ancho: 600, alto: 400 }, VISIBLE), { x: 350 - 300, y: 260 - 200 }, "exactly as big as the canvas fits");
});

test("a region inside a frame that is not the visible one makes that frame the visible one", () => {
  let d = ED.inicial();
  const loop = Gr.crearEstructura(d.g, CAT, "case-structure", 100, 100, 300, 200);
  let g = loop.g;
  const region = createContextRegion(g, CAT, 150, 150, 100, 80);
  g = Gr.cambiarNodo(Gr.fijarConfig(region.g, loop.id, { activo: 0 }), region.id, (node) => ({ ...node, dentro: loop.id, marco: 1 }));
  const frames = Gr.fijarConfig(g, loop.id, { marcos: [{}, {}], activo: 0 });
  assert.equal(frames.nodos.find((n) => n.id === loop.id).config.activo, 0);
  const { d: shown } = RI.reveal(stateOf(frames), region.id, { ancho: 900, alto: 600 });
  assert.equal(shown.g.nodos.find((n) => n.id === loop.id).config.activo, 1);
  assert.equal(shown.g.nodos.find((n) => n.id === region.id).tipo, CONTEXT_REGION);
});

test("a row that is no longer there changes nothing", () => {
  const { g } = threeRegions();
  const d = stateOf(g);
  assert.deepEqual(RI.reveal(d, "gone", VISIBLE), { d });
});

test("the panel is a tile: a sibling of the canvas in the canvas area's row, the canvas narrows and the bars follow it", () => {
  const { g } = threeRegions();
  const state = RI.resized(RI.toggleOpen(RI.initialState()), 300);
  assert.equal(state.width, 300);
  const page = (extra) => ventana(INV, "block-diagram", inicial(), extra);
  const open = page({ indice: RI.indexHtml(g, state, []), anchoIndice: state.width });
  const row = open.slice(open.indexOf('<div class="zona-lienzo"'), open.indexOf('<div class="barra-estado"'));
  assert.ok(row.indexOf('class="lienzo ') < row.indexOf('class="canalon"') && row.indexOf('class="canalon"') < row.indexOf('class="indice-regiones"'), "canvas, its scrollbar, then the panel, in one row");
  assert.match(row, /class="indice-regiones" style="width:300px"/);
  assert.match(open, new RegExp(`data-axis="x" style="margin-right:calc\\(${MEDIDAS.anchoCanalon}px \\+ 300px\\)"`), "the horizontal bar ends at the canvas, not under the panel");
  assert.doesNotMatch(open.slice(open.indexOf('class="lienzo ')), /class="lienzo [^>]*style="[^"]*(right|top|bottom):/, "the canvas is placed by the row, not by offsets");
  const closed = page({});
  assert.doesNotMatch(closed, /indice-regiones/);
  assert.match(closed, /margin-right:calc\(16px \+ 0px\)/);
});

test("the splitter keeps the panel between its least and most width", () => {
  const state = RI.initialState();
  assert.equal(RI.resized(state, 10).width, 120);
  assert.equal(RI.resized(state, 5000).width, 600);
  assert.match(RI.indexHtml(Gr.nuevo(), state, []), /data-region-index-splitter/);
});
