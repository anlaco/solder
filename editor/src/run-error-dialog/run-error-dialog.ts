// The page of a Run's dialog, in a window of its own (DT-137): an error's, or a message with buttons (DT-176). It draws the
// question the main process gives it, tells it the size it drew at, so the window is sized and placed before it shows, and
// sends back the button pressed. Enter presses the button that has the focus, the default one when the dialog opens (DT-043);
// Esc closes it, as its × does (DT-137 §4).

import { BUTTON_DIALOG, buttonDialogHtml } from "./button-dialog-view.ts";
import { defaultAnswer, errorDialogHtml, type ErrorQuestion } from "./error-dialog-view.ts";
import { fitMessage } from "./fit-message.ts";
import type { ButtonQuestion } from "../../../core/runtime/user-questions.ts";

type RunQuestion = ErrorQuestion | ({ id: number; pregunta: typeof BUTTON_DIALOG } & ButtonQuestion);

interface RunErrorDialogBridge {
  question(): Promise<RunQuestion | null>;
  shown(size: { width: number; height: number }): void;
  /** The button pressed, or `null` for Esc, which answers as closing the window does. */
  answer(value: string | number | null): void;
}

const bridge = (window as unknown as { solder: { runErrorDialog: RunErrorDialogBridge } }).solder.runErrorDialog;
/** The height of the screen a dialog of buttons leaves free at least (measured: 1002 px at most on a screen of 1080). */
const FREE_HEIGHT = 78;

const asksForButton = (question: RunQuestion): question is Extract<RunQuestion, ButtonQuestion> => question.pregunta === BUTTON_DIALOG;

/** Draws `question` and gives its element. */
function draw(question: RunQuestion): Element {
  if (!asksForButton(question)) {
    document.body.innerHTML = errorDialogHtml(question);
    return document.querySelector(".dialogo-error")!;
  }
  document.body.innerHTML = buttonDialogHtml(question);
  const dialog = document.querySelector<HTMLElement>(".button-dialog")!;
  dialog.style.maxHeight = `${screen.availHeight - FREE_HEIGHT}px`;
  fitMessage(dialog, question);
  return dialog;
}

const question = await bridge.question();

if (question) {
  const { width, height } = draw(question).getBoundingClientRect();
  bridge.shown({ width, height });
  document.querySelector<HTMLButtonElement>("[autofocus]")?.focus();

  /** Says the button pressed as its question names it: a word, or a place. */
  const press = (button: string) => bridge.answer(asksForButton(question) ? Number(button) : button);
  const usual = asksForButton(question) ? "0" : defaultAnswer(question);
  document.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button[data-boton]:not([disabled])");
    if (button) press(button.dataset.boton!);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") return bridge.answer(null);
    if (event.key === "Enter") {
      event.preventDefault();
      // The button that has the focus (Tab moves it, as in a system dialog), else the default one.
      const focused = document.activeElement?.closest<HTMLButtonElement>("button[data-boton]:not([disabled])");
      press(focused?.dataset.boton ?? usual);
    }
  });
}
