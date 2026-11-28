// The Local Variable in the editor (DT-111): its place in Functions > Programming > Structures, its size, colours, border, arrow and
// terminal. Every number comes from labview-captures/reports/2026-11-28-local-variable-look.md (Q1 to Q6; the captures are local
// evidence and are never committed); what the report did not say is marked in the modules.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.mjs";
import { DBL, ERROR } from "../../core/model/types.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as LV from "../../editor/src/block-diagram/local-variable-geometry.mjs";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import { copySelection, pasteAt } from "../../editor/src/block-diagram/diagram-clipboard.mjs";
import { localVariableBody } from "../../editor/src/block-diagram/local-variable-view.mjs";
import { textWidth } from "../../editor/src/common/liberation-sans-width.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import { celdasSubpaleta } from "../../editor/src/window/window-view.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",");
const STRUCTURES = "palette.functions.programming.structures";
const ENTRY = `${STRUCTURES}.local-variable`;
const GRAY = "#7f7f7f";

/** A diagram with a control of `type` labelled `label`, and a local at (100, 60) linked to it (`write` or reading). */
function diagramWith(label, type = DBL, { write = true } = {}) {
  const made = Gr.crearEnPanel(Gr.nuevo(), CAT, "control", 20, 20, label, { type });
  const local = Gr.crearNodo(made.g, CAT, "local-variable", 100, 60);
  const g = Gr.fijarConfig(local.g, local.id, { link: made.g.nodos.find((node) => node.id === made.id).name, write });
  return { g, objectId: made.id, localId: local.id };
}
const nodeOf = (g, id) => g.nodos.find((candidate) => candidate.id === id);
const boxOf = ({ g, localId }) => D.caja(nodeOf(g, localId), CTX, undefined, g);
const bodyOf = (diagram) => localVariableBody(nodeOf(diagram.g, diagram.localId), boxOf(diagram), diagram.g, CAT);
/** The width of a local labelled `label`. */
const widthFor = (label) => boxOf(diagramWith(label)).ancho;

// ——— The palette ———

test("the Local Variable is placeable from Structures and a dropped one writes and has no item", () => {
  const entry = INV.entrada(ENTRY);
  assert.equal(entry.estado, "built");
  assert.equal(esHueco(entry), false);
  assert.equal(entry.bloque, "local-variable");
  const sites = celdasSubpaleta(INV, STRUCTURES).sitios;
  assert.ok(sites.some((site) => site.e.id === ENTRY), "it is in the folder's grid");
  const global = INV.entrada(`${STRUCTURES}.global-variable`);
  assert.equal(esHueco(global), true, "Global Variable stays greyed");
  const dropped = ED.pulsar(ED.moverA(ED.coger(ED.inicial(), entry.bloque), CTX, { x: 100, y: 100 }), CTX, { tipo: "fondo" }, { x: 100, y: 100 });
  const placed = dropped.g.nodos[0];
  assert.equal(placed.tipo, "local-variable");
  assert.deepEqual(placed.config, { link: null, write: true }, "a writing local with no item");
  const box = D.caja(placed, CTX, undefined, dropped.g);
  assert.deepEqual([box.ancho, box.alto], [29, 16]);
  const centre = [box.x + box.ancho / 2, box.y + box.alto / 2];
  assert.ok(Math.abs(centre[0] - 100) <= 1 && Math.abs(centre[1] - 100) <= 1, `centred on the click (centre ${centre})`);
});

test("the palette icon is the 22 x 18 framed picture with the arrow and the house, drawn anew", async () => {
  const { FUNCIONES } = await import("../../editor/src/common/glyphs.mjs");
  const icon = FUNCIONES["local-variable"];
  assert.match(icon, /<rect x="0" y="0" width="22" height="18"[^>]*fill="#000"/, "the 1 px black frame, 22 x 18");
  assert.match(icon, /<rect x="1" y="1" width="20" height="16"[^>]*fill="#f0f0f0"/, "the #f0f0f0 inside");
  assert.equal([...icon.matchAll(/<polygon [^>]*fill="#000"/g)].length, 2, "a black arrow and a black house");
});

// ——— Size ———

test("a local is its label's width plus 24 px wide and 16 tall (Q3), as LabVIEW measured it", () => {
  // Q3: "a" 30, "Numeric" 66, "A much longer label" 127, "error in (no error)" 113 (Liberation Sans is within 2 px of them).
  for (const [label, measured] of [["a", 30], ["Numeric", 66], ["A much longer label", 127], ["error in (no error)", 113]]) {
    assert.ok(Math.abs(widthFor(label) - measured) <= 2, `"${label}": ${widthFor(label)} against ${measured}`);
  }
  const diagram = diagramWith("Numeric");
  assert.equal(boxOf(diagram).alto, 16);
  assert.equal(boxOf(diagram).ancho, Math.floor(textWidth("Numeric", LV.FONT_SIZE)) + 24, "the text's advance without kerning, plus 24");
  assert.ok(widthFor("A much longer label") > widthFor("Numeric"), "it is never cut");
});

