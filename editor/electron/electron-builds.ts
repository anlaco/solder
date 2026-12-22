// Building applications in Electron (DT-145 step 9): the process that builds (build-process.ts), its windows
// (editor/src/build-status), and what runs or shows what was built. The rules are application-builds.ts's.

import { spawn } from "node:child_process";
import path from "node:path";

import type { BrowserWindow, IpcMain, Shell, UtilityProcess } from "electron";
import type { BuildStatus } from "../src/build-status/build-status-view.ts";
import type { BuildHost, BuildProcess, StatusWindow } from "./application-builds.ts";

/** LabVIEW's sizes and titles (labview-captures/reports/2026-12-22-build-specification-dialog.md Q8), measured with no window frame. */
const WINDOWS = Object.freeze({
  status: { width: 450, height: 218, title: "Build status" },
  errors: { width: 309, height: 230, title: "Build Errors" },
});
const PAGE_URL = "solder://editor/build-status.html";

export interface ElectronBuildsHost {
  BrowserWindow: typeof BrowserWindow;
  ipcMain: IpcMain;
  shell: Shell;
  fork(modulePath: string): UtilityProcess;
  backgroundColor: string;
  icon: string;
  preload: string;
}

export function createElectronBuildHost({ BrowserWindow, ipcMain, shell, fork, backgroundColor, icon, preload }: ElectronBuildsHost): BuildHost & { registerRequests(): void } {
  /** The build windows that are open, by the id of their page. */
  const open = new Map<number, { status: BuildStatus | null; press: (action: string) => void }>();

  function openWindow(kind: keyof typeof WINDOWS, onPress: (action: string) => void): StatusWindow {
    const window = new BrowserWindow({
      ...WINDOWS[kind],
      useContentSize: true,
      minimizable: true,
      backgroundColor,
      icon,
      show: false,
      webPreferences: { contextIsolation: true, sandbox: true, preload },
    });
    const { id } = window.webContents;
    const shown: { status: BuildStatus | null; press: (action: string) => void } = { status: null, press: onPress };
    open.set(id, shown);
    window.setMenuBarVisibility(false);
    window.on("page-title-updated", (event) => event.preventDefault());
    window.once("ready-to-show", () => window.show());
    window.on("closed", () => {
      open.delete(id);
      onPress("close");
    });
    window.loadURL(PAGE_URL);
    return {
      show(status) {
        shown.status = status;
        if (!window.isDestroyed()) window.webContents.send("build-status:changed", status);
      },
      close() {
        if (!window.isDestroyed()) window.close();
      },
    };
  }

  function forkBuild(): BuildProcess {
    const child = fork(path.join(import.meta.dirname, "build-process.ts"));
    return {
      start: (order) => child.postMessage(order),
      onReport: (listener) => child.on("message", listener),
      onExit: (listener) => child.on("exit", () => listener()),
      kill: () => child.kill(),
    };
  }

  return {
    fork: forkBuild,
    openWindow,
    explore: (folder) => void shell.openPath(folder),
    registerRequests() {
      ipcMain.handle("build-status:current", (event) => open.get(event.sender.id)?.status ?? null);
      ipcMain.on("build-status:press", (event, action: string) => open.get(event.sender.id)?.press(action));
    },
  };
}

/** Runs a built application on its own: it goes on when the editor closes. `onError` is told why it could not start. */
export function runApplication(program: string, onError: (message: string) => void): void {
  const child = spawn(program, [], { cwd: path.dirname(program), detached: true, stdio: "ignore" });
  child.on("error", (error) => onError(error.message));
  child.unref();
}
