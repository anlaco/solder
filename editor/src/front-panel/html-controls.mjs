// The Front Panel's controls as plain HTML (DT-058): the only drawing of the panel, which every panel style (Old
// School, Plain, Solder, Solder Night) dresses with its sheet over panel-styles/plain.css, the mother template.
//
// Only markup: what each object holds and how it is edited is decided in front-panel.mjs, which calls these
// builders with the object's box (the same as in Old School: a style changes neither sizes nor terminals) and
// the HTML of its values. Two sets of names live side by side:
//   - the public API (DT-056 §7), frozen once published: `.sd-control` / `.sd-indicator`, a kind class
//     (`.sd-numeric`, `.sd-boolean`…), `data-label`, the parts (`.sd-field`, `.sd-value`, `.sd-incrementer`…) and
//     the state (`.sd-on`, `aria-pressed`, `aria-checked`, `.sd-selected`);
//   - the editor's own hooks, which no style should touch: `.objeto-panel` and the data attributes the editor
//     reads to know what was clicked (`data-nodo`, `data-casilla`, `data-paso`, `data-eje`, `data-k`,
//     `data-campo`, `data-parte`, `data-asa-array`).
// Some parts are only ornament in Plain (ORNAMENT_CLASSES): plain.css hides them and a style that wants them shows
// them (DT-058 §9), as Old School does to put LabVIEW's illustrations there.
// The elements carry ARIA roles (button, switch, radio) instead of native buttons and inputs, which would take the
// keyboard focus away from the editor; typing is drawn by the editor as in Old School.

import { PATH, VARIANT } from "../../../core/model/types.ts";
import { browseFolderGlyph, calendarGlyph, pathCellGlyph, refnumPageGlyph, visaIoGlyph } from "../common/glyphs.mjs";

/** Every kind of object an HTML panel draws: each one has rules in plain.css (DT-058 §3, a test checks it). */
export const PLAIN_KINDS = ["numeric", "enum", "ring", "string", "visa", "path", "variant", "boolean", "error-cluster", "cluster", "array", "collection", "list", "tab-control", "waveform-chart", "waveform-graph", "xy-graph"];

/** The parts that are only ornament in Plain: hidden by plain.css, shown by the style that draws them (a test checks it). */
export const ORNAMENT_CLASSES = ["sd-art", "sd-visa-glyph", "sd-path-glyph", "sd-radix", "sd-code-arrows", "sd-scrollbar", "sd-frame", "sd-plot-frame", "sd-swatch-frame"];

/** An illustration a style may paint over the whole object, such as Old School's drawing of a Boolean. */
const ART = `<span class="sd-art" aria-hidden="true"></span>`;

/** The Boolean styles by how Plain draws them: something pressed, something flipped, a light or a choice. */
const BUTTON_STYLES = new Set(["push-button", "rocker", "vert-rocker", "ok-button", "cancel-button", "stop-button"]);
const SWITCH_STYLES = new Set(["horizontal-toggle-switch", "vertical-toggle-switch", "slide-switch", "vertical-slide-switch"]);
const LED_STYLES = new Set(["round-led", "square-led"]);
const VERTICAL_STYLES = new Set(["vert-rocker", "vertical-toggle-switch", "vertical-slide-switch"]);
/** The text LabVIEW writes on its dialog buttons; the other Boolean controls show none. */
const BUTTON_TEXT = { "ok-button": "OK", "cancel-button": "Cancel", "stop-button": "STOP" };
/** The two choices of a fresh Radio Buttons control, as the Old School drawing shows them (glyphs.mjs). */
const RADIO_CHOICES = ["Radio Selection 1", "Radio Selection 2"];

export const escapeHtml = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const px = (n) => `${Number(n.toFixed(2))}px`;
const boxStyle = (box) => `left:${px(box.x)};top:${px(box.y)};width:${px(box.ancho)};height:${px(box.alto)}`;

