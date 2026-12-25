// Create SubOVI in the window of a Block Diagram (DT-164 §3): what is asked before, and what becomes of the new OVI when it is undone, redone or saved. The two diagrams are core/model/create-subovi.ts's; the new
// OVI is kept in memory by the main process. As measured in LabVIEW 2026 Q3 (labview-captures/reports/2026-12-25-create-subvi-1-basic.md §7, -2-hard-cases.md).

import { isUntitledKey, relinkSubOVI } from "../common/ovi-paths.mjs";

/** What the step is called in the Edit menu. */
export const STEP_NAME = "Create SubOVI";

const calledKeys = (g) => new Set(g.nodos.filter((node) => node.tipo === "subvi" && isUntitledKey(node.config?.vi ?? "")).map((node) => node.config.vi));

/** The question before going on, or null: LabVIEW's two warnings, in Solder's words, and its offer when the code would wait for itself. */
export function questionBefore({ warnings, callerWith }) {
  const { terminalsInLoops, hasEventStructure } = warnings;
  if (terminalsInLoops.length) {
    const names = terminalsInLoops.map(({ label, name }) => `"${label?.text || name}"`).join(", ");
    return { message: "The selection has a loop with terminals of the front panel inside.", detail: `In a SubOVI the value of ${names} goes in or comes out only once, when it is called: what is pressed or shown while the loop runs is not seen, and a loop that waits for its Stop button may never end.\n\nCreate the SubOVI?`, isRisky: true };
  }
  if (hasEventStructure) return { message: "The selection has an Event Structure.", detail: "A SubOVI does not hear the events of this front panel: the cases that handle them are left with no event, and both OVIs are broken until you set them again.\n\nCreate the SubOVI?", isRisky: true };
  if (!callerWith) return { message: "This code cannot be replaced by a call: something outside the selection uses what it gives and gives back what it needs, so the SubOVI would wait for itself.", detail: "An OVI can be made of the selection apart, leaving this diagram as it is. Make it?", isRisky: false };
  return null;
}

/**
 * What the steps of Undo do to the OVIs that Create SubOVI made, which are called by a key until they have a file. `bridge` is the preload's `subOVI`: the main process knows which there are and which have left memory, since
 * the step may be undone in one window of the OVI and done again in the other.
 */
export function createSubOVISteps(bridge) {
  /** The files the ones that were saved have now, by the key the steps of the history go on calling them by. */
  const savedAs = new Map();
  /** The OVIs with no file that `g` calls and `other` does not. */
  const calledOnlyBy = (g, other) => {
    const others = calledKeys(other);
    return [...calledKeys(g)].filter((key) => !others.has(key));
  };
  return {
    saved: (fromKey, toKey) => savedAs.set(fromKey, toKey),
    /** A graph of the history, whose calls to an OVI saved since then call its file. */
    asOfNow: (g, oviKey) => [...savedAs].reduce((relinked, [from, to]) => relinkSubOVI(relinked, from, to, oviKey), g),
    /** After a step of Undo from `before` to `after`: each OVI that has lost its call is asked about. */
    async undone(before, after) {
      for (const key of calledOnlyBy(before, after)) await bridge?.undone(key);
    },
    /** Before a step from `before` to `after`: the OVIs that it calls again come back, if they had left memory. */
    async returning(before, after) {
      for (const key of calledOnlyBy(after, before)) await bridge?.returns(key);
    },
    callsAgain: (before, after) => calledOnlyBy(after, before).length > 0,
  };
}
