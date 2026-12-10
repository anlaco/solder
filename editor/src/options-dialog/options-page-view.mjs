// The Front Panel page of Tools ▸ Options drawn as HTML: LabVIEW's groups greyed (front-panel-groups.mjs) and Solder's
// own Panel Style group, the only part that works.

import { GROUPS_AFTER_PANEL_STYLE, GROUPS_BEFORE_PANEL_STYLE } from "./front-panel-groups.mjs";
import { NOT_AVAILABLE } from "./options-categories.mjs";

export const PANEL_STYLE_NOTE = "Solder's own: how every Front Panel is drawn. Applied to the open windows at once.";

const INDENT_PX = 16;
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const indentStyle = (indent) => (indent ? ` style="margin-left:${indent * INDENT_PX}px"` : "");
const greyed = `desactivado" title="${NOT_AVAILABLE}`;

const box = (kind) => `<span class="pv-casilla${kind === "radio" ? " redonda" : ""}"></span>`;

function toggle(item, kind) {
  return `<div class="pv-${kind} od-option${item.checked ? " marcada" : ""} ${greyed}"${indentStyle(item.indent)}>${box(kind)}<span class="pv-texto">${esc(item.label)}</span></div>`;
}

const labelled = (item, field) => `<div class="od-labelled"${indentStyle(item.indent)}><div class="od-caption-line ${greyed}">${esc(item.label)}</div>${field}</div>`;

const slider = (item) =>
  labelled(item, `<div class="od-slider ${greyed}"><div class="od-slider-track"><span class="od-slider-thumb" style="left:${item.value}%"></span></div><div class="od-slider-scale">${item.scale.map((mark) => `<span>${mark}</span>`).join("")}</div></div>`);

const RENDERERS = {
  check: (item) => toggle(item, "check"),
  radio: (item) => toggle(item, "radio"),
  number: (item) => labelled(item, `<div class="od-field od-number ${greyed}"><span>${esc(item.value)}</span><span class="od-spin">&#9650;&#9660;</span></div>`),
  combo: (item) => labelled(item, `<div class="od-field od-combo ${greyed}"><span>${esc(item.value)}</span><span class="od-drop">&#9662;</span></div>`),
  slider,
  note: (item) => `<div class="od-note"${indentStyle(item.indent)}>${esc(item.label)}</div>`,
};

const group = (title, itemsHtml, extraClass = "") => `<section class="od-group${extraClass}"><h3 class="od-group-title">${esc(title)}</h3>${itemsHtml}</section>`;
const greyedGroup = ({ title, items }) => group(title, items.map((item) => RENDERERS[item.kind](item)).join(""));

/** Solder's group: one enabled radio per panel style on offer, the selected one marked. */
export function panelStyleGroup(state) {
  const radios = state.choices
    .map(({ name, label }) => `<div class="pv-radio od-option od-style${name === state.selectedStyle ? " marcada" : ""}" data-style="${esc(name)}" role="radio" aria-checked="${name === state.selectedStyle}"><span class="pv-casilla redonda"></span><span class="pv-texto">${esc(label)}</span></div>`)
    .join("");
  return group("Panel Style", `${radios}<div class="od-note">${esc(PANEL_STYLE_NOTE)}</div>`, " od-solder-own");
}

/** The scrolling pane of the Front Panel page. */
export const frontPagePane = (state) => [...GROUPS_BEFORE_PANEL_STYLE.map(greyedGroup), panelStyleGroup(state), ...GROUPS_AFTER_PANEL_STYLE.map(greyedGroup)].join("");
