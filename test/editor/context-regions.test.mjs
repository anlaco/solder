// The Context Region on the Block Diagram (DT-131, stage 1): offered only with Experimental on, placed with a rectangle,
// drawn, joined and left by dropping, refusing a drop that does not fit a fixed size, stretched, sized from its menu and
// renamed. No browser needed: the editor's state is a value.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as CRE from "../../editor/src/block-diagram/context-region-editing.mjs";
import * as CB from "../../editor/src/block-diagram/diagram-clipboard.mjs";
import * as H from "../../editor/src/block-diagram/undo-history.mjs";
import * as G from "../../editor/src/common/glyphs.mjs";
import { paletteElements } from "../../editor/src/common/palette-elements.mjs";
import { CONTEXT_REGION_PALETTE_ID, inventoryWithExtensions, isExperimentalOn } from "../../editor/src/common/solder-extensions.mjs";
import { cargarInventario } from "../../editor/src/common/labview-inventory.mjs";
import { idsPintados } from "../../editor/src/window/window-view.mjs";
import * as Gr from "../../core/model/graph.mjs";
import { CONTEXT_REGION, REGION_MINIMUM, REGION_PADDING, SIZE_MODE, sizeModeOf } from "../../core/model/context-region.mjs";
import { copyFragment } from "../../core/model/clipboard.mjs";
import { CAT, DATOS, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",");
const FONDO = { tipo: "fondo" };
const STRUCTURES = "palette.functions.programming.structures";
/** What the window gives the menu commands: the size of the canvas the user sees now. */
const VISIBLE = { ancho: 900, alto: 600 };
const MENU_CTX = { ...CTX, visibleCanvas: VISIBLE };
const ROOT = "context.context-region";

const nodeOf = (d, id) => d.g.nodos.find((n) => n.id === id);
const regionOf = (d) => d.g.nodos.find((n) => n.tipo === CONTEXT_REGION);
const boxOf = (d, id) => D.caja(nodeOf(d, id), CTX, undefined, d.g);

/** The editor with one Add per point (22 × 22 each); returns the state and their ids. */
function withAdds(...points) {
  let d = ED.inicial();
  const ids = points.map(([x, y]) => {
    const created = Gr.crearNodo(d.g, CAT, "add", x, y);
    d = { ...d, g: created.g };
    return created.id;
  });
  return { d, ids };
}

/** Takes the Context Region from the palette and places it by dragging a rectangle from `from` to `to`. */
function placeRegion(d, from, to) {
  d = ED.moverA(ED.coger(d, CONTEXT_REGION), CTX, from);
  d = ED.pulsar(d, CTX, FONDO, from);
  d = ED.moverA(d, CTX, to);
  return ED.soltar(d, CTX, FONDO, to);
}

/** Drags an object (or a region by its title bar) so that its corner goes from `from` to `to`. */
function drag(d, id, from, to) {
  d = ED.pulsar(d, CTX, { tipo: "nodo", id }, from);
  d = ED.moverA(d, CTX, to);
  return ED.soltar(d, CTX, { tipo: "nodo", id }, to);
}

/** Stretches a region by one of its handles. */
function stretch(d, id, side, from, to) {
  d = { ...d, seleccion: [id] };
  d = ED.pulsar(d, CTX, { tipo: "asa", nodo: id, lado: side }, from);
  d = ED.moverA(d, CTX, to);
  return ED.soltar(d, CTX, FONDO, to);
}

/** Opens the region's menu, picks `row` and returns the state after it. */
function pickFromMenu(d, regionId, row) {
  const opened = ED.abrirMenu(d, D.menuDe(nodeOf(d, regionId)), regionId, 10, 10);
  return ED.orden(opened, row, MENU_CTX, INV);
}

/** A free region with an Add inside it, and a second Add far outside: the region and the two ids. */
function regionWithOneMember() {
  const { d, ids } = withAdds([120, 120], [700, 500]);
  const placed = placeRegion(d, { x: 100, y: 100 }, { x: 300, y: 250 });
  return { d: placed, inside: ids[0], outside: ids[1], region: regionOf(placed) };
}

