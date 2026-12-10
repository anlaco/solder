// Tools ▸ Options drawn as HTML: the Category list on the left, the page with its blue header and scrolling pane on the
// right, and OK, Cancel and Help at the bottom. Sizes are in options-dialog.css, from the measurement in
// labview-captures/reports/2026-12-10-tools-options.md.

import { CATEGORIES, NOT_AVAILABLE, categoryById } from "./options-categories.mjs";
import { frontPagePane } from "./options-page-view.mjs";

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function categoryRow(category, state) {
  const classes = ["od-category", category.id === state.category && "seleccionada", !category.available && "desactivado"].filter(Boolean).join(" ");
  const tip = category.available ? "" : ` title="${NOT_AVAILABLE}"`;
  const lock = category.lock ? `<span class="od-lock od-lock-${category.lock}"></span>` : `<span class="od-lock"></span>`;
  return `<div class="${classes}" data-category="${category.id}"${tip}>${lock}<span class="od-category-label">${esc(category.label)}</span></div>`;
}

const button = (action, label, { enabled = true, isDefault = false } = {}) =>
  `<div class="pv-boton od-button${isDefault ? " defecto" : ""}${enabled ? "" : ` desactivado" title="${NOT_AVAILABLE}`}" data-action="${action}">${label}</div>`;

/** The whole dialog for `state` (options-state.mjs). */
export function optionsDialog(state) {
  const page = categoryById(state.category);
  return `<div class="od-window">
  <div class="od-categories"><div class="od-categories-header">Category</div>${CATEGORIES.map((category) => categoryRow(category, state)).join("")}</div>
  <div class="od-page"><div class="od-page-header">${esc(page.label)}</div><div class="od-pane">${frontPagePane(state)}</div></div>
  <div class="od-buttons">${button("ok", "OK", { isDefault: true })}${button("cancel", "Cancel")}${button("help", "Help", { enabled: false })}</div>
</div>`;
}
