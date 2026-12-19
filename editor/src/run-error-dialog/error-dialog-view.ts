// The two error dialogs of a Run (DT-043), as the HTML of their own window (DT-137). The window's frame is the
// system's, with no title, as LabVIEW's (reports/2026-12-19-error-dialog-window.md); this draws what is inside it.
//
// - The automatic error handling (labview-captures/errores/44b-dialogo-x3.png): the red ✘ icon, the first line in
//   bold, "Possible reason(s):" in bold, the text, the source detail, "Search ni.com for error" (greyed out: not yet)
//   and the buttons Continue, the default one, and Stop.
// - Simple Error Handler: for a defined code it looks like the automatic one but has only Continue
//   (labview-captures/reports/2026-10-15-seh-85.md); for an undefined code there is no icon and no bold, the text runs
//   together, and the buttons are OK and "Why not found?" (greyed out: not yet; 102b-dialogo-x2.png).
// The text is written by core/runtime/error-codes.mjs.

import * as Glyphs from "../common/glyphs.mjs";
import { CODIGOS, explicar } from "../../../core/runtime/error-codes.mjs";

/** The question of the automatic error handling (run-worker.mjs `alErrorAutomatico`). */
const AUTOMATIC_QUESTION = "error-automatico";
/** The line LabVIEW draws between two possible reasons. */
const REASON_SEPARATOR = "=".repeat(26);

/** A Run's question: `{ id, pregunta, status, code, source }` (run-worker.mjs `preguntar`). */
export interface ErrorQuestion {
  id: number;
  pregunta: string;
  status?: boolean;
  code: number;
  source?: string;
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const paragraph = (text: string) => `<p>${escapeHtml(text)}</p>`;

/** The answer the default button gives: Continue for the automatic dialog, OK (Continue's) for Simple Error Handler. */
export const defaultAnswer = (question: ErrorQuestion) => (question.pregunta === AUTOMATIC_QUESTION ? "continuar" : "ok");

/** The dialog's HTML for `question`. */
export function errorDialogHtml(question: ErrorQuestion): string {
  const text = explicar(question);
  const defined = question.code in CODIGOS;
  const reasons = text.razones.map(paragraph).join(`<p class="separador-razones">${REASON_SEPARATOR}</p>`);
  const detail = text.detalle ? paragraph(text.detalle) : "";
  const automatic = question.pregunta === AUTOMATIC_QUESTION;
  let body;
  let foot;
  if (automatic || defined) {
    const title = text.titulo ? `<p><strong>${escapeHtml(text.titulo)}</strong></p>` : "";
    body = `<div class="dialogo-cabecera"><span class="dialogo-icono-error">${Glyphs.ICONO_ERROR}</span><strong>${escapeHtml(text.cabecera)}</strong></div><div class="dialogo-texto">${title}${reasons}${detail}</div>`;
    const continueButton = `<button class="boton-dialogo defecto" data-boton="${defaultAnswer(question)}" autofocus>Continue</button>`;
    const stopButton = automatic ? `<button class="boton-dialogo" data-boton="parar">Stop</button>` : "";
    foot = `<span class="dialogo-enlace hueco">Search ni.com for error</span><span class="dialogo-botones">${continueButton}${stopButton}</span>`;
  } else {
    body = `<div class="dialogo-texto">${paragraph(text.cabecera)}${reasons}${detail}</div>`;
    foot = `<span class="dialogo-botones centrado"><button class="boton-dialogo defecto" data-boton="ok" autofocus>OK</button><button class="boton-dialogo hueco" disabled>Why not found?</button></span>`;
  }
  return `<div class="dialogo-error ${question.pregunta}" data-dialogo="${question.id}"><div class="dialogo-cuerpo">${body}</div><div class="dialogo-pie">${foot}</div></div>`;
}