test("the palette offers the Context Region only with Experimental on, marked as Solder's own", () => {
  const off = cargarInventario(inventoryWithExtensions(DATOS, isExperimentalOn("floating")));
  const on = cargarInventario(inventoryWithExtensions(DATOS, isExperimentalOn("docked")));
  assert.ok(!paletteElements(off, STRUCTURES).some((entry) => entry.id === CONTEXT_REGION_PALETTE_ID), "switch off: not offered");
  const entry = paletteElements(on, STRUCTURES).at(-1);
  assert.equal(entry.id, CONTEXT_REGION_PALETTE_ID, "switch on: after LabVIEW's own structures");
  assert.deepEqual([entry.etiqueta, entry.bloque, entry.experimental], ["Context Region", CONTEXT_REGION, true]);
  assert.ok(CAT.bloque(entry.bloque), "its block is in the catalog");
  assert.ok(G.FUNCIONES["context-region"], "it has a glyph of its own");
  assert.ok(!DATOS.entradas.some((e) => e.id === CONTEXT_REGION_PALETTE_ID), "the LabVIEW inventory itself is not changed");
});

test("placing a Context Region with a rectangle encloses the objects of its scope it fully surrounds", () => {
  let { d, ids } = withAdds([120, 120], [130, 200], [290, 120], [700, 500]);
  const [inside, alsoInside, straddling, outside] = ids;
  // The rectangle takes in the first two and only part of the third.
  d = ED.moverA(ED.coger(d, CONTEXT_REGION), CTX, { x: 100, y: 100 });
  d = ED.pulsar(d, CTX, FONDO, { x: 100, y: 100 });
  d = ED.moverA(d, CTX, { x: 300, y: 250 });
  assert.match(D.contenido(d, CTX, Gr.tipos(d.g, CAT)), /class="rectangulo-estructura" style="left:100px;top:100px;width:200px;height:150px"/, "the rectangle follows the cursor");
  d = ED.soltar(d, CTX, FONDO, { x: 300, y: 250 });
  const region = regionOf(d);
  assert.deepEqual([region.x, region.y, region.tam.ancho, region.tam.alto], [100, 100, 200, 150]);
  assert.equal(region.label.text, "Context Region");
  assert.equal(sizeModeOf(region).mode, SIZE_MODE.FREE);
  assert.deepEqual([inside, alsoInside].map((id) => nodeOf(d, id).region), [region.id, region.id]);
  assert.equal(nodeOf(d, straddling).region, undefined, "part of it outside: not a member");
  assert.equal(nodeOf(d, outside).region, undefined);
  assert.deepEqual([d.seleccion, d.accion], [[], null]);
  assert.equal(d.g.nodos.filter((n) => n.dentro === region.id).length, 0, "a region is no scope: nothing is inside it");
});

test("a click without dragging leaves a minimum region centred on it, and a region placed inside a loop belongs to the loop's scope", () => {
  let d = ED.moverA(ED.coger(ED.inicial(), "while-loop"), CTX, { x: 50, y: 50 });
  d = ED.pulsar(d, CTX, FONDO, { x: 50, y: 50 });
  d = ED.pulsar(ED.moverA(d, CTX, { x: 450, y: 350 }), CTX, FONDO, { x: 450, y: 350 });
  const loop = d.g.nodos.find((n) => n.tipo === "while-loop");
  d = placeRegion(d, { x: 200, y: 200 }, { x: 200, y: 200 });
  d = ED.pulsar(d, CTX, FONDO, { x: 200, y: 200 });
  const region = regionOf(d);
  assert.deepEqual([region.tam.ancho, region.tam.alto, region.x, region.y], [REGION_MINIMUM, REGION_MINIMUM, 176, 176]);
  assert.equal(region.dentro, loop.id, "it takes the scope under it, as an object dropped there");
});

