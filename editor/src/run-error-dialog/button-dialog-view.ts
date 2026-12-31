// The dialog of One and Two Button Dialog (DT-176), as the HTML of its window: a message and its buttons. The sizes are the ones
// measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-30-button-dialogs.md §4). The page of a Run's dialogs
// (run-error-dialog.ts) and that of a built application (application/panel/application-page.ts) show it.

import { DIALOG_CLOSED } from "../../../core/runtime/user-questions.ts";
import type { ButtonQuestion } from "../../../core/runtime/user-questions.ts";

/** What the question is called on its way from the Run to its window (run-worker.mjs). */
export const BUTTON_DIALOG = "button-dialog";

/** A line up to this wide is left whole; measured: one of 397 px is, one of 480 is not. */
const LONGEST_WHOLE_LINE = 400;
/**
 * A longer one is wrapped at a width that grows with the root of the length of the text. How LabVIEW computes it is not known: this
 * is a line fitted to the widths measured, and within 14 px of them.
 */
const WRAPPED = { base: 71, perRoot: 4.87 };

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The lines of a message: LF, CR and CR LF each end one, and a tab or a NUL is seen as a space (measured). */
export const messageLines = (message: string): string[] => message.split(/\r\n|\r|\n/).map((line) => line.replace(/[\t\0]/g, " "));

/** The width of the block of the message, whose lines are `widths` px wide. */
export function messageWidth(widths: number[]): number {
  const longest = Math.max(0, ...widths);
  if (longest <= LONGEST_WHOLE_LINE) return Math.ceil(longest);
  const wrapped = WRAPPED.base + WRAPPED.perRoot * Math.sqrt(widths.reduce((total, width) => total + width, 0));
  return Math.ceil(Math.max(wrapped, ...widths.filter((width) => width <= LONGEST_WHOLE_LINE)));
}

export function buttonDialogHtml({ message, buttons }: ButtonQuestion): string {
  const button = (text: string, place: number) => `<button class="boton-dialogo${place === 0 ? " defecto" : ""}" data-boton="${place}"${place === 0 ? " autofocus" : ""}>${escapeHtml(text)}</button>`;
  return `<div class="button-dialog"><div class="button-dialog-message">${messageLines(message).map(escapeHtml).join("\n")}</div><div class="button-dialog-buttons">${buttons.map(button).join("")}</div></div>`;
}

/** The answer the Run understands of what the page says: the place of a button, or `null` for Esc. */
export const buttonAnswer = (pressed: string | null | undefined): number => (pressed === null || pressed === undefined ? DIALOG_CLOSED : Number(pressed));
