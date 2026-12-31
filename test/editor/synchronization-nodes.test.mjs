// The nodes of Queue Operations, Notifier Operations and Occurrences on the Block Diagram (DT-130, DT-170): the size of each and the
// hot rectangle of each terminal, as VI Scripting gives them in LabVIEW 2026 Q3 (labview-captures/reports/2026-12-27-synchronization-look.md,
// local evidence, never committed).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import { SYNCHRONIZATION_BLOCKS } from "../../editor/src/block-diagram/synchronization-nodes.ts";
import * as G from "../../editor/src/common/glyphs.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",", undefined, "windows");
const placed = (block) => Gr.crearNodo(Gr.nuevo(), CAT, block, 100, 60).g.nodos[0];

/** Each terminal's rectangle from the corner of its node, as measured: x, y, width, height. */
const row = (side, index) => [side === "in" ? 0 : 24, index * 8, 8, 8];
const rows = (side, ports) => Object.fromEntries(Object.entries(ports).map(([port, index]) => [port, row(side, index)]));
const ENQUEUE = { ...rows("in", { queue: 0, element: 1, timeout: 2, "error-in": 3 }), ...rows("out", { "queue-out": 0, "timed-out": 2, "error-out": 3 }) };
const DEQUEUE = { ...rows("in", { queue: 0, timeout: 2, "error-in": 3 }), ...rows("out", { "queue-out": 0, element: 1, "timed-out": 2, "error-out": 3 }) };
const WAIT = { ...rows("in", { notifier: 0, "ignore-previous": 1, timeout: 2, "error-in": 3 }), ...rows("out", { "notifier-out": 0, notification: 1, "timed-out": 2, "error-out": 3 }) };
const WAIT_ON_SEVERAL = { ...rows("in", { notifiers: 0, "ignore-previous": 1, timeout: 2, "error-in": 3 }), ...rows("out", { "notifiers-out": 0, notifications: 1, "timed-out": 2, "error-out": 3 }) };
const MEASURED = {
  "obtain-queue": { ...rows("in", { name: 0, "element-data-type": 1, "create-if-not-found": 2, "error-in": 3 }), "max-queue-size": [8, 0, 8, 16], ...rows("out", { "queue-out": 0, "created-new": 2, "error-out": 3 }) },
  "enqueue-element": ENQUEUE,
  "enqueue-element-at-opposite-end": ENQUEUE,
  "lossy-enqueue-element": { ...rows("in", { queue: 0, element: 1, "error-in": 3 }), ...rows("out", { "queue-out": 0, "overflow-element": 1, overflow: 2, "error-out": 3 }) },
  "dequeue-element": DEQUEUE,
  "preview-queue-element": DEQUEUE,
  "flush-queue": { ...rows("in", { queue: 0, "error-in": 3 }), ...rows("out", { "queue-out": 0, "remaining-elements": 1, "error-out": 3 }) },
  "get-queue-status": {
    ...rows("in", { queue: 0, "return-elements": 1, "error-in": 3 }),
    "max-queue-size": [8, 0, 8, 16], elements: [8, 16, 8, 16], "queue-name": [16, 0, 8, 16], "element-count": [16, 16, 8, 16],
    ...rows("out", { "queue-out": 0, "pending-remove": 1, "pending-insert": 2, "error-out": 3 }),
  },
  "release-queue": { ...rows("in", { queue: 0, "force-destroy": 2, "error-in": 3 }), ...rows("out", { "queue-name": 0, "remaining-elements": 1, "error-out": 3 }) },
  "obtain-notifier": { ...rows("in", { name: 0, "notification-data-type": 1, "create-if-not-found": 2, "error-in": 3 }), ...rows("out", { "notifier-out": 0, "created-new": 2, "error-out": 3 }) },
  "send-notification": { ...rows("in", { notifier: 0, notification: 1, "error-in": 3 }), ...rows("out", { "notifier-out": 0, "error-out": 3 }) },
  "wait-on-notification": WAIT,
  "wait-on-notification-with-notifier-history": WAIT,
  "wait-on-notification-from-multiple": WAIT_ON_SEVERAL,
  "wait-on-notification-from-multiple-with-notifier-history": WAIT_ON_SEVERAL,
  "cancel-notification": { ...rows("in", { notifier: 0, "error-in": 3 }), ...rows("out", { "notifier-out": 0, "canceled-notification": 1, "error-out": 3 }) },
  "get-notifier-status": { ...rows("in", { notifier: 0, "error-in": 3 }), "notifier-name": [16, 0, 8, 16], ...rows("out", { "notifier-out": 0, "current-notification": 1, waiting: 2, "error-out": 3 }) },
  "release-notifier": { ...rows("in", { notifier: 0, "force-destroy": 2, "error-in": 3 }), ...rows("out", { "notifier-name": 0, "last-notification": 1, "error-out": 3 }) },
  "generate-occurrence": { occurrence: [0, 0, 16, 16] },
  "set-occurrence": { occurrence: [0, 0, 16, 21] },
  "wait-on-occurrence": { "ignore-previous": [0, 15, 10, 6], occurrence: [0, 5, 10, 10], "ms-timeout": [0, 0, 10, 5], "timed-out": [10, 0, 6, 21] },
};
const SIZES = { "generate-occurrence": [16, 16], "set-occurrence": [16, 21], "wait-on-occurrence": [16, 21] };

test("each node has LabVIEW's size, and each of its terminals LabVIEW's place", () => {
  assert.deepEqual([...SYNCHRONIZATION_BLOCKS].sort(), Object.keys(MEASURED).sort());
  for (const [block, expected] of Object.entries(MEASURED)) {
    const node = placed(block);
    const box = D.caja(node, CTX);
    assert.deepEqual([box.ancho, box.alto], SIZES[block] ?? [32, 32], `${block}: its size`);
    const found = Object.fromEntries(D.terminales(node, CTX).map(({ puerto, zona }) => [puerto, [zona.x - node.x, zona.y - node.y, zona.ancho, zona.alto]]));
    assert.deepEqual(found, expected, `${block}: its terminals`);
  }
});

test("a wire ends on the edge its terminal is on, inside the terminal's rectangle", () => {
  for (const block of SYNCHRONIZATION_BLOCKS) {
    const node = placed(block);
    const box = D.caja(node, CTX);
    for (const { puerto, dir, lado, x, y, zona } of D.terminales(node, CTX)) {
      const edge = { top: [y, box.y], bottom: [y, box.y + box.alto - 1] }[lado] ?? [x, dir === "in" ? box.x : box.x + box.ancho - 1];
      assert.equal(edge[0], edge[1], `${block}.${puerto}: on its edge`);
      assert.ok(x >= zona.x && x < zona.x + zona.ancho && y >= zona.y && y < zona.y + zona.alto, `${block}.${puerto}: inside its rectangle`);
    }
  }
});

test("each function has a drawing of its own, the size of its node", () => {
  for (const block of SYNCHRONIZATION_BLOCKS) {
    assert.ok(G.FUNCIONES[block] && G.CAJAS[block], `${block} has its icon and box`);
    assert.deepEqual(G.TAMANOS[block], SIZES[block] ?? [32, 32], `${block}: the icon fills the node`);
  }
  assert.equal(new Set(SYNCHRONIZATION_BLOCKS.map((block) => G.FUNCIONES[block])).size, SYNCHRONIZATION_BLOCKS.length);
});
