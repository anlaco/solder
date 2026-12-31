// A panel operated while its OVI runs: what is under the mouse, and what a press, a release and a key do to the controls.
// Pure functions over the panel's state (front-panel.mjs), used by the editor's window and by the screen of a built
// application (DT-145), so that a control answers the same in both.

import * as CV from "../../../core/model/control-values.ts";
import { addressFromText } from "../common/array-grid.mjs";
import { isCollectionObject } from "../common/collection-typing.ts";
import { NEW_ITEM_KEY, TAKE_KEY, isBeingTyped as isTypedCellTarget } from "./list-editing.ts";
import { keyOnList, pressListWhileRunning, tabbedCell, wheeledList } from "./list-operation.ts";
import { isListPanelObject } from "./list-panel.ts";
import { showingPage } from "./tab-panel.ts";
import * as P from "./front-panel.mjs";
import { isOperable } from "./panel-properties.mjs";

/**
 * What of the panel is under the mouse, from the element there: a label, a part of an object, an object or the background;
 * null outside the canvas. The parts are found by their data attributes, which every panel style keeps (DT-058).
 */
export function panelTarget(el) {
  if (!el?.closest(".lienzo")) return null;
  const objectOf = (part) => part.closest(".objeto-panel").dataset.nodo;
  const label = el.closest(".etiqueta");
  if (label) return { tipo: "etiqueta", id: label.dataset.etiqueta };
  const campo = el.closest("[data-campo]");
  if (campo) return { tipo: "campo", id: objectOf(campo), campo: campo.dataset.campo };
  const freeLabelHandle = el.closest("[data-asa-libre]");
  if (freeLabelHandle) return { tipo: "asa-libre", id: freeLabelHandle.dataset.nodo, lado: freeLabelHandle.dataset.asaLibre };
  const controlHandle = el.closest("[data-asa-control]");
  if (controlHandle) return { tipo: "asa-control", id: controlHandle.dataset.nodo, lado: controlHandle.dataset.asaControl };
  const clusterHandle = el.closest("[data-asa-cluster]");
  if (clusterHandle) return { tipo: "asa-cluster", id: clusterHandle.dataset.nodo, lado: clusterHandle.dataset.asaCluster };
  const asaArray = el.closest("[data-asa-array]");
  if (asaArray) return { tipo: "asa-array", id: objectOf(asaArray), lado: asaArray.dataset.lado };
  // A cell of a list or of a table, and the divider that ends a column (DT-186).
  const divider = el.closest("[data-divider]");
  if (divider) return { tipo: "divisor-lista", id: objectOf(divider), column: Number(divider.dataset.divider) };
  const cell = el.closest("[data-list-cell]");
  if (cell) {
    const [row, column] = cell.dataset.listCell.split(",").map(Number);
    return { tipo: "celda-lista", id: objectOf(cell), cell: { row, column }, ...(el.closest("[data-tree-symbol]") ? { symbol: true } : el.closest("[data-tree-margin]") && { margin: true }) };
  }
  // A tab of a Tab Control (DT-188).
  const tab = el.closest("[data-tab]");
  if (tab) return { tipo: "pestana", id: objectOf(tab), k: Number(tab.dataset.tab) };
  const elem = el.closest("[data-k]");
  if (elem) return { tipo: "elem", id: objectOf(elem), k: addressFromText(elem.dataset.k) };
  // A place of a map's or a set's element, and the bar that goes through them (its arrows are steps, as an array's).
  const place = el.closest("[data-place]");
  if (place) return { tipo: "lugar", id: objectOf(place), lugar: place.dataset.place };
  const flecha = el.closest("[data-paso]");
  if (flecha) return { tipo: "paso", id: objectOf(flecha), paso: Number(flecha.dataset.paso), eje: flecha.closest("[data-eje]")?.dataset.eje };
  const bar = el.closest("[data-barra]");
  if (bar) return { tipo: "barra", id: objectOf(bar), eje: bar.dataset.eje };
  const casilla = el.closest("[data-casilla]");
  if (casilla) return { tipo: "casilla", id: casilla.dataset.casilla };
  // The legend of a graph and the swatch of a plot are parts of it, with menus of their own.
  const parte = el.closest("[data-parte]");
  if (parte) return { tipo: "objeto", id: objectOf(parte), parte: parte.dataset.parte };
  // A row of the list of a ring's items, open in operate mode (a row that is not built carries no item).
  const ringRow = el.closest(".item-ring");
  if (ringRow) return { tipo: "fila-ring", id: ringRow.dataset.nodo, k: ringRow.dataset.ringItem === undefined ? undefined : Number(ringRow.dataset.ringItem) };
  // A cluster's empty interior answers as the free panel does, apart from the cluster's own frame (DT-106, measured Q1-Q2).
  const interior = el.closest(".sd-cluster-interior");
  if (interior) return { tipo: "interior", id: interior.closest(".objeto-panel").dataset.nodo };
  // So does a page of a Tab Control, inside its edge (measured, DT-188).
  const page = el.closest("[data-page]");
  if (page) return { tipo: "interior", id: objectOf(page) };
  const o = el.closest(".objeto-panel");
  if (o) return { tipo: "objeto", id: o.dataset.nodo };
  return { tipo: "fondo" };
}