test("a local with no item, or whose item is gone, is 29 x 16 and says ?", () => {
  const diagram = diagramWith("Numeric");
  const unbound = Gr.fijarConfig(diagram.g, diagram.localId, { link: null });
  const orphaned = Gr.fijarConfig(diagram.g, diagram.localId, { link: "no-such-object" });
  for (const g of [unbound, orphaned]) {
    const local = nodeOf(g, diagram.localId);
    const box = D.caja(local, CTX, undefined, g);
    assert.deepEqual([box.ancho, box.alto], [29, 16]);
    assert.match(localVariableBody(local, box, g, CAT), /<text [^>]*fill="#000000">\?<\/text>/);
  }
  const widthWithoutGraph = D.caja(nodeOf(diagram.g, diagram.localId), CTX).ancho;
  assert.equal(widthWithoutGraph, 29, "asked without its diagram it cannot find its object");
});

test("renaming the object resizes its local at once: nothing is cached", () => {
  const diagram = diagramWith("a");
  const before = boxOf(diagram).ancho;
  const renamed = { ...diagram, g: Gr.fijarEtiqueta(diagram.g, diagram.objectId, "A much longer label") };
  const after = boxOf(renamed).ancho;
  assert.ok(after - before > 50, `${before} became ${after}`);
  assert.match(bodyOf(renamed), />A much longer label<\/text>/, "and the picture shows the new text");
});

test("a local follows its object's type at once", () => {
  const diagram = diagramWith("Numeric");
  assert.match(bodyOf(diagram), /fill="#ff7f00"/);
  const asInteger = { ...diagram, g: Gr.fijarConfig(diagram.g, diagram.objectId, { type: "i32" }) };
  assert.match(bodyOf(asInteger), /fill="#0000ff"/);
  assert.doesNotMatch(bodyOf(asInteger), /fill="#ff7f00"/);
});

// ——— Colours, border and arrow ———