/**
 * The root of an object: its box on the panel, the public classes and the editor's hooks. `frame`:
 * `{ id, kind, isControl, box, label, selected, editing, classes, attributes, style, element, handles }`; `style` is more CSS for the root (the clip of a cluster's element, DT-106); `handles` is the HTML
 * of the handles a selected object is resized by, if it has any. An `element` is an object
 * inside a user's cluster (DT-095): it is only drawn, so it has none of the editor's hooks, and a press on it is a
 * press on the cluster that holds it.
 */
function objectFrame(frame, inner) {
  const classes = [
    frame.element ? "sd-cluster-element" : "objeto-panel",
    frame.isControl ? "sd-control" : "sd-indicator",
    `sd-${frame.kind}`,
    ...(frame.classes ?? []),
    ...(frame.selected ? ["seleccionado", "sd-selected"] : []),
    ...(frame.editing ? ["editando-valor", "sd-editing"] : []),
  ];
  const node = frame.element ? "" : ` data-nodo="${escapeHtml(frame.id)}"`;
  return `<div class="${classes.join(" ")}"${node} data-label="${escapeHtml(frame.label ?? "")}"${frame.attributes ?? ""} style="${boxStyle(frame.box)}${frame.style ? `;${frame.style}` : ""}">${inner}${frame.handles ?? ""}</div>`;
}

/** The two arrows of an incrementer; `axis` names the index of an array they move. */
const incrementer = (axis) =>
  `<span class="sd-incrementer"${axis ? ` data-eje="${axis}"` : ""}>` +
  `<span class="sd-step sd-step-up" role="button" aria-label="Increment" data-paso="1"></span>` +
  `<span class="sd-step sd-step-down" role="button" aria-label="Decrement" data-paso="-1"></span></span>`;

/** The arrows of an array's numeric element: only drawn, since its index steps, not the element (front-panel.mjs). */
const DECORATIVE_INCREMENTER = `<span class="sd-incrementer sd-decorative" aria-hidden="true"><span class="sd-step sd-step-up"></span><span class="sd-step sd-step-down"></span></span>`;

/** A field that shows a value: `valueHtml` is already escaped (it may hold the caret of the text being typed). */
const field = (id, valueHtml) => `<span class="sd-field"${id ? ` data-casilla="${escapeHtml(id)}"` : ""}><span class="sd-value">${valueHtml}</span></span>`;

/** A numeric control or indicator, or an enum (`enum: true`): an incrementer on a control, and its field. */
export function numericHtml(frame, { valueHtml, withIncrementer, isEnum }) {
  const arrows = frame.element ? DECORATIVE_INCREMENTER : incrementer();
  return objectFrame({ ...frame, kind: isEnum ? "enum" : "numeric" }, (withIncrementer ? arrows : "") + field(frame.id, valueHtml));
}

/**
 * A Text Ring or a Menu Ring (DT-091). A Text Ring is a field with the incrementer's arrows on a control; a Menu Ring is a
 * bar with a dropdown triangle at its right end, on a control and an indicator alike (measured, reports/2026-11-15-rings.md
 * §3). `style` ("text-ring" or "menu-ring") is a class too, so a panel style can tell the two looks apart.
 */
export function ringHtml(frame, { style, valueHtml, withArrows }) {
  const triangle = style === "menu-ring" ? `<span class="sd-dropdown" role="button" aria-haspopup="menu" aria-label="Items"></span>` : "";
  return objectFrame({ ...frame, kind: "ring", classes: [...(frame.classes ?? []), `sd-${style}`] }, (withArrows ? incrementer() : "") + field(frame.id, valueHtml) + triangle);
}

/** A string control or indicator: its text, with the lines it has. */
export const stringHtml = (frame, { valueHtml }) => objectFrame({ ...frame, kind: "string" }, field(frame.id, valueHtml));

/** The parts of a VISA resource name's HTML that a DAQ name changes: a class, and a button that opens the DAQ names' list (`data-daq-dropdown`, answered by the window). */
export const DAQ_NAME_VARIANT = Object.freeze({ extraClass: "sd-daq-name", dropdown: `<span class="sd-dropdown" role="button" aria-haspopup="menu" aria-label="DAQ names" data-daq-dropdown></span>` });

