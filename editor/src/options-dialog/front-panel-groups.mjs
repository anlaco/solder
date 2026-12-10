// The Front Panel page of Tools ▸ Options as data: LabVIEW's groups, items and defaults, measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-10-tools-options.md; fp_crop.png and fp2_crop.png). Everything here is drawn greyed:
// Solder does not use these options yet. Solder's own Panel Style group is not here, it is built from the styles on offer.
// An item has a `kind` (check, radio, number, combo, slider, note) and `indent` levels of indentation under its group.

/** The "*" marks an option whose change waits for the next start, as the note at the end of General says. */
const RESTART_NOTE = "*Changes to marked options will take effect the next time you start Solder.";

const check = (label, checked, indent = 0) => ({ kind: "check", label, checked, indent });
const radio = (label, checked = false) => ({ kind: "radio", label, checked, indent: 0 });
const number = (label, value, indent = 0) => ({ kind: "number", label, value, indent });
const combo = (label, value, indent = 0) => ({ kind: "combo", label, value, indent });

/** The groups before Solder's Panel Style, up to and including Control Style for New OVIs. */
export const GROUPS_BEFORE_PANEL_STYLE = Object.freeze([
  {
    title: "General",
    items: [
      check("Connector pane terminals default to Required", false),
      check("Use localized decimal point*", false),
      check("Use numbers in icons of new OVIs (1 through 9)", true),
      check("Open the control editor with double-click", false),
      number("Blink delay for front panel controls (milliseconds)", 1000),
      { kind: "note", label: RESTART_NOTE, indent: 0 },
    ],
  },
  {
    title: "Tip Strips and Labeling",
    items: [
      check("Show tip strips on front panel controls", true),
      check("Labels locked by default", false),
      combo("Default label position: controls", "Classic"),
      combo("Default label position: indicators", "Classic"),
    ],
  },
  {
    // LabVIEW: "Control Style for New VIs"; Modern, Classic, System, Silver and Fuse Design System, no NXG.
    title: "Control Style for New OVIs",
    items: [radio("Modern style", true), radio("Classic style"), radio("System style"), radio("Silver style"), radio("Fuse Design System")],
  },
]);

/** The groups after it: the grid. The slider's labels are LabVIEW's scale, 0 to 100. */
export const GROUPS_AFTER_PANEL_STYLE = Object.freeze([
  {
    title: "Front Panel Grid",
    items: [
      check("Show front panel grid", true),
      number("Default panel grid size (pixels)", 12, 1),
      { kind: "slider", label: "Contrast with panel background", value: 0, scale: [0, 25, 50, 75, 100], indent: 1 },
      check("Enable panel grid alignment", true, 1),
      check("Resize new objects to grid sizes", false, 2),
      combo("Alignment grid draw style", "Lines", 1),
      { kind: "note", label: "The grid draw style applies to both the front panel grid and the block diagram grid.", indent: 0 },
    ],
  },
]);
