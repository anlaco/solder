// The panel's state that a Property Node reads and writes besides Value (DT-072 §6), owned by the Run (DT-127 §1):
// the runtime answers each row itself, with no round trip to a window, and hands the viewers what changed, in order.
// Measured in LabVIEW 2026 Q3 (labview-captures/reports/2026-10-30-panel-property-node-behavior.md): an object starts
// visible, enabled, with its label and no caption; Disabled 1 keeps the look and stops the control, 2 also greys it;
// Key Focus reads TRUE after a write while the panel is open and FALSE with no panel open. Unverified: whether what a
// Run writes outlives it; here the window hands the next Run what the last one left, as it showed before DT-127.

/** LabVIEW's error for a control's caption when it has none (measured on the Caption row; Caption.Text: unverified). */
export const NO_CAPTION_ERROR = 1320;

/** The values of Disabled, in the order of its enum (measured). */
export const DISABLED = Object.freeze({ enabled: 0, disabled: 1, grayed: 2 });

/** Rows that depend on the drawing, so a window answers them (DT-127, "Open"); with no window they read nothing. */
const DRAWN_PROPERTIES = new Set(["Bounds"]);

/**
 * A Run's panel model. `initial` is the state a window hands the Run, `{ objects: { [nodeId]: { visible, disabled } },
 * keyFocus }`; `panelOpen` says whether a window shows the panel; `drawn` answers the rows that depend on the drawing;
 * `disabledStore` keeps Disabled in the object's record, where the module checks a viewer's write against it (DT-127's
 * amendment of 2026-12-09): `read(link)` gives it, or undefined for an object with no record, and `write(link, value)`
 * answers whether it kept it;
 * `onChange(change)` receives each write that changed something, `{ nodo, property, value }`, in the order made; a
 * write of what the object already shows is no change, so a loop rewriting it sends the viewers nothing (DT-127 §2).
 */
export function createPanelModel({ initial = null, panelOpen = false, drawn = null, disabledStore = null, onChange = null } = {}) {
  const objects = new Map(Object.entries(initial?.objects ?? {}).map(([nodeId, state]) => [nodeId, { ...state }]));
  let keyFocus = initial?.keyFocus ?? null;
  const stateOf = (link) => {
    if (!objects.has(link.nodo)) objects.set(link.nodo, {});
    return objects.get(link.nodo);
  };

  function get(link, property) {
    if (DRAWN_PROPERTIES.has(property)) return drawn?.get(link, property);
    const state = stateOf(link);
    switch (property) {
      case "Visible":
        return state.visible !== false;
      case "Disabled":
        return disabledStore?.read(link) ?? state.disabled ?? DISABLED.enabled;
      case "Key Focus":
        return panelOpen && keyFocus === link.nodo;
      case "Label:Text":
        return state.label ?? link.label;
      case "Has Caption":
        return false;
      case "Position":
        return state.position ?? link.position;
      default:
        // The caption's rows: Solder's controls have no caption yet.
        return { error: NO_CAPTION_ERROR };
    }
  }

  function set(link, property, value) {
    if (DRAWN_PROPERTIES.has(property)) return drawn?.set(link, property, value);
    const before = JSON.stringify(get(link, property));
    const state = stateOf(link);
    switch (property) {
      case "Visible":
        state.visible = !!value;
        break;
      case "Disabled":
        if (!disabledStore?.write(link, Number(value))) state.disabled = Number(value);
        break;
      case "Key Focus":
        // Writing FALSE to the control that has it takes the focus away; to any other one, nothing (unverified).
        keyFocus = value ? link.nodo : keyFocus === link.nodo ? null : keyFocus;
        break;
      case "Label:Text":
        state.label = String(value);
        break;
      case "Position":
        state.position = { Left: value.Left, Top: value.Top };
        break;
      default:
        return { error: NO_CAPTION_ERROR };
    }
    if (JSON.stringify(get(link, property)) !== before) onChange?.({ nodo: link.nodo, property, value });
    return undefined;
  }

  return { get, set };
}
