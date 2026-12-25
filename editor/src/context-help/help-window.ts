// The page of the Context Help window (DT-162): it draws what the page under the pointer sends, asks for the size of what it drew, and sends its buttons and shortcuts.

import { installPageFont } from "../common/page-font.mjs";
import { NOTHING_POINTED } from "./help-content.ts";
import { helpWindow } from "./help-view.ts";
import type { HelpContent, HelpWindowState } from "./help-content.ts";
import type { HelpButton } from "./help-view.ts";

interface ContextHelpBridge {
  state(): Promise<HelpWindowState>;
  content(): Promise<HelpContent | null>;
  onStateChanged(callback: (state: HelpWindowState) => void): void;
  onContentChanged(callback: (content: HelpContent) => void): void;
  fit(size: { width: number; height: number }): void;
  toggle(): void;
  toggleLock(): void;
  toggleFull(): void;
}

const bridge = (window as unknown as { solder: { contextHelp: ContextHelpBridge } }).solder.contextHelp;

/** The strip of the buttons. */
const BUTTONS_HEIGHT = 17;

let content: HelpContent = NOTHING_POINTED;
let state: HelpWindowState = { isOpen: true, isLocked: false, isFull: false };

function draw(): void {
  document.body.innerHTML = helpWindow(content, state);
  document.title = state.isLocked ? "Locked Context Help" : "Context Help";
}

/** The window takes the size of what it shows (measured). */
function drawAndFit(): void {
  draw();
  const drawn = document.querySelector<HTMLElement>(".ch-content")!;
  // Out of the window's own width, which the content fills when it is narrower.
  drawn.style.minWidth = "0";
  const { width, height } = drawn.getBoundingClientRect();
  drawn.style.minWidth = "";
  bridge.fit({ width: Math.ceil(width), height: Math.ceil(height) + BUTTONS_HEIGHT });
}

const ACTIONS: Record<HelpButton, () => void> = { full: () => bridge.toggleFull(), lock: () => bridge.toggleLock(), detailed: () => {} };

installPageFont();
bridge.onStateChanged((changed) => {
  state = changed;
  draw();
});
bridge.onContentChanged((changed) => {
  content = changed;
  drawAndFit();
});
state = await bridge.state();
content = (await bridge.content()) ?? NOTHING_POINTED;
drawAndFit();

document.addEventListener("click", (event) => {
  const name = (event.target as Element).closest<HTMLElement>("[data-button]")?.dataset.button as HelpButton | undefined;
  if (name) ACTIONS[name]();
});
document.addEventListener("keydown", (event) => {
  if (!event.ctrlKey || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === "h" && !event.shiftKey) bridge.toggle();
  else if (key === "l" && event.shiftKey) bridge.toggleLock();
  else return;
  event.preventDefault();
});
