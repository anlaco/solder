// The Edit menu of the Front Panel and the Block Diagram: which rows are
// greyed out and which change their name with what is selected, as measured in
// labview-captures/create-paste/ (edit-menu-diagram-nothing-selected.png,
// edit-menu-diagram-with-selection.png and edit-menu-panel-with-control-selected.png).
//
// A pure module: the window passes what it knows and gets what to paint.

/** The commands of the menu that do something, by the last segment of their id. */
export const EDIT_COMMANDS = ["undo", "redo", "cut", "copy", "paste", "delete", "select-all", "remove-breakpoints-from-hierarchy"];

/**
 * The commands only the Block Diagram's Edit menu runs: on the panel Remove Broken Wires is not done (DT-046
 * measured the diagram). Its default-value rows act on every panel object (DT-053).
 */
export const DIAGRAM_EDIT_COMMANDS = ["create-subvi", "remove-broken-wires-from-selection", "make-current-values-default", "reinitialize-values-to-default"];

/** The commands only the Front Panel's Edit menu runs: its default-value rows act on the selection, or on every object (DT-053); Customize Control... needs one object (DT-107). */
export const PANEL_EDIT_COMMANDS = ["make-selected-values-default", "reinitialize-selected-values-to-default", "customize-control"];

/** The id of the Edit menu of a window ("front-panel" or "block-diagram"). */
export const editMenuId = (windowName) => `window.${windowName}.menu.edit`;

/**
 * The rows of the menu the state of the window greys out: Undo and Redo with
 * no step to go to; Cut, Copy and Delete with nothing selected (Delete also
 * works on a selected wire); Paste with an empty clipboard (unverified: the
 * captures were taken with something copied). On the diagram, the rows that act
 * "from Selection" say "Remove Broken Wires" and "Clean Up Diagram" with nothing
 * selected; on the panel, the "Selected Values" rows say "Make Current Values
 * Default" and "Reinitialize Values to Default" (measured, DT-053). Those two are
 * always enabled.
 *   canUndo, canRedo      the history has a step to go to
 *   canCopy               a node or a panel object is selected
 *   hasSelection          anything at all is selected
 *   canCustomize          exactly one panel object is selected: Customize Control... of the panel is enabled (measured, DT-107;
 *                         the diagram's is greyed always, and is not built)
 *   clipboardFilled       something was copied
 *   undoName, redoName    what the step to undo or to redo is called, if it has a name: the rows say "Undo Change
 *                         Attribute" (measured on an Express OVI's dialog, DT-069)
 */
export function editMenuVariants(windowName, { canUndo, canRedo, canCopy, hasSelection, canCustomize = false, clipboardFilled, undoName, redoName }) {
  const row = (name) => `${editMenuId(windowName)}.${name}`;
  const desactivados = new Set();
  if (!canUndo) desactivados.add(row("undo"));
  if (!canRedo) desactivados.add(row("redo"));
  if (!canCopy) {
    desactivados.add(row("cut"));
    desactivados.add(row("copy"));
  }
  if (!hasSelection) desactivados.add(row("delete"));
  // Greyed with nothing selected, enabled even with what is nothing to take out (measured, DT-164).
  if (!hasSelection && windowName === "block-diagram") {
    desactivados.add(row("create-subvi"));
    // Solder's own, under it (DT-164 §2).
    desactivados.add(row("create-context-region"));
  }
  if (!clipboardFilled) desactivados.add(row("paste"));
  if (windowName === "front-panel" && !canCustomize) desactivados.add(row("customize-control"));
  const rotulos = new Map();
  if (canUndo && undoName) rotulos.set(row("undo"), `Undo ${undoName}`);
  if (canRedo && redoName) rotulos.set(row("redo"), `Redo ${redoName}`);
  if (windowName === "block-diagram" && !hasSelection) {
    rotulos.set(row("remove-broken-wires-from-selection"), "Remove Broken Wires");
    rotulos.set(row("clean-up-selection"), "Clean Up Diagram");
  }
  if (windowName === "front-panel" && !hasSelection) {
    rotulos.set(row("make-selected-values-default"), "Make Current Values Default");
    rotulos.set(row("reinitialize-selected-values-to-default"), "Reinitialize Values to Default");
  }
  return { desactivados, rotulos };
}
