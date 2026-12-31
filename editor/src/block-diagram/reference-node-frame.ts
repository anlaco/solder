// The frame that the Property Node (DT-072) and the Invoke Node (DT-184) share, as LabVIEW draws them alike: a border, a cream header with
// the error glyph at both ends, and rows of 16 px. A node linked to a panel object has a low header with a bar of its type's colour; one
// with a reference has a tall one, with the glyph of the reference over the error's.
//
// Measured at 1:1 in LabVIEW 2026 Q3: labview-captures/property-node-panel/v3_z.png, visa-property-node/dz.png and, for the Invoke Node,
// reports/2026-12-31-invoke-node-look.md Q1 and Q4. The glyphs are drawn anew. Pure geometry and drawing: no DOM.

const FRAME = 1;
/** The cream inside of the header: 8 px on a linked node, 17 on one with a reference (18 with the frame above). */
const LINKED_HEADER = 8;
const REFERENCE_HEADER = 17;
export const ROW_PITCH = 16;
export const ROW_INSIDE = ROW_PITCH - 1;

/** The frame (#4c4c3d) and the header (#ffffcc) are the nodes' colours of the theme (Old School: LabVIEW's). */
export const FRAME_COLOR = "var(--format-node-border)";
const HEADER_COLOR = "var(--node-fill)";
const ROW_COLOR = "#ffffff";

/** The top of the first row: the frame, the header and the line under it. */
export const headerHeight = (linked: boolean): number => FRAME + (linked ? LINKED_HEADER : REFERENCE_HEADER) + FRAME;
export const rowTopOf = (linked: boolean, row: number): number => headerHeight(linked) + ROW_PITCH * row;

/** Where the header's terminals take their wires, from the node's top (unverified: the middle of their glyphs). */
const LINKED_ERROR_Y = 5;
const REFERENCE_Y = 4;
const ERROR_Y = 13;
/** A row's wire leaves this far under the row's top inside pixel (y 309 for the row starting at 302). */
export const WIRE_BELOW_ROW_TOP = 7;
/** The square clicked to wire a header terminal. */
export const TERMINAL_ZONE = 8;

/** The height of a header terminal's wire, or undefined for a row's terminal. */
export function headerTerminalY(linked: boolean, portName: string): number | undefined {
  if (portName === "reference" || portName === "reference-out") return REFERENCE_Y;
  if (portName === "error-in" || portName === "error-out") return linked ? LINKED_ERROR_Y : ERROR_Y;
  return undefined;
}

export const escapeText = (text: string): string => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Draws a small picture given as rows of `#` (drawn anew, not NI's bitmaps) as one path of 1 px squares. */
export function pixels(rows: readonly string[], x0: number, y0: number, color: string): string {
  let path = "";
  rows.forEach((line, y) => [...line].forEach((cell, x) => { if (cell === "#") path += `M${x0 + x} ${y0 + y}h1v1h-1z`; }));
  return `<path d="${path}" fill="${color}"/>`;
}

/** The error glyph, a question mark and an exclamation mark, 5 x 6 (read on v3_z.png at x 4..8, y 2..7). */
export const ERROR_GLYPH = ["##.##", ".#.##", "##.##", "#..##", ".....", "#..##"];
/** The reference glyph: a sheet with a folded corner, 5 x 6 (dz.png). */
const REFERENCE_GLYPH = ["###..", "#.##.", "#.###", "#...#", "#...#", "#####"];
/** Where the glyphs sit: x 4 and 8 px in from the right edge; the reference at y 2 and the error under it, or at y 2 alone. */
const GLYPH_SPOT = { left: 4, fromRight: 8, top: 2, errorUnderReference: 11 };

/**
 * The bar of a linked node: 12 x 5 px at x 13 on a 38 px node, so 26 px narrower than it, on a white backing as wide and
 * the header's whole height (y 1..8, v3_z.png).
 */
export const BAR = { x: 13, y: 2, height: 5, narrower: 26 };
const BAR_BACKING = { y: 1, height: 8, color: "#ffffff" };

/** The header of a node linked to a panel object whose type is drawn in `barColor`. */
export function linkedHeader(width: number, barColor: string): string {
  const barWidth = Math.max(0, width - BAR.narrower);
  return (
    pixels(ERROR_GLYPH, GLYPH_SPOT.left, GLYPH_SPOT.top, FRAME_COLOR) +
    `<rect x="${BAR.x}" y="${BAR_BACKING.y}" width="${barWidth}" height="${BAR_BACKING.height}" fill="${BAR_BACKING.color}"/>` +
    `<rect x="${BAR.x}" y="${BAR.y}" width="${barWidth}" height="${BAR.height}" fill="${barColor}"/>` +
    pixels(ERROR_GLYPH, width - GLYPH_SPOT.fromRight, GLYPH_SPOT.top, FRAME_COLOR)
  );
}

/** The header of a node with a reference; `middle` is what goes between its glyphs. */
export function referenceHeader(width: number, middle: string): string {
  const end = (x: number): string => pixels(REFERENCE_GLYPH, x, GLYPH_SPOT.top, FRAME_COLOR) + pixels(ERROR_GLYPH, x, GLYPH_SPOT.errorUnderReference, FRAME_COLOR);
  return end(GLYPH_SPOT.left) + middle + end(width - GLYPH_SPOT.fromRight);
}

/** The line over a row whose inside starts at `top`. */
export const rowLine = (top: number, width: number): string => `<line x1="1" y1="${top - 0.5}" x2="${width - 1}" y2="${top - 0.5}" stroke="${FRAME_COLOR}"/>`;
/** The text of a row, centred. */
export const rowText = (top: number, width: number, color: string, text: string): string =>
  `<text class="nombre-propiedad" x="${width / 2}" y="${top + ROW_INSIDE / 2}" fill="${color}">${escapeText(text)}</text>`;

/** The whole node: the border, the header's colour, and over them what each kind of node puts. */
export function nodeFrame({ ancho, alto }: { ancho: number; alto: number }, linked: boolean, header: string, rows: string): string {
  return (
    `<svg class="formato" viewBox="0 0 ${ancho} ${alto}">` +
    `<rect x="0.5" y="0.5" width="${ancho - 1}" height="${alto - 1}" fill="${ROW_COLOR}" stroke="${FRAME_COLOR}" stroke-width="1"/>` +
    `<rect x="1" y="1" width="${ancho - 2}" height="${headerHeight(linked) - 2}" fill="${HEADER_COLOR}"/>` +
    `<g shape-rendering="crispEdges">${header}${rows}</g></svg>`
  );
}

/** The strip of each of `count` rows, whose right-click is the row's menu; coordinates relative to the node. */
export function rowStrips(nodeId: string, width: number, linked: boolean, count: number): string {
  return Array.from({ length: count }, (_, row) => `<div class="fila-propiedad" data-nodo="${nodeId}" data-fila-propiedad="${row}" style="left:1px;top:${rowTopOf(linked, row)}px;width:${width - 2}px;height:${ROW_INSIDE}px"></div>`).join("");
}
