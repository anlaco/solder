// Undo and redo (spec/05-editor.md rule 42) on the diagram.
//
// Since the graph is never mutated (core/model/graph.ts), each stable state is a
// snapshot that takes no more space than what changed. A gesture —dragging a
// node or a segment, or typing into a constant— is stored as a single step: the
// window records when the diagram comes to rest, not on every mouse move.
//
// A step may carry a name (the Edit menu says "Undo Change Attribute"); the names are
// kept apart, in `names`, one per snapshot, so a step with no name is just `undefined`.

export const nuevo = (g) => ({ base: g, antes: [], despues: [], names: { base: undefined, antes: [], despues: [] } });

/**
 * The diagram has come to rest at `g`: if it changed, what was before can be undone. `stepName` is what the step that
 * made `g` is called, if it has a name. `move`: what the step moved, when it is a move (`moveOf`).
 */
export function registrar(h, g, stepName, move) {
  if (g === h.base) return h;
  if (joinsLastStep(h, move)) return { ...h, base: g };
  const names = { base: stepName, antes: [...h.names.antes, h.names.base].slice(-MOST_STEPS), despues: [] };
  return { base: g, antes: [...h.antes, h.base].slice(-MOST_STEPS), despues: [], names, ...(move && { moved: move.moved }) };
}

/** A move for the history: the objects moved, in which canvas, and whether by an arrow key. */
export const moveOf = (canvas, ids, { byArrow }) => ({ moved: `${canvas}:${[...ids].sort().join(" ")}`, byArrow });

/**
 * Whether an arrow press is of the step before it: the one that moved the same objects last, by the arrows or dragged, however long ago and whatever was selected in between; a drag is always a step of its own
 * (measured, labview-captures/reports/2026-12-26-arrow-undo-and-constants.md §A). After an Undo it is a step of its own (unverified).
 */
const joinsLastStep = (h, move) => Boolean(move?.byArrow) && h.moved === move.moved && !h.despues.length;

/** How many steps are kept: LabVIEW's "Maximum undo steps per VI" (measured). */
export const MOST_STEPS = 99;

/** The history with every state of it changed by `change`. */
export const mapStates = (h, change) => ({ ...h, base: change(h.base), antes: h.antes.map(change), despues: h.despues.map(change) });

/** What a change of the diagram is for the history, as one window tells the other: an edit, a step of Undo or of Redo, or something read again. */
export const CHANGE = Object.freeze({ STEP: "step", UNDO: "undo", REDO: "redo", REPLACE: "replace" });

/**
 * The history of a window after the other one says it has gone to `g` by `change`, `{ kind, name, move }`: both windows of an OVI have one history (measured), each its copy, and make the same moves on it. A move this copy cannot make, since
 * the two crossed on their way, is taken as an edit.
 */
export function follow(h, { kind = CHANGE.STEP, name, move } = {}, g) {
  if (kind === CHANGE.REPLACE) return replaceCurrent(h, g);
  const moved = kind === CHANGE.UNDO ? deshacer(h) : kind === CHANGE.REDO ? rehacer(h) : null;
  return moved ? replaceCurrent(moved.h, g) : registrar(h, g, name, move);
}

/** The history with `g` in the place of the diagram it is at, when that changed with no edit, as when a subOVI it calls was read again: no step to undo, and what was undone can still be done again. */
export const replaceCurrent = (h, g) => ({ ...h, base: g });

/** The name of the step Ctrl+Z would undo, or nothing if it has none or there is none. */
export const undoName = (h) => (h.antes.length ? h.names.base : undefined);

/** The name of the step Redo would do again, or nothing. */
export const redoName = (h) => (h.despues.length ? h.names.despues[0] : undefined);

/** Ctrl+Z. Devuelve el historial y el diagrama al que se vuelve, o nada si no hay pasos. */
export function deshacer(h) {
  if (!h.antes.length) return null;
  const g = h.antes.at(-1);
  const names = { base: h.names.antes.at(-1), antes: h.names.antes.slice(0, -1), despues: [h.names.base, ...h.names.despues] };
  return { h: { base: g, antes: h.antes.slice(0, -1), despues: [h.base, ...h.despues], names }, g };
}

/** Ctrl+Shift+Z, el atajo de LabVIEW para rehacer. */
export function rehacer(h) {
  if (!h.despues.length) return null;
  const [g, ...resto] = h.despues;
  const [name, ...restNames] = h.names.despues;
  return { h: { base: g, antes: [...h.antes, h.base], despues: resto, names: { base: name, antes: [...h.names.antes, h.names.base], despues: restNames } }, g };
}
