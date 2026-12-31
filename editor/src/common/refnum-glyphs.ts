// The look of the refnums of queues, notifiers and occurrences (DT-170) and of OVIs (DT-181): the page that is their control, indicator and constant, and
// the mark their terminals carry. Sizes, places and colours measured in LabVIEW 2026 Q3 (labview-captures/reports/2026-12-27-synchronization-look.md
// §3, §4; 2026-12-31-ovi-references.md, part 1); the drawings are ours.

import { COLORES, NOTIFIER_CLASS, OCCURRENCE_CLASS, QUEUE_CLASS, aspecto, isSynchronizationRefnum, nombre } from "../../../core/model/types.ts";
import { isOviReference, isStrictOviReference } from "../../../core/model/ovi-references.ts";
import type { DataType, RefnumType } from "../../../core/model/types.ts";
import { escapeHtml } from "./escape-html.ts";
import { iconoOVI, strictReferencePane } from "./glyphs.mjs";

const BLACK = "#000000";
const WHITE = "#ffffff";
/** How deep the folded corner of the page is, both ways. */
const FOLD = 10;
/** The page on the panel: its face, the light line on its left and top, and the dark one on its right and bottom. */
const PANEL_PAGE = { face: "#b3b3b3", light: "#d9d9d9", dark: "#595959" };
const CONSTANT_PAGE = { face: WHITE, light: COLORES.path, dark: COLORES.path };
/** The cells of a queue and the disc of a notifier. */
const QUEUE_CELL = "#ff33ff";
const NOTIFIER_DISC = "#ffcc00";

/** The page of a refnum with a type for its data, and of an occurrence's, which carries none. */
const PAGE_WITH_DATA = { width: 76, height: 48 };
const PAGE_WITHOUT_DATA = { width: 21, height: 27 };
const OVI_PAGE = { width: 36, height: 48 };
/** The small terminal that says the type of the data: its type cell, and one narrow cell more for each that comes before it. */
const DATA_CELL = { width: 32, height: 16, y: 27 };
const NARROW_CELL_WIDTH = 7;

/** The words of a type's cell, where they are not its short name. */
const TYPE_WORDS: Readonly<Record<string, string>> = { string: "abc", boolean: "TF" };
const typeWord = (type: DataType): string => (typeof type === "string" ? TYPE_WORDS[type] : undefined) ?? nombre(type);

/** The refnums whose page is drawn here; a control reference's is another (glyphs.mjs). */
export const hasPageOfItsOwn = (type: unknown): type is RefnumType => isSynchronizationRefnum(type as DataType) || isOviReference(type);

const isOviRefnum = (type: RefnumType): boolean => isOviReference(type);

export function refnumPageSize(type: RefnumType) {
  if (isOviRefnum(type)) return OVI_PAGE;
  return type.refnum === OCCURRENCE_CLASS ? PAGE_WITHOUT_DATA : PAGE_WITH_DATA;
}

const line = (points: string, color: string, width = 1, fill = "none") => `<path d="${points}" fill="${fill}" stroke="${color}" stroke-width="${width}"/>`;

/** Three cells of a queue, with what comes in and what goes out, 17 x 9 from (x, y). */
const queueMark = (x: number, y: number) =>
  [0, 1, 2].map((cell) => `<rect x="${x + 3.5 + cell * 3}" y="${y + 1.5}" width="3" height="6" fill="${QUEUE_CELL}" stroke="${BLACK}"/>`).join("") +
  line(`M${x} ${y + 4.5}H${x + 3}M${x + 13} ${y + 4.5}H${x + 15}`, BLACK) + `<path d="M${x + 14} ${y + 2}V${y + 7}L${x + 17} ${y + 4.5}Z" fill="${BLACK}"/>`;

/** A disc with an exclamation mark, 12 x 12 from (x, y). */
const notifierMark = (x: number, y: number) =>
  `<circle cx="${x + 6}" cy="${y + 6}" r="5.5" fill="${NOTIFIER_DISC}" stroke="${BLACK}"/>` + line(`M${x + 6} ${y + 2.5}V${y + 7}M${x + 6} ${y + 8}V${y + 9.5}`, BLACK, 1.6);

/** A ring, 7 x 7 from (x, y). */
const occurrenceMark = (x: number, y: number) => `<circle cx="${x + 3.5}" cy="${y + 3.5}" r="2.75" fill="none" stroke="${BLACK}" stroke-width="1.5"/>`;

