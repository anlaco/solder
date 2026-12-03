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

/** The variant (as the menus merge them, debug-view.mjs `mergeVariants`) of the menu `menuId` of a global's window. */
export function globalMenuVariant(menuId) {
  const inMenu = (rowId) => rowId.startsWith(`${menuId}.`) && !rowId.slice(menuId.length + 1).includes(".");
  return { desactivados: new Set(GREYED_ROWS.filter(inMenu)), rotulos: new Map([...RENAMED_ROWS].filter(([rowId]) => inMenu(rowId))) };
}
