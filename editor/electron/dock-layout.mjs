// Solder's docked view (DT-101): where each page goes in the docked window, which OVI tab is active, and the preference
// that says which view is on. Pure: dock-window.mjs applies it to Electron's views.

import { DEFAULT_EXPLORER_WIDTH, DEFAULT_SIZES, SPLITTER_THICKNESS, horizontalLayout, sanitizeSizes } from "./dock-sizes.mjs";
import { preferencesFromText, preferencesToText } from "./preferences-file.mjs";

export { DEFAULT_SIZES, DIVIDERS, SPLITTER_THICKNESS } from "./dock-sizes.mjs";

/** The two layouts: LabVIEW's floating windows, and Solder's docked window. */
export const LAYOUTS = Object.freeze({ FLOATING: "floating", DOCKED: "docked" });
export const FRONT_PANEL = "front-panel";
export const BLOCK_DIAGRAM = "block-diagram";

/** The explorer's first width, and the bar of tabs above the middle (DT-101 §5); the width is now dragged (dock-sizes.mjs). */
export const LEFT_COLUMN_WIDTH = DEFAULT_EXPLORER_WIDTH;
export const TAB_BAR_HEIGHT = 32;
/** The one toolbar row across the top, under the native menu bar (DT-101 §7): room for LabVIEW's 22 px buttons and the icons. */
export const TOOLBAR_HEIGHT = 36;

/**
 * The rectangles of the docked window's parts, in its content area of `width` × `height`: the toolbar row across the top,
 * the explorer under it on the left (null when no project is open), the bar of tabs, and the Front Panel and Block
 * Diagram of the active OVI. Unsplit, both take the whole middle and only one is shown; split (Ctrl+T), the Front Panel
 * takes the left part and the Block Diagram the right. `sizes` (dock-sizes.mjs) say how wide each is; a strip of
 * SPLITTER_THICKNESS is left between parts, and `splitters` gives its rectangle (null where there is no division).
 */
export function dockBounds({ width, height }, { hasExplorer, split, sizes = DEFAULT_SIZES }) {
  const columns = horizontalLayout(width, { hasExplorer, split }, sizes);
  const belowToolbar = Math.max(0, height - TOOLBAR_HEIGHT);
  const middleTop = TOOLBAR_HEIGHT + TAB_BAR_HEIGHT;
  const middleHeight = Math.max(0, belowToolbar - TAB_BAR_HEIGHT);
  const toolbar = { x: 0, y: 0, width, height: TOOLBAR_HEIGHT };
  const explorer = hasExplorer ? { x: 0, y: TOOLBAR_HEIGHT, width: columns.explorerWidth, height: belowToolbar } : null;
  const tabBar = { x: columns.middleX, y: TOOLBAR_HEIGHT, width: columns.middleWidth, height: TAB_BAR_HEIGHT };
  const middle = { x: columns.middleX, y: middleTop, width: columns.middleWidth, height: middleHeight };
  const explorerSplitter = hasExplorer ? { x: columns.explorerWidth, y: TOOLBAR_HEIGHT, width: SPLITTER_THICKNESS, height: belowToolbar } : null;
  if (!split) return { toolbar, explorer, tabBar, [FRONT_PANEL]: middle, [BLOCK_DIAGRAM]: middle, splitters: { explorer: explorerSplitter, panes: null } };
  const secondX = columns.middleX + columns.firstPaneWidth + SPLITTER_THICKNESS;
  return {
    toolbar,
    explorer,
    tabBar,
    [FRONT_PANEL]: { ...middle, width: columns.firstPaneWidth },
    [BLOCK_DIAGRAM]: { ...middle, x: secondX, width: Math.max(0, columns.middleX + columns.middleWidth - secondX) },
    splitters: { explorer: explorerSplitter, panes: { x: secondX - SPLITTER_THICKNESS, y: middleTop, width: SPLITTER_THICKNESS, height: middleHeight } },
  };
}

/** The docked window's tabs: the open OVIs by id, newest last, the active one, which window each shows, and the split. */
export const emptyDock = () => ({ tabs: [], active: null, shown: {}, split: false });

/** An OVI's tab is opened, or brought forward if it is open; `kind`, the window to show (the Front Panel by default). */
export function activateTab(dock, id, kind) {
  const tabs = dock.tabs.includes(id) ? dock.tabs : [...dock.tabs, id];
  const shown = { ...dock.shown, [id]: kind ?? dock.shown[id] ?? FRONT_PANEL };
  return { ...dock, tabs, active: id, shown };
}

/**
 * An OVI's page joins the docked window before it has painted: its tab opens behind the active one, which stays on
 * screen until the page is shown (`activateTab`); with no tab active it becomes the active one, as there is nothing
 * else to show (reports/2026-11-21-visual-faults-editor.md: the new tab was blank for ~700 ms).
 */
export function openTabBehind(dock, id) {
  if (dock.active === null) return activateTab(dock, id);
  if (dock.tabs.includes(id)) return dock;
  return { ...dock, tabs: [...dock.tabs, id], shown: { ...dock.shown, [id]: dock.shown[id] ?? FRONT_PANEL } };
}

/** An OVI's tab is closed: the tab after it becomes active, or the one before when it was the last. */
export function closeTab(dock, id) {
  const index = dock.tabs.indexOf(id);
  if (index < 0) return dock;
  const tabs = dock.tabs.filter((tab) => tab !== id);
  const { [id]: _closed, ...shown } = dock.shown;
  const active = dock.active === id ? tabs[Math.min(index, tabs.length - 1)] ?? null : dock.active;
  return { ...dock, tabs, active, shown };
}

/** Ctrl+E in the docked window: the active OVI shows its other window. */
export function toggleShown(dock) {
  if (dock.active === null) return dock;
  const other = dock.shown[dock.active] === BLOCK_DIAGRAM ? FRONT_PANEL : BLOCK_DIAGRAM;
  return { ...dock, shown: { ...dock.shown, [dock.active]: other } };
}

/** Ctrl+T in the docked window: the middle is split in half, or joined again. */
export const toggleSplit = (dock) => ({ ...dock, split: !dock.split });

/** Whether a window of an OVI is on screen in the docked window. */
export function isOnScreen(dock, id, kind) {
  if (dock.active !== id) return false;
  return dock.split || dock.shown[id] === kind;
}

/**
 * The layout's keys of the preferences (preferences-file.mjs), checked: floating unless they say docked, and the docked
 * sizes, each one a sensible number or its default.
 */
export function layoutPreferencesFrom(preferences) {
  return { layout: preferences?.layout === LAYOUTS.DOCKED ? LAYOUTS.DOCKED : LAYOUTS.FLOATING, dockSizes: sanitizeSizes(preferences?.dockSizes) };
}

/** The layout's keys as they are written back: the sizes an older file lacked are the defaults. */
export const layoutPreferencesOf = ({ layout, dockSizes }) => ({ layout, dockSizes: sanitizeSizes(dockSizes) });

/** The layout's keys read from a preferences file's text. */
export const readPreferences = (text) => layoutPreferencesFrom(preferencesFromText(text));

/** A preferences file's text with only the layout's keys. */
export const preferencesText = (preferences) => preferencesToText(layoutPreferencesOf(preferences));