test("a Context Region is drawn under the objects with its name, a badge for a size that is not free and no handles when fixed", () => {
  let { d, region } = regionWithOneMember();
  const html = (state) => D.contenido(state, CTX, Gr.tipos(state.g, CAT));
  assert.match(html(d), /class="nodo region-contexto"[^>]*data-nodo="[^"]+"/);
  assert.ok(html(d).indexOf("region-contexto") < html(d).indexOf('class="cables"'), "in the layer of the structures, under the wires and the nodes");
  assert.match(html(d), /<span class="texto-region">Context Region<\/span>/);
  assert.doesNotMatch(html(d), /insignia-region/, "free: no badge");
  assert.match(html(d), /data-asa="se"/, "its eight handles are there to be grabbed");
  d = pickFromMenu(d, region.id, `${ROOT}.size.fixed`);
  assert.match(html(d), /<span class="insignia-region">fixed<\/span>/);
  assert.doesNotMatch(html(d), /data-asa=/, "a fixed region cannot be stretched, so it shows no handles");
  d = { ...d, seleccion: [region.id] };
  assert.match(html(d), /class="nodo region-contexto seleccionado"/);
  assert.equal(D.cajaEtiqueta(nodeOf(d, region.id), CTX), null, "its name is its title, not a label of its own");
});

test("an inner region is drawn over its parent, and a click inside a region is a click on the background", () => {
  let { d } = regionWithOneMember();
  d = placeRegion(d, { x: 110, y: 110 }, { x: 280, y: 230 });
  const [outer, inner] = d.g.nodos.filter((n) => n.tipo === CONTEXT_REGION).sort((a, b) => b.tam.ancho - a.tam.ancho);
  assert.equal(inner.region, outer.id);
  const html = D.contenido(d, CTX, Gr.tipos(d.g, CAT));
  assert.ok(html.indexOf(`data-nodo="${outer.id}"`) < html.indexOf(`data-nodo="${inner.id}"`));
  const emptySpace = ED.pulsar(d, CTX, FONDO, { x: 250, y: 200 });
  assert.equal(emptySpace.accion.tipo, "rectangulo", "a marquee starts inside a region, as inside a structure");
  const selected = D.dentroDe(d.g, CTX, { x0: 90, y0: 90, x1: 310, y1: 260 });
  assert.ok(selected.includes(outer.id) && selected.includes(inner.id), "surrounding a region selects it");
  assert.ok(!D.dentroDe(d.g, CTX, { x0: 150, y0: 140, x1: 160, y1: 150 }).includes(outer.id), "touching its inside does not");
});

test("dragging a member out of a region leaves it, and dropping an object into one joins it", () => {
  const { d: placed, inside, outside, region } = regionWithOneMember();
  const left = drag(placed, inside, { x: 125, y: 125 }, { x: 525, y: 425 });
  assert.equal(nodeOf(left, inside).region, undefined, "dropped outside, it leaves the region");
  const joined = drag(left, outside, { x: 705, y: 505 }, { x: 205, y: 155 });
  assert.equal(nodeOf(joined, outside).region, region.id, "dropped inside, it joins");
  assert.ok(boxOf(joined, outside).x > region.x && boxOf(joined, outside).x < region.x + region.tam.ancho);
});

test("a free region grows to hold what is dropped near its edge, and its members go with it when it is moved", () => {
  const { d: placed, inside, outside, region } = regionWithOneMember();
  const grown = drag(placed, outside, { x: 705, y: 505 }, { x: 285, y: 235 });
  const after = nodeOf(grown, region.id);
  assert.equal(nodeOf(grown, outside).region, region.id);
  assert.ok(after.tam.ancho > region.tam.ancho || after.tam.alto > region.tam.alto, "it grew");
  const box = boxOf(grown, outside);
  assert.ok(after.x + after.tam.ancho >= box.x + box.ancho + REGION_PADDING && after.y + after.tam.alto >= box.y + box.alto + REGION_PADDING);
  const before = [nodeOf(grown, inside).x, nodeOf(grown, inside).y];
  const moved = drag(grown, region.id, { x: 150, y: 105 }, { x: 250, y: 155 });
  assert.deepEqual([nodeOf(moved, inside).x - before[0], nodeOf(moved, inside).y - before[1]], [100, 50], "its members move with its title bar");
  assert.equal(nodeOf(moved, inside).region, region.id);
});

