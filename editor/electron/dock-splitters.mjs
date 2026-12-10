// The splitters of the docked window (DT-101 §5, amended 2026-12-10). Each page is a native view of its own, so a
// splitter cannot live inside one: each division gets a thin view of its own in the strip dockBounds leaves between the
// parts. Its page (dock-splitter.html) holds the pointer while dragging and reports it; dock-window.mjs resizes the
// parts. A view per division is created when first needed and only hidden after, so a drag never waits for a page to load.

import { WebContentsView } from "electron";
import { DIVIDERS } from "./dock-sizes.mjs";

/** `options`: `{ webPreferences, backgroundColor, url }`; the page learns which division it is from the URL's hash. */
export function createDockSplitters(options) {
  const views = new Map();

  function viewFor(frame, divider) {
    if (views.has(divider)) return views.get(divider);
    const view = new WebContentsView({ webPreferences: options.webPreferences });
    view.setBackgroundColor(options.backgroundColor);
    view.webContents.loadURL(`${options.url}#${divider}`);
    frame.contentView.addChildView(view);
    views.set(divider, view);
    return view;
  }

  return {
    /** Puts each splitter in its strip, or hides it where the division is gone: `rectangles` is dockBounds' `splitters`. */
    place(frame, rectangles) {
      for (const divider of Object.values(DIVIDERS)) {
        const rectangle = rectangles[divider];
        if (!rectangle && !views.has(divider)) continue;
        const view = viewFor(frame, divider);
        view.setVisible(!!rectangle);
        if (rectangle) view.setBounds(rectangle);
      }
    },
    isSplitter: (contents) => [...views.values()].some((view) => view.webContents.id === contents.id),
    close() {
      for (const view of views.values()) if (!view.webContents.isDestroyed()) view.webContents.close();
      views.clear();
    },
  };
}
