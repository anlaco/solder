// A page follows the panel style chosen in Tools ▸ Options while it is open (DT-058, panel-style-manager.mjs): told by
// the main process, it loads the new sheet and only then repaints with the new style's class, so the panel never
// shows one style's markup class with the other's rules.

import { CHOSEN_PANEL_STYLE_ROUTE, isPanelStyle } from "./panel-style.mjs";

/** The <link> of the chosen sheet in the page (index.html), found by its route. */
const chosenSheetLink = (documentToSearch) =>
  [...documentToSearch.querySelectorAll('link[rel="stylesheet"]')].find((link) => new URL(link.href).pathname === CHOSEN_PANEL_STYLE_ROUTE);

/** Points the link at the sheet again, with the style's name so the browser fetches it anew; resolves once it loaded. */
function reloadChosenSheet(link, name) {
  return new Promise((resolve) => {
    link.addEventListener("load", resolve, { once: true });
    link.addEventListener("error", resolve, { once: true });
    link.href = `${CHOSEN_PANEL_STYLE_ROUTE.slice(1)}?style=${encodeURIComponent(name)}`;
  });
}

/**
 * Calls `onChange(name)` each time the style changes, after the sheet is in. `bridge` is `window.solder.panelStyle`;
 * with no bridge (a test page), nothing is followed.
 */
export function followPanelStyle(bridge, onChange, documentToSearch = document) {
  bridge?.onChanged(async (name) => {
    if (!isPanelStyle(name)) return;
    const link = chosenSheetLink(documentToSearch);
    if (link) await reloadChosenSheet(link, name);
    onChange(name);
  });
}
