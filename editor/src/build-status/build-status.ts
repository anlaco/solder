// The page of a build's window (DT-145 step 9): it draws what the main process says of the build and sends its buttons.

import { installPageFont } from "../common/page-font.mjs";
import { buildStatusWindow } from "./build-status-view.ts";
import type { BuildStatus } from "./build-status-view.ts";

interface BuildStatusBridge {
  /** The build as it is now, for a window that has just opened. */
  current(): Promise<BuildStatus | null>;
  onChanged(callback: (status: BuildStatus) => void): void;
  press(action: string): void;
}

const bridge = (window as unknown as { solder: { buildStatus: BuildStatusBridge } }).solder.buildStatus;

function show(status: BuildStatus): void {
  document.body.innerHTML = buildStatusWindow(status);
  document.querySelector<HTMLElement>(".defecto")?.focus();
}

installPageFont();
bridge.onChanged(show);
const status = await bridge.current();
if (status) show(status);

document.addEventListener("click", (event) => {
  const action = (event.target as Element).closest<HTMLElement>("[data-action]")?.dataset.action;
  if (action) bridge.press(action);
});
document.addEventListener("keydown", (event) => {
  // Esc is the button that ends the window: Cancel while it builds, Done or Close after.
  if (event.key === "Escape") bridge.press(document.querySelector('[data-action="cancel"]:enabled') ? "cancel" : "close");
});
