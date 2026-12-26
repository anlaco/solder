// Create Context Region and Convert to SubOVI in the Block Diagram, the shadow of what is over a frame without being of it, and what decides where a dropped object belongs (DT-164 §2 and §3.2; measured in LabVIEW 2026 Q3:
// labview-captures/reports/2026-12-25-create-subvi-3-shadow-contents-wires.md, part A, local evidence never committed).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as CRE from "../../editor/src/block-diagram/context-region-editing.mjs";
import { cargarInventario } from "../../editor/src/common/labview-inventory.mjs";
import { fileNameFrom } from "../../editor/src/common/ovi-paths.mjs";
import { CREATE_CONTEXT_REGION_ID, inventoryWithExtensions } from "../../editor/src/common/solder-extensions.mjs";
import { questionBeforeConverting } from "../../editor/src/window/create-subovi-command.mjs";
import { editMenuId, editMenuVariants } from "../../editor/src/window/edit-menu.mjs";
import { CONTEXT_REGION } from "../../core/model/context-region.ts";
import * as Gr from "../../core/model/graph.ts";
import { CAT, DATOS, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",");
const FONDO = { tipo: "fondo" };
const EXPERIMENTAL = cargarInventario(inventoryWithExtensions(DATOS, true));

const nodeOf = (d, id) => d.g.nodos.find((node) => node.id === id);
const boxOf = (d, id) => D.caja(nodeOf(d, id), CTX, undefined, d.g);
const drawn = (d) => D.contenido(d, CTX, Gr.tipos(d.g, CAT));

/** The editor with one Add per point (22 × 22 each). */
function withAdds(...points) {
  let d = ED.inicial();
  const ids = points.map(([x, y]) => {
    const created = Gr.crearNodo(d.g, CAT, "add", x, y);
    d = { ...d, g: created.g };
    return created.id;
  });
  return { d, ids };
}

/** Places `block` by a rectangle from `from` to `to`; the state and the new node's id. */
function place(d, block, from, to) {
  d = ED.moverA(ED.coger(d, block), CTX, from);
  d = ED.pulsar(d, CTX, FONDO, from);
  d = ED.soltar(ED.moverA(d, CTX, to), CTX, FONDO, to);
  return { d, id: d.g.nodos.findLast((node) => node.tipo === block).id };
}

function drag(d, id, from, to) {
  d = ED.pulsar(d, CTX, { tipo: "nodo", id }, from);
  return ED.soltar(ED.moverA(d, CTX, to), CTX, { tipo: "nodo", id }, to);
}

test("Create Context Region is offered only with Experimental on, under Create SubOVI, and greyed with nothing selected", () => {
  const menu = editMenuId("block-diagram");
  const names = (inventory) => inventory.hijos(menu).map(({ id }) => id.slice(menu.length + 1));
  assert.ok(!names(INV).includes("create-context-region"));
  assert.equal(names(EXPERIMENTAL)[names(EXPERIMENTAL).indexOf("create-subvi") + 1], "create-context-region");
  const greyed = (hasSelection) => editMenuVariants("block-diagram", { hasSelection }).desactivados.has(CREATE_CONTEXT_REGION_ID);
  assert.deepEqual([greyed(false), greyed(true)], [true, false]);
});

test("the selection is wrapped, with the name of the region ready to be typed; a mixed one says why not", () => {
  const { d, ids } = withAdds([100, 100], [200, 100], [500, 500]);
  const { d: wrapped } = CRE.wrapSelection({ ...d, seleccion: ids.slice(0, 2) }, CTX);
  const region = wrapped.g.nodos.find((node) => node.tipo === CONTEXT_REGION);
  assert.deepEqual([wrapped.seleccion, wrapped.edicion.nodo, wrapped.edicion.region], [[], region.id, true]);
  assert.deepEqual(ids.map((id) => nodeOf(wrapped, id).region), [region.id, region.id, undefined]);
  assert.match(CRE.wrapSelection({ ...wrapped, edicion: null, seleccion: [ids[0], ids[2]] }, CTX).refused, /Context Region/);
  const nothing = { ...d, seleccion: [] };
  assert.equal(CRE.wrapSelection(nothing, CTX).d, nothing);
});

test("the frame goes round the labels too", () => {
  const created = Gr.crearNodo(ED.inicial().g, CAT, "control", 100, 100);
  const g = Gr.fijarEtiqueta(created.g, created.id, "A long name for a control");
  const d = { ...ED.inicial(), g, seleccion: [created.id] };
  const { d: wrapped } = CRE.wrapSelection(d, CTX);
  const [label, frame] = [D.cajaEtiqueta(g.nodos[0], CTX, undefined, g), boxOf(wrapped, wrapped.edicion.nodo)];
  assert.ok(label.x >= frame.x && label.x + label.ancho <= frame.x + frame.ancho && label.y >= frame.y + 17);
});

