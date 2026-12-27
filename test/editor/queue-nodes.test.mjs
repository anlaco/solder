// The Queue Operations functions in the editor (DT-130): Functions ▸ Programming ▸ Synchronization ▸ Queue Operations with its nine
// functions. Measured: the palette's names and places (labview-captures/reports/2026-12-10-queue-terminals.md, local evidence, never
// committed). Where each terminal is, in synchronization-nodes.test.mjs. The drawings are ours.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as G from "../../editor/src/common/glyphs.mjs";
import { esHueco, ultimo } from "../../editor/src/common/labview-inventory.mjs";
import { clic, inicial, paletaNueva } from "../../editor/src/window/window-state.mjs";
import { celdasSubpaleta, subpaletas } from "../../editor/src/window/window-view.mjs";
import { CAT, INV } from "../helpers.mjs";

const QUEUE_NODE_BLOCKS = [
  "obtain-queue", "enqueue-element", "enqueue-element-at-opposite-end", "lossy-enqueue-element", "dequeue-element",
  "preview-queue-element", "flush-queue", "get-queue-status", "release-queue",
];

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",", undefined, "windows");
const AQUI = { x: 10, y: 20 };
const SYNC = "palette.functions.programming.synchronization";
const QUEUES = `${SYNC}.queue-operations`;
const cells = (id) => celdasSubpaleta(INV, id).sitios.filter((s) => ultimo(s.e.id) !== "thumbtack").map((s) => [s.fila + 1, s.columna + 1, s.e.etiqueta]);

test("the Synchronization palette opens and holds Queue Operations in its first row, second column", () => {
  assert.equal(INV.entrada(SYNC).estado, "built");
  assert.deepEqual(cells(SYNC)[1], [1, 2, "Queue Operations"]);
  let state = { ...inicial(), paleta: paletaNueva("palette.functions", 40, 30) };
  const chain = [SYNC, QUEUES];
  chain.forEach((id, level) => { state = clic(state, INV, id, AQUI, level); });
  assert.deepEqual(state.paleta.cascada.map((c) => c.id), chain, "each folder opens inside the other");
  assert.match(subpaletas(INV, state.paleta), /data-id="palette\.functions\.programming\.synchronization\.queue-operations\.flush-queue"/);
  assert.ok(G.SUBPALETAS["queue-operations"], "its folder has an icon");
});

test("the Queue Operations palette has LabVIEW's two rows of five and four, with the names that were measured", () => {
  assert.equal(celdasSubpaleta(INV, QUEUES).columnas, 5);
  assert.deepEqual(cells(QUEUES), [
    [1, 1, "Obtain Queue"], [1, 2, "Enqueue Element"], [1, 3, "Preview Queue Element"], [1, 4, "Get Queue Status"], [1, 5, "Release Queue"],
    [2, 1, "Lossy Enqueue Element"], [2, 2, "Enqueue Element At Opposite End"], [2, 3, "Dequeue Element"], [2, 4, "Flush Queue"],
  ]);
  // The thumbtack waits for pinned palettes, like everywhere else.
  assert.ok(esHueco(INV.entrada(`${QUEUES}.thumbtack`)));
});

test("the nine queue functions are placed from the Queue Operations palette", () => {
  assert.equal(QUEUE_NODE_BLOCKS.length, 9);
  for (const entry of INV.hijos(QUEUES).filter((e) => ultimo(e.id) !== "thumbtack")) {
    const block = ultimo(entry.id);
    assert.equal(entry.estado, "built", entry.id);
    assert.equal(entry.bloque, block, entry.id);
    assert.ok(QUEUE_NODE_BLOCKS.includes(block), block);
    assert.equal(CAT.bloque(block).cat, "queue", `${block} is in the catalog's queue category`);
    assert.ok(G.FUNCIONES[block] && G.CAJAS[block], `${block} has its icon and box`);
    let d = ED.coger(ED.inicial(), entry.bloque);
    d = ED.pulsar(ED.moverA(d, CTX, { x: 100, y: 100 }), CTX, { tipo: "fondo" }, { x: 100, y: 100 });
    assert.equal(d.g.nodos[0].tipo, block);
    Gr.tipos(d.g, CAT); // it resolves with nothing wired
  }
  assert.equal(new Set(QUEUE_NODE_BLOCKS.map((block) => G.FUNCIONES[block])).size, 9, "each function has its own drawing");
});

test("a queue wire joins the Queue Out of one node to the Queue of the next", () => {
  let { g, id } = Gr.crearNodo(Gr.nuevo(), CAT, "obtain-queue", 40, 40);
  const enqueue = Gr.crearNodo(g, CAT, "enqueue-element", 200, 40);
  const wired = Gr.conectar(enqueue.g, CAT, { nodo: id, puerto: "queue-out", dir: "out" }, { nodo: enqueue.id, puerto: "queue", dir: "in" });
  assert.equal(wired.motivo, undefined);
  const html = D.contenido({ ...ED.inicial(), g: wired.g }, CTX, Gr.tipos(wired.g, CAT));
  assert.match(html, /<svg/, "both nodes are drawn");
});
