// The Context Help window, drawn from its content (labview-captures/reports/2026-12-25-context-help.md): the text and the drawing above, and its three buttons below.

import type { HelpContent, HelpWindowState, TypeLine } from "./help-content.ts";

/** What each button does, by the name it sends. */
export type HelpButton = "full" | "lock" | "detailed";

const escapeHtml = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The text is about as wide as the drawing, and wider the longer it is (measured: 125 px under Add's one short sentence, 290 under Index Array's). */
const TEXT_WIDTHS = [{ upTo: 70, width: 150 }, { upTo: 150, width: 215 }, { upTo: Infinity, width: 290 }];
export function textWidth({ description = [], drawing }: HelpContent): number {
  const longest = Math.max(0, ...description.map((paragraph) => paragraph.length));
  return Math.max(TEXT_WIDTHS.find(({ upTo }) => longest <= upTo)!.width, Math.min(drawing?.width ?? 0, TEXT_WIDTHS.at(-1)!.width));
}

const INDENT = 16;
const typeLine = ({ depth, name, type, color }: TypeLine): string =>
  `<div class="ch-type" style="padding-left:${depth * INDENT}px"><span class="ch-swatch" style="border-color:${escapeHtml(color)}"></span>${name ? `<span>${escapeHtml(name)}</span> ` : ""}<span class="ch-type-text">${escapeHtml(type)}</span></div>`;

/** The name, centred over the middle of the function and not of the window. */
function titleHtml({ title, isLabel, drawing }: HelpContent): string {
  if (!title) return "";
  if (isLabel) return `<div class="ch-label">${escapeHtml(title)}</div>`;
  // Room at one side moves it, and is room of the window too: a long name is not cut.
  const shift = drawing ? 2 * drawing.centre - drawing.width : 0;
  return `<div class="ch-title"${shift ? ` style="padding-${shift > 0 ? "left" : "right"}:${Math.abs(shift).toFixed(1)}px"` : ""}>${escapeHtml(title)}</div>`;
}

function contentHtml(content: HelpContent): string {
  const { path, drawing, description = [], typesTitle, types = [], areTypesFirst, hasDetailedHelp } = content;
  const descriptionHtml = description.length ? `<div class="ch-description" style="width:${textWidth(content)}px">${description.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("")}</div>` : "";
  const typesHtml = types.length ? `<div class="ch-types">${typesTitle ? `<div class="ch-types-title">${escapeHtml(typesTitle)}</div>` : ""}${types.map(typeLine).join("")}</div>` : "";
  return (
    titleHtml(content) +
    (path ? `<div class="ch-title">[${escapeHtml(path)}]</div>` : "") +
    // The drawing is the editor's own, made by the page that sent it, with every text in it escaped there.
    (drawing ? `<div class="ch-drawing" style="width:${drawing.width.toFixed(1)}px;height:${drawing.height.toFixed(1)}px">${drawing.html}</div>` : "") +
    (areTypesFirst ? typesHtml + descriptionHtml : descriptionHtml + typesHtml) +
    (hasDetailedHelp ? `<div class="ch-link" title="${NO_DETAILED_HELP}">Detailed help</div>` : "")
  );
}

const NO_DETAILED_HELP = "Not done yet: Solder has no reference manual to open.";

const icon = (drawing: string): string => `<svg width="15" height="15" viewBox="0 0 15 15" shape-rendering="crispEdges" aria-hidden="true">${drawing}</svg>`;
const NODE = '<rect x="5.5" y="3.5" width="5" height="7" fill="#fff" stroke="#000"/><path d="M0 5.5h5M11 5.5h4" stroke="#c00"/>';
const ICONS = {
  short: icon(NODE),
  full: icon(`${NODE}<path d="M0 8.5h5M11 8.5h4" stroke="#00c"/>`),
  open: icon('<path d="M4.5 7V4.5a3 3 0 0 1 5.5-1.5" fill="none" stroke="#000"/><rect x="3.5" y="7.5" width="8" height="5" fill="#bbb" stroke="#000"/><path d="M7 9h1v2h-1z"/>'),
  locked: icon('<path d="M4.5 7V4.5a3 3 0 0 1 6 0V7" fill="none" stroke="#000"/><rect x="3.5" y="7.5" width="8" height="5" fill="#bbb" stroke="#000"/><path d="M7 9h1v2h-1z"/>'),
  detailed: '<span class="ch-question">?</span>',
};

const button = (name: HelpButton, drawing: string, tip: string, isPressed: boolean, isGreyed = false): string =>
  `<button type="button" class="ch-button${isGreyed ? " is-greyed" : ""}" data-button="${name}" title="${tip}" aria-pressed="${isPressed}">${drawing}</button>`;

export function helpWindow(content: HelpContent, { isLocked, isFull }: HelpWindowState): string {
  const buttons =
    button("full", isFull ? ICONS.full : ICONS.short, isFull ? "Hide Optional Terminals and Full Path" : "Show Optional Terminals and Full Path", isFull) +
    button("lock", isLocked ? ICONS.locked : ICONS.open, isLocked ? "Unlock (Ctrl+Shift+L)" : "Lock (Ctrl+Shift+L)", isLocked) +
    button("detailed", ICONS.detailed, NO_DETAILED_HELP, false, true);
  return `<div class="ch-scroll"><div class="ch-content">${contentHtml(content)}</div></div><div class="ch-buttons">${buttons}</div>`;
}
