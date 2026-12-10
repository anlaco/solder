// The panel style of the editor (DT-058 §1, the editor level): which one the Front Panels show, kept in the application's
// preferences (preferences-file.mjs) once the user chooses one in Tools ▸ Options ▸ Front Panel. A change is applied at
// once to every open window: each page is told and swaps its sheet (front-panel/panel-style-live.mjs), with no restart.
// A user who never chose has no preference written, so the default of each release (a featured joke or Solder) reaches them.

import { PANEL_STYLES, isPanelStyle, panelStyleToShow } from "../src/front-panel/panel-style.mjs";

/** The styles as Options lists them: `[{ name, label }]`, in the order of PANEL_STYLES. */
export const panelStyleChoices = () => Object.entries(PANEL_STYLES).map(([name, { label }]) => ({ name, label }));

/**
 * `host`: `{ preferences, isPackaged, environmentValue, broadcast(channel, ...values), warn }`. `load()` once at
 * start-up, after the preferences; `current()` is the style shown; `choose(name)` is what Options does with OK.
 */
export function createPanelStyleManager(host) {
  let current = null;

  async function choose(name) {
    if (!isPanelStyle(name)) return false;
    current = name;
    host.broadcast("panel-style:changed", name);
    await host.preferences.update({ panelStyle: name });
    return true;
  }

  return {
    load() {
      const { environmentValue, isPackaged, warn } = host;
      current = panelStyleToShow({ environmentValue, preference: host.preferences.values().panelStyle, isPackaged, warn });
    },
    current: () => current,
    choose,
    registerRequests(ipcMain) {
      ipcMain.handle("panel-style:get", () => ({ current, choices: panelStyleChoices() }));
      ipcMain.handle("panel-style:choose", (_event, name) => choose(name));
    },
  };
}