/** The field of a variant that `element` is in and that has its scroll bars, or null. */
const scrollingField = (element) => element?.closest?.(".sd-variant.sd-scrolls > .sd-field") ?? null;

/** Whether the mouse of `event` is on a scroll bar of a variant: the bar is the browser's own, and a press on it only scrolls. */
export function isOnScrollBar(event) {
  const field = scrollingField(event.target);
  if (!field) return false;
  const { left, top } = field.getBoundingClientRect();
  return event.clientX - left - field.clientLeft >= field.clientWidth || event.clientY - top - field.clientTop >= field.clientHeight;
}

/** Whether the wheel scrolls the text of the variant under it: it has more than it shows. Not measured in LabVIEW. */
export function wheelScrollsText(event) {
  const field = scrollingField(event.target);
  return !!field && field.scrollHeight > field.clientHeight;
}

/** The controls whose arrows step their value. */
const STEPPED_CONTROLS = new Set(["control", "str-control", "visa-control", "daq-name-control", "path-control", "time-stamp-control"]);

/**
 * What a press on a part of a control, `target` of `node`, does while running: it types, steps or toggles wherever the part
 * is pressed. While editing, the band at the edge of a box selects and moves the object instead (front-panel.mjs), which
 * nothing does while running. Undefined when the part does nothing of its own.
 */
function operatePart(p, ctx, target, node, point) {
  switch (target.tipo) {
    case "casilla":
      return P.typesInValueBox(node) && node.tipo.endsWith("control") ? P.editarValor(p, ctx, node.id, false) : undefined;
    case "elem":
      return node?.tipo === "arr-control" ? P.editarElemento(p, ctx, node.id, target.k, false) : undefined;
    // The arrows of an array move its index, an indicator's too.
    case "paso":
      return STEPPED_CONTROLS.has(node?.tipo) || node?.tipo === "arr-control" || node?.tipo === "arr-indicator" || isCollectionObject(node) ? P.pulsar(p, ctx, target, point, false) : undefined;
    case "barra":
      return P.pulsar(p, ctx, target, point, false);
    // An error control: its status toggles, and code and source are typed into.
    case "campo":
      return node?.tipo === "cluster-control" ? P.pulsar(p, ctx, target, point, false) : undefined;
    default:
      return undefined;
  }
}

/** The panel whose keys leave the list they were in, when the press is not on it. */
const withoutListKeys = (panel, target) => (panel.listCursor && panel.listCursor.nodo !== target?.id ? { ...panel, listCursor: null } : panel);

/** A turn of the wheel over a list, by `notches` down, which goes through its rows; null over anything else. */
export function wheelWhileRunning(p, target, notches) {
  const node = p.g.nodos.find((candidate) => candidate.id === target?.id);
  return isListPanelObject(node) ? wheeledList(p, node.id, notches, P.caja) : null;
}

/** Whether `target` is where the text being typed is, so that a press there leaves it be. */
const isBeingTyped = ({ nodo, elem, campo, listCell }, target) => (listCell ? isTypedCellTarget({ nodo, listCell }, target) : nodo === target.id && (target.tipo === "elem" ? elem === target.k : target.tipo === "campo" ? campo === target.campo : target.tipo === "casilla" && elem === undefined && campo === undefined));

/**
 * A press on `target` (panelTarget) at `point` while the OVI runs: `{ panel, pressed }`, where `pressed` is the Boolean
 * control held down, for its release, or null. `modifiers`: the keys held, `{ shift, ctrl }`, which choose in a list, and whether it is the second press, `twice`.
 */
