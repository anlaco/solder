// Keeps every window of the editor on Solder's own pages (DT-133 §4). The preload gives each page `window.solder`,
// the bridge to files, Runs and instruments, and Electron gives it to whatever page a window shows. A link or a script
// would otherwise take the window to a page that is not Solder's, with the bridge in its reach, on a Chromium that a
// defence installation may keep for years (seen in the running editor on 2026-12-15; a file dropped from the desktop
// is unverified). Electron's security checklist names the two doors closed here: navigation, and windows opened by a
// page.

/** The scheme and host every page of the editor is served from (main.mjs, `protocol.handle("solder")`). */
const EDITOR_PROTOCOL = "solder:";
const EDITOR_HOST = "editor";

/** Whether `url` is one of the editor's own pages. Anything that does not parse is not. */
export function isEditorPage(url) {
  if (typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === EDITOR_PROTOCOL && parsed.host === EDITOR_HOST;
  } catch {
    return false;
  }
}

/**
 * Guards one web contents: a navigation of any of its frames, or a redirect, that leaves the editor's pages is
 * cancelled, and no page opens a window (the main process opens every window Solder has). `warn` hears what was
 * refused. Navigations the main process starts with `loadURL` do not pass through these events.
 */
export function guardNavigation(contents, { warn = console.warn } = {}) {
  const refuseOutside = (event) => {
    if (isEditorPage(event.url)) return;
    event.preventDefault();
    warn(`Navigation outside Solder's pages refused: ${event.url}`);
  };
  contents.on("will-frame-navigate", refuseOutside);
  contents.on("will-redirect", refuseOutside);
  contents.setWindowOpenHandler(({ url }) => {
    warn(`A window opened by a page refused: ${url}`);
    return { action: "deny" };
  });
}

/** Guards every web contents the application creates, from the first one on: call it before any window is opened. */
export function guardEveryPage(app, options) {
  app.on("web-contents-created", (_event, contents) => guardNavigation(contents, options));
}
