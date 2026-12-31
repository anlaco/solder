// What the mouse, the keyboard and the menus do to a Formula Node (DT-152), as measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-24-formula-node-look-editing.md B and C). Pure functions of the diagram's state, but for the text being
// typed, which the page's <textarea> holds and gives back when the edit ends (window/formula-typing.mjs).

import * as Gr from "../../../core/model/graph.ts";
import { FORMULA_NODE, formulaOf, isFormulaNode } from "../../../core/model/formula/formula-node.ts";
import { placeOfPort, terminalAt, withDirectionChanged, withScrollbar, withTerminalAdded, withTerminalChanged, withText, withoutTerminal } from "../../../core/model/formula/formula-edits.ts";
import { LEAST_SIZE, borderPlace } from "./formula-node-view.mjs";

export const MENU_ROOTS = { border: "context.formula-node", text: "context.formula-node-text", in: "context.formula-node-input", out: "context.formula-node-output" };
const VISIBLE_SCROLLBAR = "visible-items.scrollbar";

const nodeOf = (g, id) => g.nodos.find((node) => node.id === id);

/** The menu of what was right-clicked: a terminal, the text or the border. `part` is `{ port }` or `{ isText }`. */
export const menuRoot = ({ port, isText } = {}) => (port ? MENU_ROOTS[placeOfPort(port).dir] : isText ? MENU_ROOTS.text : MENU_ROOTS.border);

/** A node of `box`, placed by dragging its rectangle or by a click, at least 48 either way about its middle (B). */
export function placedFormula(g, cat, { x, y, ancho, alto }) {
  const grown = (start, length) => (length < LEAST_SIZE ? [Math.round(start + length / 2 - LEAST_SIZE / 2), LEAST_SIZE] : [Math.round(start), Math.round(length)]);
  const [[left, width], [top, height]] = [grown(x, ancho), grown(y, alto)];
  const created = Gr.crearNodo(g, cat, FORMULA_NODE, left, top);
  return { g: { ...created.g, nodos: created.g.nodos.map((node) => (node.id === created.id ? { ...node, tam: { ancho: width, alto: height } } : node)) }, id: created.id };
}

// ——— Typing ———

/** The text of the node is being typed: one edit, one step of undo. */
export const startText = (d, id) => ({ ...d, seleccion: [], accion: null, menu: null, edicion: { nodo: id, formulaText: true, texto: formulaOf(nodeOf(d.g, id)).text } });
export const isTypingText = (typing) => !!typing?.formulaText;

/** The name of a terminal is being typed, all of it selected. */
export function startName(d, id, port) {
  const place = placeOfPort(port);
  return { ...d, seleccion: [], accion: null, menu: null, edicion: { nodo: id, formulaTerminal: place, texto: terminalAt(nodeOf(d.g, id), place)?.name ?? "", todo: true } };
}

/** The diagram with what was typed; the text does not follow a new name (C). */
export function commit(d, { nodo, texto, formulaTerminal }) {
  const typed = formulaTerminal ? withTerminalChanged(d.g, nodo, formulaTerminal, { name: texto.trim() }) : withText(d.g, nodo, texto);
  const before = nodeOf(d.g, nodo);
  const isSame = formulaTerminal ? terminalAt(before, formulaTerminal)?.name === texto.trim() : formulaOf(before).text === texto;
  return { ...d, g: isSame ? d.g : typed, edicion: null };
}

// ——— Wiring to a terminal ———

const WIRING_ACTIONS = new Set(["cablear", "recablear"]);

/** What a wire in course is over: a Formula Node's terminal takes it anywhere on its box, which with nothing in hand is what is dragged. */
export function wiringTarget(d, target) {
  if (!target?.formulaTerminal || !WIRING_ACTIONS.has(d.accion?.tipo)) return target;
  return { tipo: "terminal", nodo: target.id, puerto: target.formulaTerminal, dir: placeOfPort(target.formulaTerminal).dir };
}

// ——— Dragging a terminal along the border ———

/** A press on the terminal `port` of the node: a drag slides it, onto another side too, still wired (C). */
export const pressTerminal = (d, id, port, point) => ({ ...d, seleccion: [id], accion: { tipo: "formula-terminal", nodo: id, port, g0: d.g, x0: point.x, y0: point.y, movido: false } });

export function dragTerminal(d, point) {
  const { nodo, port, g0, x0, y0, movido } = d.accion;
  if (!movido && Math.hypot(point.x - x0, point.y - y0) < 3) return d;
  return { ...d, g: withTerminalChanged(g0, nodo, placeOfPort(port), borderPlace(nodeOf(g0, nodo), point)), accion: { ...d.accion, movido: true } };
}

// ——— Menus ———

/** The rows with a tick. */
export const menuMarks = (d) => {
  const node = d.menu && nodeOf(d.g, d.menu.nodo);
  return isFormulaNode(node) && formulaOf(node).scrollbar ? [`${d.menu.raiz}.${VISIBLE_SCROLLBAR}`] : [];
};

/** What a done row does, as the new state; null when it is not one of these. `placeOf` gives a terminal's place for a wire that loses it. */
export function menuCommand(d, id, placeOf) {
  const node = d.menu && nodeOf(d.g, d.menu.nodo);
  if (!isFormulaNode(node) || !id.startsWith(`${d.menu.raiz}.`)) return null;
  const closed = (g) => ({ ...d, g, menu: null });
  const { puerto: port } = d.menu;
  switch (id.slice(d.menu.raiz.length + 1)) {
    case "add-input": return added(d, node, "in");
    case "add-output": return added(d, node, "out");
    case "change-to-output": case "change-to-input": return closed(withDirectionChanged(d.g, node.id, placeOfPort(port), placeOf));
    case "remove": return closed(withoutTerminal(d.g, node.id, placeOfPort(port), placeOf));
    case VISIBLE_SCROLLBAR: return closed(withScrollbar(d.g, node.id, !formulaOf(node).scrollbar));
    default: return null;
  }
}

/** Add Input and Add Output: a terminal at the height of the click, with no name, being typed. */
function added(d, node, dir) {
  const { side, at } = borderPlace(node, d.menu.en ?? { x: node.x, y: node.y });
  const { g, place } = withTerminalAdded(d.g, node.id, dir, side, at);
  return { ...d, g, seleccion: [], menu: null, accion: null, edicion: { nodo: node.id, formulaTerminal: place, texto: "", todo: false } };
}
