// The drawings of the Queue Operations functions (DT-130): nine 32 x 32 icons and the folder's. They are ours, after what each
// function does, never NI's: a queue is a row of cells, and each icon adds what the function does to it. The measured facts are only
// the size and the palette (labview-captures/reports/2026-12-10-queue-terminals.md); the drawings are unverified against LabVIEW's.
//
// The primitives of glyphs.mjs come in as a parameter, so that this file does not import it back.

import { SYNCHRONIZATION_NODE_SIZE } from "../block-diagram/synchronization-nodes.ts";

const CELL_WIDTH = 6;
const CELL_HEIGHT = 8;
const STROKE = 1;

/**
 * @param {object} draw the primitives of glyphs.mjs: svg, linea, caja, poligono, texto, and the colours ink, paper, nodeFill, nodeBorder.
 * @returns {{ functions: Record<string, string>, folder: string }} the icons by block id, and the folder's.
 */
export function queueGlyphs({ svg, linea, caja, poligono, texto, ink, paper, nodeFill, nodeBorder }) {
  const frame = caja(0.5, 0.5, SYNCHRONIZATION_NODE_SIZE - 0.5, SYNCHRONIZATION_NODE_SIZE - 0.5, nodeFill, STROKE, nodeBorder);
  const icon = (body) => svg(frame + body, `0 0 ${SYNCHRONIZATION_NODE_SIZE} ${SYNCHRONIZATION_NODE_SIZE}`);

  /** `count` cells of a queue in a row, the first at (x, y). */
  const cells = (x, y, count) =>
    Array.from({ length: count }, (_, index) => caja(x + index * CELL_WIDTH, y, x + (index + 1) * CELL_WIDTH, y + CELL_HEIGHT, paper, STROKE, ink)).join("");
  /** An arrow from (x0, y0) to the tip (x1, y1), horizontal or vertical. */
  const arrow = (x0, y0, x1, y1) => {
    const [dx, dy] = [Math.sign(x1 - x0), Math.sign(y1 - y0)];
    const [baseX, baseY] = [x1 - dx * 3, y1 - dy * 3];
    const head = dx ? [[baseX, baseY - 2.5], [baseX, baseY + 2.5], [x1, y1]] : [[baseX - 2.5, baseY], [baseX + 2.5, baseY], [x1, y1]];
    return linea(x0, y0, baseX, baseY, STROKE + 0.4) + poligono(head, ink);
  };

  const burst = (cx, cy) =>
    Array.from({ length: 8 }, (_, k) => {
      const angle = (k * Math.PI) / 4;
      const [inner, outer] = k % 2 ? [2, 5] : [2, 7];
      return linea(cx + inner * Math.cos(angle), cy + inner * Math.sin(angle), cx + outer * Math.cos(angle), cy + outer * Math.sin(angle), 1.3);
    }).join("");
  const magnifier = (cx, cy) =>
    `<circle cx="${cx}" cy="${cy}" r="5" fill="${paper}" stroke="${ink}" stroke-width="1.4"/>` + linea(cx + 3.6, cy + 3.6, cx + 9, cy + 9, 2);
  const trashCan = () =>
    linea(7, 8.5, 25, 8.5, 1.6) + linea(13, 6, 19, 6, 1.4) +
    poligono([[9, 10], [23, 10], [21.5, 26.5], [10.5, 26.5]], paper, ink, 1.2) +
    [13, 16, 19].map((x) => linea(x, 13, x, 23.5, 1)).join("");
  const bentArrow = () => linea(28, 6, 8, 6, 1.4) + arrow(8, 6, 8, 18);

  const queueRow = 20;
  const functions = {
    "obtain-queue": icon(burst(16, 10) + cells(4, queueRow, 4)),
    "enqueue-element": icon(arrow(2, 16, 10, 16) + cells(10, 12, 3)),
    "preview-queue-element": icon(magnifier(12, 10) + cells(4, queueRow, 4)),
    "get-queue-status": icon(texto(16, 16.5, "?", 24, ink, 700)),
    "release-queue": icon(linea(8, 8, 24, 24, 3) + linea(24, 8, 8, 24, 3)),
    "lossy-enqueue-element": icon(arrow(2, 8, 10, 8) + cells(10, 4, 3) + arrow(25, 13, 25, 20) + caja(22, 21, 28, 29, paper, STROKE, ink)),
    "enqueue-element-at-opposite-end": icon(bentArrow() + cells(4, queueRow, 4)),
    "dequeue-element": icon(cells(1, 12, 3) + arrow(19, 16, 24, 16) + caja(24.5, 12, 30.5, 20, paper, STROKE, ink)),
    "flush-queue": icon(trashCan()),
  };
  const folder = svg(caja(1.5, 2.5, 14.5, 13.5, nodeFill, 1, nodeBorder) + [0, 1, 2].map((i) => caja(3 + i * 3.4, 6, 6.4 + i * 3.4, 10, paper, 0.7, ink)).join(""));
  return { functions, folder };
}
