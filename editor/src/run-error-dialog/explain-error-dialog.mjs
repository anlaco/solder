// Explain Error (DT-159): an error, its status, its code in decimal and in hexadecimal and its source, and beside it what it means. From the
// Help menu it opens with status TRUE and code 0; from an Error Ring, with the ring's error.
//
// Measured in LabVIEW 2026 Q3 for Linux (labview-captures/errors-and-run/explain-error-help-menu.png at 1:1, 610 × 320), where it is a window
// that stays while one works; here it is a dialog, closed with its ✕ or with Esc. LabVIEW explains a code after Tab; here, as it is typed.
//
// Pure, as the other dialogs are (window/modal-dialog.mjs says how it is driven).

import { explicar, hex } from "../../../core/runtime/error-codes.mjs";
import { esHueco } from "../common/labview-inventory.mjs";

export const DIALOG_ID = "dialog.explain-error";
const TITLE_HEIGHT = 28;
const LAYOUT = {
  width: 610, height: 320 + TITLE_HEIGHT,
  cluster: { x: 14, y: 22, width: 168, height: 168 }, clusterLabel: { x: 16, y: 6 },
  statusLabel: { x: 27, y: 28 }, status: { x: 32, y: 45, width: 20, height: 20 },
  codeLabel: { x: 76, y: 28 }, code: { x: 74, y: 45, width: 103, height: 23 },
  hexLabel: { x: 76, y: 73 }, hexPrefix: { x: 60, y: 94 }, hex: { x: 74, y: 90, width: 103, height: 23 },
  sourceLabel: { x: 20, y: 113 }, source: { x: 18, y: 130, width: 159, height: 56 },
  explanationLabel: { x: 196, y: 6 }, explanation: { x: 194, y: 22, width: 406, height: 288 },
  search: { x: 16, y: 277, width: 160, height: 32 },
};
/** The fields that are typed into, in the order of Tab, and the characters each takes. */
const FIELDS = { codeText: /^[-\d]$/, hexText: /^[\da-fA-F]$/, source: /^.$/s };

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const place = ({ x, y }) => `left:${x}px;top:${y + TITLE_HEIGHT}px`;
const box = (rectangle) => `${place(rectangle)};width:${rectangle.width}px;height:${rectangle.height}px`;
const hexDigits = (code) => hex(code).slice("0x".length);

/** The dialog over an error; with none, the one LabVIEW opens with. */
export const open = ({ status = true, code = 0, source = "" } = {}) => ({ status, code, codeText: String(code), hexText: hexDigits(code), source, focus: "codeText", isAllSelected: true });

/** The dialog with one of its two codes typed: the other follows when it is a number of 32 bits. */
function withCode(dialog, field, text) {
  const code = field === "hexText" ? parseInt(text, 16) | 0 : Number(text);
  const isCode = field === "hexText" ? /^[\da-f]{1,8}$/i.test(text) : /^-?\d+$/.test(text) && code === (code | 0);
  if (!isCode) return { ...dialog, [field]: text };
  return { ...dialog, code, codeText: field === "codeText" ? text : String(code), hexText: field === "hexText" ? text : hexDigits(code) };
}

export function key(dialog, event) {
  if (event.key === "Escape") return { cancel: true };
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const { focus } = dialog;
  const fields = Object.keys(FIELDS);
  if (event.key === "Tab") return { dialog: { ...dialog, focus: fields[(fields.indexOf(focus) + 1) % fields.length], isAllSelected: true } };
  const before = dialog.isAllSelected ? "" : dialog[focus];
  const character = event.key === "Enter" && focus === "source" ? "\n" : event.key;
  const isErased = event.key === "Backspace";
  if (!isErased && !FIELDS[focus].test(character)) return null;
  const text = isErased ? before.slice(0, -1) : before + character;
  return { dialog: { ...(focus === "source" ? { ...dialog, source: text } : withCode(dialog, focus, text)), isAllSelected: false } };
}

export function click(dialog, id) {
  const part = id.slice(DIALOG_ID.length + 1);
  const field = { code: "codeText", "hex-code": "hexText", source: "source" }[part];
  if (field) return { dialog: { ...dialog, focus: field, isAllSelected: true } };
  if (part === "status") return { dialog: { ...dialog, status: !dialog.status } };
  return part === "cancel" ? { cancel: true } : { explain: true };
}

/** It changes nothing of the OVI. */
export const apply = (g) => g;

export function view(inventory, dialog) {
  const L = LAYOUT;
  const label = (at, text) => `<div class="pv-etiqueta" style="${place(at)}">${text}</div>`;
  const field = (part, name, at) => {
    const isFocused = dialog.focus === name;
    const text = isFocused && dialog.isAllSelected && dialog[name] ? `<span class="texto-elegido">${esc(dialog[name])}</span>` : `<span class="er-field">${esc(dialog[name])}</span>${isFocused ? '<span class="caret"></span>' : ""}`;
    return `<div class="pv-campo${name === "source" ? " er-lines" : ""}" data-id="${DIALOG_ID}.${part}" style="${box(at)}">${text}</div>`;
  };
  // With no code nor source there is nothing to explain yet, though it opens with status TRUE (measured).
  const explanation = dialog.code === 0 && !dialog.source ? "" : explicar(dialog);
  const isSearchDone = !esHueco(inventory.resolver(`${DIALOG_ID}.search`) ?? { estado: "todo" });
  return `<div class="pv-velo"><div class="pv-dialogo" data-dialogo="${DIALOG_ID}" style="width:${L.width}px;height:${L.height}px">` +
    `<div class="pv-titulo" style="height:${TITLE_HEIGHT}px"><span>Explain Error</span><span class="pv-cerrar" data-id="${DIALOG_ID}.cancel">✕</span></div>` +
    label(L.clusterLabel, "Error Cluster") + `<div class="pv-grupo" style="${box(L.cluster)}"></div>` +
    label(L.statusLabel, "Status") + `<div class="pv-boton ee-status${dialog.status ? " is-error" : ""}" data-id="${DIALOG_ID}.status" style="${box(L.status)}">${dialog.status ? "✘" : "✔"}</div>` +
    label(L.codeLabel, "Code") + field("code", "codeText", L.code) + label(L.hexLabel, "Hex Code") + label(L.hexPrefix, "0x") + field("hex-code", "hexText", L.hex) +
    label(L.sourceLabel, "Source") + field("source", "source", L.source) +
    `<div class="dialogo-enlace${isSearchDone ? "" : " hueco"}" data-id="${DIALOG_ID}.search" style="${box(L.search)}">Search ni.com for additional information about this error</div>` +
    label(L.explanationLabel, "Explanation") + `<div class="ee-explanation" style="${box(L.explanation)}">${esc(explanation)}</div></div></div>`;
}
