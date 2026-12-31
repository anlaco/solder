// The black shadow of what is over a structure or a Context Region without being of it (DT-164 §2), as LabVIEW 2026 Q3 draws it: the shape of the object in solid black, 4 px to the right and 4 px down, only over the inside of what
// is under it; the shadow of a label is of its box (labview-captures/reports/2026-12-25-create-subvi-3-shadow-contents-wires.md, part A). Pure: the HTML goes right over the frame it falls on, under everything drawn after.

import { isForeignTo } from "../../../core/model/foreign-objects.ts";
import { overlaps } from "../../../core/model/make-room.ts";
import { px } from "../common/free-labels.mjs";

/** How far the shadow falls, to the right and down (measured). */
const FALL = 4;

const div = (name, { x, y, ancho, alto }, content = "") => `<div class="${name}" style="left:${px(x)};top:${px(y)};width:${px(ancho)};height:${px(alto)}">${content}</div>`;

/** The shadow of a box: only what of it shows at its right and below, since a frame or a label may let see through it. */
const boxShadow = ({ x, y, ancho, alto }) => div("shadow-box", { x: x + ancho, y: y + FALL, ancho: FALL, alto }) + div("shadow-box", { x: x + FALL, y: y + alto, ancho: ancho - FALL, alto: FALL });

/** The drawing of a node as a silhouette: the mouse and the page's searches must not find it for the node. */
const silhouette = (html) => `<div class="shadow-shape" style="left:${px(FALL)};top:${px(FALL)}">${html.replace(/ data-[\w-]+="[^"]*"/g, "")}</div>`;

/**
 * The shadows that fall on `frame`. `inside`: the box of its inside; `objects`: what is drawn after it, each `{ node, box, isFrame, html, labelBox }`, `html()` giving the drawing of one that is no frame.
 */
export function shadowsOn(g, frame, inside, objects) {
  let shadows = "";
  for (const { node, box, labelBox, isBox, html } of objects) {
    const boxes = [box, labelBox].filter(Boolean);
    if (!boxes.some((one) => overlaps(one, inside)) || !isForeignTo(g, node, frame)) continue;
    shadows += isBox ? boxShadow(box) : silhouette(html());
    if (labelBox) shadows += boxShadow(labelBox);
  }
  // The coordinates inside are the diagram's: the layer is clipped to the inside and its content moved back.
  return shadows && div("shadows", inside, `<div class="shadows-content" style="left:${px(-inside.x)};top:${px(-inside.y)}">${shadows}</div>`);
}
