// The drawings of the references to OVIs (DT-181): the four nodes, and what a refnum of an OVI has inside on the panel and on its
// terminal. Sizes, places and colours measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-31-ovi-references.md,
// part 1); the drawings are ours: a page that stands for the OVI, an arrow into it that opens it and a cross over it that closes it.

import { CALL_PANE_PLACE, CALL_SIZE, REFERENCE_FUNCTION_NODES, STATIC_ICON_PLACE, STATIC_REFERENCE_SIZE } from "../block-diagram/ovi-reference-nodes.ts";
import { isStrictOviReference } from "../../../core/model/ovi-references.ts";
import { COLORES, aspecto } from "../../../core/model/types.ts";
import type { DataType } from "../../../core/model/types.ts";

/** The primitives of glyphs.mjs, which come in as a parameter so that this file does not import it back. */
interface Drawing {
  svg(body: string, viewBox?: string): string;
  linea(x0: number, y0: number, x1: number, y1: number, width?: number, color?: string): string;
  caja(x0: number, y0: number, x1: number, y1: number, fill?: string, width?: number, color?: string): string;
  poligono(points: number[][], fill: string, stroke?: string, width?: number): string;
  texto(x: number, y: number, text: string, size: number, color?: string, weight?: number): string;
  star(x: number, y: number, radius: number, color: string): string;
  conectorPane(terminals: { cell: number; dir: string; color: string }[], selectedCell: null, pattern?: number): string;
  iconoOVI(): string;
  ink: string;
  paper: string;
  nodeFill: string;
  nodeBorder: string;
}

const TEAL = COLORES.path;
/** The star of a strict reference, over its icon. */
const STRICT_STAR = { x: 15, y: 8, radius: 4, color: "#ff6633" };
/** The frame and the question mark of a reference linked to nothing. */
const UNLINKED = "#999999";
const ICON_SIDE = 32;
const FOLD = 9;
const CALL_HEADER_HEIGHT = 19;

/** A drawing of its own size put inside another at (x, y). */
const placed = (drawing: string, x: number, y: number, side = ICON_SIDE): string => drawing.replace("<svg ", `<svg x="${x}" y="${y}" width="${side}" height="${side}" `);

export function oviReferenceGlyphs({ svg, linea, caja, poligono, texto, star, conectorPane, iconoOVI, ink, paper, nodeFill, nodeBorder }: Drawing) {
  /** A page with its corner folded, `width` x `height` from (x, y). */
  const page = (x: number, y: number, width: number, height: number, fold: number, color: string, line = 1) =>
    poligono([[x, y], [x + width - fold, y], [x + width, y + fold], [x + width, y + height], [x, y + height]], paper, color, line) +
    `<path d="M${x + width - fold} ${y}V${y + fold}H${x + width}" fill="none" stroke="${color}" stroke-width="${line}"/>`;

  /** The connector pane of a strict reference; null for one that is not. */
  const pane = (type: DataType | undefined): string | null =>
    isStrictOviReference(type) ? conectorPane(type.connector.terminals.flatMap(({ cell, dir, type: carried }) => (cell === undefined ? [] : [{ cell, dir, color: aspecto(carried).color }])), null, type.connector.pattern) : null;

  const unlinkedIcon = svg(caja(0.5, 0.5, 31.5, 31.5, paper, 1, UNLINKED) + texto(16, 17, "?", 24, UNLINKED, 700), "0 0 32 32");
  const shortcut = `<path d="M4 11V8Q4 5.5 6.5 5.5" fill="none" stroke="${ink}" stroke-width="1.6"/>` + poligono([[6, 2.5], [10, 5.5], [6, 8.5]], ink);

  /** The static reference: a page with its arrow, the star of a strict one and `icon`, its OVI's, or the question mark when it is linked to none. */
  function staticReference(icon: string | null, isStrict: boolean): string {
    const { ancho, alto } = STATIC_REFERENCE_SIZE;
    const marks = shortcut + (isStrict ? star(STRICT_STAR.x, STRICT_STAR.y, STRICT_STAR.radius, STRICT_STAR.color) : "");
    return svg(page(0.5, 0.5, ancho - 1, alto - 1, FOLD, TEAL) + marks + placed(icon ?? unlinkedIcon, STATIC_ICON_PLACE.x, STATIC_ICON_PLACE.y), `0 0 ${ancho} ${alto}`);
  }

  /** The small page of the reference and the mark of the error, at a side of the call's header. */
  const headerSide = (x: number) => page(x, 2.5, 5, 6, 2, ink, 0.9) + texto(x + 2.5, 14, "?!", 7, ink, 700);
  /** The arrow of the call: a tail of two bars and its head. */
  const callArrow = linea(14, 9.5, 16, 9.5, 5) + linea(17.5, 9.5, 19.5, 9.5, 5) + poligono([[21, 7], [24, 7], [24, 4], [30, 9.5], [24, 15], [24, 12], [21, 12]], ink);

  /** The call: its header, and under it the pane of the connector it has adapted to. */
  function callByReference(type: DataType | undefined): string {
    const { ancho, alto } = CALL_SIZE;
    const connector = pane(type);
    const frame = caja(0.5, 0.5, ancho - 0.5, alto - 0.5, paper, 1, ink) + `<rect x="1" y="1" width="${ancho - 2}" height="${CALL_HEADER_HEIGHT - 1}" fill="${nodeFill}"/>` + linea(0, CALL_HEADER_HEIGHT + 0.5, ancho, CALL_HEADER_HEIGHT + 0.5, 1);
    return svg(frame + headerSide(3.5) + headerSide(34.5) + callArrow + (connector ? placed(connector, CALL_PANE_PLACE.x, CALL_PANE_PLACE.y) : ""), `0 0 ${ancho} ${alto}`);
  }

  const node = (block: string, body: string) => {
    const [width, height] = REFERENCE_FUNCTION_NODES[block]!.size;
    return svg(caja(0.5, 0.5, width - 0.5, height - 0.5, nodeFill, 1, nodeBorder) + body, `0 0 ${width} ${height}`);
  };
  const target = page(17.5, 9.5, 10, 14, 4, ink, 1.1);
  const functions: Record<string, string> = {
    "open-ovi-reference": node("open-ovi-reference", target + linea(5, 16.5, 11, 16.5, 2) + poligono([[10, 12.5], [15.5, 16.5], [10, 20.5]], ink)),
    "close-reference": node("close-reference", page(11.5, 7.5, 11, 16, 4, ink, 1.1) + linea(6, 7, 26, 25, 2) + linea(26, 7, 6, 25, 2)),
    "static-ovi-reference": staticReference(iconoOVI(), false),
    "call-by-reference": callByReference(undefined),
  };

  return { functions, staticReference, callByReference, pane };
}