const MARKS: Readonly<Record<string, { draw(x: number, y: number): string; page: [number, number]; terminal: [number, number] }>> = {
  [QUEUE_CLASS]: { draw: queueMark, page: [8, 14], terminal: [10, 15] },
  [NOTIFIER_CLASS]: { draw: notifierMark, page: [10, 12], terminal: [13, 13] },
  [OCCURRENCE_CLASS]: { draw: occurrenceMark, page: [7, 15], terminal: [15, 16] },
};

/** What an OVI's refnum shows at (x, y), `side` px wide: the connector pane of a strict one, an OVI's icon when it is not. */
const oviMark = (type: RefnumType, x: number, y: number, side: number): string =>
  (strictReferencePane(type) ?? iconoOVI()).replace("<svg ", `<svg x="${x}" y="${y}" width="${side}" height="${side}" `);
const OVI_MARK_ON_PAGE: [number, number, number] = [2, 13, 32];
/** On the terminal the pane fills its frame, as LabVIEW's does; the icon stands on the page. */
const PANE_ON_TERMINAL: [number, number, number] = [3, 3, 32];
const ICON_ON_TERMINAL: [number, number, number] = [11, 13, 16];

/** The type of the data, as the cell of a terminal at the right of the page; a queue's has two narrow cells before it. */
function dataCell(type: DataType, narrowCells: number): string {
  const { color } = aspecto(type);
  const right = PAGE_WITH_DATA.width - 9;
  const left = right - DATA_CELL.width;
  const cell = (x: number, width: number) => `<rect x="${x + 0.5}" y="${DATA_CELL.y + 0.5}" width="${width - 1}" height="${DATA_CELL.height - 1}" fill="${WHITE}" stroke="${color}"/>`;
  const narrow = Array.from({ length: narrowCells }, (_, index) => cell(left - (index + 1) * NARROW_CELL_WIDTH + index + 1, NARROW_CELL_WIDTH)).join("");
  const word = `<text x="${left + DATA_CELL.width / 2}" y="${DATA_CELL.y + DATA_CELL.height / 2}" text-anchor="middle" dominant-baseline="central" font-size="10" textLength="${typeWord(type).length > 4 ? DATA_CELL.width - 6 : ""}" fill="${color}">${escapeHtml(typeWord(type))}</text>`;
  return narrow + cell(left, DATA_CELL.width) + word.replace(' textLength=""', "");
}

function page(type: RefnumType, { face, light, dark }: typeof PANEL_PAGE): string {
  const { width, height } = refnumPageSize(type);
  const [right, bottom, fold] = [width - 0.5, height - 0.5, width - FOLD - 0.5];
  const sheet = `<path d="M0.5 0.5H${fold}L${right} ${FOLD + 0.5}V${bottom}H0.5Z" fill="${face}"/>` + line(`M0.5 ${bottom}V0.5H${fold}`, light) + line(`M${right} ${FOLD}V${bottom}H0.5`, dark);
  const corner = line(`M${fold} 0.5V${FOLD + 0.5}H${right}`, dark) + line(`M${fold} 0.5L${right} ${FOLD + 0.5}`, light === dark ? dark : light);
  const mark = isOviRefnum(type) ? oviMark(type, ...OVI_MARK_ON_PAGE) : MARKS[type.refnum]!.draw(...MARKS[type.refnum]!.page);
  const data = type.of === undefined ? "" : dataCell(type.of, type.refnum === QUEUE_CLASS ? 2 : 0);
  return `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false">${sheet}${corner}${mark}${data}</svg>`;
}

/** The control and the indicator of a refnum on the panel, which are alike and show no value. */
export const refnumPanelPage = (type: RefnumType): string => page(type, PANEL_PAGE);
export const refnumConstantPage = (type: RefnumType): string => page(type, CONSTANT_PAGE);

/** What the page of the 38 x 38 terminal of `type` holds, or undefined for a control reference, whose terminal has a drawing of its own. */
export function refnumTerminalMark(type: DataType | undefined): string | undefined {
  if (isOviReference(type)) return oviMark(type, ...(isStrictOviReference(type) ? PANE_ON_TERMINAL : ICON_ON_TERMINAL));
  if (!isSynchronizationRefnum(type)) return undefined;
  const mark = MARKS[type.refnum]!;
  return mark.draw(...mark.terminal);
}
