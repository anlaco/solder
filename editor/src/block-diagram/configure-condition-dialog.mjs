// Configure Condition, the dialog of a Conditional Disable Structure's frame (DT-150). Measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-24-disable-structures.md Q7): 577 wide and 153 tall, 35 more for each condition more; a row has a
// symbol, which is typed or picked from a list, an operator, a value that is only typed, and the buttons that take the row off
// and add one after it, joined by AND or OR; below, Make Default?, OK (greyed while a value is empty), Cancel and Help.
//
// Pure, like feedback-node-dialog.mjs: `open` builds the dialog from the frame, `key` and `click` turn what the user does into an intent
// (modal-dialog.mjs), `apply` writes it into the OVI as one step and `view` draws it.

import { SYMBOL_NAMES } from "../../../core/model/conditional-symbols.ts";
import { disableFrames } from "../../../core/model/disable-structure.ts";
import { esHueco } from "../common/labview-inventory.mjs";
import { withFrameAdded } from "./disable-structure-edits.mjs";

export const DIALOG_ID = "dialog.configure-condition";
export const TITLE = "Configure Condition";
const WIDTH = 577;
const HEIGHT_OF_ONE = 153;
const ROW_PITCH = 35;
const OPERATORS = ["==", "!="];
const JOINS = [["and", "AND"], ["or", "OR"]];
const NEW_CONDITION = { symbol: SYMBOL_NAMES[0], operator: OPERATORS[0], value: "" };
const TEXT_FIELDS = ["symbol", "value"];
const NO_CHANGE = null;

/** What each list of a row offers: `[value, text]`. */
const OPTIONS = { symbol: SYMBOL_NAMES.map((name) => [name, name]), operator: OPERATORS.map((name) => [name, name]), join: JOINS };

/**
 * The dialog for the frame `frame` of `structure`; with `addsAfter` true or false it is for a new frame, after or before that one. It has the focus on
 * the value, the only part with nothing to pick.
 */
export function open(structure, frame, addsAfter = null) {
  const edited = addsAfter === null ? disableFrames(structure)[frame] : {};
  const rows = edited.conditions?.length ? edited.conditions.map((condition) => ({ ...condition })) : [{ ...NEW_CONDITION }];
  return { nodo: structure.id, frame, addsAfter, rows, isDefault: Boolean(edited.default), focus: { row: 0, field: "value" }, replaceOnType: true, list: null };
}

/** OK needs every symbol and value: an empty one asks for nothing. */
const isComplete = ({ rows }) => rows.every((row) => TEXT_FIELDS.every((field) => row[field].trim() !== ""));

const withRow = (dialog, index, changes) => ({ ...dialog, rows: dialog.rows.map((row, k) => (k === index ? { ...row, ...changes } : row)) });

/** Enter accepts and Escape closes the open list or cancels; Tab goes to the next field; a character goes to the one with the focus. */
export function key(dialog, event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return NO_CHANGE;
  if (event.key === "Escape") return dialog.list ? { dialog: { ...dialog, list: null } } : { cancel: true };
  if (event.key === "Enter") return isComplete(dialog) ? { accept: true } : NO_CHANGE;
  if (event.key === "Tab") return { dialog: { ...dialog, focus: nextFocus(dialog, event.shiftKey ? -1 : 1), replaceOnType: true, list: null } };
  const { row, field } = dialog.focus;
  const text = dialog.replaceOnType ? "" : dialog.rows[row][field];
  const typed = event.key === "Backspace" ? text.slice(0, -1) : event.key.length === 1 ? text + event.key : null;
  return typed === null ? NO_CHANGE : { dialog: { ...withRow(dialog, row, { [field]: typed }), replaceOnType: false, list: null } };
}

function nextFocus({ rows, focus }, step) {
  const count = rows.length * TEXT_FIELDS.length;
  const next = (focus.row * TEXT_FIELDS.length + TEXT_FIELDS.indexOf(focus.field) + step + count) % count;
  return { row: Math.floor(next / TEXT_FIELDS.length), field: TEXT_FIELDS[next % TEXT_FIELDS.length] };
}

/** What a click on the part `id` means. A row's parts are `<part>-<row>`, and an open list's options `option-<index>`. */
export function click(dialog, id) {
  const part = id.slice(DIALOG_ID.length + 1);
  if (part === "ok") return isComplete(dialog) ? { accept: true } : NO_CHANGE;
  if (part === "cancel" || part === "close") return { cancel: true };
  if (part === "help") return { explain: true };
  if (part === "make-default") return { dialog: { ...dialog, isDefault: !dialog.isDefault, list: null } };
  const [, name, number] = /^([a-z]+)-(\d+)$/.exec(part) ?? [];
  const index = Number(number);
  if (name === "option") return { dialog: { ...withRow(dialog, dialog.list.row, { [dialog.list.field]: OPTIONS[dialog.list.field][index][0] }), list: null } };
  if (TEXT_FIELDS.includes(name)) return { dialog: { ...dialog, focus: { row: index, field: name }, replaceOnType: true, list: null } };
  if (name === "arrow" || name === "operator" || name === "join") return { dialog: { ...dialog, list: { row: index, field: name === "arrow" ? "symbol" : name } } };
  if (name === "add") return { dialog: { ...dialog, rows: dialog.rows.toSpliced(index + 1, 0, { ...NEW_CONDITION, join: "and" }), focus: { row: index + 1, field: "value" }, replaceOnType: true, list: null } };
  if (name === "remove" && dialog.rows.length > 1) return { dialog: { ...dialog, rows: dialog.rows.toSpliced(index, 1), focus: { row: 0, field: "value" }, replaceOnType: true, list: null } };
  return NO_CHANGE;
}