/**
 * A VISA resource name control or indicator: the icon cell, the text field with its resource string and, on a control,
 * the dropdown button that lists the VISA resources (`data-visa-dropdown`, which the window answers). The I/O glyph is
 * ornament: Plain writes "I/O" in the cell and Old School draws the glyph. A DAQ name (`DAQ_NAME_VARIANT`) is the
 * same, wider, and its button opens the list of DAQ names.
 */
export function visaHtml(frame, { valueHtml, extraClass, dropdown = `<span class="sd-dropdown" role="button" aria-haspopup="menu" aria-label="VISA resources" data-visa-dropdown></span>` }) {
  const icon = `<span class="sd-visa-icon"><span class="sd-visa-glyph" aria-hidden="true">${visaIoGlyph()}</span></span>`;
  const classes = [...(frame.classes ?? []), ...(extraClass ? [extraClass] : [])];
  return objectFrame({ ...frame, kind: "visa", classes }, icon + field(frame.id, valueHtml) + (frame.isControl ? dropdown : ""));
}

/** A refnum: its page, which shows no value (DT-072 §2); a control reference's unless `page` is another's (DT-170). */
export function refnumHtml(frame, page = refnumPageGlyph()) {
  return objectFrame({ ...frame, kind: "refnum" }, `<span class="sd-refnum-page" aria-hidden="true">${page}</span>`);
}

/**
 * A File Path Control or Indicator: the type cell with the path glyph and the text field with the path. A control has
 * the browse button (`data-browse`, which the window answers with the system's file dialog) outside the box, to its right.
 */
export function pathHtml(frame, { valueHtml, notAPath = false }) {
  const cell = `<span class="sd-path-cell"><span class="sd-path-glyph" aria-hidden="true">${pathCellGlyph(notAPath)}</span></span>`;
  const browse = frame.isControl ? `<span class="sd-browse" role="button" aria-label="Browse for path" data-browse>${browseFolderGlyph()}</span>` : "";
  return objectFrame({ ...frame, kind: "path" }, cell + field(frame.id, valueHtml) + browse);
}

/** A Time Stamp control or indicator (DT-097): its field, of two lines, and on a control the arrows and, outside its box, the button of its calendar (`data-calendar`, which the window answers). */
export function timeStampHtml(frame, { valueHtml }) {
  const calendar = `<span class="sd-calendar" role="button" aria-label="Time/Date Browse" data-calendar>${calendarGlyph()}</span>`;
  return objectFrame({ ...frame, kind: "numeric", classes: [...(frame.classes ?? []), "sd-time-stamp"] }, frame.isControl ? incrementer() + field(frame.id, valueHtml) + calendar : field(frame.id, valueHtml));
}

/** The lines of a variant's text (variant-text.mjs), each as far in as it goes. */
export const variantTextHtml = (lines) => lines.map(({ text, indent }) => `<span class="sd-line"${indent ? ` style="text-indent:${px(indent)}"` : ""}>${escapeHtml(text)}</span>`).join("");

/**
 * A Variant control or indicator (DT-147): its text in a field that scrolls. Nothing is typed into it, so a press on the
 * field is one on the object. `scrolls`: whether it has its scroll bars, which are the field's own.
 */
export function variantHtml(frame, { lines, scrolls }) {
  const classes = [...(frame.classes ?? []), ...(scrolls ? ["sd-scrolls"] : [])];
  return objectFrame({ ...frame, kind: "variant", classes }, `<span class="sd-field"><span class="sd-value">${variantTextHtml(lines)}</span></span>`);
}

/** The inside of a Boolean, by its style (`data-style` keeps the exact one, so a style can tell a rocker from a push button). */
function booleanInner(style, on) {
  if (LED_STYLES.has(style)) return `<span class="sd-led" role="img" aria-label="${on ? "On" : "Off"}"><span class="sd-led-lens"></span></span>`;
  if (SWITCH_STYLES.has(style)) return `<span class="sd-switch" role="switch" aria-checked="${on}"><span class="sd-switch-thumb"></span></span>`;
  if (style === "radio-buttons") {
    const choices = RADIO_CHOICES.map((text, index) => `<span class="sd-radio" role="radio" aria-checked="${index === 0}"><span class="sd-radio-mark"></span>${escapeHtml(text)}</span>`);
    return `<span class="sd-radio-group" role="radiogroup">${choices.join("")}</span>`;
  }
  return `<span class="sd-button" role="button" aria-pressed="${on}">${escapeHtml(BUTTON_TEXT[style] ?? "")}</span>`;
}

