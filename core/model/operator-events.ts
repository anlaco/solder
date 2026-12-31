// The events of the mouse and the keyboard (DT-146): what they are called, where each comes from and what it carries, in
// LabVIEW's words and order (labview-captures/reports/2026-12-22-event-structure-mouse-key.md). A pure module, shared by
// the compiler, which reads their fields, and by the viewers, which make them (editor/src/front-panel/operator-events.mjs).
//
// They all carry one cluster, whatever the event: the fields an event does not have stay at zero, and its data node does
// not offer them. So the panel's inbox checks one type, and a case of several events reads their common fields alike.

import type { ClusterType, DataType } from "./types.ts";

const fields = (names: readonly string[], type: DataType) => names.map((name) => ({ name, type }));

/** The keys LabVIEW names, in its enumeration's order: a key's place in it is the number its VKey carries. */
export const VIRTUAL_KEYS: readonly string[] = Object.freeze([
  "ASCII", "Enter", "Return", "Shift", "Ctrl", "Alt", "Cmd", "Opt", "Caps", "NumLock", "Clear", "Break", "Up", "Down", "Left", "Right", "Insert", "Delete", "Home", "End",
  "PageUp", "PageDown", "Escape", "Help", "Pause", "ScrollLock", ...Array.from({ length: 24 }, (_, index) => `F${index + 1}`), "Play", "VolumeUp", "VolumeDown", "Mute", "Two Byte Char",
]);

/** The items of Orientation: which wheel, or which way it turned. */
export const WHEEL_ORIENTATIONS: readonly string[] = Object.freeze(["Horizontal", "Vertical"]);

/** The names of Mods, which change from event to event, its Booleans being the same two places. A release's are taken as its press's (unverified). */
export const MODS = Object.freeze({ click: ["Double Click", "Menu Key"], key: ["Num Pad", "Menu Key"], wheel: ["Menu Key"] } as const);
export const modsType = (names: readonly string[]): ClusterType => ({ cluster: fields(names, "boolean") });

/** What an event of the operator carries: the rows of its data node, by their names. */
export const OPERATOR_EVENT: Readonly<ClusterType> = Object.freeze<ClusterType>({
  cluster: [
    { name: "Coords", type: { cluster: fields(["Horizontal", "Vertical"], "i32") } },
    { name: "Button", type: "u16" },
    { name: "Delta", type: "i32" },
    { name: "Orientation", type: { enum: [...WHEEL_ORIENTATIONS] } },
    { name: "ButtonMods", type: { cluster: fields(["Left button pressed", "Middle button pressed", "Right button pressed"], "boolean") } },
    { name: "Char", type: "i16" },
    { name: "VKey", type: { enum: [...VIRTUAL_KEYS] } },
    { name: "ScanCode", type: "i16" },
    { name: "Mods", type: modsType(MODS.click) },
    { name: "PlatMods", type: { cluster: fields(["Shift", "Ctrl", "Alt", "Cmd", "Opt"], "boolean") } },
  ],
});

const TYPE_OF_FIELD = new Map(OPERATOR_EVENT.cluster.map((field) => [field.name, field.type]));

/** The type of the row `item` of a mouse's or a key's event, or undefined when they carry no such thing. */
export const operatorFieldType = (item: string): DataType | undefined => TYPE_OF_FIELD.get(item);
