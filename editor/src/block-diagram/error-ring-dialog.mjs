// Select Error, the dialog of an Error Ring (DT-159): the range of codes, a filter over their descriptions, the list, or the code and the
// description of a custom one, whether it is an error or a warning, and whether it carries the call chain.
//
// Measured in LabVIEW 2026 Q3 for Linux (labview-captures/errors-and-run/select-error*.png at 1:1, 640 × 422). Its ranges of other
// products are not here: Solder has the texts of one range, its own. The filter looks for the text in the descriptions only, in
// capitals or not, and with no row left OK is greyed (measured).
//
// Pure, as the other dialogs are (modal-dialog.mjs says how it is driven).

import { errorRingOf, errorRingParameters } from "../../../core/model/error-ring.ts";
import { ERROR_TEXTS } from "../../../core/model/error-texts.ts";
import { esHueco } from "../common/labview-inventory.mjs";

export const DIALOG_ID = "dialog.select-error";

const TITLE_HEIGHT = 28;
const LAYOUT = {
  width: 640, height: 422 + TITLE_HEIGHT,
  rangeLabel: { x: 14, y: 15 }, range: { x: 13, y: 34, width: 615, height: 20 },
  filterLabel: { x: 14, y: 61 }, filter: { x: 45, y: 55, width: 583, height: 21 },
  table: { x: 14, y: 78, width: 615, rowHeight: 19, rows: 12, codeWidth: 97 },
  codeLabel: { x: 14, y: 80 }, code: { x: 13, y: 95, width: 155, height: 22 },
  descriptionLabel: { x: 14, y: 121 }, description: { x: 13, y: 136, width: 615, height: 184 },
  kind: { x: 21, y: 322, width: 67, height: 42 }, error: { x: 25, y: 327 }, warning: { x: 25, y: 345 }, chain: { x: 20, y: 369 },
  button: { y: 387, height: 24, ok: { x: 340, width: 97 }, cancel: { x: 449, width: 84 }, help: { x: 545, width: 84 } },
};
const NO_ERROR = "No Error";
const KNOWN = "LabVIEW";
const CUSTOM = "Custom Error Code";
export const RANGES = [NO_ERROR, KNOWN, CUSTOM];

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const px = (n) => `${Number(n.toFixed(2))}px`;
const box = ({ x, y, width, height }) => `left:${px(x)};top:${px(y + TITLE_HEIGHT)};width:${px(width)};height:${px(height)}`;
const at = ({ x, y }) => `left:${px(x)};top:${px(y + TITLE_HEIGHT)}`;

const KNOWN_ROWS = Object.entries(ERROR_TEXTS).map(([code, reasons]) => ({ code: Number(code), text: reasons.join(" ") })).filter(({ code }) => code !== 0).sort((one, other) => one.code - other.code);

/** The rows of the list: those of the range whose description holds the filter. */
export function rowsOf({ range, filter }) {
  if (range === NO_ERROR) return [{ code: 0, text: NO_ERROR }];
  const wanted = filter.toLowerCase();
  return KNOWN_ROWS.filter(({ text }) => text.toLowerCase().includes(wanted));
}

export function open(node) {
  const { code, description, isWarning, hasCallChain } = errorRingOf(node);
  const isKnown = KNOWN_ROWS.some((row) => row.code === code);
  const range = description !== undefined || (code !== 0 && !isKnown) ? CUSTOM : code === 0 ? NO_ERROR : KNOWN;
  return withSelectedShown({ nodo: node.id, range, isRangeOpen: false, filter: "", selected: code, first: 0, codeText: String(code), description: description ?? "", focus: range === CUSTOM ? "code" : "filter", isAllSelected: true, isWarning, hasCallChain });
}

/** The dialog with the row that is picked in its list, the first one when the one it had is not there, and in sight. */
function withSelectedShown(dialog) {
  const rows = rowsOf(dialog);
  const place = Math.max(0, rows.findIndex((row) => row.code === dialog.selected));
  const lastFirst = Math.max(0, rows.length - LAYOUT.table.rows);
  const first = place < dialog.first ? place : place >= dialog.first + LAYOUT.table.rows ? place - LAYOUT.table.rows + 1 : dialog.first;
  return { ...dialog, selected: rows[place]?.code ?? null, first: Math.min(first, lastFirst) };
}

/** Whether OK may be pressed: there is a row picked, or a code typed that is a whole number of 32 bits. */
export const canAccept = ({ range, selected, codeText }) => (range === CUSTOM ? /^-?\d+$/.test(codeText) && Number(codeText) === (Number(codeText) | 0) : selected !== null);

