// The Queue Operations functions as nodes of the Block Diagram (DT-130): Obtain Queue, Enqueue Element, Enqueue Element At
// Opposite End, Lossy Enqueue Element, Dequeue Element, Preview Queue Element, Flush Queue, Get Queue Status and Release Queue.
//
// Measured in LabVIEW 2026 Q3 (labview-captures/reports/2026-12-10-queue-terminals.md §2, §4): every node is 32 x 32, icon form,
// not resizable; the inputs are on the left and the outputs on the right, in the order of the catalog's ports, which is the order
// of the Context Help index.
//
// NOT measured: the exact connector pane geometry. Each side is therefore a grid of equal rows, evenly used, in the spirit of the
// 4-2-2-4 pattern: up to four terminals take 8 px rows (as the file nodes' do), more of them (Get Queue Status has eight outputs)
// share the height in equal rows. Unverified: which row of the pane each terminal really uses.
//
// Pure geometry, like file-nodes.mjs: no DOM.

export const QUEUE_NODE_SIZE = 32;
/** The rows of a side while it has few terminals, as the 4-2-2-4 pattern's outer columns have four. */
const MINIMUM_ROWS = 4;
/** How far a terminal's hot rectangle reaches into the node. */
const ZONE_WIDTH = 8;
/** The right edge's outline pixel, where the wire of an output attaches. */
const RIGHT_PIN_X = QUEUE_NODE_SIZE - 1;

/** The blocks of the nine functions. */
export const QUEUE_NODE_BLOCKS = [
  "obtain-queue", "enqueue-element", "enqueue-element-at-opposite-end", "lossy-enqueue-element", "dequeue-element",
  "preview-queue-element", "flush-queue", "get-queue-status", "release-queue",
];

export const isQueueNode = (node) => QUEUE_NODE_BLOCKS.includes(node?.tipo);

/** The size of the node, the same for the nine. */
export const queueNodeSize = () => ({ ancho: QUEUE_NODE_SIZE, alto: QUEUE_NODE_SIZE });

/** The rows, from 0, that `count` terminals take on a side of `rows` rows: the first and the last at the ends, the rest spread evenly. */
export function usedRows(count, rows) {
  if (count === 1) return [1];
  return Array.from({ length: count }, (_, index) => Math.round((index * (rows - 1)) / (count - 1)));
}

/** The terminals of one side, top to bottom. */
function sideTerminals(ports, dir, box) {
  const rows = Math.max(MINIMUM_ROWS, ports.length);
  const rowHeight = QUEUE_NODE_SIZE / rows;
  const used = usedRows(ports.length, rows);
  return ports.map((port, index) => {
    const zoneY = box.y + used[index] * rowHeight;
    const x = box.x + (dir === "in" ? 0 : RIGHT_PIN_X);
    const y = zoneY + rowHeight / 2;
    const zoneX = box.x + (dir === "in" ? 0 : QUEUE_NODE_SIZE - ZONE_WIDTH);
    return { puerto: port.name, etiqueta: port.label ?? port.name, dir, x, y, zona: { x: zoneX, y: zoneY, ancho: ZONE_WIDTH, alto: rowHeight }, centro: { x, y } };
  });
}

/** The terminals of the node as the editor wants them (see `terminales` in diagram-view.mjs), in the order of the catalog. */
export function queueNodeTerminals(node, box, cat) {
  const { in: inputs, out: outputs } = cat.puertos(node);
  return [...sideTerminals(inputs, "in", box), ...sideTerminals(outputs, "out", box)];
}
