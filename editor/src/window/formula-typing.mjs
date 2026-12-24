// The keys and presses that go to a Formula Node's text, a <textarea> of the page, and those that are still the editor's (DT-152). Measured in
// LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-24-formula-node-look-editing.md C): Enter starts a line, Tab writes nothing,
// Escape neither ends nor undoes the edit, and Numpad Enter ends it.

/** The formula text under `element`, or null. */
export const formulaTextOf = (element) => element?.closest?.("textarea[data-formula-text]") ?? null;
export const formulaNodeOfText = (textarea) => textarea.dataset.formulaText;

/** The Ctrl shortcuts a text answers itself: all, copy, cut, paste, undo and redo. */
const TEXT_SHORTCUTS = new Set(["a", "c", "x", "v", "z", "y"]);

/**
 * Whose a key pressed in the text is: "text" for the browser to write or move; "nothing" for one that does nothing; "end" to end the edit; "editor" to
 * end it and then do what the key does in the editor (Ctrl+R, Ctrl+S, F1…).
 */
export function keyOwner({ key, code, ctrlKey, metaKey, altKey }) {
  const isShortcut = ctrlKey || metaKey;
  if (code === "NumpadEnter" || (isShortcut && key === "Enter")) return "end";
  if (key === "Tab" || key === "Escape") return "nothing";
  if (isShortcut) return TEXT_SHORTCUTS.has(key.toLowerCase()) || key.length > 1 ? "text" : "editor";
  return altKey || /^F\d+$/.test(key) ? "editor" : "text";
}