test("what goes out goes with its label, clear of the frame and in its loop, and its wires do not run through it", () => {
  const { d: base, ids: [one, other] } = withAdds([200, 200], [400, 200]);
  const control = Gr.crearNodo(base.g, CAT, "control", 290, 200);
  let g = Gr.fijarEtiqueta(control.g, control.id, "Temperature");
  const source = Gr.crearNodo(g, CAT, "add", 60, 120);
  const pushed = Gr.crearNodo(source.g, CAT, "add", 240, 205);
  g = Gr.conectar(pushed.g, CAT, { nodo: source.id, puerto: "result", dir: "out" }, { nodo: pushed.id, puerto: "a", dir: "in" }, [230]).g;
  const { d } = ED.createRegionOfSelection({ ...ED.inicial(), g, seleccion: [one, other] }, CTX);
  const frame = boxOf(d, d.edicion.nodo);
  const label = D.cajaEtiqueta(nodeOf(d, control.id), CTX, undefined, d.g);
  const isClear = (box) => box.x + box.ancho <= frame.x || box.x >= frame.x + frame.ancho || box.y + box.alto <= frame.y || box.y >= frame.y + frame.alto;
  assert.ok(isClear(label) && isClear(boxOf(d, control.id)));
  assert.ok(isClear(boxOf(d, pushed.id)));
  const [bend] = d.g.cables[0].codos;
  assert.ok(bend < boxOf(d, pushed.id).x || boxOf(d, pushed.id).x > 230, "it still comes in from the left");
});

test("a member dropped on the title makes a free region grow to show it, and what only covers it has its shadow", () => {
  const { d, ids: [add] } = withAdds([400, 100]);
  const { d: framed, id: region } = place(d, CONTEXT_REGION, { x: 80, y: 80 }, { x: 280, y: 240 });
  const dropped = drag(framed, add, { x: 410, y: 110 }, { x: 150, y: 88 });
  assert.equal(nodeOf(dropped, add).region, region);
  assert.ok(boxOf(dropped, add).y >= boxOf(dropped, region).y + 17, "the name is seen");
  const covering = drag(framed, add, { x: 410, y: 101 }, { x: 150, y: 74 });
  assert.equal(nodeOf(covering, add).region, undefined);
  assert.equal(shadowsIn(drawn(covering)), 1);
});

// ——— The pointer decides ———

test("an object dropped is of the structure whose inside is under the pointer, wherever its centre is", () => {
  const { d, ids: [add] } = withAdds([400, 100]);
  const { d: looped, id: loop } = place(d, "while-loop", { x: 80, y: 80 }, { x: 280, y: 240 });
  // Grabbed at 2 px from its left, it is let go with the pointer inside and most of the node out, and the other way round (measured: 6 px of border).
  const inside = drag(looped, add, { x: 402, y: 110 }, { x: 272, y: 150 });
  assert.equal(nodeOf(inside, add).dentro, loop);
  assert.ok(boxOf(inside, add).x + 11 > 280, "its centre is outside");
  const outside = drag(looped, add, { x: 420, y: 110 }, { x: 277, y: 150 });
  assert.equal(nodeOf(outside, add).dentro, undefined, "on the border");
  assert.ok(boxOf(outside, add).x + 11 < 270, "its centre is inside");
});

test("the same for a Context Region", () => {
  const { d, ids: [add] } = withAdds([400, 100]);
  const { d: framed, id: region } = place(d, CONTEXT_REGION, { x: 80, y: 80 }, { x: 280, y: 240 });
  assert.equal(nodeOf(drag(framed, add, { x: 402, y: 110 }, { x: 278, y: 150 }), add).region, region);
  assert.equal(nodeOf(drag(framed, add, { x: 420, y: 110 }, { x: 282, y: 150 }), add).region, undefined);
});

test("several dragged together from different places keep each its own", () => {
  const { d, ids: [inLoop, outside] } = withAdds([150, 150], [400, 150]);
  const { d: looped, id: loop } = place(d, "while-loop", { x: 80, y: 80 }, { x: 280, y: 240 });
  const moved = drag({ ...looped, seleccion: [inLoop, outside] }, outside, { x: 410, y: 160 }, { x: 415, y: 165 });
  assert.equal(boxOf(moved, inLoop).x, 155);
  assert.deepEqual([inLoop, outside].map((id) => nodeOf(moved, id).dentro), [loop, undefined]);
});

// ——— A new structure ———

test("a new structure takes what its rectangle touches, grows to hold it, and what would end under it goes out", () => {
  const { d, ids: [within, touched, near, clear] } = withAdds([150, 150], [290, 150], [150, 66], [600, 600]);
  const { d: placed, id: loop } = place(d, "while-loop", { x: 100, y: 90 }, { x: 300, y: 250 });
  assert.deepEqual([within, touched, near, clear].map((id) => nodeOf(placed, id).dentro), [loop, loop, undefined, undefined]);
  const [frame, box] = [boxOf(placed, loop), boxOf(placed, touched)];
  assert.ok(box.x + box.ancho <= frame.x + frame.ancho - 6, "whole inside its border");
  assert.deepEqual([frame.x, frame.y], [100, 90], "it only grows where it has to");
  assert.equal(boxOf(placed, near).y, 66, "touched by nothing, it stays");
  // One above that the rectangle does not touch, but the grown structure does.
  const { d: crowded, ids: [tall, above] } = withAdds([150, 80], [200, 60]);
  const { d: grown, id } = place(crowded, "while-loop", { x: 100, y: 90 }, { x: 300, y: 250 });
  assert.equal(nodeOf(grown, tall).dentro, id);
  assert.equal(nodeOf(grown, above).dentro, undefined);
  assert.ok(boxOf(grown, above).y + 22 <= boxOf(grown, id).y, "out of its way");
});

