// The drawings of user events and their registrations (DT-185): the functions of Dialog & User Interface ▸ Events, their folder, the
// dynamic event terminal and the rows of Register For Events. They are ours, after what each does, never NI's: an event is a bolt.
// Measured: the sizes, the colours and the words (labview-captures/reports/2027-01-01-dynamic-events-look.md).

import { REGISTER_NODE } from "../block-diagram/event-node-places.ts";
import { escapeHtml } from "./escape-html.ts";

/** The primitives of glyphs.mjs, which come in as a parameter so that this file does not import it back. */
interface Drawing {
  svg(body: string, viewBox?: string): string;
  linea(x0: number, y0: number, x1: number, y1: number, width?: number, color?: string): string;
  caja(x0: number, y0: number, x1: number, y1: number, fill?: string, width?: number, color?: string): string;
  poligono(points: number[][], fill: string, stroke?: string, width?: number): string;
  ink: string;
  paper: string;
  nodeFill: string;
  nodeBorder: string;
}

const NODE_SIZE = 32;
/** The bolt in a box of 6 x 10. */
const BOLT: readonly (readonly [number, number])[] = [[4, 0], [0, 5.5], [2.6, 5.5], [1.6, 10], [6, 4], [3.4, 4]];

/** The bolt that stands for an event, `height` px high, from (x, y). */
export function bolt(x: number, y: number, height: number, fill: string): string {
  const scale = height / 10;
  return `<polygon points="${BOLT.map(([px, py]) => `${x + px * scale},${y + py * scale}`).join(" ")}" fill="${fill}"/>`;
}

/** What a row of Register For Events shows: its words, and whether something is wired to it. */
export interface RegisterRow { text: string; wired: boolean }

const BLACK = "#000000";
/** The words of a wired row (measured as a teal; its exact hue is not, for the smoothing of the text). */
const WIRED_ROW_COLOR = "#007f7f";

export function eventGlyphs({ svg, linea, caja, poligono, ink, paper, nodeFill, nodeBorder }: Drawing) {
  const node = (body: string) => svg(caja(0.5, 0.5, NODE_SIZE - 0.5, NODE_SIZE - 0.5, nodeFill, 1, nodeBorder) + body, `0 0 ${NODE_SIZE} ${NODE_SIZE}`);
  const circle = (x: number, y: number, radius: number, fill = "none") => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" stroke="${ink}" stroke-width="1.2"/>`;
  const cross = (x: number, y: number, reach: number) => linea(x - reach, y - reach, x + reach, y + reach, 2.8) + linea(x + reach, y - reach, x - reach, y + reach, 2.8);
  const arrow = (x0: number, x1: number, y: number) => linea(x0, y, x1 - 3, y, 1.4) + poligono([[x1 - 4, y - 3], [x1 - 4, y + 3], [x1, y]], ink);
  const spark = (x: number, y: number) => [0, 1, 2, 3].map((turn) => {
    const [dx, dy] = [Math.cos((turn * Math.PI) / 4) * 5, Math.sin((turn * Math.PI) / 4) * 5];
    return linea(x - dx, y - dy, x + dx, y + dy, 1.2);
  }).join("");
  const userEvent = circle(21, 10, 7, paper) + bolt(18, 5, 10, ink);
  /** What a registration is: a receiver the events come to, a tray with a bolt over it. */
  const registration = (x: number, y: number) => bolt(x + 4, y, 9, ink) + `<path d="M${x} ${y + 8}V${y + 14}H${x + 14}V${y + 8}" fill="none" stroke="${ink}" stroke-width="1.5"/>`;
  const queue = [0, 1, 2, 3].map((cell) => caja(3.5 + cell * 4, 5.5, 7.5 + cell * 4, 12.5, paper, 1, ink)).join("") + bolt(22, 4, 9, ink);
  const bin = linea(9.5, 14, 9.5, 18, 1.4) + poligono([[7, 16.5], [12, 16.5], [9.5, 19.5]], ink) + caja(5.5, 21.5, 13.5, 28.5, paper, 1.2, ink) + linea(4, 21, 15, 21, 1.4) + linea(8, 23.5, 8, 27, 1) + linea(11, 23.5, 11, 27, 1);

  const functions: Record<string, string> = {
    "create-user-event": node(userEvent + spark(9, 22)),
    "generate-user-event": node(userEvent + circle(7, 24, 1.5, ink) + arrow(7, 27, 24)),
    "destroy-user-event": node(userEvent + cross(10, 22.5, 4.5)),
    "unregister-for-events": node(registration(13, 3) + cross(9, 23.5, 4.5)),
    "flush-event-queue": node(queue + bin),
  };

  const { width, headRow, sourceTop, sourceRow } = REGISTER_NODE;
  const words = (x: number, y: number, text: string, size: number, fill: string) =>
    `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="Arial, sans-serif" font-size="${size}" fill="${fill}">${escapeHtml(text)}</text>`;
  /** The refnum's page and the error's mark beside each terminal of the header. */
  const headMarks = (x: number) => `<path d="M${x + 0.5} 2.5H${x + 3}L${x + 4.5} 4V7.5H${x + 0.5}Z" fill="${paper}" stroke="${ink}"/>` + linea(x + 1, headRow + 2, x + 1, headRow + 5, 1) + linea(x + 1, headRow + 6, x + 1, headRow + 7, 1) + linea(x + 4, headRow + 2, x + 4, headRow + 5, 1) + linea(x + 4, headRow + 6, x + 4, headRow + 7, 1);
  /** Register For Events with its rows: a header, and under it what each source is registered for. */
  function register(rows: readonly RegisterRow[]): string {
    const height = sourceTop + 1 + rows.length * sourceRow;
    const body = rows.map(({ text, wired }, row) => {
      const top = sourceTop + row * sourceRow;
      const middle = top + sourceRow / 2 + 0.5;
      return caja(0.5, top + 0.5, width - 0.5, top + sourceRow + 0.5, paper, 1, nodeBorder) + poligono([[2, middle - 2.5], [4.5, middle], [2, middle + 2.5]], ink)
        + words(width / 2 - 2, middle, text, 11, wired ? WIRED_ROW_COLOR : BLACK) + poligono([[83, middle - 2], [90, middle - 2], [86.5, middle + 2]], BLACK);
    }).join("");
    const head = caja(0.5, 0.5, width - 0.5, sourceTop + 0.5, nodeFill, 1, nodeBorder) + headMarks(4) + headMarks(width - 9) + bolt(17, 4, 10, ink) + words(54, 9.5, "Reg Events", 10, ink);
    return svg(head + body, `0 0 ${width} ${height}`);
  }

  const events = svg(caja(1.5, 2.5, 14.5, 13.5, nodeFill, 1, nodeBorder) + bolt(5.3, 3.6, 8.8, ink));
  return { functions, register, folders: { events } };
}
