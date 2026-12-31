// The Context Help window (DT-162): one for the application, beside whatever windows are open. The main process holds what it shows, so that closing it and opening it again gives the same (measured);
// the pages send it the help of what the pointer is over, and are told whether it is open, locked or full.

import type { BrowserWindow, IpcMain, Rectangle, WebContents } from "electron";
import type { HelpContent, HelpWindowState } from "../src/context-help/help-content.ts";

const PAGE_URL = "solder://editor/context-help.html";
/** Its size with nothing to show, and the least it can have (measured: 251 x 137, 100 x 100). */
const FIRST_SIZE = { width: 251, height: 137 };
const MINIMUM = { width: 100, height: 100 };
/** The most it grows by itself; what does not fit is reached with its scroll bars. */
const MAXIMUM = { width: 640, height: 560 };
/** Nearer than this to an edge of the screen, the window keeps to that edge when its size changes. */
const NEAR_EDGE = 60;

/** Where a window of `bounds` goes with a new `size`: it keeps its top left corner, or its right or its bottom edge when it is by that of `screenArea` (measured). */
export function fittedBounds(bounds: Rectangle, size: { width: number; height: number }, screenArea: Rectangle): Rectangle {
  const isByRight = screenArea.x + screenArea.width - (bounds.x + bounds.width) < NEAR_EDGE;
  const isByBottom = screenArea.y + screenArea.height - (bounds.y + bounds.height) < NEAR_EDGE;
  return { x: isByRight ? bounds.x + bounds.width - size.width : bounds.x, y: isByBottom ? bounds.y + bounds.height - size.height : bounds.y, ...size };
}

const between = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, Math.round(value)));

interface ContextHelpHost {
  BrowserWindow: typeof BrowserWindow;
  ipcMain: IpcMain;
  screenAreaOf(bounds: Rectangle): Rectangle;
  /** Tells every page. */
  broadcast(channel: string, ...values: unknown[]): void;
  preferences: { values(): Record<string, unknown>; update(keys: Record<string, unknown>): unknown };
  backgroundColor: string;
  icon: string;
  preload: string;
}

const PREFERENCE = "contextHelpPlace";

export function createContextHelpWindow({ BrowserWindow, ipcMain, screenAreaOf, broadcast, preferences, backgroundColor, icon, preload }: ContextHelpHost) {
  let window: BrowserWindow | null = null;
  let content: HelpContent | null = null;
  let lastSender: WebContents | null = null;
  let state: HelpWindowState = { isOpen: false, isLocked: false, isFull: false };

  function setState(changed: Partial<HelpWindowState>): void {
    state = { ...state, ...changed };
    window?.webContents.send("context-help:state-changed", state);
    broadcast("context-help:state-changed", state);
  }

  function savedPlace(): { x: number; y: number } | undefined {
    const place = preferences.values()[PREFERENCE] as { x?: unknown; y?: unknown } | undefined;
    return typeof place?.x === "number" && typeof place.y === "number" ? { x: place.x, y: place.y } : undefined;
  }

  function open(): void {
    const opened = new BrowserWindow({
      ...FIRST_SIZE,
      ...savedPlace(),
      minWidth: MINIMUM.width,
      minHeight: MINIMUM.height,
      useContentSize: true,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      title: "Context Help",
      backgroundColor,
      icon,
      show: false,
      webPreferences: { contextIsolation: true, sandbox: true, preload },
    });
    window = opened;
    opened.setMenuBarVisibility(false);
    // It comes without taking the keyboard from the window one is working in.
    opened.once("ready-to-show", () => opened.showInactive());
    opened.on("close", () => {
      const { x, y } = opened.getBounds();
      preferences.update({ [PREFERENCE]: { x, y } });
    });
    opened.on("closed", () => {
      window = null;
      // Closing it lets go of the lock (measured).
      setState({ isOpen: false, isLocked: false });
    });
    opened.loadURL(PAGE_URL);
    setState({ isOpen: true });
  }

  const toggle = (): void => (window ? window.close() : open());

  function fit(sender: WebContents, size: { width: number; height: number }): void {
    if (!window || sender.id !== window.webContents.id) return;
    const bounds = window.getContentBounds();
    const fitted = { width: between(size.width, MINIMUM.width, MAXIMUM.width), height: between(size.height, MINIMUM.height, MAXIMUM.height) };
    window.setContentBounds(fittedBounds(bounds, fitted, screenAreaOf(bounds)));
  }

  return {
    /** The application's windows gone but this one, it goes too: it would keep Solder running with nothing on screen but help. */
    closeWithTheLast(otherWindows: number): void {
      if (window && otherWindows === 0) window.close();
    },
    window: () => window,
    /** Above Solder's other windows, and not above those of another application. */
    applicationHasFocus(hasFocus: boolean): void {
      window?.setAlwaysOnTop(hasFocus);
    },
    registerRequests(): void {
      ipcMain.handle("context-help:state", () => state);
      ipcMain.handle("context-help:content", () => content);
      ipcMain.on("context-help:toggle", toggle);
      ipcMain.on("context-help:toggle-lock", () => window && setState({ isLocked: !state.isLocked }));
      ipcMain.on("context-help:toggle-full", () => setState({ isFull: !state.isFull }));
      ipcMain.on("context-help:fit", (event, size: { width: number; height: number }) => fit(event.sender, size));
      ipcMain.on("context-help:show", (event, shown: HelpContent) => {
        if (!window || state.isLocked) return;
        content = shown;
        window.webContents.send("context-help:content-changed", content);
        // The page that had sent the help before has no more of its own on the window.
        if (lastSender && lastSender !== event.sender && !lastSender.isDestroyed()) lastSender.send("context-help:shown");
        lastSender = event.sender;
      });
    },
  };
}
