// The calendar of a Time Stamp control, which its button opens: a time to type, the month, the year, the days of the month and Set Time to Now.
//
// Measured in LabVIEW 2026 Q3 for Linux (labview-captures/time-and-compare/time-stamp-calendar-dialog.png, at 1:1): it opens with the control's moment, or now when the control holds 0; the words are the
// system's language's and under the days it says the zone. What picking a day does (here it picks it and stays open) and a double click (here it picks it and accepts) are not measured.
//
// Pure, as the other dialogs are (modal-dialog.mjs says how it is driven).

import { dateWords, zoneAt } from "../../../core/runtime/wall-clock.mjs";
import * as CV from "../../../core/model/control-values.ts";
import { esHueco } from "../common/labview-inventory.mjs";
import { partsOf, timeStampAt, timeStampFromText, timeStampNow, timeStampText } from "../common/time-stamp-text.mjs";

export const DIALOG_ID = "dialog.time-stamp";

const LAYOUT = {
  width: 254, titleHeight: 28, height: 316,
  time: { x: 8, y: 40, width: 164, height: 21 },
  month: { x: 6, y: 64, width: 166, height: 20 },
  year: { x: 178, y: 64, width: 68, height: 20 },
  days: { x: 8, y: 88, width: 238, headerHeight: 17, rowHeight: 17, rows: 6 },
  zone: { x: 15, y: 230 },
  now: { x: 6, y: 256, width: 240, height: 22 },
  button: { y: 284, width: 60, height: 22, ok: 61, cancel: 124, help: 187 },
};
const [SHORT_WEEKDAYS, MONTHS] = [7, 14];
const DAYS_IN_A_WEEK = 7;
const MONTHS_IN_A_YEAR = 12;

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const px = (n) => `${Number(n.toFixed(2))}px`;
const box = ({ x, y, width, height }) => `left:${px(x)};top:${px(y)};width:${px(width)};height:${px(height)}`;
const daysIn = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The dialog's state over the moment `value`: its parts by the clock, and the text of its time. */
function over(nodo, value, separator) {
  const isNothing = !value || (value.seconds === 0n && value.fraction === 0n);
  const parts = partsOf(isNothing ? timeStampNow() : value);
  return { nodo, separator, parts, text: timeText(parts, separator), isAllSelected: true };
}

const timeText = (parts, separator) => timeStampText(timeStampAt(parts), separator).split("\n")[0];

export const open = (node, value, separator) => over(node.id, value, separator);

/** The dialog with other parts; a day past the end of its month is the last one. */
function withParts(dialog, change) {
  const parts = { ...dialog.parts, ...change };
  return { dialog: { ...dialog, isMonthOpen: false, parts: { ...parts, day: Math.min(parts.day, daysIn(parts.year, parts.month)) } } };
}

/** The moment the dialog says: its day, at the time typed, or at the one it had when that is no time. */
export function momentOf({ parts, text }) {
  const typed = timeStampFromText(text, timeStampAt(parts));
  return typed && !/[/-]/.test(text) ? typed : timeStampAt(parts);
}

export function key(dialog, event) {
  if (event.key === "Enter") return { accept: true };
  if (event.key === "Escape") return { cancel: true };
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.key === "Backspace") return { dialog: { ...dialog, text: dialog.isAllSelected ? "" : dialog.text.slice(0, -1), isAllSelected: false } };
  return /^[\d:.,]$/.test(event.key) ? { dialog: { ...dialog, text: (dialog.isAllSelected ? "" : dialog.text) + event.key, isAllSelected: false } } : null;
}

/** What a click on the part `id` means: the month is picked in its list, the year up or down, and a day is picked. */
export function click(dialog, id, clicks = 1) {
  const part = id.slice(DIALOG_ID.length + 1);
  const { year } = dialog.parts;
  const pickedMonth = /^month-(\d+)$/.exec(part)?.[1];
  if (pickedMonth) return withParts({ ...dialog, isMonthOpen: false }, { month: Number(pickedMonth) });
  const picked = /^day-(\d+)$/.exec(part)?.[1];
  if (picked) return { ...withParts(dialog, { day: Number(picked) }), ...(clicks > 1 && { accept: true }) };
  switch (part) {
    case "month": return { dialog: { ...dialog, isMonthOpen: !dialog.isMonthOpen } };
    case "year-up": return withParts(dialog, { year: year + 1 });
    case "year-down": return withParts(dialog, { year: year - 1 });
    case "now": return { dialog: over(dialog.nodo, timeStampNow(), dialog.separator) };
    case "time": return { dialog: { ...dialog, isAllSelected: true } };
    case "ok": return { accept: true };
    case "cancel": return { cancel: true };
    default: return { explain: true };
  }
}