test("a fixed region refuses a drop that does not fit, and the graph from before the gesture stays", () => {
  const { d: placed, outside, region } = regionWithOneMember();
  const fixed = pickFromMenu(placed, region.id, `${ROOT}.size.fixed`);
  assert.equal(sizeModeOf(nodeOf(fixed, region.id)).mode, SIZE_MODE.FIXED);
  // Its centre lands inside, but its box sticks out over the right edge (300).
  const refused = drag(fixed, outside, { x: 705, y: 505 }, { x: 291, y: 205 });
  assert.equal(refused.g, fixed.g, "the very same graph: the move is undone");
  assert.match(refused.aviso.texto, /Context Region "Context Region" has a fixed size and cannot hold it/);
  assert.deepEqual(refused.seleccion, [outside]);
  // Dropped where it fits, it joins.
  const fits = drag(fixed, outside, { x: 705, y: 505 }, { x: 205, y: 205 });
  assert.equal(nodeOf(fits, outside).region, region.id);
  assert.equal(fits.aviso, null);
});

test("a function dropped from the palette on a fixed region that cannot hold it is not placed; pasting is refused the same way", () => {
  const { d: placed, region } = regionWithOneMember();
  const fixed = pickFromMenu(placed, region.id, `${ROOT}.size.fixed`);
  // The Add is grabbed near its corner (4 px in) and dropped so that its centre is just inside the right edge (300) and its box sticks out.
  let carried = ED.moverA(ED.coger(fixed, "add"), CTX, { x: 285, y: 200 });
  carried = ED.pulsar(carried, CTX, FONDO, { x: 285, y: 200 });
  assert.equal(carried.g.nodos.length, fixed.g.nodos.length, "nothing was placed");
  assert.match(carried.aviso.texto, /fixed size/);
  assert.equal(carried.g, fixed.g);
  const source = Gr.crearNodo(Gr.nuevo(), CAT, "add", 0, 0);
  const fragment = copyFragment(source.g, [source.id]);
  const pasted = CB.pasteAt(fixed, CTX, fragment, { x: 299, y: 200 }, null).d;
  assert.equal(pasted.g, fixed.g, "the paste changes nothing");
  assert.match(pasted.aviso.texto, /fixed size/);
  const pastedInside = CB.pasteAt(fixed, CTX, fragment, { x: 200, y: 200 }, null).d;
  assert.equal(pastedInside.g.nodos.find((n) => n.id === pastedInside.seleccion[0]).region, region.id);
});

test("stretching: refused for fixed, clamped by the minimum size and by the members, free otherwise", () => {
  const { d: placed, inside, region } = regionWithOneMember();
  const size = (state) => [nodeOf(state, region.id).tam.ancho, nodeOf(state, region.id).tam.alto];
  const bigger = stretch(placed, region.id, "se", { x: 300, y: 250 }, { x: 400, y: 350 });
  assert.deepEqual(size(bigger), [300, 250], "free: it stretches");
  // Squeezed past its member, it stops at the member plus padding (the Add is 22 × 22 at 120, 120).
  const squeezed = stretch(placed, region.id, "se", { x: 300, y: 250 }, { x: 110, y: 110 });
  assert.deepEqual([nodeOf(squeezed, region.id).x + size(squeezed)[0], nodeOf(squeezed, region.id).y + size(squeezed)[1]], [120 + 22 + REGION_PADDING, 120 + 22 + REGION_PADDING]);
  assert.equal(nodeOf(squeezed, inside).region, region.id);
  const locked = pickFromMenu(placed, region.id, `${ROOT}.size.fixed`);
  assert.deepEqual(size(stretch(locked, region.id, "se", { x: 300, y: 250 }, { x: 400, y: 350 })), size(locked), "fixed: nothing happens");
  const shrunk = stretch(squeezed, region.id, "nw", { x: 100, y: 100 }, { x: 140, y: 120 });
  assert.deepEqual(size(shrunk).map((side) => side >= REGION_MINIMUM), [true, true], "never smaller than the minimum of a region");
});

