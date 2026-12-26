// What a step of Undo is (DT-165): its name in the Edit menu, what it touches, and what is not one. As measured in LabVIEW 2026 Q3 (labview-captures/reports/2026-12-25-undo-history.md).
//
// Pure functions over two graphs, the one before the step and the one after it.

import * as CV from "../../../core/model/control-values.ts";
import * as H from "../block-diagram/undo-history.mjs";
import { isHeldByStructure } from "../block-diagram/diagram-view.mjs";
import { isIndicator, sameValue } from "./run-values.mjs";

const byId = (g) => new Map(g.nodos.map((node) => [node.id, node]));
const isSame = (one, other) => one === other || JSON.stringify(one) === JSON.stringify(other);

/** A node without what the step may have changed by itself: its places, or its values. */
const withoutPlaces = ({ x: _x, y: _y, panel, etiqueta: _label, ...node }) => ({ ...withElements(node, withoutPlaces), ...(panel && { panel: { ...panel, x: 0, y: 0, etiqueta: undefined } }) });
const withoutValues = ({ currentValue: _current, ...node }) => ({ ...withElements(node, withoutValues), config: { ...withElements(node, withoutValues).config, value: undefined } });
/** A user's cluster with its elements, which are in its configuration, changed too. */
const withElements = (node, change) => (node.config?.elements ? { ...node, config: { ...node.config, elements: node.config.elements.map(change) } } : node);

/** The nodes of `after` that `before` has not, or has in another way. */
function changedNodes(before, after) {
  const were = byId(before);
  return after.nodos.filter((node) => !isSame(node, were.get(node.id)));
}

/**
 * What the Edit menu calls the step from `before` to `after`: Create, Delete, Move or Data Change (measured), or nothing for one whose name in LabVIEW was not read.
 */
export function stepName(before, after) {
  const [were, are] = [byId(before), byId(after)];
  const [added, removed] = [after.nodos.some((node) => !were.has(node.id)), before.nodos.some((node) => !are.has(node.id))];
  if (added || removed) return added && removed ? undefined : added ? "Create" : "Delete";
  const changed = changedNodes(before, after);
  if (!changed.length) return undefined;
  const isOnly = (without) => changed.every((node) => isSame(without(node), without(were.get(node.id))));
  if (isOnly(withoutPlaces)) return "Move";
  return isOnly(withoutValues) ? "Data Change" : undefined;
}

/**
 * What the change of a canvas from `before` to `after` moves, for the history (undo-history.mjs `moveOf`), or nothing when it is no move: an arrow press, or a drag let go that made no copy.
 */
export function moveBetween(canvas, before, after, byArrow) {
  const isDrop = before.accion?.tipo === "mover" && !after.accion && after.g.nodos.length === before.g.nodos.length && !before.accion.duplicar;
  return byArrow || isDrop ? H.moveOf(canvas, after.seleccion, { byArrow }) : undefined;
}

const sizeOf = (node) => JSON.stringify(node?.tam);

/**
 * What changed only because a structure grew to hold what was done in it (Auto Grow, DT-166), or was put back when that was undone: the structure, with its border, and what is beside it, which it had pushed. Selecting that too would make the
 * next drag take the whole structure along.
 */
function movedByGrowth(before, after, changed) {
  const were = byId(before);
  const ids = new Set(changed.map((node) => node.id));
  const isEdited = (node) => ids.has(node.id) && !isHeldByStructure(node);
  const grown = changed.filter((node) => were.get(node.id)?.tam && sizeOf(node) !== sizeOf(were.get(node.id)) && [...after.nodos, ...before.nodos].some((other) => other.dentro === node.id && (isEdited(other) || !were.has(other.id) || !byId(after).has(other.id))));
  const isBeside = (node, structure) => node.dentro === structure.dentro && node.marco === structure.marco && were.get(node.id)?.dentro === node.dentro && !node.tam;
  return new Set(changed.filter((node) => grown.some((structure) => structure.id === node.id || (structure.id === node.dentro && isHeldByStructure(node)) || isBeside(node, structure))).map((node) => node.id));
}

/** The objects a step has put back or changed, which are selected after an Undo (measured): those of the panel, or those of the diagram. */
export function touchedBy(before, after, isPanel) {
  const changed = changedNodes(before, after);
  const along = isPanel ? new Set() : movedByGrowth(before, after, changed);
  return changed
    .filter((node) => !along.has(node.id))
    .filter((node) => (isPanel ? node.panel && isPanelChanged(byId(before).get(node.id), node) : isDiagramChanged(byId(before).get(node.id), node)))
    .map((node) => node.id);
}

const isPanelChanged = (was, is) => !was || !isSame({ ...was, x: 0, y: 0, etiqueta: undefined }, { ...is, x: 0, y: 0, etiqueta: undefined });
/** What of a node is not seen on the diagram: its place and its value on the panel, and those of the elements of a cluster. */
const onDiagram = (node) => ({ ...withElements(node, (element) => withoutValues(withoutPlaces(element))), panel: undefined, currentValue: undefined });
const isDiagramChanged = (was, is) => !was || !isSame(onDiagram(was), onDiagram(is));

/** Whether a step changes only the diagram: nothing of it is seen on the panel. */
export function isOnlyOnDiagram(before, after) {
  const panelOf = (g) => g.nodos.filter((node) => node.panel).map((node) => ({ ...node, x: 0, y: 0, etiqueta: undefined, vista: undefined, dentro: undefined, marco: undefined }));
  return isSame(panelOf(before), panelOf(after));
}

/**
 * The history after a Run that left the panel as `after`. What the program wrote, in indicators and in the controls `written`, is no step: every state of the history shows it from now on, so that Undo leaves it as it is and
 * what had been undone can still be done again. What the operator did to the controls is one (LabVIEW has one for each time a control was operated).
 */
export function historyAfterRun(history, after, written = new Set()) {
  const shown = after.nodos.filter((node) => (isIndicator(node) || written.has(node.id)) && CV.hasCurrentValue(node));
  const withShown = (g) => shown.reduce((all, node) => {
    const own = all.nodos.find((candidate) => candidate.id === node.id);
    return own && own.tipo === node.tipo && isSame(own.config?.type, node.config?.type) && !sameValue(own.currentValue, node.currentValue) ? CV.setCurrentValue(all, node.id, node.currentValue) : all;
  }, g);
  const kept = H.mapStates(history, withShown);
  const isOperated = kept.base.nodos.some((node) => {
    const now = after.nodos.find((candidate) => candidate.id === node.id);
    return now && CV.isControl(node) && !sameValue(CV.currentValue(node), CV.currentValue(now));
  });
  return isOperated ? H.registrar(kept, after, "Data Change") : H.replaceCurrent(kept, after);
}
