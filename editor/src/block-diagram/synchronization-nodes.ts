// The native functions of Synchronization as nodes of the Block Diagram: Queue Operations (DT-130), Notifier Operations and
// Occurrences (DT-170). Pure geometry, like file-nodes.mjs: no DOM.
//
// Measured in LabVIEW 2026 Q3 for Linux by VI Scripting (labview-captures/reports/2026-12-27-synchronization-look.md): the size of each
// node and the hot rectangle of each of its terminals, from the node's top left corner. The functions of queues and notifiers
// are 32 x 32, with rows 8 px apart; those of occurrences are smaller and have rectangles of their own.

import type { Catalog } from "../../../core/model/catalog-shapes.ts";
import type { DiagramNode } from "../../../core/model/graph-shapes.ts";

type Side = "left" | "right" | "top" | "bottom";
interface Spot { side: Side; x: number; y: number; width: number; height: number }
interface Size { ancho: number; alto: number }
interface Box extends Size { x: number; y: number }

export const SYNCHRONIZATION_NODE_SIZE = 32;
const ROW_HEIGHT = 8;
const COLUMN_WIDTH = 8;
/** A terminal of the top or the bottom edge takes half the height of the node. */
const HALF_HEIGHT = 16;

/** A terminal on a side of a 32 x 32 node, by its row from the top. */
const left = (row: number): Spot => ({ side: "left", x: 0, y: row * ROW_HEIGHT, width: COLUMN_WIDTH, height: ROW_HEIGHT });
const right = (row: number): Spot => ({ side: "right", x: SYNCHRONIZATION_NODE_SIZE - COLUMN_WIDTH, y: row * ROW_HEIGHT, width: COLUMN_WIDTH, height: ROW_HEIGHT });
/** A terminal on the top or the bottom edge of a 32 x 32 node, by its column from the left. */
const top = (column: number): Spot => ({ side: "top", x: column * COLUMN_WIDTH, y: 0, width: COLUMN_WIDTH, height: HALF_HEIGHT });
const bottom = (column: number): Spot => ({ side: "bottom", x: column * COLUMN_WIDTH, y: HALF_HEIGHT, width: COLUMN_WIDTH, height: HALF_HEIGHT });

const ENQUEUE = { queue: left(0), element: left(1), timeout: left(2), "error-in": left(3), "queue-out": right(0), "timed-out": right(2), "error-out": right(3) };
const DEQUEUE = { queue: left(0), timeout: left(2), "error-in": left(3), "queue-out": right(0), element: right(1), "timed-out": right(2), "error-out": right(3) };
const WAIT = {
  notifier: left(0), "ignore-previous": left(1), timeout: left(2), "error-in": left(3),
  "notifier-out": right(0), notification: right(1), "timed-out": right(2), "error-out": right(3),
};
const WAIT_ON_SEVERAL = {
  notifiers: left(0), "ignore-previous": left(1), timeout: left(2), "error-in": left(3),
  "notifiers-out": right(0), notifications: right(1), "timed-out": right(2), "error-out": right(3),
};