test("a stretch that makes a region burst a fixed parent is undone", () => {
  let { d, region: outer } = regionWithOneMember();
  d = placeRegion(d, { x: 110, y: 110 }, { x: 250, y: 200 });
  const inner = d.g.nodos.find((n) => n.tipo === CONTEXT_REGION && n.id !== outer.id);
  d = pickFromMenu(d, outer.id, `${ROOT}.size.fixed`);
  const burst = stretch(d, inner.id, "se", { x: 250, y: 200 }, { x: 350, y: 300 });
  assert.equal(burst.g, d.g);
  assert.match(burst.aviso.texto, /fixed size/);
});

test("the size menu is Solder's own, generated: Free and Fixed with the current one ticked, then Fit to Visible Area and Rename", () => {
  const { d, region } = regionWithOneMember();
  const opened = ED.abrirMenu(d, D.menuDe(region), region.id, 10, 10);
  assert.equal(D.menuDe(region), ROOT);
  const variants = ED.variantes(opened, CTX, INV);
  const shown = (menu) => idsPintados(D.menuContextual(INV, menu, ED.marcados({ ...opened, menu }, CTX), undefined, variants));
  assert.deepEqual(shown(opened.menu), [`${ROOT}.experimental`, `${ROOT}.size`, `${ROOT}.fit-to-visible-area`, `${ROOT}.rename`]);
  assert.deepEqual(shown({ ...opened.menu, abierto: `${ROOT}.size` }).slice(4), [`${ROOT}.size.free`, `${ROOT}.size.fixed`]);
  assert.ok(variants.desactivados.has(`${ROOT}.experimental`), "the first row only says it is experimental");
  assert.deepEqual([...ED.marcados(opened, CTX)], [`${ROOT}.size.free`]);
  assert.equal(ED.menuRowEntry(opened, CTX, INV, `${ROOT}.fit-to-visible-area`).estado, "built");

  const fixed = pickFromMenu(d, region.id, `${ROOT}.size.fixed`);
  assert.deepEqual(sizeModeOf(nodeOf(fixed, region.id)), { mode: "fixed" });
  assert.deepEqual([...ED.marcados(ED.abrirMenu(fixed, ROOT, region.id, 0, 0), CTX)], [`${ROOT}.size.fixed`]);
  const free = pickFromMenu(fixed, region.id, `${ROOT}.size.free`);
  assert.equal(sizeModeOf(nodeOf(free, region.id)).mode, SIZE_MODE.FREE);
  assert.equal(free.menu, null, "picking a row closes the menu");
});

test("Fit to Visible Area gives the region the size of the canvas now, once, keeping its corner and its mode", () => {
  const { d, region } = regionWithOneMember();
  for (const start of [d, pickFromMenu(d, region.id, `${ROOT}.size.fixed`)]) {
    const fitted = pickFromMenu(start, region.id, `${ROOT}.fit-to-visible-area`);
    const after = nodeOf(fitted, region.id);
    assert.deepEqual([after.x, after.y, after.tam.ancho, after.tam.alto], [100, 100, VISIBLE.ancho, VISIBLE.alto]);
    assert.equal(sizeModeOf(after).mode, sizeModeOf(nodeOf(start, region.id)).mode, "its mode is kept");
  }
});

