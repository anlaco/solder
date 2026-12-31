// The page of a Run's error dialog, in a window of its own (DT-137): it draws the question the main process gives it,
// tells it the size it drew at, so the window is sized and centred before it shows, and sends back the button pressed.
// Enter presses the button that has the focus, the default one when the dialog opens (DT-043); Esc closes it, as its ×
// does (DT-137 §4).

import { defaultAnswer, errorDialogHtml, type ErrorQuestion } from "./error-dialog-view.ts";

interface RunErrorDialogBridge {
  question(): Promise<ErrorQuestion | null>;
  shown(size: { width: number; height: number }): void;
  /** The button pressed, or `null` for Esc, which answers as closing the window does. */
  answer(value: string | null): void;
}

const bridge = (window as unknown as { solder: { runErrorDialog: RunErrorDialogBridge } }).solder.runErrorDialog;
const question = await bridge.question();

if (question) {
  document.body.innerHTML = errorDialogHtml(question);
  const dialog = document.querySelector(".dialogo-error")!.getBoundingClientRect();
  bridge.shown({ width: dialog.width, height: dialog.height });
  document.querySelector<HTMLButtonElement>("[autofocus]")?.focus();

  document.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button[data-boton]:not([disabled])");
    if (button) bridge.answer(button.dataset.boton!);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") return bridge.answer(null);
    if (event.key === "Enter") {
      event.preventDefault();
      // The button that has the focus (Tab moves it, as in a system dialog), else the default one.
      const focused = document.activeElement?.closest<HTMLButtonElement>("button[data-boton]:not([disabled])");
      bridge.answer(focused?.dataset.boton ?? defaultAnswer(question));
    }
  });
}