/** Where each terminal is, by the block and the port's name in the catalog. */
const SPOTS: Record<string, Record<string, Spot>> = {
  "obtain-queue": {
    name: left(0), "element-data-type": left(1), "create-if-not-found": left(2), "error-in": left(3), "max-queue-size": top(1),
    "queue-out": right(0), "created-new": right(2), "error-out": right(3),
  },
  "enqueue-element": ENQUEUE,
  "enqueue-element-at-opposite-end": ENQUEUE,
  "lossy-enqueue-element": { queue: left(0), element: left(1), "error-in": left(3), "queue-out": right(0), "overflow-element": right(1), overflow: right(2), "error-out": right(3) },
  "dequeue-element": DEQUEUE,
  "preview-queue-element": DEQUEUE,
  "flush-queue": { queue: left(0), "error-in": left(3), "queue-out": right(0), "remaining-elements": right(1), "error-out": right(3) },
  "get-queue-status": {
    queue: left(0), "return-elements": left(1), "error-in": left(3),
    "max-queue-size": top(1), elements: bottom(1), "queue-name": top(2), "element-count": bottom(2),
    "queue-out": right(0), "pending-remove": right(1), "pending-insert": right(2), "error-out": right(3),
  },
  "release-queue": { queue: left(0), "force-destroy": left(2), "error-in": left(3), "queue-name": right(0), "remaining-elements": right(1), "error-out": right(3) },

  "obtain-notifier": {
    name: left(0), "notification-data-type": left(1), "create-if-not-found": left(2), "error-in": left(3),
    "notifier-out": right(0), "created-new": right(2), "error-out": right(3),
  },
  "send-notification": { notifier: left(0), notification: left(1), "error-in": left(3), "notifier-out": right(0), "error-out": right(3) },
  "wait-on-notification": WAIT,
  "wait-on-notification-with-notifier-history": WAIT,
  "wait-on-notification-from-multiple": WAIT_ON_SEVERAL,
  "wait-on-notification-from-multiple-with-notifier-history": WAIT_ON_SEVERAL,
  "cancel-notification": { notifier: left(0), "error-in": left(3), "notifier-out": right(0), "canceled-notification": right(1), "error-out": right(3) },
  "get-notifier-status": {
    notifier: left(0), "error-in": left(3),
    "notifier-name": top(2), "notifier-out": right(0), "current-notification": right(1), waiting: right(2), "error-out": right(3),
  },
  "release-notifier": { notifier: left(0), "force-destroy": left(2), "error-in": left(3), "notifier-name": right(0), "last-notification": right(1), "error-out": right(3) },

  "generate-occurrence": { occurrence: { side: "right", x: 0, y: 0, width: 16, height: 16 } },
  "set-occurrence": { occurrence: { side: "left", x: 0, y: 0, width: 16, height: 21 } },
  "wait-on-occurrence": {
    "ms-timeout": { side: "left", x: 0, y: 0, width: 10, height: 5 },
    occurrence: { side: "left", x: 0, y: 5, width: 10, height: 10 },
    "ignore-previous": { side: "left", x: 0, y: 15, width: 10, height: 6 },
    "timed-out": { side: "right", x: 10, y: 0, width: 6, height: 21 },
  },
};

/** The nodes that are not 32 x 32. */
const SMALL_SIZES: Record<string, Size> = {
  "generate-occurrence": { ancho: 16, alto: 16 },
  "set-occurrence": { ancho: 16, alto: 21 },
  "wait-on-occurrence": { ancho: 16, alto: 21 },
};

export const SYNCHRONIZATION_BLOCKS = Object.keys(SPOTS);

export const isSynchronizationNode = (node: DiagramNode | undefined): boolean => node !== undefined && node.tipo in SPOTS;

export const synchronizationSize = (block: string): Size => SMALL_SIZES[block] ?? { ancho: SYNCHRONIZATION_NODE_SIZE, alto: SYNCHRONIZATION_NODE_SIZE };

/** Where the wire of a terminal ends: on its edge of the node, at the middle of its rectangle. */
function pinOf(spot: Spot, size: Size): { x: number; y: number } {
  if (spot.side === "left" || spot.side === "right") return { x: spot.side === "left" ? 0 : size.ancho - 1, y: spot.y + Math.floor(spot.height / 2) };
  return { x: spot.x + spot.width / 2, y: spot.side === "top" ? 0 : size.alto - 1 };
}

/** The terminals of the node as the editor wants them (see `terminales` in diagram-view.mjs), in the order of the catalog. */
export function synchronizationTerminals(node: DiagramNode, box: Box, cat: Catalog) {
  const { in: inputs, out: outputs } = cat.puertos(node);
  const placed = (port: { name: string; label?: string }, dir: "in" | "out") => {
    const spot = SPOTS[node.tipo]![port.name]!;
    const pin = pinOf(spot, box);
    const [x, y] = [box.x + pin.x, box.y + pin.y];
    const isVertical = spot.side === "top" || spot.side === "bottom";
    const zona = { x: box.x + spot.x, y: box.y + spot.y, ancho: spot.width, alto: spot.height };
    return { puerto: port.name, etiqueta: port.label ?? port.name, dir, ...(isVertical && { lado: spot.side }), x, y, zona, centro: { x, y } };
  };
  return [...inputs.map((port) => placed(port, "in")), ...outputs.map((port) => placed(port, "out"))];
}