/** The dialog with a field changed by a key, which takes the place of what is selected. */
const typedInto = (dialog, field, change) => withSelectedShown({ ...dialog, [field]: change(dialog.isAllSelected ? "" : dialog[field]), isAllSelected: false });

/** The field that is typed into: the filter, or the code and the description of a custom error. */
const focusedField = ({ range, focus }) => (range === CUSTOM ? (focus === "description" ? "description" : "codeText") : range === KNOWN ? "filter" : null);

export function key(dialog, event) {
  if (event.key === "Escape") return { cancel: true };
  const field = focusedField(dialog);
  // In the description Enter starts a line, as in any text of several; Ctrl+Enter accepts.
  if (event.key === "Enter" && !(field === "description" && !event.ctrlKey)) return canAccept(dialog) ? { accept: true } : null;
  if (field && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") return { dialog: { ...dialog, isAllSelected: true } };
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") return { dialog: moved(dialog, event.key === "ArrowDown" ? 1 : -1) };
  if (event.key === "Tab" && dialog.range === CUSTOM) return { dialog: { ...dialog, focus: field === "description" ? "code" : "description", isAllSelected: true } };
  if (!field) return null;
  if (event.key === "Backspace") return { dialog: typedInto(dialog, field, (text) => text.slice(0, -1)) };
  const character = event.key === "Enter" ? "\n" : event.key;
  if (character.length !== 1 || (field === "codeText" && !/[-\d]/.test(character))) return null;
  return { dialog: typedInto(dialog, field, (text) => text + character) };
}

function moved(dialog, step) {
  const rows = rowsOf(dialog);
  const place = rows.findIndex((row) => row.code === dialog.selected) + step;
  return rows[place] ? withSelectedShown({ ...dialog, selected: rows[place].code }) : dialog;
}

const ROWS_A_NOTCH = 3;
export const wheel = (dialog, deltaY) => ({ ...dialog, first: Math.max(0, Math.min(rowsOf(dialog).length - LAYOUT.table.rows, dialog.first + Math.sign(deltaY) * ROWS_A_NOTCH)) });

const inRange = (dialog, range) => withSelectedShown({ ...dialog, range, isRangeOpen: false, filter: "", first: 0, focus: range === CUSTOM ? "code" : "filter" });

export function click(dialog, id, clicks = 1) {
  const part = id.slice(DIALOG_ID.length + 1);
  const range = /^range-(\d)$/.exec(part)?.[1];
  const code = /^code-(-?\d+)$/.exec(part)?.[1];
  if (range) return { dialog: inRange(dialog, RANGES[Number(range)]) };
  if (code) return { dialog: { ...dialog, selected: Number(code), isRangeOpen: false }, ...(clicks > 1 && { accept: true }) };
  switch (part) {
    case "range": return { dialog: { ...dialog, isRangeOpen: !dialog.isRangeOpen } };
    case "code": case "description": return { dialog: { ...dialog, focus: part, isRangeOpen: false, isAllSelected: clicks > 1 } };
    case "error": case "warning": return { dialog: { ...dialog, isWarning: part === "warning" } };
    case "include-call-chain": return { dialog: { ...dialog, hasCallChain: !dialog.hasCallChain } };
    case "ok": return canAccept(dialog) ? { accept: true } : null;
    case "cancel": return { cancel: true };
    case "help": return { explain: true };
    default: return null;
  }
}

/** The configuration that the dialog leaves; what is as a new ring has it is not kept. */
export function configurationOf({ range, selected, codeText, description, isWarning, hasCallChain }) {
  return {
    code: (range === CUSTOM ? Number(codeText) : selected) || undefined, description: range === CUSTOM ? description : undefined,
    warning: isWarning || undefined, "call-chain": hasCallChain ? undefined : false,
  };
}

/** The OVI with the ring so; the wires of the inputs its new description does not have go. */
export function apply(g, dialog) {
  const nodos = g.nodos.map((node) => {
    if (node.id !== dialog.nodo) return node;
    const config = { ...node.config, ...configurationOf(dialog) };
    return { ...node, config: Object.fromEntries(Object.entries(config).filter(([, value]) => value !== undefined)) };
  });
  const ring = nodos.find((node) => node.id === dialog.nodo);
  const isLost = ({ a }) => a.nodo === ring.id && !(Number(a.puerto?.slice("parameter-".length)) < errorRingParameters(ring).length);
  return { ...g, nodos, cables: g.cables.filter((wire) => !isLost(wire)) };
}

function listHtml(dialog) {
  const { x, y, width, rowHeight, rows, codeWidth } = LAYOUT.table;
  const row = (place, code, text, attributes) =>
    `<div class="er-list-row" ${attributes} style="${box({ x, y: y + place * rowHeight, width, height: rowHeight })}"><span style="width:${px(codeWidth)}">${code}</span><span>${esc(text)}</span></div>`;
  const all = rowsOf(dialog);
  // How far down the list is: LabVIEW has a scroll bar there; this one only says it, and the wheel and the arrows move it.
  const track = rowHeight * rows;
  const thumb = all.length <= rows ? "" : `<div class="er-thumb" style="${box({ x: x + width - 6, y: y + rowHeight + (track * dialog.first) / all.length, width: 5, height: Math.max(rowHeight, (track * rows) / all.length) })}"></div>`;
  const shown = all.slice(dialog.first, dialog.first + rows);
  return `<div class="er-list" style="${box({ x, y, width, height: rowHeight * (rows + 1) })}"></div>` + row(0, "Error Code", "Error Description", 'data-header=""') +
    shown.map(({ code, text }, index) => row(index + 1, code, text, `data-id="${DIALOG_ID}.code-${code}"${code === dialog.selected ? ' data-selected=""' : ""} title="${esc(text)}"`)).join("") + thumb;
}

export function view(inventory, dialog) {
  const L = LAYOUT;
  const label = (place, text) => `<div class="pv-etiqueta" style="${at(place)}">${text}</div>`;
  const field = (part, text, place, isFocused) => `<div class="pv-campo" data-id="${DIALOG_ID}.${part}" style="${box(place)}"><span class="er-field${isFocused && dialog.isAllSelected && text ? " texto-elegido" : ""}">${esc(text)}</span>${isFocused && !(dialog.isAllSelected && text) ? '<span class="caret"></span>' : ""}</div>`;
  const choice = (part, text, place, isOn, isRadio) => `<div class="${isRadio ? "pv-radio" : "pv-check"}${isOn ? " marcada" : ""}" data-id="${DIALOG_ID}.${part}" style="${at(place)}"><span class="pv-casilla${isRadio ? " redonda" : ""}"></span><span class="pv-texto">${text}</span></div>`;
  const button = (part, text) => {
    const { x, width } = L.button[part];
    const isGrey = (part === "ok" && !canAccept(dialog)) || esHueco(inventory.resolver(`${DIALOG_ID}.${part}`) ?? { estado: "todo" });
    return `<div class="pv-boton${part === "ok" ? " defecto" : ""}${isGrey ? " hueco" : ""}" data-id="${DIALOG_ID}.${part}" style="${box({ x, y: L.button.y, width, height: L.button.height })}">${text}</div>`;
  };
  const isCustom = dialog.range === CUSTOM;
  const middle = isCustom
    ? label(L.codeLabel, "Error Code") + field("code", dialog.codeText, L.code, dialog.focus !== "description") + label(L.descriptionLabel, "Error Description (Optional)") + field("description", dialog.description, L.description, dialog.focus === "description").replace('class="pv-campo"', 'class="pv-campo er-lines"')
    : label(L.filterLabel, "Filter:") + field("filter", dialog.filter, L.filter, dialog.range === KNOWN) + listHtml(dialog);
  const ranges = dialog.isRangeOpen ? `<div class="er-ranges" style="${box({ ...L.range, y: L.range.y + L.range.height, height: L.table.rowHeight * RANGES.length })}">${RANGES.map((range, index) => `<div data-id="${DIALOG_ID}.range-${index}">${range}</div>`).join("")}</div>` : "";
  return `<div class="pv-velo"><div class="pv-dialogo" data-dialogo="${DIALOG_ID}" style="width:${px(L.width)};height:${px(L.height)}">` +
    `<div class="pv-titulo" style="height:${px(TITLE_HEIGHT)}"><span>Select Error</span></div>` + label(L.rangeLabel, "Error Code Range") +
    `<div class="pv-combo" data-id="${DIALOG_ID}.range" style="${box(L.range)}"><span class="pv-texto">${dialog.range}</span><span class="pv-flecha"></span></div>` + middle +
    `<div class="pv-grupo" style="${box(L.kind)}"></div>` + choice("error", "Error", L.error, !dialog.isWarning, true) + choice("warning", "Warning", L.warning, dialog.isWarning, true) +
    choice("include-call-chain", "Include Call Chain", L.chain, dialog.hasCallChain, false) + button("ok", "OK") + button("cancel", "Cancel") + button("help", "Help") + ranges + "</div></div>";
}
