// Functions ▸ Programming ▸ Synchronization and its folders, and Controls ▸ Modern ▸ Refnum (DT-170): the cells and names of LabVIEW
// 2026 Q3 (labview-captures/reports/2026-12-27-synchronization-look.md §1, §7, local evidence, never committed).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import { SYNCHRONIZATION_BLOCKS } from "../../editor/src/block-diagram/synchronization-nodes.ts";
import * as G from "../../editor/src/common/glyphs.mjs";
import { esHueco, ultimo } from "../../editor/src/common/labview-inventory.mjs";
import * as FP from "../../editor/src/front-panel/front-panel.mjs";
import { celdasSubpaleta } from "../../editor/src/window/window-view.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",", undefined, "windows");
const SYNC = "palette.functions.programming.synchronization";
const NOTIFIERS = `${SYNC}.notifier-operations`;
const ADVANCED = `${NOTIFIERS}.advanced-notifier-waiting`;
const OCCURRENCES = `${SYNC}.occurrences`;
const REFNUMS = "palette.controls.modern.refnum";
const cells = (id) => celdasSubpaleta(INV, id).sitios.filter(({ e }) => ultimo(e.id) !== "thumbtack").map(({ fila, columna, e }) => [fila + 1, columna + 1, e.etiqueta]);

test("Synchronization and its folders have LabVIEW's cells", () => {
  assert.deepEqual(cells(SYNC), [
    [1, 1, "Notifier Operations"], [1, 2, "Queue Operations"], [1, 3, "Semaphore"], [1, 4, "Rendezvous"], [1, 5, "Occurrences"],
    [2, 1, "First Call?"], [2, 2, "Synchronize Data Flow.vim"],
  ]);
  assert.deepEqual(cells(NOTIFIERS), [
    [1, 1, "Obtain Notifier"], [1, 2, "Send Notification"], [1, 3, "Cancel Notification"], [1, 4, "Get Notifier Status"], [1, 5, "Release Notifier"],
    [2, 3, "Wait on Notification"], [2, 4, "Wait on Notification from Multiple"], [2, 5, "Advanced Notifier Waiting"],
  ]);
  assert.deepEqual(cells(ADVANCED), [[1, 1, "Wait on Notification with Notifier History"], [1, 2, "Wait on Notification from Multiple with Notifier History"]]);
  assert.deepEqual(cells(OCCURRENCES), [[1, 1, "Generate Occurrence"], [1, 2, "Wait on Occurrence"], [1, 3, "Set Occurrence"]]);
  for (const id of ["semaphore", "rendezvous", "first-call", "synchronize-data-flow-vim"]) assert.ok(esHueco(INV.entrada(`${SYNC}.${id}`)), `${id} is not done, and is greyed`);
  for (const folder of [SYNC, NOTIFIERS]) for (const { id } of INV.hijos(folder)) assert.ok(ultimo(id) === "thumbtack" || G.SUBPALETAS[ultimo(id)] || G.FUNCIONES[ultimo(id)], `${id} has an icon`);
});

test("the functions of notifiers and occurrences are placed from their palettes", () => {
  const entries = [NOTIFIERS, ADVANCED, OCCURRENCES].flatMap((id) => INV.hijos(id)).filter((entry) => entry.bloque);
  assert.deepEqual(entries.map((entry) => entry.bloque).sort(), SYNCHRONIZATION_BLOCKS.filter((block) => /notif|occurrence/.test(block)).sort());
  for (const entry of entries) {
    let d = ED.coger(ED.inicial(), entry.bloque);
    d = ED.pulsar(ED.moverA(d, CTX, { x: 100, y: 100 }), CTX, { tipo: "fondo" }, { x: 100, y: 100 });
    assert.equal(d.g.nodos[0].tipo, entry.bloque);
    assert.match(D.contenido(d, CTX, Gr.tipos(d.g, CAT)), /<svg/, `${entry.bloque} is drawn`);
  }
});

test("the Occurrence Refnum is placed from Controls Modern Refnum", () => {
  assert.deepEqual(cells(REFNUMS).map(([row, column]) => [row, column]), [[1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [2, 1], [2, 2], [2, 3], [2, 5], [3, 1], [3, 2], [3, 3], [3, 5]]);
  const done = INV.hijos(REFNUMS).filter((entry) => entry.bloque);
  assert.deepEqual(done.map((entry) => entry.etiqueta), ["OVI Refnum", "Occurrence Refnum"]);
  for (const { id } of INV.hijos(REFNUMS)) assert.ok(ultimo(id) === "thumbtack" || G.CONTROLES[ultimo(id)], `${id} has an icon`);
  const { bloque, config } = done.at(-1);
  let p = FP.coger(FP.inicial(Gr.nuevo()), bloque, config);
  p = FP.pulsar(FP.moverA(p, CTX, { x: 80, y: 80 }), CTX, { tipo: "fondo" }, { x: 80, y: 80 });
  const [placed] = p.g.nodos;
  assert.deepEqual([placed.tipo, placed.config.type, placed.label.text], ["refnum-control", { refnum: "Occurrence" }, "Occurrence Refnum"]);
});
