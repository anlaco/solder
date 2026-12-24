// The drawings of the variant functions (DT-147): five nodes, the constant's icon, the folder's and the terminals of a variant control
// and indicator. They are ours, after what each function does, never NI's: a variant is a hexagon with something inside. What is measured
// is the sizes and the colours (labview-captures/reports/2026-12-24-variant-look-diagram.md).
//
// The primitives of glyphs.mjs come in as a parameter, so that this file does not import it back.

import { TO_VARIANT_SIZE, VARIANT_NODE_SIZE } from "../block-diagram/variant-nodes.mjs";

const HEXAGON = [[-1, 0], [-0.5, -0.87], [0.5, -0.87], [1, 0], [0.5, 0.87], [-0.5, 0.87]];
/** The terminal of a panel object (measured): the grey inside its frame, and the light patch of its small form. */
const TERMINAL_FILL = "#e2e2e2";
const PATCH = { fill: "#d9b2d9", edge: "#a54ca5" };

/**
 * @param {object} draw the primitives of glyphs.mjs: svg, linea, caja, poligono, and the colours ink, paper, nodeFill, nodeBorder, arrow and variant.
 */
export function variantGlyphs({ svg, linea, caja, poligono, ink, paper, nodeFill, nodeBorder, arrow, variant }) {
  /** A variant: a hexagon of radius `radius` centred on (cx, cy), with a dot, or empty. */
  const hexagon = (cx, cy, radius, { color = ink, full = true, fill = paper } = {}) =>
    poligono(HEXAGON.map(([x, y]) => [cx + x * radius, cy + y * radius]), fill, color, 1.2) + (full ? `<circle cx="${cx}" cy="${cy}" r="${radius * 0.32}" fill="${color}"/>` : "");
  /** A tag, an attribute: a label with its hole. */
  const tag = (x, y, fill = paper) => poligono([[x, y + 4], [x + 3.5, y], [x + 12, y], [x + 12, y + 8], [x + 3.5, y + 8]], fill, ink, 1.1) + `<circle cx="${x + 3.6}" cy="${y + 4}" r="0.9" fill="${ink}"/>`;
  /** A straight arrow from (x0, y0) to its tip at (x1, y1), along one axis. */
  const arrowTo = (x0, y0, x1, y1) => {
    const [dx, dy] = [Math.sign(x1 - x0), Math.sign(y1 - y0)];
    const [bx, by] = [x1 - dx * 3.5, y1 - dy * 3.5];
    return linea(x0, y0, bx, by, 1.4) + poligono(dx ? [[bx, by - 2.8], [bx, by + 2.8], [x1, y1]] : [[bx - 2.8, by], [bx + 2.8, by], [x1, y1]], ink);
  };
  const node = (body) => svg(caja(0.5, 0.5, VARIANT_NODE_SIZE.ancho - 0.5, VARIANT_NODE_SIZE.alto - 0.5, nodeFill, 1, nodeBorder) + body, `0 0 ${VARIANT_NODE_SIZE.ancho} ${VARIANT_NODE_SIZE.alto}`);

  const flag = poligono([[0.5, 0.5], [22, 0.5], [25.5, 5.5], [22, 10.5], [0.5, 10.5], [2.5, 5.5]], nodeFill, nodeBorder, 1);
  const functions = {
    "to-variant": svg(flag + hexagon(12.5, 5.5, 4), `0 0 ${TO_VARIANT_SIZE.ancho} ${TO_VARIANT_SIZE.alto}`),
    // What was inside comes out.
    "variant-to-data": node(hexagon(11, 12, 6.5, { full: false }) + linea(11, 12, 11, 23.7, 1.4) + arrowTo(10.3, 23, 19, 23) + `<circle cx="23.5" cy="23" r="3.2" fill="${ink}"/>`),
    // A tag goes to the variant, comes from it, or is crossed out.
    "set-variant-attribute": node(hexagon(22, 10, 6) + tag(4, 19) + linea(16, 23, 22.7, 23, 1.4) + arrowTo(22, 23.7, 22, 16.5)),
    "get-variant-attribute": node(hexagon(10, 10, 6) + tag(16, 19) + linea(10, 17, 10, 23.7, 1.4) + arrowTo(10, 23, 16, 23)),
    "delete-variant-attribute": node(hexagon(10, 10, 6) + tag(15, 19) + linea(18, 17, 26, 29, 1.5) + linea(26, 17, 18, 29, 1.5)),
  };
  const constant = svg(caja(16.5, 12.5, 31.5, 35.5, paper, 2, variant) + hexagon(24, 24, 4.5, { color: variant }), "0 0 48 48");
  const folder = svg(caja(1.5, 2.5, 14.5, 13.5, nodeFill, 1, nodeBorder) + hexagon(8, 8, 4));
  const typeFolder = svg(caja(1.5, 2.5, 14.5, 13.5, nodeFill, 1, nodeBorder) + hexagon(6, 8, 3, { full: false }) + linea(10.5, 6, 13, 6, 1) + linea(10.5, 8, 13, 8, 1) + linea(10.5, 10, 13, 10, 1));
  // Still greyed in the palette: a string beside a variant, either way.
  const strings = (toVariant) => {
    const bars = (x) => [10, 14, 18, 22].map((y) => linea(x, y, x + 7, y, 1.4)).join("");
    return node(toVariant ? bars(3) + arrowTo(11, 16, 17, 16) + hexagon(24, 16, 6) : hexagon(8, 16, 6) + arrowTo(15, 16, 21, 16) + bars(22));
  };

  /** The frame of a panel object's terminal: 2 px for a control and 1 for an indicator, `size` px. */
  const terminalFrame = (control, width, height) => {
    const inset = control ? 1 : 0.5;
    return `<rect x="${inset}" y="${inset}" width="${width - 2 * inset}" height="${height - 2 * inset}" fill="${paper}" stroke="${variant}" stroke-width="${2 * inset}"/>`;
  };
  function smallTerminal(control) {
    const patchX = control ? 21.5 : 0.5;
    const tip = control ? [[27, 5], [27, 11], [30, 8]] : [[3.5, 5], [3.5, 11], [6.5, 8]];
    return svg(
      terminalFrame(control, 32, 16) + `<rect x="${control ? 3.5 : 9.5}" y="3.5" width="19" height="9" fill="${paper}" stroke="${variant}" stroke-width="1"/>` +
        `<rect x="${patchX}" y="1.5" width="10" height="13" fill="${PATCH.fill}" stroke="${PATCH.edge}" stroke-width="1"/>` + poligono(tip, arrow) + hexagon(control ? 12.5 : 19.5, 8, 3.4, { color: variant }),
      "0 0 32 16",
    );
  }
  /** The terminal of a variant control or indicator: 38 x 38, or 32 x 16 without View As Icon. */
  function terminal(control, compact) {
    if (compact) return smallTerminal(control);
    const tip = control ? "M32.5 15.5 V23.5 L36.5 19.5 Z" : "M2.5 15.5 V23.5 L6.5 19.5 Z";
    return svg(
      terminalFrame(control, 38, 38) + `<rect x="3.5" y="3.5" width="31" height="31" fill="${TERMINAL_FILL}" stroke="${variant}" stroke-width="1"/>` +
        `<path d="M8.5 27.5 V11.5 H30.5" fill="none" stroke="#dddddd"/><rect x="9" y="12" width="21" height="15" fill="#bbbbbb"/><path d="M8.5 27.5 H30.5 V11.5" fill="none" stroke="#000"/>` +
        hexagon(19.5, 19.5, 5.5) + `<rect x="11.5" y="29.5" width="15" height="6" fill="${paper}" stroke="${variant}"/>` + hexagon(19, 32.5, 2.4, { color: variant, full: false }) +
        `<path d="${tip}" fill="${paper}" stroke="#000" stroke-width="1"/>`,
      "0 0 38 38",
    );
  }
  // Controls ▸ Modern ▸ Variant & Class: a panel box with a variant in it, and a class's object, a cube.
  const panelBox = caja(6.5, 13.5, 41.5, 35.5, "#b3b3b3", 1.2, "#595959");
  const controls = {
    variant: svg(panelBox + hexagon(24, 24.5, 7), "0 0 48 48"),
    "labview-object": svg(poligono([[24, 11], [35, 17], [35, 30], [24, 36], [13, 30], [13, 17]], "#dcdcdc", ink, 1.4) + linea(13, 17, 24, 23, 1.4) + linea(35, 17, 24, 23, 1.4) + linea(24, 23, 24, 36, 1.4), "0 0 48 48"),
  };
  return { functions, constant, folder, typeFolder, strings, terminal, controls };
}
