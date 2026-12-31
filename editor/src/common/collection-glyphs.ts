// The drawings of the functions of Collection (DT-179) and of its folders. They are ours, after what each function does, never NI's: a
// map is a key, a ring, that points to its value, a square; a set is a group of dots inside a loop. The sizes are measured
// (labview-captures/reports/2026-12-31-collections.md).

import { COLLECTION_NODES } from "../block-diagram/collection-node-places.ts";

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

const GROWING_WIDTH = 32;

export function collectionGlyphs({ svg, linea, caja, poligono, texto, ink, paper, nodeFill, nodeBorder }: Drawing) {
  const node = (block: string, body: string) => {
    const [width, height] = COLLECTION_NODES[block]!.size;
    return svg(caja(0.5, 0.5, width - 0.5, height - 0.5, nodeFill, 1, nodeBorder) + body, `0 0 ${width} ${height}`);
  };
  const circle = (x: number, y: number, radius: number, fill = paper, width = 1.1) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" stroke="${ink}" stroke-width="${width}"/>`;
  const square = (x: number, y: number, half: number, fill = paper) => caja(x - half, y - half, x + half, y + half, fill, 1.1, ink);
  const arrow = (x0: number, x1: number, y: number) => linea(x0, y, x1 - 2, y, 1.2) + poligono([[x1 - 3, y - 2.4], [x1 - 3, y + 2.4], [x1, y]], ink);
  /** A map, 18 wide about (x, y): a key and its value. */
  const map = (x: number, y: number) => circle(x - 6.5, y, 2.6) + arrow(x - 3.5, x + 3.5, y) + square(x + 6.5, y, 2.6, ink);
  const setLoop = (x: number, y: number, width: number, height: number) => `<rect x="${x - width / 2}" y="${y - height / 2}" width="${width}" height="${height}" rx="${height / 2.4}" fill="${paper}" stroke="${ink}" stroke-width="1.1"/>`;
  /** A set, 16 x 10 about (x, y): three dots that are not alike in a loop. */
  const set = (x: number, y: number) => setLoop(x, y, 16, 10) + circle(x - 4.2, y, 1.3, ink, 0.5) + square(x, y, 1, ink) + poligono([[x + 2.6, y + 1.6], [x + 5.8, y + 1.6], [x + 4.2, y - 1.6]], ink);
  /** Either of them: a loop of rows. */
  const collection = (x: number, y: number) => setLoop(x, y, 12, 11) + [-2.4, 0, 2.4].map((row) => linea(x - 3, y + row, x + 3, y + row, 1)).join("");
  const plus = linea(12, 23, 20, 23, 2) + linea(16, 19, 16, 27, 2);
  const minus = linea(12, 23, 20, 23, 2);
  const glass = circle(15, 21.5, 4) + linea(18, 24.5, 22, 28.5, 2);
  /** The highest over the lowest: a bar up and a bar down. */
  const ends = poligono([[9, 22], [15, 22], [12, 18]], ink) + linea(9, 27, 15, 27, 1.4) + linea(18, 19, 24, 19, 1.4) + poligono([[18, 23], [24, 23], [21, 27]], ink);

  const functions: Record<string, string> = {
    "insert-into-map": node("insert-into-map", map(16, 10) + plus),
    "remove-from-map": node("remove-from-map", map(16, 10) + minus),
    "look-in-map": node("look-in-map", map(16, 10) + glass),
    "read-map-max-and-min-keys": node("read-map-max-and-min-keys", map(16, 10) + ends),
    "insert-into-set": node("insert-into-set", set(16, 10) + plus),
    "remove-from-set": node("remove-from-set", set(16, 10) + minus),
    "element-of-set": node("element-of-set", set(11, 9.5) + texto(25, 9.8, "?", 12, ink, 700)),
    "read-set-max-and-min": node("read-set-max-and-min", set(16, 10) + ends),
    "collection-size": node("collection-size", collection(9.5, 8.5) + texto(22.5, 8.8, "#", 11, ink, 700)),
    "empty-collection": node("empty-collection", collection(9.5, 8.5) + texto(22.5, 8.8, "∅?", 9, ink, 700)),
  };

  /** Build Map and Build Set at a height, with a mark for each of their `rows`. */
  function growing(block: string, height: number, rows: number): string {
    const isMap = block === "build-map";
    const step = (height - 1) / rows;
    const middle = height / 2;
    const marks = Array.from({ length: rows }, (_, row) => {
      const y = 0.5 + (row + 0.5) * step;
      return isMap ? circle(5, y - 4, 1.8) + square(5, y + 4, 1.6, ink) : square(5, y, 1.6);
    }).join("");
    const result = isMap ? circle(16, middle, 2.2) + arrow(18.5, 23.5, middle) + square(26.5, middle, 2.2, ink) : setLoop(21, middle, 15, Math.min(7, height - 2)) + [16.5, 21, 25.5].map((x) => circle(x, middle, 1, ink, 0.4)).join("");
    return svg(caja(0.5, 0.5, GROWING_WIDTH - 0.5, height - 0.5, nodeFill, 1, nodeBorder) + marks + result, `0 0 ${GROWING_WIDTH} ${height}`);
  }

  const constants: Record<string, string> = {
    "map-constant": svg(map(16, 16), "0 0 32 32"),
    "set-constant": svg(set(16, 16), "0 0 32 32"),
  };
  const folder = (body: string) => svg(caja(1.5, 2.5, 14.5, 13.5, nodeFill, 1, nodeBorder) + body);
  const inFolder = (body: string) => `<g transform="translate(8 8) scale(0.55) translate(-16 -16)">${body}</g>`;
  const folders: Record<string, string> = { map: folder(inFolder(map(16, 16))), set: folder(inFolder(set(16, 16))), "registration-map": folder(inFolder(map(16, 12) + map(16, 21))) };
  /** Those of vi.lib, greyed in the palette. */
  const libraryTiles = (words: Record<string, string>): Record<string, string> =>
    Object.fromEntries(Object.entries(words).map(([id, word]) => [id, svg(caja(0.5, 0.5, 31.5, 31.5, paper, 1, nodeBorder) + texto(16, 16.5, word, word.length > 3 ? 9 : 13, ink, 700), "0 0 32 32")]));
  const pending = libraryTiles({
    "convert-map-to-array": "→[ ]", "in-place-map-access": "⇄", "convert-set-to-array": "→[ ]", "set-union": "∪", "set-intersection": "∩",
    "set-cartesian-product": "×", "set-difference": "∖", "set-symmetric-difference": "Δ", register: "+", "confirm-registration": "✓", unregister: "−",
  });
  return { functions, growing, constants, folders, pending, map, set };
}
