// How an error is explained (DT-043 §5), over the texts of core/model/error-texts.ts. The layout follows LabVIEW's
// (measured in 2026 Q3, docs/reference/labview-errors.md §4 and §6): a first line "Error N occurred at <source>"
// ("Warning N ..." with status FALSE, and "an unidentified location" with no source), "Possible reason(s):" and, for
// each reason, "LabVIEW: (Hex 0x...) text"; several reasons are separated by a line of "=". An undefined code has no
// "Possible reason(s)": a paragraph says so instead.
//
// A pure module, with no DOM: the editor's two dialogs and Explain Error use it. The Simple Error Handler's message is
// composed inside the module (DT-141, native/solder-library/src/error_message.rs), and must give the same text.

import { ERROR_TEXTS } from "../model/error-texts.ts";

/** The reasons of each code, in the order they are shown (core/model/error-texts.ts, DT-141). */
export const CODIGOS = ERROR_TEXTS;

const SEPARADOR = "=".repeat(26);

/** El código en hexadecimal, en mayúsculas y sin ceros a la izquierda: 5000 es «0x1388». */
export const hex = (code) => `0x${(code >>> 0).toString(16).toUpperCase()}`;

/** El origen y el detalle de un `source`: lo que va antes y después de «<APPEND>». */
export function partirSource(source = "") {
  const i = source.indexOf("<APPEND>");
  if (i < 0) return { origen: source, detalle: "" };
  return { origen: source.slice(0, i), detalle: source.slice(i + "<APPEND>".length).replace(/^\r?\n/, "") };
}

/** La primera línea: «Error 7 occurred at …», «Warning 7 occurred at …». */
export function cabecera({ status, code, source }) {
  const { origen } = partirSource(source);
  return `${status ? "Error" : "Warning"} ${code} occurred at ${origen || "an unidentified location"}`;
}

/** Las razones de un código, ya con su prefijo, o `null` si no está definido. */
export function razones(code) {
  const r = CODIGOS[code];
  return r ? r.map((t) => `LabVIEW: (Hex ${hex(code)}) ${t}`) : null;
}

/** El párrafo de un código que no está en la tabla (8 dígitos en el hexadecimal, como en LabVIEW). */
const indefinido = (code) =>
  `This error code has no description. That happens when nobody wrote one for it, or when a number that is not an error code was wired to an error code input. It can also be a code from something outside the program, such as the operating system or a third-party component: searching the Web for the number (${code}) or its hexadecimal form (0x${(code >>> 0).toString(16).toUpperCase().padStart(8, "0")}) may help.`;

/**
 * La explicación de un error, por partes, para pintarla: la cabecera, el
 * «Possible reason(s):» si el código está definido, sus razones y el detalle del
 * source. `texto` es todo junto, con líneas en blanco entre partes.
 */
export function explicar(err) {
  const r = razones(err.code);
  const { detalle } = partirSource(err.source);
  const partes = { cabecera: cabecera(err), titulo: r ? "Possible reason(s):" : null, razones: r ?? [indefinido(err.code)], detalle };
  const cuerpo = r ? r.join(`\n${SEPARADOR}\n`) : partes.razones[0];
  partes.texto = [partes.cabecera, partes.titulo, cuerpo, detalle].filter(Boolean).join("\n\n");
  return partes;
}

/** El `message` de Simple Error Handler: «No Error» sin error, y si no, la explicación. */
export function mensaje(err) {
  if (!err.status && !err.code) return "No Error";
  return explicar(err).texto;
}
