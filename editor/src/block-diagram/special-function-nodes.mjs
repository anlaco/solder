// Where the terminals of the special functions are (DT-153). In LabVIEW each is a VI of 32 by 32 whose connector pane splits its sides in one to four rows,
// some of them empty: an only input is usually in the upper half (measured, labview-captures/reports/2026-12-24-special-functions-look.md §2).

import { SPECIAL_BLOCKS } from "../common/special-function-glyphs.mjs";

const NODE_SIDE = 32;
const USUAL = { inputs: 2, outputs: 2, width: 16 };
const ONE_OUTPUT_ROW = { inputs: 2, outputs: 1, width: 16 };
const ONE_ROW = { inputs: 1, outputs: 1, width: 16 };
const FOUR_ROWS = { inputs: 4, outputs: 4, width: 16 };
const FOUR_NARROW_ROWS = { ...FOUR_ROWS, width: 8 };
const THREE_ROWS = { inputs: 3, outputs: 3, width: 16 };

/** The rows of each side of the pane and the width of its cells, for those that are not the usual ones. */
const PANES = {
  "spike-function": ONE_ROW, "square-function": ONE_ROW, "step-function": ONE_ROW,
  gcd: ONE_OUTPUT_ROW, lcm: ONE_OUTPUT_ROW, permute: ONE_OUTPUT_ROW,
  "prime-factor": FOUR_NARROW_ROWS, "check-prime": FOUR_NARROW_ROWS,
  "airy-functions": FOUR_ROWS, "gauss-function": FOUR_ROWS, "jacobian-elliptic-functions": FOUR_ROWS,
  "kummer-function": THREE_ROWS, "tricomi-function": THREE_ROWS,
};

const SPECIAL = new Set(SPECIAL_BLOCKS);
export const isSpecialFunction = (node) => SPECIAL.has(node.tipo);

/** The terminals as the editor wants them (see `terminales` in diagram-view.mjs): each in its cell, from the top. */
export function specialFunctionTerminals(node, box, cat) {
  const pane = PANES[node.tipo] ?? USUAL;
  const side = (ports, dir) => {
    const rows = dir === "in" ? pane.inputs : pane.outputs;
    const height = NODE_SIDE / rows;
    return ports.map((port, row) => {
      const zone = { x: dir === "in" ? box.x : box.x + box.ancho - pane.width, y: box.y + row * height, ancho: pane.width, alto: height };
      const middle = zone.y + height / 2;
      return { puerto: port.name, etiqueta: port.label, dir, x: dir === "in" ? box.x : box.x + box.ancho, y: middle, zona: zone, zonas: [zone], centro: { x: zone.x + zone.ancho / 2, y: middle } };
    });
  };
  const ports = cat.puertos(node);
  return [...side(ports.in, "in"), ...side(ports.out, "out")];
}