/** A Boolean control or indicator: a button, a switch, an LED or a group of radio buttons. */
export function booleanHtml(frame, { style, on }) {
  const shape = BUTTON_STYLES.has(style) ? "sd-boolean-button" : SWITCH_STYLES.has(style) ? "sd-boolean-switch" : LED_STYLES.has(style) ? "sd-boolean-led" : "sd-boolean-radio";
  const classes = [shape, ...(VERTICAL_STYLES.has(style) ? ["sd-vertical"] : []), ...(on ? ["sd-on"] : [])];
  return objectFrame({ ...frame, kind: "boolean", classes, attributes: ` data-style="${escapeHtml(style)}"` }, ART + booleanInner(style, on));
}

/**
 * An error in or error out cluster: status, code and source, each with its caption. `fieldHtml(name)` gives the
 * escaped text of a field (or what is being typed into it).
 */
export function errorClusterHtml(frame, { status, fieldHtml }) {
  const part = (name, caption, inner) => `<span class="sd-error-part sd-error-${name}"><span class="sd-caption">${caption}</span>${inner}</span>`;
  // Ornament: the radix the code is shown in, the arrows of a control's code and the source's scrollbar, as LabVIEW draws them.
  const radix = `<span class="sd-radix" aria-hidden="true">d</span>`;
  const codeArrows = frame.isControl ? `<span class="sd-code-arrows" aria-hidden="true"></span>` : "";
  const scrollbar = `<span class="sd-scrollbar" aria-hidden="true"></span>`;
  return objectFrame(
    { ...frame, kind: "error-cluster", classes: status ? ["sd-on"] : [] },
    part("status", "status", `<span class="sd-error-light" data-campo="status" role="img" aria-label="${status ? "Error" : "No error"}"></span>`) +
      part("code", "code", `<span class="sd-field" data-campo="code">${radix}${codeArrows}<span class="sd-value">${fieldHtml("code")}</span></span>`) +
      part("source", "source", `<span class="sd-field" data-campo="source"><span class="sd-value">${fieldHtml("source")}</span>${scrollbar}</span>`),
  );
}

/**
 * One element of an array: `address` is its place (`data-k`), `place` its box inside the array's box, `on` the value
 * of a Boolean element.
 */
export function arrayElementHtml({ address, place, defined, editing, elementType, valueHtml, on, isControl, selected = false }) {
  const classes = ["sd-element", ...(defined ? [] : ["sd-empty"]), ...(editing ? ["sd-editing"] : []), ...(selected ? ["seleccionado"] : [])];
  const inside =
    elementType === "boolean"
      ? `<span class="sd-element-boolean" role="switch" aria-checked="${!!on}">${valueHtml}</span>`
      : elementType === PATH
        ? `<span class="sd-path-cell"><span class="sd-path-glyph" aria-hidden="true">${pathCellGlyph(false)}</span></span><span class="sd-field sd-element-string"><span class="sd-value">${valueHtml}</span></span>`
        : `<span class="sd-field${elementType === "string" ? " sd-element-string" : elementType === VARIANT ? " sd-element-variant" : ""}"><span class="sd-value">${valueHtml}</span></span>`;
  const step = isControl && elementType !== "string" && elementType !== "boolean" && elementType !== VARIANT ? DECORATIVE_INCREMENTER : "";
  return `<span class="${classes.join(" ")}" data-k="${address}" style="left:${px(place.x)};top:${px(place.y)};width:${px(place.width)};height:${px(place.height)}">${step}${inside}</span>`;
}

/**
 * An array: its index (one per dimension) and the box of the elements it shows. `indices`: `{ axis, box, position }`;
 * `elementsBox`, the box of the elements inside the object; `handles`, the editor's resize handles while it is selected.
 */
