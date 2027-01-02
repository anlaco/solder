// The packed Solder opens no DevTools port: whoever reaches one drives every page, and with it the preload's bridge to
// files and instruments. Electron's fuses close Node's `--inspect` and not Chromium's own switches (DT-169). In the
// repository they stay, since the trials by hand drive the editor through them.

import type { App } from "electron";

/** Chromium's switches that let another program drive the pages. */
export const DEBUGGING_SWITCHES = ["remote-debugging-port", "remote-debugging-pipe", "remote-debugging-address"];

/** Takes them out of the command line when `app` is packed: call it while the main module loads, before Chromium reads them. */
export function closeDebuggingPort({ isPackaged, commandLine }: Pick<App, "isPackaged" | "commandLine">): void {
  if (isPackaged) DEBUGGING_SWITCHES.forEach((name) => commandLine.removeSwitch(name));
}
