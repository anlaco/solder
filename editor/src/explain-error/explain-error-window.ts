// The page of the Explain Error window (DT-163). A code or a source is explained when it is entered, with Enter, Tab or a click elsewhere, and the status at once (measured).

import { installPageFont } from "../common/page-font.mjs";
import { NO_ERROR_YET, codeFromDecimal, codeFromHex, explainTitle, hexDigits } from "./explained-error.ts";
import { explainErrorWindow, explanationOf } from "./explain-error-view.ts";
import type { ExplainedError } from "./explained-error.ts";

interface ExplainErrorBridge {
  current(): Promise<ExplainedError | null>;
  onChanged(callback: (error: ExplainedError) => void): void;
  close(): void;
}

const bridge = (window as unknown as { solder: { explainError: ExplainErrorBridge } }).solder.explainError;

let error = NO_ERROR_YET;
const part = <Element extends HTMLElement>(selector: string): Element => document.querySelector<Element>(selector)!;

function open(shown: ExplainedError): void {
  error = shown;
  document.title = explainTitle(error);
  document.body.innerHTML = explainErrorWindow(error);
  const code = part<HTMLInputElement>('[name="code"]');
  code.focus();
  code.select();
}

/** What was entered; a text that is no code goes back to the one there was. */
function enter(changed: Partial<ExplainedError>): void {
  error = { ...error, ...changed };
  part<HTMLInputElement>('[name="code"]').value = String(error.code);
  part<HTMLInputElement>('[name="hex"]').value = hexDigits(error.code);
  const status = part('[name="status"]');
  status.classList.toggle("is-error", error.status);
  status.setAttribute("aria-pressed", String(error.status));
  status.textContent = error.status ? "✘" : "✔";
  part(".ee-text").textContent = explanationOf(error);
}

installPageFont();
bridge.onChanged(open);
open((await bridge.current()) ?? NO_ERROR_YET);

document.addEventListener("change", (event) => {
  const field = event.target as HTMLInputElement;
  if (field.name === "code") enter({ code: codeFromDecimal(field.value) ?? error.code });
  if (field.name === "hex") enter({ code: codeFromHex(field.value) ?? error.code });
  if (field.name === "source") enter({ source: field.value });
});
document.addEventListener("submit", (event) => event.preventDefault());
document.addEventListener("click", (event) => {
  if ((event.target as Element).closest('[name="status"]')) enter({ status: !error.status });
});
document.addEventListener("keydown", (event) => {
  // The form has no button to send it: Enter enters the field one is in, as Tab does.
  if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.target.dispatchEvent(new Event("change", { bubbles: true }));
  if (event.ctrlKey && !event.shiftKey && event.key.toLowerCase() === "w") {
    event.preventDefault();
    bridge.close();
  }
});
