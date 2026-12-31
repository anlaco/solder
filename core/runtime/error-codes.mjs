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

/**
 * An error's source taken apart by the marks in it: where it was; the reason it carries after "<ERR>", which counts before any
 * known one; and the detail after "<APPEND>" (error_message.rs `Source`). The absent ones are null.
 */
export function partirSource(source = "") {
  const reasonAt = source.search(/<err>/i);
  if (reasonAt >= 0) return { origen: source.slice(0, reasonAt), razon: source.slice(reasonAt + "<ERR>".length).replace(/^\r?\n/, ""), detalle: null };
  const detailAt = source.search(/<append>/i);
  if (detailAt < 0) return { origen: source, razon: null, detalle: null };
  return { origen: source.slice(0, detailAt), razon: null, detalle: source.slice(detailAt + "<APPEND>".length) };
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

const REASONS_TITLE = "Possible reason(s):";

/** The explanation of an error, as error_message.rs composes it: a code nobody describes loses the detail of its source (measured). */
export function explicar(err) {
  const { razon, detalle } = partirSource(err.source);
  const reasons = razon === null ? razones(err.code)?.join(`\n${SEPARADOR}\n`) : razon;
  if (reasons === undefined) return `${cabecera(err)}\n\n${indefinido(err.code)}`;
  return `${[cabecera(err), REASONS_TITLE, reasons].filter(Boolean).join("\n\n")}${detalle === null ? "" : `\n${detalle}`}`;
}

/** The parts of an explanation, to draw it: its first line, whether the reasons follow (else a paragraph that says there are none) and the rest. */
export function partesDeMensaje(message) {
  const [cabecera, ...rest] = message.split("\n\n");
  const isDefined = rest[0]?.split("\n")[0] === REASONS_TITLE;
  return { cabecera, titulo: isDefined ? REASONS_TITLE : null, cuerpo: rest.join("\n\n").slice(isDefined ? REASONS_TITLE.length : 0).replace(/^\n+/, "") };
}

/** El `message` de Simple Error Handler: «No Error» sin error, y si no, la explicación. */
export function mensaje(err) {
  if (!err.status && !err.code) return "No Error";
  return explicar(err);
}
