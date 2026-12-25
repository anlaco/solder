// The array nodes of DT-154 in the editor, as measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-25-array-rest.md §A, §C).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as Gr from "../../core/model/graph.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import * as MN from "../../editor/src/block-diagram/measured-nodes.mjs";
import * as CS from "../../editor/src/block-diagram/cluster-size-dialog.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as G from "../../editor/src/common/glyphs.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import * as MD from "../../editor/src/window/modal-dialog.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = { cat: CAT, glifos: D.glifosPorBloque(INV), medir: (text) => text.length * 6, panelSize: { ancho: 600, alto: 400 } };
const PALETTE = "palette.functions.programming.array";
const labels = (id) => INV.hijos(id).map((entry) => entry.etiqueta);

/** Size, and the top and the height of each terminal: the inputs, then the outputs. */
const MEASURED = {
  "reshape-array": [[32, 27], [[0, 18], [18, 8]], [[0, 27]]],
  "transpose-2d-array": [[32, 25], [[0, 25]], [[0, 25]]],
  "interpolate-1d-array": [[32, 32], [[0, 16], [16, 16]], [[0, 32]]],
  "threshold-1d-array": [[32, 32], [[0, 11], [11, 10], [21, 11]], [[0, 32]]],
  "interleave-1d-arrays": [[32, 17], [[0, 8], [8, 8]], [[0, 17]]],
  "decimate-1d-array": [[32, 17], [[0, 17]], [[0, 8], [8, 8]]],
  "array-to-cluster": [[25, 11], [[0, 11]], [[0, 11]]],
  "cluster-to-array": [[25, 11], [[0, 11]], [[0, 11]]],
  "sort-2d-array": [[32, 32], [[0, 8], [8, 8], [16, 8]], [[0, 8], [16, 8]]],
  "shuffle-1d-array": [[32, 32], [[11, 10]], [[11, 10]]],
  "shuffle-2d-array": [[32, 32], [[11, 10]], [[11, 10]]],
  "remove-duplicates-from-1d-array": [[32, 32], [[0, 8]], [[0, 8]]],
  "search-unsorted-1d-array": [[32, 32], [[0, 8], [8, 8], [16, 8]], [[8, 8]]],
  "search-sorted-1d-array": [[32, 32], [[0, 8], [8, 8]], [[0, 8], [8, 8]]],
  "insert-into-sorted-array": [[32, 32], [[0, 8], [8, 8]], [[0, 8]]],
};
const placed = (block, config) => {
  const { g, id } = Gr.crearNodo(Gr.nuevo(), CAT, block, 100, 100);
  return { d: { ...ED.inicial(), g: config ? Gr.fijarConfig(g, id, config) : g }, id };
};
const nodeOf = (d, id) => d.g.nodos.find((node) => node.id === id);
const spansOf = (node, dir) => MN.terminalPlaces(node, dir, D.caja(node, CTX), CAT).map(([, y, , height]) => [y, height]);

test("every new node goes on the diagram with the size and the terminals LabVIEW gives it", () => {
  const inPalette = INV.entradas.filter(({ id }) => id.startsWith(`${PALETTE}.`)).map(({ bloque }) => bloque);
  for (const [block, [size, inputs, outputs]] of Object.entries(MEASURED)) {
    assert.ok(inPalette.includes(block), `${block} is in the palette`);
    const { d, id } = placed(block);
    const node = nodeOf(d, id);
    const { ancho, alto } = D.caja(node, CTX);
    assert.deepEqual([[ancho, alto], spansOf(node, "in"), spansOf(node, "out")], [size, inputs, outputs], block);
    assert.match(D.contenido(d, CTX, Gr.tipos(d.g, CAT)), /<svg[^>]*>.*<text/s, `${block} has an icon`);
  }
});

test("every one of them keeps a middle that no terminal takes, to grab it by", () => {
  for (const block of Object.keys(MEASURED)) {
    const { d, id } = placed(block);
    const box = D.caja(nodeOf(d, id), CTX);
    const middle = box.x + box.ancho / 2;
    const covering = D.terminales(nodeOf(d, id), CTX).filter(({ zona }) => zona.x < middle + 3 && zona.x + zona.ancho > middle - 3);
    assert.deepEqual(covering.map(({ puerto }) => puerto), [], block);
  }
});

test("the folders Unsorted and Sorted Array, and Matrix greyed, are LabVIEW's", () => {
  assert.deepEqual(labels(PALETTE).slice(-4), ["Remove Duplicates From 1D Array", "Unsorted", "Sorted Array", "Matrix"]);
  assert.deepEqual(labels(`${PALETTE}.unsorted`), ["Search Unsorted 1D Array", "Sort 1D Array"]);
  assert.deepEqual(labels(`${PALETTE}.sorted-array`), ["Search Sorted 1D Array", "Insert Into Sorted Array"]);
  assert.equal(INV.hijos(`${PALETTE}.matrix`).length, 10);
  assert.ok(INV.hijos(`${PALETTE}.matrix`).every(esHueco));
  assert.deepEqual(INV.hijos(PALETTE).filter(esHueco).map(({ id }) => id.split(".").at(-1)), ["thumbtack", "array-to-matrix", "matrix-to-array"]);
});

