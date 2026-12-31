// The message of One and Two Button Dialog measured in the page that shows it (DT-176). It is apart from button-dialog-view.ts because the
// main process reads that one, and it has no page.

import { messageLines, messageWidth } from "./button-dialog-view.ts";
import type { ButtonQuestion } from "../../../core/runtime/user-questions.ts";

/** Gives the message drawn in `dialog` its width, by the font it is drawn with. */
export function fitMessage(dialog: Element, { message }: ButtonQuestion): void {
  const block = dialog.querySelector<HTMLElement>(".button-dialog-message")!;
  const measuring = document.createElement("canvas").getContext("2d")!;
  const { fontSize, fontFamily } = getComputedStyle(block);
  measuring.font = `${fontSize} ${fontFamily}`;
  block.style.width = `${messageWidth(messageLines(message).map((line) => measuring.measureText(line).width))}px`;
  // The scroll bar of a message taller than the screen takes its place from the text.
  const scrollBar = block.offsetWidth - block.clientWidth;
  if (scrollBar > 0) block.style.width = `${Number.parseFloat(block.style.width) + scrollBar}px`;
}