/** The OVI with the control at the moment of the dialog. */
export const apply = (g, dialog) => CV.setCurrentValue(g, dialog.nodo, momentOf(dialog));

/** The days of the month under their names, the first in its column, and the one picked marked. */
function daysHtml({ year, month, day }, names) {
  const { x, y, width, headerHeight, rowHeight } = LAYOUT.days;
  const cellWidth = width / DAYS_IN_A_WEEK;
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const cell = (column, top, height, text, attributes) => `<div ${attributes} style="${box({ x: x + column * cellWidth, y: y + top, width: cellWidth, height })}">${esc(text)}</div>`;
  const header = names.map((name, column) => cell(column, 0, headerHeight, name, 'class="pv-dia-nombre"'));
  const days = Array.from({ length: daysIn(year, month) }, (_, index) => {
    const place = first + index;
    const isPicked = index + 1 === day;
    return cell(place % DAYS_IN_A_WEEK, headerHeight + Math.floor(place / DAYS_IN_A_WEEK) * rowHeight, rowHeight, index + 1, `class="pv-dia${isPicked ? " elegido" : ""}" data-id="${DIALOG_ID}.day-${index + 1}"`);
  });
  return header.join("") + days.join("");
}

export function view(inventory, dialog) {
  const L = LAYOUT;
  const words = dateWords();
  const { parts } = dialog;
  const months = words.slice(MONTHS, MONTHS + MONTHS_IN_A_YEAR);
  const monthList = dialog.isMonthOpen ? `<div class="ts-months" style="${box({ ...L.month, y: L.month.y + L.month.height, height: MONTHS_IN_A_YEAR * L.days.rowHeight + 2 })}">${months.map((name, index) => `<div data-id="${DIALOG_ID}.month-${index + 1}">${esc(name)}</div>`).join("")}</div>` : "";
  const text = dialog.isAllSelected ? `<span class="texto-elegido">${esc(dialog.text)}</span>` : `<span>${esc(dialog.text)}</span><span class="caret"></span>`;
  const button = (name, label, place, extra = "") => {
    const id = `${DIALOG_ID}.${name}`;
    return `<div class="pv-boton${extra}${esHueco(inventory.resolver(id) ?? { estado: "todo" }) ? " hueco" : ""}" data-id="${id}" style="${box(place)}">${label}</div>`;
  };
  const bottom = (name) => ({ x: L.button[name], y: L.button.y, width: L.button.width, height: L.button.height });
  const zone = zoneAt(Number((timeStampAt(parts)?.seconds ?? 0n) - 2_082_844_800n)).name;
  return `<div class="pv-velo"><div class="pv-dialogo" data-dialogo="${DIALOG_ID}" style="width:${px(L.width)};height:${px(L.height)}">` +
    `<div class="pv-titulo" style="height:${px(L.titleHeight)}"><span>Set Time and Date</span></div>` +
    `<div class="pv-campo" data-id="${DIALOG_ID}.time" style="${box(L.time)}">${text}</div>` +
    `<div class="pv-combo" data-id="${DIALOG_ID}.month" style="${box(L.month)}"><span class="pv-texto">${esc(months[parts.month - 1])}</span><span class="pv-flecha"></span></div>` +
    `<div class="pv-campo" style="${box(L.year)}">${parts.year}<div class="pv-spin" style="width:13px"><div class="pv-spin-up" data-id="${DIALOG_ID}.year-up"></div><div class="pv-spin-down" data-id="${DIALOG_ID}.year-down"></div></div></div>` +
    daysHtml(parts, words.slice(SHORT_WEEKDAYS, SHORT_WEEKDAYS + DAYS_IN_A_WEEK)) +
    `<div class="pv-nota" style="left:${px(L.zone.x)};top:${px(L.zone.y)}">${esc(zone)}</div>` +
    button("now", "Set Time to Now", L.now) + button("ok", "OK", bottom("ok"), " defecto") + button("cancel", "Cancel", bottom("cancel")) + button("help", "Help", bottom("help")) + monthList + "</div></div>";
}
