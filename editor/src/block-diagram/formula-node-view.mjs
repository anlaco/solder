// The Formula Node on the diagram (DT-152): its frame, the terminals on its border and the text inside. Measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-24-formula-node-look-editing.md B, local evidence never committed).
//
// The text is a <textarea>, always there: a press in it puts the caret where it falls, and selecting, copying and undoing while typing
// are the browser's own. The page is brought to a new markup without replacing what did not change (dom-morph.mjs), so it keeps its
// caret; what is typed is in the element until the edit ends (window/formula-typing.mjs).

import { formulaOf, formulaPort } from "../../../core/model/formula/formula-node.ts";
import { sideOf } from "../../../core/model/formula/formula-edits.ts";
import { escapeHtml } from "../common/escape-html.ts";

export { isFormulaNode } from "../../../core/model/formula/formula-node.ts";

/** 1 px black, 5 px grey and 1 px black around the text (B). */
export const FRAME_WIDTH = 7;
/** What a click gives, and the least it measures either way (B). */
export const LEAST_SIZE = 48;
const DEFAULT_SIZE = { ancho: 160, alto: 100 };
const TERMINAL_HEIGHT = 20;
const LEAST_TERMINAL_WIDTH = 8;
/** What a terminal's box has beside its name: "x" is 11 px wide and "longname" 55. */
const NAME_MARGIN = 5;
/** The text starts this far from the widest terminal of a side. */
const TEXT_GAP = 2;
const HANDLE_SIZE = 6;
/** How far outside a terminal's box a wire can be started, as a tunnel's (border-node-zone.mjs); the box itself is dragged. */
const WIRING_ZONE = 6;

const px = (value) => `${Number(value.toFixed(2))}px`;
export const formulaSize = (node) => node.tam ?? DEFAULT_SIZE;
const isVerticalSide = (side) => side === "left" || side === "right";

/** The box of each terminal, from the node's corner, with its direction, its place and its port. */
export function terminalBoxes(node, measure) {
  const { ancho: width, alto: height } = formulaSize(node);
  const formula = formulaOf(node);
  const boxOf = (dir) => (terminal, index) => {
    const side = sideOf(terminal, dir);
    const [boxWidth, boxHeight] = [Math.max(LEAST_TERMINAL_WIDTH, Math.ceil(measure(terminal.name)) + NAME_MARGIN), TERMINAL_HEIGHT];
    const along = (length, size) => Math.round(Math.max(0, Math.min(length - size, terminal.at - size / 2)));
    const x = side === "left" ? 0 : side === "right" ? width - boxWidth : along(width, boxWidth);
    const y = side === "top" ? 0 : side === "bottom" ? height - boxHeight : along(height, boxHeight);
    return { dir, index, side, port: formulaPort(dir, index), name: terminal.name, x, y, width: boxWidth, height: boxHeight };
  };
  return [...formula.inputs.map(boxOf("in")), ...formula.outputs.map(boxOf("out"))];
}

/** Where a wire meets each terminal and the zones that start one, on the canvas, as diagram-view.mjs `terminales` gives them. */
export function formulaTerminals(node, box, measure) {
  return terminalBoxes(node, measure).map(({ dir, port, side, name, ...own }) => {
    const [left, top] = [box.x + own.x, box.y + own.y];
    const point = {
      left: { x: left, y: top + own.height / 2 }, right: { x: left + own.width, y: top + own.height / 2 },
      top: { x: left + own.width / 2, y: top }, bottom: { x: left + own.width / 2, y: top + own.height },
    }[side];
    const zone = {
      left: { x: left - WIRING_ZONE, y: top, ancho: WIRING_ZONE, alto: own.height }, right: { x: left + own.width, y: top, ancho: WIRING_ZONE, alto: own.height },
      top: { x: left, y: top - WIRING_ZONE, ancho: own.width, alto: WIRING_ZONE }, bottom: { x: left, y: top + own.height, ancho: own.width, alto: WIRING_ZONE },
    }[side];
    return { puerto: port, etiqueta: name, dir, ...(isVerticalSide(side) ? {} : { lado: side }), ...point, zona: zone, zonas: [zone], centro: point };
  });
}

