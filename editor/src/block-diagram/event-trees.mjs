// The events each kind of source gives in LabVIEW's Edit Events dialog, in its order and its groups (measured,
// labview-captures/reports/2026-12-22-event-structure-look-dialog.md). What Solder does not handle yet is listed too,
// greyed (DT-035); which ones it does is core/model/event-structure.ts EVENTS.

const KEYS = { group: "Key", items: ["Key Down", "Key Down?", "Key Repeat", "Key Repeat?", "Key Up"] };
const MOUSE = { group: "Mouse", items: ["Mouse Down", "Mouse Down?", "Mouse Enter", "Mouse Leave", "Mouse Move", "Mouse Up", "Mouse Wheel"] };

/** By the scope of the source (EventScope): names, or a group of them. */
export const EVENT_TREES = {
  application: ["Application Instance Close", "Application Instance Close?", "Bookmark Info Change", "NI Security User Change", "Timeout"],
  "this-ovi": [
    KEYS,
    { group: "Mouse", items: ["Mouse Enter", "Mouse Leave"] },
    "Menu Activation?", "Menu Selection (App)", "Menu Selection? (App)", "Menu Selection (User)", "Panel Close", "Panel Close?", "Panel Resize",
  ],
  pane: [MOUSE, { group: "Shortcut Menu", items: ["Shortcut Menu Activation?", "Shortcut Menu Selection (User)"] }, "Pane Size"],
  control: [
    KEYS,
    MOUSE,
    { group: "Drag", items: ["Drag Ended", "Drag Enter", "Drag Leave", "Drag Over", "Drag Source Update", "Drop"] },
    { group: "Shortcut Menu", items: ["Shortcut Menu Activation?", "Shortcut Menu Dismissed", "Shortcut Menu Selection? (App)", "Shortcut Menu Selection (App)", "Shortcut Menu Selection (User)"] },
    "Value Change",
  ],
};

/** An event's name in the ids of the inventory: `Key Down?` is `key-down-filter`. */
export const slugOf = (name) => name.replace("?", " filter").toLowerCase().replace(/[^a-z]+/g, "-").replace(/-$/, "");
