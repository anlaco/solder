// The page of Tools ▸ Options: its own window, opened over the one that asked. OK applies the panel style chosen to every
// open window (the main process saves it in the preferences); Cancel and the close button change nothing.

import { installPageFont } from "../common/page-font.mjs";
import * as State from "./options-state.mjs";
import { optionsDialog } from "./options-view.mjs";

installPageFont();
const solder = window.solder;
let state = State.initialState(await solder.panelStyle.get());

function paint() {
  const pane = document.querySelector(".od-pane");
  const scrolled = pane?.scrollTop ?? 0;
  document.body.innerHTML = optionsDialog(state);
  document.querySelector(".od-pane").scrollTop = scrolled;
}

async function accept() {
  const style = State.styleToApply(state);
  if (style) await solder.panelStyle.choose(style);
  solder.options.close();
}

document.addEventListener("click", (event) => {
  const category = event.target.closest("[data-category]");
  const style = event.target.closest("[data-style]");
  const action = event.target.closest("[data-action]");
  if (category) state = State.selectCategory(state, category.dataset.category);
  else if (style) state = State.selectPanelStyle(state, style.dataset.style);
  else if (action?.dataset.action === "ok") return accept();
  else if (action?.dataset.action === "cancel") return solder.options.close();
  paint();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Enter") return accept();
  if (event.key === "Escape") return solder.options.close();
});

paint();