export function arrayHtml(frame, { indices, elementsBox, elementsHtml, handles, undefinedElement = false }) {
  const indexHtml = indices
    .map(({ axis, box, position }) => `<span class="sd-index" data-eje="${axis}" style="left:${px(box.x)};top:${px(box.y)};width:${px(box.width)};height:${px(box.height)}">${incrementer(axis)}<span class="sd-field"><span class="sd-value">${position}</span></span></span>`)
    .join("");
  const elements = `<span class="sd-elements" style="left:${px(elementsBox.x)};top:${px(elementsBox.y)};width:${px(elementsBox.width)};height:${px(elementsBox.height)}">${elementsHtml}</span>`;
  return objectFrame({ ...frame, kind: "array", classes: [...(indices.length === 2 ? ["sd-two-dimensions"] : []), ...(undefinedElement ? ["sd-undefined"] : [])] }, indexHtml + elements + handles);
}

const barArrow = (step, moves) => `<span class="sd-bar-arrow sd-bar-${step < 0 ? "back" : "on"}${moves ? "" : " sd-off"}"${moves ? ` role="button" data-paso="${step}"` : ""}></span>`;

/** The scroll bar of a collection or a list: an arrow at each end, off when it moves nothing, and the thumb between them (`data-barra`: a press there takes it there). `axis` tells the two of a table apart. */
function scrollBar({ box, isVertical, thumb, canGoBack, canGoOn }, axis) {
  const [start, length] = isVertical ? ["top", "height"] : ["left", "width"];
  const track = `<span class="sd-bar-track">${thumb ? `<span class="sd-bar-thumb" style="${start}:${px(thumb.at)};${length}:${px(thumb.length)}"></span>` : ""}</span>`;
  return `<span class="sd-bar${isVertical ? " sd-vertical" : ""}" data-barra${axis ? ` data-eje="${axis}"` : ""} style="${placeStyle(box)}">${barArrow(-1, canGoBack)}${track}${barArrow(1, canGoOn)}</span>`;
}

const placeStyle = ({ x, y, width, height }) => `left:${px(x)};top:${px(y)};width:${px(width)};height:${px(height)}`;

/**
 * A Map or a Set (DT-179): how many elements it has, the places it shows, a map's as a key, an arrow and its value, and the bar that goes
 * through them. `drawn` is collection-panel.ts's `drawnCollection`; `countBox`, `{ side, top, height }`, where "Size: N" is. Nothing is typed
 * into it: `data-place` only says which place a click is on.
 */
export function collectionHtml(frame, { isMap, countBox, drawn: { count, elements, places, bar } }) {
  const placeHtml = ({ place, box, text, isDefined, isCut, isText }) => {
    const classes = ["sd-place", `sd-${place}-place`, ...(isDefined ? [] : ["sd-empty"]), ...(isCut ? ["sd-cut"] : []), ...(isText ? ["sd-text"] : [])];
    return `<span class="${classes.join(" ")}" data-place="${place}" style="${placeStyle(box)}">${field(null, escapeHtml(text))}</span>`;
  };
  const size = `<span class="sd-count" style="left:${px(countBox.side)};right:${px(countBox.side)};top:${px(countBox.top)};height:${px(countBox.height)}">Size: ${count}</span>`;
  const inside = `<span class="sd-elements" style="${placeStyle(elements)}">${places.map(placeHtml).join("")}</span>`;
  return objectFrame({ ...frame, kind: "collection", classes: [...(frame.classes ?? []), isMap ? "sd-map" : "sd-set"] }, size + inside + scrollBar(bar));
}

const LIST_CELL_CLASS = { "cell": "sd-cell", "column-header": "sd-cell sd-column-header", "row-header": "sd-cell sd-row-header", "corner": "sd-cell sd-column-header sd-row-header" };

/**
 * A Listbox, a Multicolumn Listbox or a Table (DT-186): its cells and headers, the dividers that change a column's width and its bars.
 * `drawn` is list-panel.ts's `drawnList`; `cellHtml(cell)` gives a cell's text, or the caret of the one being typed. `data-list-cell` says which one a click is on.
 */