/** The conditions as the OVI keeps them: the first joins nothing, and AND is not said. */
const conditionsOf = ({ rows }) => rows.map(({ symbol, operator, value, join }, index) => ({ symbol: symbol.trim(), operator, value: value.trim(), ...(index && join === "or" ? { join } : {}) }));

/** The OVI with the frame's conditions, or with a new frame that has them. Only one frame is the Default. */
export function apply(g, dialog) {
  if (!isComplete(dialog)) return g;
  const isNew = dialog.addsAfter !== null;
  const grown = isNew ? withFrameAdded(g, dialog.nodo, dialog.addsAfter) : g;
  const edited = isNew ? dialog.frame + (dialog.addsAfter ? 1 : 0) : dialog.frame;
  const nodos = grown.nodos.map((node) => {
    if (node.id !== dialog.nodo) return node;
    const marcos = disableFrames(node).map(({ default: wasDefault, ...frame }, index) => {
      if (index !== edited) return wasDefault && !dialog.isDefault ? { ...frame, default: true } : frame;
      return { ...frame, conditions: conditionsOf(dialog), ...(dialog.isDefault ? { default: true } : {}) };
    });
    return { ...node, config: { ...node.config, marcos } };
  });
  return { ...grown, nodos };
}

export const stepName = () => TITLE;

// ——— Drawing ———

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const partId = (part) => `${DIALOG_ID}.${part}`;
const box = (x, y, width, height) => `left:${x}px;top:${y}px;width:${width}px;height:${height}px`;
const TITLE_HEIGHT = 30;
const FIRST_ROW_TOP = 62;
const FIELD_HEIGHT = 22;
/** Where each part of a row starts and how wide it is; the places inside the measured width are our own. */
const COLUMNS = { join: [12, 56], symbol: [76, 200], operator: [284, 50], value: [342, 158], remove: [508, 26], add: [540, 26] };

function rowView(dialog, row, index) {
  const top = FIRST_ROW_TOP + index * ROW_PITCH;
  const place = (column) => box(COLUMNS[column][0], top, COLUMNS[column][1], FIELD_HEIGHT);
  const ring = (field, text) => `<div class="pv-campo clfn-campo" data-id="${partId(`${field}-${index}`)}" style="${place(field)}"><span class="clfn-texto">${esc(text)}</span><span class="clfn-flecha-campo" style="width:16px"></span></div>`;
  const textField = (field, arrow) => {
    const isFocused = dialog.focus.row === index && dialog.focus.field === field;
    const isSelected = isFocused && dialog.replaceOnType;
    return `<div class="pv-campo clfn-campo" data-id="${partId(`${field}-${index}`)}" style="${place(field)}"><span class="clfn-texto${isSelected ? " texto-elegido" : ""}">${esc(row[field])}</span>${isFocused && !isSelected ? `<span class="caret"></span>` : ""}${arrow}</div>`;
  };
  const button = (part, text, isGreyed) => `<div class="pv-boton${isGreyed ? " desactivado" : ""}" data-id="${partId(`${part}-${index}`)}" style="${place(part)}">${text}</div>`;
  return (index ? ring("join", JOINS.find(([value]) => value === (row.join ?? "and"))[1]) : "") +
    textField("symbol", `<span class="clfn-flecha-campo" data-id="${partId(`arrow-${index}`)}" style="width:16px"></span>`) + ring("operator", row.operator) + textField("value", "") +
    button("remove", "−", dialog.rows.length === 1) + button("add", "+", false);
}

function listView({ list, rows }) {
  if (!list) return "";
  const [left, width] = COLUMNS[list.field];
  const chosen = rows[list.row][list.field] ?? "and";
  const options = OPTIONS[list.field].map(([value, text], index) => `<div class="clfn-opcion${value === chosen ? " elegida" : ""}" data-id="${partId(`option-${index}`)}">${esc(text)}</div>`).join("");
  return `<div class="clfn-opciones" style="left:${left}px;top:${FIRST_ROW_TOP + list.row * ROW_PITCH + FIELD_HEIGHT}px;width:${width}px">${options}</div>`;
}

/** The dialog, modal over the window, like the other ones. */
export function view(inv, dialog) {
  const height = HEIGHT_OF_ONE + (dialog.rows.length - 1) * ROW_PITCH;
  const bottom = height - 34;
  const help = inv.resolver(partId("help"));
  const button = (part, text, left, extra = "") => `<div class="pv-boton${extra}" data-id="${partId(part)}" style="${box(left, bottom, 70, FIELD_HEIGHT)}">${text}</div>`;
  const label = (text, column) => `<div class="pv-etiqueta clfn-etiqueta" style="left:${COLUMNS[column][0]}px;top:42px">${text}</div>`;
  return `<div class="pv-velo"><div class="pv-dialogo dialogo-clfn" data-dialogo="${DIALOG_ID}" style="width:${WIDTH}px;height:${height}px">` +
    `<div class="pv-titulo" style="height:${TITLE_HEIGHT}px"><span>${TITLE}</span><span class="pv-cerrar" data-id="${partId("close")}">✕</span></div>` +
    label("Symbol(s)", "symbol") + label("Value(s)", "value") + dialog.rows.map((row, index) => rowView(dialog, row, index)).join("") +
    `<div class="pv-check${dialog.isDefault ? " marcada" : ""}" data-id="${partId("make-default")}" style="left:12px;top:${bottom + 3}px"><span class="pv-casilla"></span><span class="pv-texto">Make Default?</span></div>` +
    button("ok", "OK", 336, isComplete(dialog) ? " defecto" : " desactivado") + button("cancel", "Cancel", 414) + button("help", "Help", 492, help && esHueco(help) ? " hueco" : "") +
    `${listView(dialog)}</div></div>`;
}