test("a new structure is of the region it is drawn in, and takes a region that is all inside it", () => {
  const { d, ids: [add] } = withAdds([150, 150]);
  const { d: framed, id: region } = place(d, CONTEXT_REGION, { x: 50, y: 50 }, { x: 450, y: 400 });
  const { d: inner, id: loop } = place(framed, "while-loop", { x: 100, y: 100 }, { x: 250, y: 250 });
  assert.deepEqual([nodeOf(inner, loop).region, nodeOf(inner, add).dentro, nodeOf(inner, add).region], [region, loop, undefined]);
  const { d: outer, id: around } = place(framed, "while-loop", { x: 20, y: 20 }, { x: 500, y: 450 });
  assert.deepEqual([nodeOf(outer, region).dentro, nodeOf(outer, add).dentro, nodeOf(outer, add).region], [around, around, region]);
});

// ——— The shadow ———

const shadowsIn = (html) => [...html.matchAll(/class="shadows"/g)].length;

test("what is over a region or a loop without being of it has its shadow, clipped to the inside; a member has none", () => {
  const { d, ids: [add] } = withAdds([150, 150]);
  const { d: framed, id: region } = place(d, CONTEXT_REGION, { x: 100, y: 100 }, { x: 300, y: 250 });
  assert.equal(shadowsIn(drawn(framed)), 0, "a member");
  const foreign = { ...framed, g: Gr.cambiarNodo(framed.g, add, ({ region: _, ...node }) => node) };
  const html = drawn(foreign);
  assert.match(html, /class="shadows" style="left:101px;top:101px;width:198px;height:148px"><div class="shadows-content" style="left:-101px;top:-101px;?/);
  assert.match(html, /class="shadow-shape" style="left:4px;top:4px/);
  assert.equal(html.split(`data-nodo="${add}"`).length, drawn(framed).split(`data-nodo="${add}"`).length, "the shadow is not found for the node");
  assert.ok(html.indexOf('class="shadows"') > html.indexOf(`data-nodo="${region}"`), "over the region");
  const looped = place(ED.inicial(), "while-loop", { x: 100, y: 100 }, { x: 300, y: 250 }).d;
  const over = { ...looped, g: Gr.crearNodo(looped.g, CAT, "add", 280, 150).g };
  assert.match(drawn(over), /class="shadows" style="left:106px;top:106px;width:188px;height:138px"/);
});

test("nothing far from a frame has a shadow, and a frame over another has only the edges of its box", () => {
  const { d } = withAdds([600, 600]);
  const { d: one } = place(d, CONTEXT_REGION, { x: 100, y: 100 }, { x: 300, y: 250 });
  assert.equal(shadowsIn(drawn(one)), 0);
  const created = Gr.crearEstructura(one.g, CAT, "while-loop", 250, 200, 200, 150);
  const html = drawn({ ...one, g: created.g });
  assert.equal(shadowsIn(html), 1);
  assert.equal([...html.matchAll(/class="shadow-box"/g)].length, 2);
});

// ——— Convert to SubOVI ———

test("a region's menu offers Convert to SubOVI only with Experimental on", () => {
  const { d, id } = place(ED.inicial(), CONTEXT_REGION, { x: 100, y: 100 }, { x: 300, y: 250 });
  const opened = ED.abrirMenu(d, D.menuDe(nodeOf(d, id)), id, 10, 10);
  const rows = (inventory) => ED.variantes(opened, CTX, inventory).submenus.get("context.context-region").map(({ etiqueta }) => etiqueta);
  assert.ok(!rows(INV).includes("Convert to SubOVI"));
  assert.equal(rows(EXPERIMENTAL).at(-1), "Convert to SubOVI");
});

test("values that would leave later are said before converting, beside LabVIEW's own warnings", () => {
  const plain = { warnings: { terminalsInLoops: [], hasEventStructure: false }, callerWith: () => {}, leavesLater: [] };
  assert.equal(questionBeforeConverting(plain), null);
  const later = questionBeforeConverting({ ...plain, leavesLater: [{}] });
  assert.match(later.detail, /a value leaves the region while a loop or a wait/);
  assert.equal(later.isRisky, true);
  const both = questionBeforeConverting({ ...plain, warnings: { terminalsInLoops: [{ name: "stop" }], hasEventStructure: false }, leavesLater: [{}, {}] });
  assert.match(both.detail, /2 values leave[\s\S]*"stop"/);
});

test("a region's name is proposed as a file's, without what a system does not take", () => {
  assert.equal(fileNameFrom("Read / write: 10% <fast>"), "Read write 10% fast");
  assert.equal(fileNameFrom(" ../..  "), "");
});
