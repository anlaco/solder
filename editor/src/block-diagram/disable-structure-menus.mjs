// The border menus of the Diagram Disable and Conditional Disable Structures (DT-150), as measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-24-disable-structures.md, Q2 and Q6). The rows are the inventory's; this module says which are
// greyed or hidden and what the done ones do. Pure functions over the diagram's state.

import { CONDITIONAL_DISABLE, DIAGRAM_DISABLE, disableFrames, isDisableStructure } from "../../../core/model/disable-structure.ts";
import * as CD from "./configure-condition-dialog.mjs";
import { replacedStructure, shownFrame, withFrameAdded, withOnlyShown, withoutShownFrame, withoutStructure } from "./disable-structure-edits.mjs";

export const MENU_ROOTS = { [DIAGRAM_DISABLE]: "context.diagram-disable-structure", [CONDITIONAL_DISABLE]: "context.conditional-disable-structure" };

const nodeOf = (g, id) => g.nodos.find((node) => node.id === id);
const menuStructure = (d) => (d.menu ? nodeOf(d.g, d.menu.nodo) : undefined);

export function menuVariants(d) {
  const structure = menuStructure(d);
  const row = (name) => `${MENU_ROOTS[structure.tipo]}.${name}`;
  const frames = disableFrames(structure);
  const frame = frames[shownFrame(structure)];
  if (structure.tipo === DIAGRAM_DISABLE) return { ocultos: new Set([row(frame.enabled ? "enable-this-subdiagram" : "disable-this-subdiagram")]), desactivados: new Set(frames.length < 2 ? [row("delete-this-subdiagram")] : []) };
  return {
    ocultos: new Set([row(frame.default ? "make-this-the-default-subdiagram" : "remove-default"), ...(frames.length < 2 ? [row("show-case")] : [])]),
    desactivados: new Set(frames.length < 2 ? [row("delete-this-subdiagram")] : []),
  };
}

/** What a row of the menu does, as the new state; null when it is not one of these. */
export function menuCommand(d, id, ctx, repair) {
  const structure = menuStructure(d);
  if (!isDisableStructure(structure) || !id.startsWith(`${MENU_ROOTS[structure.tipo]}.`)) return null;
  const closed = (g) => ({ ...d, g, menu: null });
  const conditionDialog = (addsAfter) => ({ ...d, menu: null, conditionDialog: CD.open(structure, shownFrame(structure), addsAfter) });
  const isConditional = structure.tipo === CONDITIONAL_DISABLE;
  switch (id.slice(MENU_ROOTS[structure.tipo].length + 1)) {
    case "add-subdiagram-after": return isConditional ? conditionDialog(true) : closed(withFrameAdded(d.g, structure.id, true));
    case "add-subdiagram-before": return isConditional ? conditionDialog(false) : closed(withFrameAdded(d.g, structure.id, false));
    case "delete-this-subdiagram": return closed(withoutShownFrame(d.g, structure.id));
    case "enable-this-subdiagram": return closed(withOnlyShown(d.g, structure.id, "enabled", true));
    case "disable-this-subdiagram": return closed(withOnlyShown(d.g, structure.id, "enabled", false));
    case "make-this-the-default-subdiagram": return closed(withOnlyShown(d.g, structure.id, "default", true));
    case "remove-default": return closed(withOnlyShown(d.g, structure.id, "default", false));
    case "edit-condition-for-this-subdiagram": return conditionDialog(null);
    case "remove-diagram-disable-structure":
    case "remove-conditional-disable-structure": return { ...closed(withoutStructure(d.g, ctx.cat, structure.id, repair)), seleccion: [] };
    case "replace-with-conditional-disable-structure":
    case "replace-with-diagram-disable-structure": return closed(replacedStructure(d.g, structure.id));
    default: return null;
  }
}