test("Fit to Visible Area is refused, with a warning, when the region holds more than the canvas shows", () => {
  const { d: placed, inside, region } = regionWithOneMember();
  const d = drag(placed, inside, { x: 125, y: 125 }, { x: 255, y: 205 });
  const small = ED.orden(ED.abrirMenu(d, ROOT, region.id, 10, 10), `${ROOT}.fit-to-visible-area`, { ...CTX, visibleCanvas: { ancho: 30, alto: 30 } }, INV);
  assert.equal(small.g, d.g);
  assert.match(small.aviso.texto, /holds more than fits/);
});

test("Rename types into the title with all of it selected; confirming keeps one line, confirming it empty keeps the old name", () => {
  const { d, region } = regionWithOneMember();
  let typing = pickFromMenu(d, region.id, `${ROOT}.rename`);
  assert.deepEqual([typing.edicion.nodo, typing.edicion.texto, typing.edicion.todo, typing.edicion.region], [region.id, "Context Region", true, true]);
  assert.match(D.contenido(typing, CTX, Gr.tipos(typing.g, CAT)), /<span class="texto-elegido">Context Region<\/span>/);
  for (const key of [..."Acquisition", "Enter", ..."loop"]) typing = ED.teclear(typing, key);
  const renamed = ED.confirmar(typing, CTX);
  assert.equal(nodeOf(renamed, region.id).label.text, "Acquisition loop");
  assert.equal(renamed.edicion, null);
  const emptied = ED.confirmar(ED.teclear(CRE.editRegionLabel(renamed, region.id), "Backspace"), CTX);
  assert.equal(nodeOf(emptied, region.id).label.text, "Acquisition loop");
  const cancelled = ED.escape(CRE.editRegionLabel(renamed, region.id));
  assert.equal(cancelled.edicion, null);
});

test("every change is one step of undo, and a refused gesture is none", () => {
  const { d: base, ids } = withAdds([120, 120], [700, 500]);
  let history = H.nuevo(base.g);
  const placed = placeRegion(base, { x: 100, y: 100 }, { x: 300, y: 250 });
  history = H.registrar(history, placed.g, "place");
  const region = regionOf(placed);
  const fixed = pickFromMenu(placed, region.id, `${ROOT}.size.fixed`);
  history = H.registrar(history, fixed.g);
  const refused = drag(fixed, ids[1], { x: 705, y: 505 }, { x: 291, y: 205 });
  const afterRefusal = H.registrar(history, refused.g);
  assert.equal(afterRefusal, history, "a refused drop leaves no step");
  const moved = drag(fixed, ids[1], { x: 705, y: 505 }, { x: 205, y: 205 });
  history = H.registrar(history, moved.g);
  assert.equal(nodeOf(moved, ids[1]).region, region.id);
  history = H.deshacer(history).h;
  assert.equal(history.base, fixed.g, "one undo takes the move and the membership back together");
  history = H.deshacer(history).h;
  assert.equal(sizeModeOf(history.base.nodos.find((n) => n.id === region.id)).mode, SIZE_MODE.FREE, "the next, the size");
  assert.equal(H.deshacer(history).h.base.nodos.some((n) => n.tipo === CONTEXT_REGION), false, "the next, the region");
});

test("deleting a region takes its members, and an existing region is edited whatever the switch says", () => {
  const { d, inside, region } = regionWithOneMember();
  const deleted = ED.borrarSeleccion({ ...d, seleccion: [region.id] }, CTX);
  assert.ok(!deleted.g.nodos.some((n) => n.id === region.id || n.id === inside), "the region and its members are gone");
  // Nothing in the editor's logic reads the switch: only the palette entry that creates a region depends on it.
  assert.ok(ED.variantes(ED.abrirMenu(d, ROOT, region.id, 0, 0), CTX, INV).submenus.has(ROOT));
});

test("the origin that centres a rectangle is what the index of stage 2 scrolls to", () => {
  assert.deepEqual(CRE.originCentring({ x: 1000, y: 400, ancho: 300, alto: 200 }, { ancho: 900, alto: 600 }), { x: 700, y: 200 });
});
