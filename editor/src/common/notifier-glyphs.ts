// The drawings of Notifier Operations and Occurrences (DT-170), and of the folders of Synchronization. They are ours, after what each
// function does, never NI's: a notifier is a disc with an exclamation mark, an occurrence a ring. Measured: the sizes, and that the
// functions of occurrences have no 32 x 32 frame (labview-captures/reports/2026-12-27-synchronization-look.md §2).

import { SYNCHRONIZATION_NODE_SIZE } from "../block-diagram/synchronization-nodes.ts";

/** The primitives of glyphs.mjs, which come in as a parameter so that this file does not import it back. */
interface Drawing {
  svg(body: string, viewBox?: string): string;
  linea(x0: number, y0: number, x1: number, y1: number, width?: number, color?: string): string;
  caja(x0: number, y0: number, x1: number, y1: number, fill?: string, width?: number, color?: string): string;
  poligono(points: number[][], fill: string, stroke?: string, width?: number): string;
  texto(x: number, y: number, text: string, size: number, color?: string, weight?: number): string;
  ink: string;
  paper: string;
  nodeFill: string;
  nodeBorder: string;
}

export function notifierGlyphs({ svg, linea, caja, poligono, texto, ink, paper, nodeFill, nodeBorder }: Drawing) {
  const node = (body: string) =>
    svg(caja(0.5, 0.5, SYNCHRONIZATION_NODE_SIZE - 0.5, SYNCHRONIZATION_NODE_SIZE - 0.5, nodeFill, 1, nodeBorder) + body, `0 0 ${SYNCHRONIZATION_NODE_SIZE} ${SYNCHRONIZATION_NODE_SIZE}`);
  const circle = (x: number, y: number, radius: number, fill = "none", width = 1.2) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" stroke="${ink}" stroke-width="${width}"/>`;
  const mark = (x: number, y: number, height: number) => linea(x, y - height / 2, x, y + height / 6, 1.6) + linea(x, y + height / 3, x, y + height / 2, 1.6);
  const disc = (x: number, y: number, radius = 6) => circle(x, y, radius, paper) + mark(x, y, radius * 1.2);
  const cross = (x: number, y: number, reach: number, width: number) => linea(x - reach, y - reach, x + reach, y + reach, width) + linea(x + reach, y - reach, x - reach, y + reach, width);
  const arrow = (x0: number, x1: number, y: number) => linea(x0, y, x1 - 3, y, 1.4) + poligono([[x1 - 4, y - 3], [x1 - 4, y + 3], [x1, y]], ink);
  const spark = (x: number, y: number) => [0, 1, 2, 3].map((turn) => {
    const [dx, dy] = [Math.cos((turn * Math.PI) / 4) * 5, Math.sin((turn * Math.PI) / 4) * 5];
    return linea(x - dx, y - dy, x + dx, y + dy, 1.2);
  }).join("");
  const hourglass = (x: number, y: number) => poligono([[x - 3.5, y - 4.5], [x + 3.5, y - 4.5], [x - 3.5, y + 4.5], [x + 3.5, y + 4.5]], paper, ink, 1.1);
  const waiting = hourglass(8.5, 23.5) + [15, 19, 23].map((x) => circle(x, 26, 0.7, ink, 0.6)).join("");
  /** The notifications there were before, behind the disc. */
  const before = circle(12, 10, 6, paper) + circle(15, 10, 6, paper);
  const brackets = linea(5, 3.5, 5, 16.5) + linea(5, 3.5, 7.5, 3.5) + linea(5, 16.5, 7.5, 16.5) + linea(27, 3.5, 27, 16.5) + linea(24.5, 3.5, 27, 3.5) + linea(24.5, 16.5, 27, 16.5);

  /** A function of occurrences: a tag that points to the right, 16 x 21. */
  const tag = (body: string) => svg(poligono([[0.75, 0.75], [9, 0.75], [15.25, 10.5], [9, 20.25], [0.75, 20.25]], nodeFill, nodeBorder, 1.5) + body, "0 0 16 21");
  const functions: Record<string, string> = {
    "obtain-notifier": node(disc(21, 11) + spark(9, 21)),
    "send-notification": node(disc(16, 10) + circle(5.5, 24, 1.6, ink) + arrow(5.5, 28, 24)),
    "cancel-notification": node(disc(16, 10) + arrow(4, 28, 24) + cross(13, 24, 4, 2.2)),
    "get-notifier-status": node(disc(21, 11) + texto(10, 21, "?", 16, ink, 700)),
    "release-notifier": node(disc(21, 11) + cross(10, 21, 5, 2.6)),
    "wait-on-notification": node(disc(16, 10) + waiting),
    "wait-on-notification-from-multiple": node(brackets + disc(16, 10) + waiting),
    "wait-on-notification-with-notifier-history": node(before + disc(20, 10) + waiting),
    "wait-on-notification-from-multiple-with-notifier-history": node(brackets + circle(13.5, 10, 5, paper) + disc(18, 10, 5) + waiting),
    "generate-occurrence": svg(caja(1, 1, 15, 15, nodeFill, 2, nodeBorder) + circle(8, 8, 2.8), "0 0 16 16"),
    "wait-on-occurrence": tag(circle(6.5, 10.5, 2.8)),
    "set-occurrence": tag(mark(6.5, 10.5, 9)),
  };

  const folder = (body: string) => svg(caja(1.5, 2.5, 14.5, 13.5, nodeFill, 1, nodeBorder) + body);
  const folders: Record<string, string> = {
    "notifier-operations": folder(circle(8, 8, 3.6, paper, 0.9) + linea(8, 5.8, 8, 8.6, 1.1) + linea(8, 9.3, 8, 10.2, 1.1)),
    "advanced-notifier-waiting": folder(circle(6.5, 8, 3, paper, 0.8) + circle(9.5, 8, 3, paper, 0.8) + linea(9.5, 6.2, 9.5, 8.4, 1) + linea(9.5, 9, 9.5, 9.8, 1)),
    semaphore: folder(linea(6, 4.5, 6, 12, 1) + poligono([[6, 4.5], [11.5, 6.3], [6, 8.1]], ink)),
    rendezvous: folder(poligono([[3, 6], [3, 10], [7, 8]], ink) + poligono([[13, 6], [13, 10], [9, 8]], ink) + linea(8, 4.5, 8, 11.5, 1)),
    occurrences: folder(circle(8, 8, 2.6, "none", 1.2)),
  };
  return { functions, folders };
}