/** Drags the handle `side` of the node by `dy`. */
function stretched(d, id, side, dy) {
  const pressed = ED.pulsar(d, CTX, { tipo: "asa", nodo: id, lado: side }, { x: 116, y: 100 });
  return ED.soltar(ED.moverA(pressed, CTX, { x: 116, y: 100 + dy }), CTX, { tipo: "fondo" }, { x: 116, y: 100 + dy });
}

test("the greyed functions of Matrix have an icon each, and an input of Interleave with no wire is of DBL, as LabVIEW's", () => {
  for (const { id } of INV.hijos(`${PALETTE}.matrix`)) assert.match(G.FUNCIONES[id.split(".").at(-1)] ?? "", /<svg/, id);
  const { d, id } = placed("interleave-1d-arrays");
  assert.deepEqual(Gr.tipos(d.g, CAT).entradas.get(`${id}.array-0`), { array: "number" });
  assert.ok(INV.entradas.some((entry) => entry.id === "context.interleave-1d-arrays-input.array-palette"));
});

test("the nodes that grow are stretched by a row every 8 px, from below and from above", () => {
  const heights = (block, config, side, dy) => { const { d, id } = placed(block, config); const { y, alto } = D.caja(nodeOf(stretched(d, id, side, dy), id), CTX); return [y, alto]; };
  assert.deepEqual(heights("interleave-1d-arrays", null, "abajo", 17), [100, 33]);
  assert.deepEqual(heights("interleave-1d-arrays", null, "arriba", -16), [84, 33], "its bottom stays");
  assert.deepEqual(heights("decimate-1d-array", null, "abajo", -80), [100, 9], "one row at least");
  assert.deepEqual(heights("reshape-array", null, "abajo", 80), [100, 35], "two dimensions at most in Solder, for now");
});

const menuOn = (d, id, port) => ({ ...d, menu: { raiz: D.menuDe(nodeOf(d, id), port, d.g, false, CAT), nodo: id, puerto: port, x: 5, y: 5 } });
const greyedOf = (d) => [...ED.variantes(d, CTX, INV).desactivados ?? []].map((row) => row.split(".").at(-1));

test("the menus of the nodes that grow add and remove rows, and grey what they cannot do", () => {
  for (const [block, port, rows, key] of [["interleave-1d-arrays", "array-0", ["add-input", "remove-input"], "inputs"], ["decimate-1d-array", "decimated-0", ["add-output", "remove-output"], "outputs"], ["reshape-array", "size-0", ["add-dimension", "remove-dimension"], "dims"]]) {
    const { d, id } = placed(block);
    const menu = menuOn(d, id, port);
    const count = (state) => nodeOf(state, id).config[key];
    const start = CAT.bloque(block).config[key].value;
    const added = ED.orden(menu, `${menu.menu.raiz}.${rows[0]}`, CTX);
    assert.equal(count(added), start + 1, block);
    assert.equal(count(ED.orden(menuOn(added, id, port), `${menu.menu.raiz}.${rows[1]}`, CTX)), start);
    const single = placed(block, { [key]: 1 });
    assert.ok(greyedOf(menuOn(single.d, single.id, port)).includes(rows[1]), `${rows[1]} on the only one`);
  }
  const full = placed("reshape-array", { dims: 2 });
  assert.equal(ED.variantes(menuOn(full.d, full.id, "size-1"), CTX, INV).redirigidos.get("context.reshape-array-size.add-dimension"), "context.array-dimensions-limit", "it says why there are no more");
  const body = placed("reshape-array");
  assert.equal(D.menuDe(nodeOf(body.d, body.id), "array", body.d.g, false, CAT), "context.function", "elsewhere, the menu of any function");
});

test("Cluster Size... says how many elements the cluster has, from 1 to 256", () => {
  const { d, id } = placed("array-to-cluster");
  const opened = ED.orden(menuOn(d, id, null), `${MN.ARRAY_TO_CLUSTER_MENU}.cluster-size`, CTX);
  const dialogOf = (state) => MD.openDialog(state, null);
  assert.equal(dialogOf(opened).dialog.text, "9");
  const type = (dialog, keys) => [...keys].reduce((state, key) => CS.key(state, { key }).dialog, dialog);
  const sizeAfter = (keys) => {
    const intent = CS.key(type(opened.clusterSizeDialog, keys), { key: "Enter" });
    return intent.accept ? CS.apply(d.g, type(opened.clusterSizeDialog, keys)).nodos[0].config["cluster-size"] : intent.dialog.text;
  };
  assert.deepEqual([sizeAfter("3"), sizeAfter("256"), sizeAfter("0"), sizeAfter("300")], [3, 256, 1, "9"], "over 256 it stays open with the size it had");
  assert.deepEqual(CS.key(opened.clusterSizeDialog, { key: "Escape" }), { cancel: true });
  assert.match(CS.view(INV, opened.clusterSizeDialog), /Number of elements in cluster/);
});

test("the file keeps the rows, the size and the shape", () => {
  for (const [block, config] of [["reshape-array", { dims: 2 }], ["interleave-1d-arrays", { inputs: 4 }], ["decimate-1d-array", { outputs: 5 }], ["array-to-cluster", { "cluster-size": 12 }]]) {
    const { d, id } = placed(block, config);
    const text = aTexto(d.g, CAT);
    assert.equal(aTexto(leer(text, CAT), CAT), text);
    assert.deepEqual(leer(text, CAT).nodos[0].config, nodeOf(d, id).config);
  }
  assert.ok(G.growingNodeGlyph("reshape-array", 35).includes("0 0 32 35"));
});
