// The Error Ring on the diagram (DT-159): a box in the colours of an error wire with its code and what it means, the red cross of an
// error or the yellow triangle of a warning, a link when it carries the call chain, and an input for each format specifier of its
// description. Measured in LabVIEW 2026 Q3 for Linux (labview-captures/errors-and-run/error-ring-*.png): 76 × 22 with no error, at most
// 255 wide, and 8 px more for each input. Where those inputs are is not measured: here, in rows at the left under the text.

import { ERROR_RING, errorRingOf, errorRingParameters } from "../../../core/model/error-ring.ts";
import { fijarConfig } from "../../../core/model/graph.ts";
import { ERROR_TEXTS } from "../../../core/model/error-texts.ts";
import { ICONO_ERROR, WARNING_ICON } from "../common/glyphs.mjs";

const TEXT_HEIGHT = 22;
const PARAMETER_HEIGHT = 8;
const MOST_WIDTH = 255;
/** The border, its padding and the arrow that opens the dialog: what the box has beside its text. */
const FRAME_WIDTH = 24;
const KIND_WIDTH = 17;
const CHAIN_WIDTH = 9;
/** How wide the terminal of its output is, at the right, over the arrow. */
const OUTPUT_WIDTH = 8;
const ELLIPSIS = "...";

const escapeHtml = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const isErrorRing = (node) => node?.tipo === ERROR_RING;

const givesNothing = ({ code, description }) => code === 0 && !description;

/** What the box says: the code and its description, or its first known reason, on one line. */
export function ringLabel(node) {
  const ring = errorRingOf(node);
  if (givesNothing(ring)) return "0: No Error";
  const reason = ERROR_TEXTS[ring.code]?.[0];
  return `${ring.code}: ${(ring.description || (reason ? `LabVIEW: ${reason}` : "")).replaceAll("\n", " ")}`;
}

function marksWidth(ring) {
  return givesNothing(ring) ? 0 : KIND_WIDTH + (ring.hasCallChain ? CHAIN_WIDTH : 0);
}

/** The label cut to the room there is for it. */
function shownLabel(node, measure) {
  const room = MOST_WIDTH - FRAME_WIDTH - marksWidth(errorRingOf(node));
  const label = ringLabel(node);
  if (measure(label) <= room) return label;
  let length = label.length;
  while (length > 0 && measure(label.slice(0, length) + ELLIPSIS) > room) length--;
  return label.slice(0, length) + ELLIPSIS;
}

export function errorRingSize(node, measure) {
  const label = ringLabel(node);
  const isCut = shownLabel(node, measure) !== label;
  return { ancho: isCut ? MOST_WIDTH : Math.ceil(measure(label)) + FRAME_WIDTH + marksWidth(errorRingOf(node)), alto: TEXT_HEIGHT + PARAMETER_HEIGHT * errorRingParameters(node).length };
}

/** Its terminals, as measured-nodes.mjs gives those of the rest: [x, y, width, height] from the node's corner. */
export function errorRingPlaces(node, dir, box) {
  if (dir === "out") return [[box.ancho - OUTPUT_WIDTH, 0, OUTPUT_WIDTH, TEXT_HEIGHT]];
  return errorRingParameters(node).map((_, row) => [0, TEXT_HEIGHT + row * PARAMETER_HEIGHT, 2 * PARAMETER_HEIGHT, PARAMETER_HEIGHT]);
}

const CHAIN_GLYPH = `<svg viewBox="0 0 7 16" width="7" height="16"><g fill="none" stroke="#50607a" stroke-width="1.4"><rect x="1.5" y="0.8" width="4" height="6" rx="2"/><rect x="1.5" y="9.2" width="4" height="6" rx="2"/><path d="M3.5 5V11"/></g></svg>`;

export function errorRingBody(node, measure) {
  const ring = errorRingOf(node);
  const kind = givesNothing(ring) ? "" : `<span class="er-kind">${ring.isWarning ? WARNING_ICON : ICONO_ERROR}</span>${ring.hasCallChain ? `<span class="er-chain">${CHAIN_GLYPH}</span>` : ""}`;
  return `<div class="error-ring"><div class="er-row">${kind}<span class="er-text">${escapeHtml(shownLabel(node, measure))}</span><span class="er-arrow"></span></div></div>`;
}

/** The error the ring gives, as Explain Error shows it: its description is its reason. */
export function errorOfRing(node) {
  const { code, description, isWarning } = errorRingOf(node);
  return { status: !isWarning && !givesNothing(errorRingOf(node)), code, source: description ? `<ERR>\n${description}` : "" };
}

// ——— Its menu (measured, error-ring-menu.png) ———

export const ERROR_RING_MENU = "context.error-ring";
/** The rows that set the ring, in pairs of which one is ticked: what each writes, undefined for what a new ring has. */
const SETTINGS = {
  "include-call-chain": { "call-chain": undefined }, "exclude-call-chain": { "call-chain": false },
  "generate-error": { warning: undefined }, "generate-warning": { warning: true },
};

export function menuMarks(root, node) {
  if (root !== ERROR_RING_MENU) return [];
  const { isWarning, hasCallChain } = errorRingOf(node);
  return [hasCallChain ? "include-call-chain" : "exclude-call-chain", isWarning ? "generate-warning" : "generate-error"].map((row) => `${root}.${row}`);
}

/** The graph after a row of the menu, or null when it is not one of the ring's settings. */
export function withMenuSetting(g, id, row) {
  const setting = row.startsWith(`${ERROR_RING_MENU}.`) ? SETTINGS[row.slice(ERROR_RING_MENU.length + 1)] : undefined;
  return setting ? fijarConfig(g, id, setting) : null;
}
