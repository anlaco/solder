// The Diagram Disable and Conditional Disable Structures on the diagram (DT-150): their frames' names, their borders and what is dimmed.
// Measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-24-disable-structures.md, local evidence never committed).

import { CONDITIONAL_DISABLE, activeFrameOf, disableFrames, isDisableStructure } from "../../../core/model/disable-structure.ts";
import { shownFrame } from "./disable-structure-edits.mjs";

/** LabVIEW marks the frame that runs in the list of frames; the selector itself has no mark (Q1, Q6). */
const ACTIVE_MARK = "[*]";
/** The selector writes AND and OR as signs, with no spaces (measured, reports/2026-12-24-elementary-math.md). */
const JOINS = { and: "&&", or: "||" };

/** A frame's conditions as text, `OS==Linux&&CPU==x64`. */
export const conditionsText = (conditions = []) => conditions.map(({ symbol, operator, value, join = "and" }, index) => `${index ? JOINS[join] : ""}${symbol}${operator}${value}`).join("");

/** The names of the frames as the selector shows them. */
export function frameTexts(structure) {
  const frames = disableFrames(structure);
  if (structure.tipo !== CONDITIONAL_DISABLE) return frames.map((frame) => (frame.enabled ? "Enabled" : "Disabled"));
  return frames.map((frame) => [conditionsText(frame.conditions), frame.default ? "Default" : ""].filter(Boolean).join(", "));
}

/** The names in the list the selector opens, with the frame that runs marked. */
export const listedFrameTexts = (structure, symbols) => frameTexts(structure).map((text, frame) => (frame === activeFrameOf(structure, symbols) ? `${ACTIVE_MARK}${text}` : text));

export const showsActiveFrame = (structure, symbols) => shownFrame(structure) === activeFrameOf(structure, symbols);

/** The ids of what is drawn dimmed: whatever is inside a Disable structure, however deep, that shows a frame that does not run. */
export function dimmedNodes(g, symbols) {
  const byId = new Map(g.nodos.map((node) => [node.id, node]));
  const dimming = new Set(g.nodos.filter((node) => isDisableStructure(node) && !showsActiveFrame(node, symbols)).map((node) => node.id));
  const isDimmed = (node) => {
    for (let inner = node; inner?.dentro !== undefined; inner = byId.get(inner.dentro)) if (inner.marco !== undefined && dimming.has(inner.dentro)) return true;
    return false;
  };
  return new Set(dimming.size ? g.nodos.filter(isDimmed).map((node) => node.id) : []);
}

/** A wire is dimmed when either of its ends is: the tunnels on the border are not (Q9). */
export const isWireDimmed = (wire, dimmed) => dimmed.has(wire.de.nodo) || dimmed.has(wire.a.nodo);

const LINE = "var(--disable-frame-line)";
const ACTIVE_LINE = "var(--disable-frame-active-line)";
const THIN = 1;
const THICK = 3;

/** The border (Q9): 1 px for a Diagram Disable, dashed 2 on and 2 off when enabled; 3 px for a Conditional one, a zigzag when it runs. */
export function disableFrame(width, height, structure, symbols) {
  const runs = showsActiveFrame(structure, symbols);
  const isConditional = structure.tipo === CONDITIONAL_DISABLE;
  const thickness = isConditional ? THICK : THIN;
  const inset = thickness / 2;
  const outline = (attributes) => `<rect x="${inset}" y="${inset}" width="${width - thickness}" height="${height - thickness}" fill="none" stroke-width="${thickness}" ${attributes}/>`;
  const drawn = !runs ? outline(`stroke="${LINE}"`) : isConditional ? zigzagBorder(width, height) : outline(`stroke="${ACTIVE_LINE}" stroke-dasharray="2 2"`);
  return `<svg class="marco-bucle" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${drawn}</svg>`;
}

/** The running Conditional frame's line, 3 px deep: a pixel goes from one edge to the other and back every 4. */
function zigzagBorder(width, height) {
  const ZIGZAG = [0, 1, 2, 1];
  const dot = (x, y) => `M${x},${y}h1v1h-1z`;
  const depth = (position) => ZIGZAG[position % ZIGZAG.length];
  const across = Array.from({ length: width }, (_, x) => dot(x, depth(x)) + dot(x, height - THICK + depth(x))).join("");
  const down = Array.from({ length: height }, (_, y) => dot(depth(y), y) + dot(width - THICK + depth(y), y)).join("");
  return `<path d="${across}${down}" fill="${ACTIVE_LINE}"/>`;
}
