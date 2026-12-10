// The sizes the developer drags in the docked window (DT-101 §5, amended 2026-12-10): the Project Explorer's column
// against the middle and, with the middle split (Ctrl+T), the Front Panel against the Block Diagram. Pure: dock-layout.mjs
// turns them into rectangles; they are application preferences, never part of an .ovi.

/** The strip between two parts, where the splitter sits and is grabbed. */
export const SPLITTER_THICKNESS = 5;
/** The column's first width (DT-101 §5's first version) and the least a drag can leave it: its toolbar and tree stay usable. */
export const DEFAULT_EXPLORER_WIDTH = 300;
export const MIN_EXPLORER_WIDTH = 150;
/** The least the middle keeps, unsplit, and the least each half keeps, split: no part can be dragged away. */
export const MIN_MIDDLE_WIDTH = 200;
export const MIN_PANE_WIDTH = 200;
/** Split, the Front Panel and the Block Diagram share the middle equally until dragged. */
export const DEFAULT_SPLIT_RATIO = 0.5;

/** The divisions of the docked window that have a splitter. */
export const DIVIDERS = Object.freeze({ EXPLORER: "explorer", PANES: "panes" });

/**
 * The explorer's width in px, and the split as the Front Panel's fraction of the middle: a fraction survives the window
 * being resized, a column of px is what the developer sets against the tree's text.
 */
export const DEFAULT_SIZES = Object.freeze({ explorerWidth: DEFAULT_EXPLORER_WIDTH, splitRatio: DEFAULT_SPLIT_RATIO });

const clamp = (value, least, most) => Math.min(Math.max(value, least), most);

/** The sizes a preferences file may hold, each one kept only if it is a sensible number; the rest are the defaults. */
export function sanitizeSizes(raw) {
  const explorerWidth = Number.isFinite(raw?.explorerWidth) && raw.explorerWidth > 0 ? Math.round(raw.explorerWidth) : DEFAULT_SIZES.explorerWidth;
  const splitRatio = Number.isFinite(raw?.splitRatio) && raw.splitRatio > 0 && raw.splitRatio < 1 ? raw.splitRatio : DEFAULT_SIZES.splitRatio;
  return { explorerWidth, splitRatio };
}

/**
 * The explorer's column: what is asked, within the minimums. A window too narrow for both minimums gives it half
 * of the room, as the first version did, so the middle never vanishes.
 */
function explorerColumn(windowWidth, split, requested) {
  const middleMinimum = split ? 2 * MIN_PANE_WIDTH + SPLITTER_THICKNESS : MIN_MIDDLE_WIDTH;
  const most = windowWidth - SPLITTER_THICKNESS - middleMinimum;
  if (most < MIN_EXPLORER_WIDTH) return Math.max(0, Math.floor((windowWidth - SPLITTER_THICKNESS) / 2));
  return clamp(requested, MIN_EXPLORER_WIDTH, most);
}

/** The Front Panel's width in a middle of `middleWidth`, the Block Diagram taking the rest after the splitter. */
function firstPane(middleWidth, requested) {
  const room = Math.max(0, middleWidth - SPLITTER_THICKNESS);
  if (room < 2 * MIN_PANE_WIDTH) return Math.floor(room / 2);
  return clamp(requested, MIN_PANE_WIDTH, room - MIN_PANE_WIDTH);
}

/**
 * Where the vertical divisions fall, in px across `windowWidth`: `{ explorerWidth, middleX, middleWidth, firstPaneWidth }`.
 * `explorerWidth` is 0 with no explorer (no project open), and then there is no splitter either.
 */
export function horizontalLayout(windowWidth, { hasExplorer, split }, sizes) {
  const explorerWidth = hasExplorer ? explorerColumn(windowWidth, split, sizes.explorerWidth) : 0;
  const middleX = hasExplorer ? explorerWidth + SPLITTER_THICKNESS : 0;
  const middleWidth = Math.max(0, windowWidth - middleX);
  const room = Math.max(1, middleWidth - SPLITTER_THICKNESS);
  const firstPaneWidth = split ? firstPane(middleWidth, Math.round(room * sizes.splitRatio)) : middleWidth;
  return { explorerWidth, middleX, middleWidth, firstPaneWidth };
}

/**
 * The sizes after dragging a splitter `deltaX` px from where it was grabbed. `start` is what `horizontalLayout` gave then
 * (the sizes as shown, not as stored: a stored one may have been held back by a small window). `frame`:
 * `{ width, hasExplorer, split }`. The size stored is the clamped one, so dragging past a limit stores nothing past it.
 */
export function resizeByDrag(sizes, divider, start, deltaX, frame) {
  if (divider === DIVIDERS.EXPLORER && frame.hasExplorer) {
    return { ...sizes, explorerWidth: explorerColumn(frame.width, frame.split, start.explorerWidth + deltaX) };
  }
  if (divider === DIVIDERS.PANES && frame.split) {
    const room = Math.max(1, start.middleWidth - SPLITTER_THICKNESS);
    return { ...sizes, splitRatio: firstPane(start.middleWidth, start.firstPaneWidth + deltaX) / room };
  }
  return sizes;
}

/** A splitter double-clicked: that division goes back to its first size (Solder's choice, as a double click does in most editors). */
export function resetDivider(sizes, divider) {
  if (divider === DIVIDERS.EXPLORER) return { ...sizes, explorerWidth: DEFAULT_SIZES.explorerWidth };
  if (divider === DIVIDERS.PANES) return { ...sizes, splitRatio: DEFAULT_SIZES.splitRatio };
  return sizes;
}

/**
 * A splitter being dragged. The pointer is the screen's (`screenX`), since the strip moves under it while the parts
 * resize. `begin` remembers the sizes as shown; `move` gives the sizes for the pointer's new place, null when no drag is on.
 */
export function createSplitterDrag() {
  let drag = null;
  return {
    begin(divider, screenX, start) {
      drag = { divider, screenX, start };
    },
    move: (screenX, sizes, frame) => (drag ? resizeByDrag(sizes, drag.divider, drag.start, screenX - drag.screenX, frame) : null),
    /** Whether a drag was on: the sizes are then final and worth keeping. */
    end() {
      const wasOn = drag !== null;
      drag = null;
      return wasOn;
    },
  };
}