const rects = (markup) => [...markup.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="(#[0-9a-f]{6})"\/>/g)].map((m) => ({ x: +m[1], y: +m[2], width: +m[3], height: +m[4], fill: m[5] }));
const polygons = (markup) => [...markup.matchAll(/<polygon points="([^"]+)" fill="(#[0-9a-f]{6})"\/>/g)].map((m) => ({ points: m[1].split(" ").map((point) => point.split(",").map(Number)), fill: m[2] }));

test("the colours are the type's: DBL orange, integers blue, Boolean green, string and mixed cluster magenta, error cluster olive (Q4)", () => {
  const cluster = { cluster: [{ name: "n", type: DBL }, { name: "s", type: "string" }] };
  const cases = [[DBL, "#ff7f00"], ["i32", "#0000ff"], ["boolean", "#007f00"], ["string", "#ff00ff"], [cluster, "#ff00ff"], [ERROR, "#7f7f00"]];
  for (const [type, color] of cases) {
    const body = bodyOf(diagramWith("Item", type));
    const [frame, inside] = rects(body);
    assert.equal(frame.fill, color, `${JSON.stringify(type)}: border`);
    assert.equal(inside.fill, "#ffffff", "the inside is always white");
    assert.equal(polygons(body)[0].fill, color, `${JSON.stringify(type)}: arrow`);
    assert.match(body, new RegExp(`<text [^>]*fill="${color}">Item</text>`), `${JSON.stringify(type)}: text`);
    assert.equal(polygons(body)[1].fill, "#000000", "the house is always black");
  }
});

test("a writing local has a 1 px border and its arrow on the left; a reading one 2 px and its arrow on the right (Q2)", () => {
  const write = diagramWith("Numeric", DBL, { write: true });
  const read = diagramWith("Numeric", DBL, { write: false });
  assert.equal(boxOf(write).ancho, boxOf(read).ancho, "the width is the same for both");
  const width = boxOf(read).ancho;
  const [writeFrame, writeInside] = rects(bodyOf(write));
  assert.deepEqual([writeInside.x, writeInside.y, writeInside.width, writeInside.height], [1, 1, width - 2, 14], "1 px border");
  const [, readInside] = rects(bodyOf(read));
  assert.deepEqual([readInside.x, readInside.y, readInside.width, readInside.height], [2, 2, width - 4, 12], "2 px border");
  assert.equal(writeFrame.width, width);
  const arrowOf = (diagram) => polygons(bodyOf(diagram))[0].points;
  assert.deepEqual(arrowOf(write), [[4, 5], [4, 12], [11, 8.5]], "columns 4 to 10, rows 5 to 11, pointing right");
  assert.equal(width, 67, "Numeric here (LabVIEW: 66)");
  assert.deepEqual(arrowOf(read), [[width - 9, 5], [width - 9, 12], [width - 2.5, 8.5]], "starts where Q2's 66 px node's does (57) and its tip stops short of the border");
  const houseLeft = (diagram) => Math.min(...polygons(bodyOf(diagram))[1].points.map(([x]) => x));
  assert.equal(houseLeft(write), 11);
  assert.equal(houseLeft(read), 5);
  assert.match(bodyOf(write), /<text [^>]*x="20"/, "the text starts one pixel after the house (x + 20)");
  assert.match(bodyOf(read), /<text [^>]*x="14"/, "x + 14 when it reads");
});

test("the arrow and the border are black while there is no item", () => {
  const diagram = diagramWith("Numeric");
  const g = Gr.fijarConfig(diagram.g, diagram.localId, { link: null });
  const local = nodeOf(g, diagram.localId);
  const body = localVariableBody(local, D.caja(local, CTX, undefined, g), g, CAT);
  assert.deepEqual(new Set([...rects(body).slice(0, 1), ...polygons(body)].map((shape) => shape.fill)), new Set(["#000000"]));
});

// ——— The terminal ———

test("its one terminal is the whole node, and the wire meets the left edge when it writes and the right when it reads, on row 8 (Q2)", () => {
  for (const [write, edge, direction] of [[true, "left", "in"], [false, "right", "out"]]) {
    const diagram = diagramWith("Numeric", DBL, { write });
    const box = boxOf(diagram);
    const terminals = D.terminales(nodeOf(diagram.g, diagram.localId), CTX, undefined, diagram.g);
    assert.equal(terminals.length, 1);
    const [terminal] = terminals;
    assert.equal(terminal.puerto, "value");
    assert.equal(terminal.dir, direction);
    assert.deepEqual(terminal.zona, { x: box.x, y: box.y, ancho: box.ancho, alto: box.alto }, "the zone is the whole node");
    assert.deepEqual([terminal.x, terminal.y], [edge === "left" ? box.x : box.x + box.ancho, box.y + 8], `the wire at the ${edge} edge`);
  }
});

test("a drawn diagram holds the local, its picture and its terminal zone", () => {
  const diagram = diagramWith("Numeric");
  const html = D.contenido({ ...ED.inicial(), g: diagram.g }, CTX, Gr.tipos(diagram.g, CAT));
  const node = html.slice(html.indexOf(`data-nodo="${diagram.localId}"`));
  assert.match(node, /class="formato local-variable" viewBox="0 0 67 16"/);
  assert.match(node, />Numeric<\/text>/);
  assert.match(node, new RegExp(`data-nodo="${diagram.localId}" data-puerto="value"`));
});

test("the text width has no kerning and falls back to the advance of n beyond U+00FF", () => {
  const size = 11.7;
  assert.equal(textWidth("AV", size), textWidth("A", size) + textWidth("V", size));
  assert.equal(textWidth("中", size), textWidth("n", size));
  assert.equal(textWidth("", size), 0);
});

// ——— The diagram is threaded to every place that measures a local (DT-111) ———

const LONG_LABEL = "A much longer label";

/** A diagram of a control `LONG_LABEL` and a local linked to it, at (60, 250), and a While Loop from x 100 to 300 that the unbound 29 px wide local would miss. */
function longLocalNextToALoop({ write = true } = {}) {
  const diagram = diagramWith(LONG_LABEL, DBL, { write });
  const loop = Gr.crearEstructura(diagram.g, CAT, "while-loop", 100, 200, 200, 150);
  const g = { ...loop.g, nodos: loop.g.nodos.map((node) => (node.id === diagram.localId ? { ...node, x: 60, y: 250 } : node)) };
  return { ...diagram, g, loopId: loop.id };
}

test("a bound local moved into a loop keeps its real width: its centre decides, not the unbound 29 px", () => {
  const diagram = longLocalNextToALoop();
  const real = boxOf(diagram);
  assert.ok(real.x + real.ancho / 2 > 100 && real.x + 14.5 < 100, "set up: only its real centre is inside the loop");
  const settled = ED.alojar(diagram.g, CTX, [diagram.localId]);
  assert.equal(nodeOf(settled, diagram.localId).dentro, diagram.loopId);
});

test("a bound local that is copied and pasted keeps its real width: it lands centred on the click", () => {
  const diagram = diagramWith(LONG_LABEL);
  const selected = { ...ED.inicial(), g: diagram.g, seleccion: [diagram.localId] };
  const fragment = copySelection(selected);
  const { d } = pasteAt(selected, CTX, fragment, { x: 500, y: 300 }, null);
  const [pastedId] = d.seleccion;
  const box = D.caja(nodeOf(d.g, pastedId), CTX, undefined, d.g);
  assert.ok(box.ancho > 100, `${box.ancho} wide: it is linked, as the original`);
  assert.ok(Math.abs(box.x + box.ancho / 2 - 500) <= 1 && Math.abs(box.y + box.alto / 2 - 300) <= 1, `centred on the click: ${box.x} + ${box.ancho} / 2`);
});

test("Create on a bound local and deleting it use its real edge, wherever it is measured", () => {
  const diagram = diagramWith(LONG_LABEL, DBL, { write: false });
  const box = boxOf(diagram);
  assert.ok(box.ancho > 100);
  // Create Indicator: 16 px from the right edge, where the wire leaves a reading local.
  const made = ED.createOnTerminal({ ...ED.inicial(), g: diagram.g }, CTX, diagram.localId, "value", "indicator");
  const indicator = made.g.nodos.find((node) => node.tipo === "indicator" && node.id !== diagram.objectId);
  assert.equal(D.caja(indicator, CTX, undefined, made.g).x, box.x + box.ancho + 16);
  // Delete: the loose end of the wire is where the reading local's terminal was.
  const deleted = ED.borrarSeleccion({ ...made, seleccion: [diagram.localId] }, CTX);
  assert.deepEqual(deleted.g.cables.map((wire) => wire.de.suelto), [[box.x + box.ancho, box.y + 8]]);
});

// ——— Renaming the object ———

test("keepLocalsCentred shifts a local by half its width change, rounded as Select Item's relink is, and leaves the others alone", () => {
  const before = diagramWith("Numeric");
  const other = Gr.crearNodo(before.g, CAT, "local-variable", 300, 10);
  const graphBefore = Gr.fijarConfig(other.g, other.id, { link: null, write: true });
  const renamed = Gr.fijarEtiqueta(graphBefore, before.objectId, "A much longer label");
  const after = LV.keepLocalsCentred(graphBefore, renamed);
  const [oldWidth, newWidth] = [LV.localVariableSize(nodeOf(graphBefore, before.localId), graphBefore).ancho, LV.localVariableSize(nodeOf(renamed, before.localId), renamed).ancho];
  assert.ok(newWidth > oldWidth);
  const shift = Math.round((newWidth - oldWidth) / 2);
  assert.equal(nodeOf(after, before.localId).x, nodeOf(graphBefore, before.localId).x - shift);
  assert.equal(nodeOf(after, other.id).x, 300, "a local with no item does not move");
  assert.equal(LV.keepLocalsCentred(graphBefore, graphBefore).nodos.every((node, index) => node.x === graphBefore.nodos[index].x), true, "no width change, no move");
});

test("confirming a new label on the panel or on the diagram terminal keeps the centre of the locals linked to it (menus Q9)", () => {
  const { g, objectId, localId } = diagramWith("Numeric");
  const centreOf = (graph) => { const box = D.caja(nodeOf(graph, localId), CTX, undefined, graph); return box.x + box.ancho / 2; };
  const text = "A much longer label than before";
  const onPanel = P.confirmar({ ...P.inicial?.(), g, edicion: { nodo: objectId, texto: text } });
  const onDiagram = ED.confirmar({ ...ED.inicial(), g, edicion: { nodo: objectId, texto: text, etiqueta: true } }, CTX);
  for (const [where, graph] of [["panel", onPanel.g], ["diagram", onDiagram.g]]) {
    assert.ok(boxOfGraph(graph, localId).ancho > boxOfGraph(g, localId).ancho, `${where}: the local widened`);
    assert.ok(Math.abs(centreOf(graph) - centreOf(g)) <= 0.5, `${where}: its centre stayed`);
  }
});
const boxOfGraph = (graph, id) => D.caja(nodeOf(graph, id), CTX, undefined, graph);

test("a reading arrow ends before the 2 px right border, whatever the width (tried in the editor: it overlapped by a column)", () => {
  for (const label of ["I", "Numeric", "A much longer label than before", "WWWWWWWWWW"]) {
    const read = diagramWith(label, DBL, { write: false });
    const borderLeft = boxOf(read).ancho - 2;
    const rightEnd = Math.max(...polygons(bodyOf(read))[0].points.map(([x]) => x));
    assert.ok(rightEnd < borderLeft, `"${label}": the arrow ends at ${rightEnd}, the border starts at ${borderLeft}`);
    assert.ok(rightEnd > borderLeft - 1, `"${label}": and no more than a pixel short of it, as LabVIEW's touches it`);
  }
});
