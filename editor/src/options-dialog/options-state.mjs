// What Tools ▸ Options shows and decides. Pure: the page only turns DOM events into these calls, so the category list,
// the Panel Style choice and what OK does are tested without a browser.

import { OPENING_CATEGORY, categoryById } from "./options-categories.mjs";

/** `panelStyle` is what `window.solder.panelStyle.get()` answers: `{ current, choices: [{ name, label }] }`. */
export const initialState = ({ current, choices }) => ({
  category: OPENING_CATEGORY,
  choices,
  appliedStyle: current,
  selectedStyle: current,
});

/** A greyed category does nothing when clicked. */
export function selectCategory(state, id) {
  return categoryById(id)?.available ? { ...state, category: id } : state;
}

/** A name that is not one of the choices changes nothing. */
export function selectPanelStyle(state, name) {
  return state.choices.some((choice) => choice.name === name) ? { ...state, selectedStyle: name } : state;
}

/** What OK asks the main process to apply: the style chosen if it is not the one in force, otherwise nothing. */
export const styleToApply = (state) => (state.selectedStyle === state.appliedStyle ? null : state.selectedStyle);
