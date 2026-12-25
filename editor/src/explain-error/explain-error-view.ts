// The Explain Error window drawn (labview-captures/errors-and-run/explain-error-help-menu.png, 610 x 320): the error at the left, the explanation at the right.

import { explicar } from "../../../core/runtime/error-codes.mjs";
import { hexDigits } from "./explained-error.ts";
import type { ExplainedError } from "./explained-error.ts";

const escapeHtml = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** With neither a code nor a source there is nothing to explain, though the window opens with status TRUE (measured). */
export const explanationOf = (error: ExplainedError): string => (error.code === 0 && !error.source ? "" : (explicar(error) as string));

const NOT_DONE = "Not done yet: Solder has no web page of error codes.";

export function explainErrorWindow(error: ExplainedError): string {
  return (
    `<div class="ee-label">Error Cluster</div><div class="ee-label">Explanation</div>` +
    `<form class="ee-cluster">` +
    `<label class="ee-status-part">Status<button type="button" class="ee-status${error.status ? " is-error" : ""}" name="status" aria-pressed="${error.status}">${error.status ? "✘" : "✔"}</button></label>` +
    `<label class="ee-code-part">Code<input name="code" value="${error.code}" inputmode="numeric" spellcheck="false" autocomplete="off"></label>` +
    `<label class="ee-code-part is-hex">Hex Code<span class="ee-hex"><span>0x</span><input name="hex" value="${hexDigits(error.code)}" spellcheck="false" autocomplete="off"></span></label>` +
    `<label class="ee-source-part">Source<textarea name="source" spellcheck="false">${escapeHtml(error.source)}</textarea></label>` +
    `</form>` +
    `<output class="ee-text" tabindex="0">${escapeHtml(explanationOf(error))}</output>` +
    `<div class="ee-search" title="${NOT_DONE}">Search the web for additional information about this error</div>`
  );
}
