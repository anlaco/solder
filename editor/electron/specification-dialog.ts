// The Properties dialog of a build specification (DT-145 step 9): a window of its own, modal over the Project Explorer that
// asked, whose page is editor/src/build-specification. Electron is given from outside, as in options-dialog.mjs.

import { existsSync } from "node:fs";
import path from "node:path";

import type { BrowserWindow, Dialog, IpcMain, WebContents } from "electron";
import type { SpecificationAnswer, SpecificationRequest } from "../src/build-specification/specification-state.ts";

/** LabVIEW's, 850 x 545 (labview-captures/reports/2026-12-22-build-specification-dialog.md Q3), measured with no window frame. */
const DIALOG_SIZE = Object.freeze({ width: 850, height: 545 });
const DIALOG_PAGE_URL = "solder://editor/build-specification.html";

/** The folder, or the nearest above it that is there: a system's dialog told to start in one that is not opens anywhere. */
export function nearestFolder(folder: string, exists: (candidate: string) => boolean = existsSync): string {
  let nearest = path.resolve(folder);
  while (!exists(nearest) && path.dirname(nearest) !== nearest) nearest = path.dirname(nearest);
  return nearest;
}

interface SpecificationDialogHost {
  BrowserWindow: typeof BrowserWindow;
  dialog: Dialog;
  ipcMain: IpcMain;
  backgroundColor: string;
  icon: string;
  preload: string;
}

export function createSpecificationDialog({ BrowserWindow, dialog, ipcMain, backgroundColor, icon, preload }: SpecificationDialogHost) {
  /** The open dialogs, by the id of their page: what each shows, and what is done with its answer. */
  const open = new Map<number, { window: BrowserWindow; request: SpecificationRequest; answer: SpecificationAnswer | null }>();
  const openOf = (contents: WebContents) => open.get(contents.id);

  /** Shows `request` over `owner`: what the dialog closed with, or null if it was cancelled. */
  function edit(request: SpecificationRequest, owner?: BrowserWindow): Promise<SpecificationAnswer | null> {
    // Not every window manager holds the owner of a modal window: the one that is open comes forward instead of a second one.
    const already = [...open.values()].find(({ window }) => owner && window.getParentWindow() === owner);
    if (already) {
      already.window.focus();
      return Promise.resolve(null);
    }
    const window = new BrowserWindow({
      ...DIALOG_SIZE,
      useContentSize: true,
      parent: owner,
      modal: !!owner,
      minimizable: false,
      resizable: false,
      title: `${request.name} Properties`,
      backgroundColor,
      icon,
      show: false,
      webPreferences: { contextIsolation: true, sandbox: true, preload },
    });
    const contentsId = window.webContents.id;
    open.set(contentsId, { window, request, answer: null });
    window.setMenuBarVisibility(false);
    window.on("page-title-updated", (event) => event.preventDefault());
    window.once("ready-to-show", () => window.show());
    window.loadURL(DIALOG_PAGE_URL);
    return new Promise((resolve) => {
      window.on("closed", () => {
        resolve(open.get(contentsId)!.answer);
        open.delete(contentsId);
      });
    });
  }

  async function chooseFolder(contents: WebContents, folder: string): Promise<string | null> {
    const asking = openOf(contents);
    if (!asking) return null;
    const { canceled, filePaths } = await dialog.showOpenDialog(asking.window, { title: "Select Destination Directory", defaultPath: nearestFolder(folder), properties: ["openDirectory", "createDirectory"] });
    return canceled ? null : (filePaths[0] ?? null);
  }

  return {
    edit,
    registerRequests() {
      ipcMain.handle("build-specification:request", (event) => openOf(event.sender)?.request);
      ipcMain.handle("build-specification:choose-folder", (event, folder: string) => chooseFolder(event.sender, folder));
      ipcMain.on("build-specification:close", (event, answer: SpecificationAnswer | null) => {
        const closing = openOf(event.sender);
        if (!closing) return;
        closing.answer = answer;
        closing.window.close();
      });
    },
  };
}
