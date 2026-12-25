// The two error dialogs of a Run (DT-043), as the HTML of their own window (DT-137). The window's frame is the
// system's, with no title, as LabVIEW's (reports/2026-12-19-error-dialog-window.md); this draws what is inside it.
//
// - The automatic error handling (labview-captures/errores/44b-dialogo-x3.png): the red ✘ icon, the first line in
//   bold, "Possible reason(s):" in bold, the text, the source detail, "Search ni.com for error" (greyed out: not yet)
//   and the buttons Continue, the default one, and Stop.
// - Simple and General Error Handler: for a defined code it looks like the automatic one but has only Continue
//   (labview-captures/reports/2026-10-15-seh-85.md); for an undefined code there is no icon and no bold, the text runs
//   together, and the buttons are OK and "Why not found?" (greyed out: not yet; 102b-dialogo-x2.png).
// The text is written by core/runtime/error-codes.mjs.

import * as Glyphs from "../common/glyphs.mjs";
import { explicar, partesDeMensaje } from "../../../core/runtime/error-codes.mjs";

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
  /** The whole text as the module composed it, with the user's own descriptions; without it, it is composed here. */
  mensaje?: string;
  /** What a handler's `type of dialog` adds: Stop, and whether the code can be searched for. */
  conStop?: boolean;
  conEnlace?: boolean;
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const paragraph = (text: string) => `<p>${escapeHtml(text).replaceAll("\n", "<br>")}</p>`;

/** The answer the default button gives: Continue for the automatic dialog, OK (Continue's) for Simple Error Handler. */
export const defaultAnswer = (question: ErrorQuestion) => (question.pregunta === AUTOMATIC_QUESTION ? "continuar" : "ok");

/** A text of the message: its lines, and a rule of its own for the line that parts two reasons. */
const bodyHtml = (text: string) => text.split(`\n${REASON_SEPARATOR}\n`).map((reason) => reason.split("\n\n").map(paragraph).join("")).join(`<p class="separador-razones">${REASON_SEPARATOR}</p>`);

const button = (answer: string, label: string, isDefault: boolean) => `<button class="boton-dialogo${isDefault ? " defecto" : ""}" data-boton="${answer}"${isDefault ? " autofocus" : ""}>${label}</button>`;

/**
 * The dialog's HTML for `question`. A code that somebody describes has the icon, a red cross or a warning's yellow triangle, its
 * first line in bold and Continue; any other, plain text, "Why not found?" and OK, which with Stop is Continue too (measured,
 * reports/2026-12-25-errors-and-run.md §a).
 */
export function errorDialogHtml(question: ErrorQuestion): string {
  const { cabecera, titulo, cuerpo } = partesDeMensaje(question.mensaje ?? explicar(question));
  const automatic = question.pregunta === AUTOMATIC_QUESTION;
  const hasStop = automatic || !!question.conStop;
  const stop = hasStop ? button("parar", "Stop", false) : "";
  let body;
  let foot;
  if (automatic || titulo) {
    const title = titulo ? `<p><strong>${escapeHtml(titulo)}</strong></p>` : "";
    const icon = question.status === false ? Glyphs.WARNING_ICON : Glyphs.ICONO_ERROR;
    body = `<div class="dialogo-cabecera"><span class="dialogo-icono-error">${icon}</span><strong>${escapeHtml(cabecera)}</strong></div><div class="dialogo-texto">${title}${bodyHtml(cuerpo)}</div>`;
    const link = question.conEnlace === false ? "<span></span>" : `<span class="dialogo-enlace hueco">Search ni.com for error</span>`;
    foot = `${link}<span class="dialogo-botones">${button(defaultAnswer(question), "Continue", true)}${stop}</span>`;
  } else {
    body = `<div class="dialogo-texto">${paragraph(cabecera)}${bodyHtml(cuerpo)}</div>`;
    foot = `<span class="dialogo-botones centrado">${button("ok", hasStop ? "Continue" : "OK", true)}${stop}<button class="boton-dialogo hueco" disabled>Why not found?</button></span>`;
  }
  return `<div class="dialogo-error ${question.pregunta}" data-dialogo="${question.id}"><div class="dialogo-cuerpo">${body}</div><div class="dialogo-pie">${foot}</div></div>`;
}
