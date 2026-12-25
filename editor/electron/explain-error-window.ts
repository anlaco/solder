// The Explain Error window (DT-163): one, ordinary, that other windows can cover, and that brings nothing back of the last time it was open (measured,
// labview-captures/reports/2026-12-25-explain-error-window.md §1 and §4).

import type { BrowserWindow, IpcMain } from "electron";
import { NO_ERROR_YET, explainTitle } from "../src/explain-error/explained-error.ts";
import type { ExplainedError } from "../src/explain-error/explained-error.ts";

const PAGE_URL = "solder://editor/explain-error.html";
const SIZE = { width: 610, height: 320 };
const MINIMUM = { width: 527, height: 320 };

interface ExplainErrorHost {
  BrowserWindow: typeof BrowserWindow;
  ipcMain: IpcMain;
  backgroundColor: string;
  icon: string;
  preload: string;
}

export function createExplainErrorWindow({ BrowserWindow, ipcMain, backgroundColor, icon, preload }: ExplainErrorHost) {
  let window: BrowserWindow | null = null;
  let explained: ExplainedError = NO_ERROR_YET;

  function open(): void {
    const opened = new BrowserWindow({
      ...SIZE, minWidth: MINIMUM.width, minHeight: MINIMUM.height, useContentSize: true, center: true, title: explainTitle(explained), backgroundColor, icon, show: false,
      webPreferences: { contextIsolation: true, sandbox: true, preload },
    });
    window = opened;
    opened.setMenuBarVisibility(false);
    opened.on("page-title-updated", (event) => event.preventDefault());
    opened.once("ready-to-show", () => opened.show());
    opened.on("closed", () => (window = null));
    opened.loadURL(PAGE_URL);
  }

  /** With an error, the window shows it; with none, from the Help menu, one that is open comes forward as it is. */
  function explain(error: ExplainedError | null): void {
    if (error || !window) explained = error ?? NO_ERROR_YET;
    if (!window) return open();
    if (error) {
      window.setTitle(explainTitle(error));
      window.webContents.send("explain-error:changed", error);
    }
    window.show();
    window.focus();
  }

  return {
    window: () => window,
    registerRequests(): void {
      ipcMain.on("explain-error:open", (_event, error: ExplainedError | null) => explain(error));
      ipcMain.handle("explain-error:current", () => explained);
      ipcMain.on("explain-error:close", () => window?.close());
    },
  };
}