export function listHtml(frame, { kind, drawn: { content, cells, dividers, bars, parts, entireRows }, cellHtml }) {
  const cellOf = (cell) => {
    const { row, column, box, isSelected, isDisabled } = cell;
    const classes = [LIST_CELL_CLASS[cell.kind], ...(isSelected ? ["sd-chosen"] : []), ...(isDisabled ? ["sd-off"] : []), ...(cell.hasCursor ? ["sd-cursor"] : [])];
    return `<span class="${classes.join(" ")}" data-list-cell="${row},${column}"${isSelected ? ` aria-selected="true"` : ""} style="${placeStyle(box)}">${cell.tree ? treeMarginHtml(cell.tree) : ""}<span class="sd-value">${cellHtml(cell)}</span></span>`;
  };
  const dividerOf = ({ column, x, height }) => `<span class="sd-divider" data-divider="${column}" style="left:${px(x)};height:${px(height)}"></span>`;
  const lines = [...(parts.horizontalLines ? ["sd-horizontal-lines"] : []), ...(parts.verticalLines ? ["sd-vertical-lines"] : [])];
  const inside = `<span class="sd-cells ${lines.join(" ")}" style="${placeStyle(content)}">${cells.map(cellOf).join("")}${dividers.map(dividerOf).join("")}</span>`;
  const classes = [...(frame.classes ?? []), `sd-${kind}`, ...(entireRows ? ["sd-entire-rows"] : [])];
  return objectFrame({ ...frame, kind: "list", classes }, inside + bars.map((bar) => scrollBar(bar, bar.isVertical ? "fila" : "columna")).join(""));
}

/** What a Tree's item has before its text (DT-187): the lines to the others and the symbol that opens or closes it, if it has children. */
const treeMarginHtml = ({ width, symbol, symbolLeft, lines }) =>
  `<span class="sd-tree-margin" data-tree-margin style="width:${px(width)}">${lines ? `<svg class="sd-tree-lines" aria-hidden="true"><path d="${lines}" transform="translate(0.5 0.5)"/></svg>` : ""}${symbol ? `<span class="sd-tree-symbol sd-tree-${symbol}" style="left:${px(symbolLeft)}" data-tree-symbol></span>` : ""}</span>`;

/** A Tab Control (DT-188): its tabs and the page it shows, `page`, over which the panel draws what is on it. `tabs`: from tab-panel.ts. */
export function tabHtml(frame, { tabs, page, nameHtml }) {
  const tabOf = (tab) => `<span class="sd-tab${tab.isShown ? " sd-chosen" : ""}" role="tab" data-tab="${tab.index}" aria-selected="${tab.isShown}" style="${placeStyle(tab.box)}"><span class="sd-value">${nameHtml(tab)}</span></span>`;
  return objectFrame({ ...frame, kind: "tab-control" }, `<span class="sd-page" style="${placeStyle(page)}"><span class="sd-page-interior" data-page></span></span>${tabs.map(tabOf).join("")}`);
}

/**
 * A user's cluster (DT-095): its shell, an interior that clips its elements, and the handles that resize it while it is
 * selected. `interior`: the interior's box inside the shell; `elementsHtml`: the elements, already drawn, each in its
 * own coordinates relative to the interior, and their labels.
 */
export function clusterHtml(frame, { interior, elementsHtml, handles }) {
  const inside = `<span class="sd-cluster-interior" style="${boxStyle(interior)}">${elementsHtml}</span>`;
  return objectFrame({ ...frame, kind: "cluster" }, inside + handles);
}

/** A label of an element inside a cluster: only drawn, at `box` inside the interior. */
export const elementLabelHtml = (text, box) => `<div class="sd-label sd-cluster-label" style="${boxStyle(box)}">${escapeHtml(text)}</div>`;

/** A graph: its SVG (graph-view.mjs), in the box of its frame. */
export const graphHtml = (frame, { kind, svg }) => objectFrame({ ...frame, kind, isControl: false, attributes: ` data-grafico="${escapeHtml(kind)}"` }, svg);
