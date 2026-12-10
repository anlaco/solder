// Tools ▸ Options: a window of its own, modal over the one that asked (as the New dialog is). Its pages live in
// src/options-dialog/; the panel style it chooses is applied by the panel style manager, through the preload's
// `panelStyle.choose`, so this only opens and closes the window.

/**
 * LabVIEW's Options window, 811 x 584 with its frame (labview-captures/reports/2026-12-10-tools-options.md); the
 * windows here are given without their 33 px title bar, as the New dialog's are. Resizable and modal, as measured.
 */
const TITLE_BAR_HEIGHT = 33;
export const OPTIONS_DIALOG_SIZE = Object.freeze({ width: 811, height: 584 - TITLE_BAR_HEIGHT });
const MINIMUM_SIZE = Object.freeze({ width: 560, height: 360 });
const OPTIONS_PAGE_URL = "solder://editor/options.html";

/** `host`: `{ BrowserWindow, ipcMain, backgroundColor, icon, preload }`. */
export function createOptionsDialog({ BrowserWindow, ipcMain, backgroundColor, icon, preload }) {
  let dialogWindow = null;

  function show(owner) {
    if (dialogWindow && !dialogWindow.isDestroyed()) return dialogWindow.focus();
    dialogWindow = new BrowserWindow({
      ...OPTIONS_DIALOG_SIZE,
      minWidth: MINIMUM_SIZE.width,
      minHeight: MINIMUM_SIZE.height,
      useContentSize: true,
      parent: owner ?? undefined,
      modal: !!owner,
      minimizable: false,
      title: "Options",
      backgroundColor,
      icon,
      show: false,
      webPreferences: { contextIsolation: true, sandbox: true, preload },
    });
    dialogWindow.setMenuBarVisibility(false);
    dialogWindow.on("page-title-updated", (event) => event.preventDefault());
    dialogWindow.once("ready-to-show", () => dialogWindow.show());
    dialogWindow.on("closed", () => {
      dialogWindow = null;
    });
    dialogWindow.loadURL(OPTIONS_PAGE_URL);
  }

  function close() {
    if (dialogWindow && !dialogWindow.isDestroyed()) dialogWindow.close();
  }

  return {
    show,
    close,
    /** `ownerOf(event)` is the window the request came from, the dialog's parent. */
    registerRequests(ownerOf) {
      ipcMain.on("options:open", (event) => show(ownerOf(event)));
      ipcMain.on("options:close", close);
    },
  };
}