export function pressWhileRunning(p, ctx, target, point, modifiers = {}) {
  const only = (panel) => ({ panel: withoutListKeys(panel, target), pressed: null });
  if (!target) return only(p.edicion ? P.confirmar(p) : p);
  // A press away from the text being typed takes it, and does nothing else (as while editing).
  // In a table the press goes on to the cell it is on, and a second one there takes all its text.
  if (p.edicion?.listCell && isBeingTyped(p.edicion, target)) return only(modifiers.twice ? P.seleccionarTodoTexto(p) : p);
  if (p.edicion?.listCell && target.tipo === "celda-lista" && target.id === p.edicion.nodo) return pressWhileRunning(P.confirmar(p), ctx, target, point, modifiers);
  if (p.edicion) return only(isBeingTyped(p.edicion, target) ? p : P.confirmar(p));
  // The list of a ring's items is open: a row picks its item, a press anywhere else closes it (DT-091).
  if (p.lista) return only(P.pressRingList(p, target));
  // A control a Property Node disabled cannot be operated (DT-072 §6, measured for Disabled 1 and 2).
  if (!isOperable(p.runProps, target.id)) return only(p);
  const node = p.g.nodos.find((candidate) => candidate.id === target.id);
  if (isListPanelObject(node)) return only(pressListWhileRunning(p, target, point, P.caja, modifiers) ?? p);
  // A tab shows its page at once, of a control only (DT-188).
  if (target.tipo === "pestana") return only(node.tipo === "tab-control" ? { ...p, g: showingPage(p.g, node.id, target.k) } : p);
  // A press on a ring control's box opens the list of its items (the arrows step as for any numeric).
  if (P.opensRingList(p, target)) return only(P.openRingList(p, target.id));
  const operated = operatePart(p, ctx, target, node, point);
  if (operated) return only(operated);
  if (target.tipo !== "objeto" || node?.tipo !== "bool-control") return only(p);
  const pressed = { id: node.id, before: !!CV.currentValue(node) };
  return { panel: operateBoolean(p, node, "press", pressed.before), pressed };
}

/** The release of the Boolean control `pressed`, which pressWhileRunning gave. */
export function releaseWhileRunning(p, pressed) {
  const node = pressed && p.g.nodos.find((candidate) => candidate.id === pressed.id);
  return node ? operateBoolean(p, node, "release", pressed.before) : p;
}

/**
 * The control whose text was typed and taken between the panels `before` and `after`, or null: a value typed again is a
 * change too, even when it is the same (measured, DT-146). Text that is opened and left as it was is not.
 */
export function typedControl(before, after) {
  const typed = before.edicion;
  const taken = typed?.valor && typed.touched && (!after.edicion || after.edicion.nodo !== typed.nodo);
  return taken && (after.g !== before.g || typed.texto === typed.shown) ? typed.nodo : null;
}

/** What a press or a release does to a Boolean control by its mechanical action; `before` is its value at the press. */
function operateBoolean(p, node, moment, before) {
  const action = node.config?.mechanical ?? P.estiloDe(node.tipo, node.config)?.mecanica ?? "switch-when-pressed";
  // A latch that nobody has read yet is still TRUE, and a click takes it back to FALSE (measured, DT-146).
  const value = !!CV.currentValue(node);
  let next = value;
  if (action.endsWith("until-released")) next = moment === "press" ? !value : before;
  else if (action.endsWith("when-pressed") ? moment === "press" : moment === "release") next = !value;
  return next === value ? p : { ...p, g: CV.setCurrentValue(p.g, node.id, next) };
}

const ERASING_KEYS = new Set(["Backspace", "Delete"]);

/** The panel with its text marked as typed into, by a key that writes or erases (typedControl). */
const withTouchedText = (panel, key) => (panel.edicion && (key.length === 1 || ERASING_KEYS.has(key)) ? { ...panel, edicion: { ...panel.edicion, touched: true } } : panel);

/** What a key does to the text being typed into the panel, or while running to the list that has the keys; null when the key is for neither. */
export function typeInPanel(p, { key, code = "", ctrlKey, metaKey, shiftKey, altKey, timeStamp = 0 }, { isRunning = false } = {}) {
  if (!p.edicion) return isRunning && !metaKey && !altKey ? keyOnList(p, { key, shiftKey, ctrlKey, timeStamp }, P.caja) : null;
  // A table being operated: Tab goes to the cell beside, and the numeric keypad's Enter only takes the text.
  if (isRunning && p.edicion.listCell && key === "Tab") return withTouchedText(tabbedCell(p, shiftKey, P.caja), key);
  if (isRunning && p.edicion.listCell && key === "Enter" && code === "NumpadEnter") return P.confirmar(p);
  if (ctrlKey || metaKey) {
    // Ctrl+Enter confirms the source of an error control (labview-captures/errores/35.png).
    if (key === "Enter" && p.edicion.campo === "source") return P.confirmar(p);
    // Ctrl+A selects all the text (LabVIEW: click in the box, then Ctrl+A).
    return key.toLowerCase() === "a" && !shiftKey && !altKey ? P.seleccionarTodoTexto(p) : null;
  }
  // In a cell of a list Return goes to the next one, with Shift in a new item, and the numeric keypad's Enter ends (DT-186).
  if (key === "Enter" && p.edicion.listCell) return withTouchedText(P.teclear(p, code === "NumpadEnter" ? TAKE_KEY : shiftKey ? NEW_ITEM_KEY : key), key);
  return key === "Escape" ? P.escape(p) : withTouchedText(P.teclear(p, key), key);
}
