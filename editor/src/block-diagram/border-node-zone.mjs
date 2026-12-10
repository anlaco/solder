// The wiring zones of the nodes on a structure's border: tunnels, shift register terminals and the loop's own terminals.

/**
 * A tunnel's or a shift register's own box is the positioning arrow: a click on it selects the node and a drag slides
 * it along the border. A side with no wire starts one by a spool zone just OUTSIDE the box, 6 px wide, over the box's
 * rows. A side that is wired has no zone of its own, only the wire's (labview-captures/reports/2026-12-10-tunnel-select.md:
 * tunnel 9 x 9 and shift register terminals 16 x 12, both measured with Automatic Tool Selection; a tunnel unwired on
 * both sides was not obtained and takes the same zone on each side).
 */
export const OUTSIDE_WIRING_ZONE_WIDTH = 6;

/**
 * The loop's "i" is the arrow except a spool zone on its data side (the right one): 12 x 12, the 6 px of the box nearest
 * that edge plus 6 px outside it, over rows 2 to 13 of the 16 (same report, "i" 16 x 16: x+10 to x+21).
 */
export const ITERATION_WIRING_ZONE = { width: 12, height: 12, firstRow: 2, insideWidth: 6 };

/**
 * The conditional terminal's spool zone: on its data (left) side, 5 px inside the box, merged with the wire's own halo
 * (same report). The rows are not stated for it: it takes the ones of "i", which has the same 16 x 16 box.
 */
export const CONDITION_WIRING_ZONE = { width: 5, height: 12, firstRow: 2 };

/** A Case selector (8 x 12) is the arrow except 6 px on its data (left) side, inside the box (same report; rows unstated: all 12). */
export const SELECTOR_WIRING_ZONE_WIDTH = 6;

const TUNNEL_KINDS = new Set(["tunnel-in", "tunnel-out", "case-tunnel-out", "shift-register-left", "shift-register-right"]);

/** Whether the zone of a border node's terminal is one that a click on the box must not start a wire in. */
const isArrowBox = (node) => TUNNEL_KINDS.has(node.tipo);

/**
 * The rectangles of a border node's terminal that start a wire, or undefined for a border node whose zones are not
 * measured (the loop's count terminal keeps the whole face). `box` is the node's box, `face` the terminal's face as
 * the node splits it, `dir` which side of the box the terminal is on ("in" on the left, "out" on the right) and `wired`
 * whether a wire already ends on it.
 */
export function borderTerminalZones(node, box, face, dir, wired) {
  if (isArrowBox(node)) return wired ? [] : [outsideZone(box, face, dir)];
  if (node.tipo === "loop-iteration") return [iterationZone(box)];
  if (node.tipo === "loop-condition") return [conditionZone(box)];
  if (node.tipo === "case-selector") return [{ x: box.x, y: box.y, ancho: SELECTOR_WIRING_ZONE_WIDTH, alto: box.alto }];
  return undefined;
}

function outsideZone(box, face, dir) {
  const x = dir === "in" ? box.x - OUTSIDE_WIRING_ZONE_WIDTH : box.x + box.ancho;
  return { x, y: face.y, ancho: OUTSIDE_WIRING_ZONE_WIDTH, alto: face.alto };
}

function iterationZone(box) {
  const { width, height, firstRow, insideWidth } = ITERATION_WIRING_ZONE;
  return { x: box.x + box.ancho - insideWidth, y: box.y + firstRow, ancho: width, alto: height };
}

function conditionZone(box) {
  const { width, height, firstRow } = CONDITION_WIRING_ZONE;
  return { x: box.x, y: box.y + firstRow, ancho: width, alto: height };
}
