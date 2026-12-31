// The pictures of a Listbox, a Multicolumn Listbox and a Table (DT-186): in the Controls palette, on a 48-pixel tile, and on their terminals.
// Drawn anew after what LabVIEW's show (labview-captures/reports/2026-12-31-panel-lists.md, part 1): rows of a list with one chosen and a
// bar at the right, the same in a grid, and a grid of letters.

import { listClassOf } from "../../../core/model/list-controls.ts";

const PAPER = "#ffffff";
const EDGE = "#6a6a6a";
const TEXT = "#8a8a8a";
const CHOSEN = "#a6e6ff";
const BAR = "#c8c8c8";
const LETTERS = ["A", "B", "C", "·", "·", "·", "X", "Y", "Z"];

const rect = (x: number, y: number, width: number, height: number, fill: string, stroke = "") => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"${stroke && ` stroke="${stroke}" stroke-width="1"`}/>`;
const vertical = (x: number, y: number, height: number) => `<path d="M${x} ${y}v${height}" stroke="${EDGE}" stroke-width="0.8"/>`;
const horizontal = (x: number, y: number, width: number) => `<path d="M${x} ${y}h${width}" stroke="${EDGE}" stroke-width="0.8"/>`;
const thirds = [1, 2];

/** The picture of the block inside the box `width` by `height` at (x, y). */
function drawing(tipo: string, x: number, y: number, width: number, height: number): string {
  const frame = rect(x, y, width, height, PAPER, EDGE);
  if (listClassOf(tipo) === "Table") {
    const letter = (text: string, place: number) => `<text x="${x + (width * ((place % 3) + 0.5)) / 3}" y="${y + (height * (Math.floor(place / 3) + 0.5)) / 3}" font-size="${height / 3.6}" fill="#000000" text-anchor="middle" dominant-baseline="central" font-family="sans-serif">${text}</text>`;
    return frame + thirds.map((part) => vertical(x + (width * part) / 3, y, height) + horizontal(x, y + (height * part) / 3, width)).join("") + LETTERS.map(letter).join("");
  }
  const bar = Math.max(3, width / 8);
  const rowHeight = height / 5;
  const rows = Array.from({ length: 5 }, (_, row) => (row === 1 ? rect(x + 0.5, y + row * rowHeight, width - bar - 1, rowHeight, CHOSEN) : "") + `<path d="M${x + 2} ${y + (row + 0.5) * rowHeight}h${width - bar - 5}" stroke="${TEXT}" stroke-width="1" stroke-dasharray="1.6 1"/>`).join("");
  const columns = listClassOf(tipo) === "MulticolumnListbox" ? thirds.map((part) => vertical(x + ((width - bar) * part) / 3, y, height)).join("") : "";
  return frame + rows + columns + rect(x + width - bar, y, bar, height, BAR, EDGE);
}

/** On a tile of the palette, 48 pixels wide. */
export const listDrawing = (tipo: string): string => drawing(tipo, 8, 9, 32, 30);

/** On a terminal's icon, where `terminalPanelIcono` puts its drawings. */
export const listTerminalDrawing = (tipo: string): string => drawing(tipo, 6, 6, 22, 16);