/** The text's box inside the frame, clear of the terminals of each side. */
export function textBox(node, measure) {
  const { ancho: width, alto: height } = formulaSize(node);
  const boxes = terminalBoxes(node, measure);
  const clear = (side, size) => Math.max(FRAME_WIDTH, ...boxes.filter((box) => box.side === side).map((box) => box[size] + TEXT_GAP));
  const [left, top] = [clear("left", "width"), clear("top", "height")];
  return { x: left, y: top, width: Math.max(0, width - left - clear("right", "width")), height: Math.max(0, height - top - clear("bottom", "height")) };
}

/** Where on the border a point of the canvas falls: the nearest side, and how far along it. */
export function borderPlace(node, point) {
  const { ancho: width, alto: height } = formulaSize(node);
  const [x, y] = [point.x - node.x, point.y - node.y];
  const distances = [["left", x], ["right", width - x], ["top", y], ["bottom", height - y]];
  const [side] = distances.reduce((nearest, candidate) => (candidate[1] < nearest[1] ? candidate : nearest));
  const [along, length] = isVerticalSide(side) ? [y, height] : [x, width];
  return { side, at: Math.round(Math.max(0, Math.min(length, along))) };
}

/**
 * The node's inside. `colorOf(port)` is the colour of a terminal's type; `typing` the edit in course on this node: of the text, or of the name of
 * the terminal `typing.formulaTerminal`.
 */
export function formulaNodeBody(node, { measure, colorOf, typing }) {
  const { ancho: width, alto: height } = formulaSize(node);
  const { text, scrollbar } = formulaOf(node);
  const area = textBox(node, measure);
  const frame = `<svg class="formula-frame" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" shape-rendering="crispEdges" aria-hidden="true"><rect x="3.5" y="3.5" width="${width - 7}" height="${height - 7}" fill="var(--paper)" stroke="var(--formula-frame)" stroke-width="5"/><rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="none" stroke="#000"/><rect x="6.5" y="6.5" width="${width - 13}" height="${height - 13}" fill="none" stroke="#000"/></svg>`;
  const typed = typing?.formulaTerminal;
  const terminals = terminalBoxes(node, measure).map((box) => {
    const isTyped = typed?.dir === box.dir && typed.index === box.index;
    const name = isTyped ? (typing.todo ? `<span class="texto-elegido">${escapeHtml(typing.texto)}</span>` : `${escapeHtml(typing.texto)}<span class="caret"></span>`) : escapeHtml(box.name);
    return `<div class="formula-terminal ${box.dir}" data-formula-terminal="${box.port}" style="left:${px(box.x)};top:${px(box.y)};width:${px(box.width)};height:${px(box.height)};--tipo:${colorOf(box.port)}">${name}</div>`;
  }).join("");
  // Its content is the text before the edit: what is typed since is the element's own, which a new markup does not touch.
  const field = `<textarea class="formula-text${scrollbar ? " scrolls" : ""}" data-formula-text="${escapeHtml(node.id)}" wrap="off" spellcheck="false" autocomplete="off" style="left:${px(area.x)};top:${px(area.y)};width:${px(area.width)};height:${px(area.height)}">\n${escapeHtml(text)}</textarea>`;
  return `${frame}${field}${terminals}`;
}

const HANDLE_SIDES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
export function formulaHandles(node, className) {
  const { ancho: width, alto: height } = formulaSize(node);
  const placed = (side, low, high, length) => (side.includes(low) ? 0 : side.includes(high) ? length - HANDLE_SIZE : (length - HANDLE_SIZE) / 2);
  return HANDLE_SIDES.map((side) => `<div class="${className} asa-estructura" data-nodo="${escapeHtml(node.id)}" data-asa="${side}" style="left:${px(placed(side, "w", "e", width))};top:${px(placed(side, "n", "s", height))}"></div>`).join("");
}

/** The node stretched by its handle `side` over (dx, dy), never under the least size; its terminals keep to its sides. */
export function resizedFormula(node, side, dx, dy) {
  const { ancho: width, alto: height } = formulaSize(node);
  const stretch = (start, length, isStart, isEnd, delta) => {
    const size = Math.max(LEAST_SIZE, length + (isEnd ? delta : isStart ? -delta : 0));
    return [isStart ? start + length - size : start, size];
  };
  const [x, ancho] = stretch(node.x, width, side.includes("w"), side.includes("e"), Math.round(dx));
  const [y, alto] = stretch(node.y, height, side.includes("n"), side.includes("s"), Math.round(dy));
  return { ...node, x, y, tam: { ancho, alto } };
}
