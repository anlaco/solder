// The window of a global (DT-116 §1): an OVI's Front Panel with no Block Diagram, as LabVIEW 2026 Q3 shows it
// (labview-captures/reports/2026-11-30-global-variable-window.md; local evidence, never committed):
//   - the toolbar has an empty gap where Run, Run Continuously, Abort and Pause are, then the text settings ring, Align,
//     Distribute, Resize and Reorder, and at the far right only the Context Help button: no Search (Q1);
//   - the corner has one box, the globe with the global's number, and no connector pane (Q1);
//   - File ▸ VI Properties is "Global Properties", and Window ▸ Show Block Diagram and the Tile rows are greyed (Q2).
// Pure: the window asks these questions of its inventory ids.

/** The toolbar's items a global does not draw; their places stay empty, so the rest does not move (Q1: "an empty gap"). */
const HIDDEN_TOOLBAR_ITEMS = new Set(["run", "run-continuously", "abort-execution", "pause", "search", "nigel", "save-version"]);

export const hidesToolbarItem = (itemName) => HIDDEN_TOOLBAR_ITEMS.has(itemName);

/** The menu bar's rows a global changes, by their id in the Front Panel's menus. */
const MENU = "window.front-panel.menu";
const GREYED_ROWS = [`${MENU}.window.show-block-diagram`, `${MENU}.window.tile-left-and-right`, `${MENU}.window.tile-up-and-down`];
const RENAMED_ROWS = new Map([[`${MENU}.file.vi-properties`, "Global Properties"]]);

/**
 * While a caller runs, the global's panel is locked as a running OVI's: Make Current Values Default is greyed, and
 * Reinitialize Values to Default stays, writing the defaults into the store (reports/2026-12-03-global-panel-store.md Q1, Q5).
 */
const GREYED_WHILE_A_CALLER_RUNS = [`${MENU}.edit.make-selected-values-default`];

/**
 * The variant (as the menus merge them, debug-view.mjs `mergeVariants`) of the menu `menuId` of a global's window;
 * `callerRuns`, whether an OVI that uses the global is running.
 */
export function globalMenuVariant(menuId, { callerRuns = false } = {}) {
  const inMenu = (rowId) => rowId.startsWith(`${menuId}.`) && !rowId.slice(menuId.length + 1).includes(".");
  const greyed = callerRuns ? [...GREYED_ROWS, ...GREYED_WHILE_A_CALLER_RUNS] : GREYED_ROWS;
  return { desactivados: new Set(greyed.filter(inMenu)), rotulos: new Map([...RENAMED_ROWS].filter(([rowId]) => inMenu(rowId))) };
}
