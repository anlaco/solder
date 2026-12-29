// The OVIs that are open in the editor (DT-045 consequence b): each has its own
// Front Panel and Block Diagram, its own file and its own unsaved changes.
//
// Pure: no windows and no disk, so the rules are tested without Electron. The
// main process (main.mjs) keeps one entry per open OVI and the windows that
// belong to it.
//
// What the windows say about an OVI is text, as it would be saved. An OVI whose
// text differs from the text it was last saved with has unsaved changes: the
// title carries an asterisk and, before losing them, the editor asks (spec/05
// rule 41). The first text the windows report for an OVI just opened or created
// is its saved version.

import { basename } from "node:path";
import { KIND_TITLES } from "../../core/model/type-definition.ts";
import { withoutWindows } from "./saved-windows.mjs";

/** The two windows of an OVI, in the order they are opened. */
export const WINDOW_KINDS = ["front-panel", "block-diagram"];

/**
 * What an open entry is: an OVI with its two windows, a polymorphic OVI (DT-074) with the one window that edits its
 * `.sdp`, or a control of a type definition (DT-104) with the one Front Panel page that edits its `.octl`. The OVIs and
 * the polymorphics are numbered "Untitled N" from the same count, as LabVIEW does (measured: a Polymorphic VI opened
 * after Untitled 1 is "Untitled 2 Polymorphic OVI"); a control is numbered "Control N" from its own count, which
 * Customize... shares (measured: reports/2026-11-17-typedef-editor-entry.md). A global (DT-116) is an OVI with only its
 * Front Panel, numbered "Global N" from a count of its own (measured: "Global 1" from File ▸ New, then "Global 3" after
 * Global 1 and 2, reports/2026-11-30-global-variable-window.md Q4, Q6).
 */
export const ENTRY_KINDS = Object.freeze({ OVI: "ovi", POLYMORPHIC: "polymorphic", CONTROL: "control", GLOBAL: "global" });

/** The one window of a global: its Front Panel; it has no Block Diagram (DT-116 §1). */
const GLOBAL_WINDOW_KINDS = ["front-panel"];
export const POLYMORPHIC_WINDOW_KIND = "polymorphic";
export const CONTROL_WINDOW_KIND = "control-editor";
const WINDOW_TITLES = { "front-panel": "Front Panel", "block-diagram": "Block Diagram", [POLYMORPHIC_WINDOW_KIND]: "Polymorphic OVI" };

/** The windows an entry has, in the order they are opened. */
export const windowKindsOf = (entry) =>
  entry.kind === ENTRY_KINDS.POLYMORPHIC ? [POLYMORPHIC_WINDOW_KIND] : entry.kind === ENTRY_KINDS.CONTROL ? [CONTROL_WINDOW_KIND] : entry.kind === ENTRY_KINDS.GLOBAL ? GLOBAL_WINDOW_KINDS : WINDOW_KINDS;

/** The window that stands for the entry: closing it closes the entry, and dialogs about the entry open over it. */
export const primaryWindowKind = (entry) => windowKindsOf(entry)[0];

/**
 * Whether the entry has the OVI's two windows. A control's one window, and a global's, have no other to switch to or tile:
 * Ctrl+E and Ctrl+T do nothing there (measured; a global's Show Block Diagram and Tile rows are greyed, window report Q2, Q3).
 */
export const hasOviWindows = (entry) => entry.kind === ENTRY_KINDS.OVI;

/** The format of a document that is Solder's own; any other is the extension of its file, without the dot. */
export const OVI_FORMAT = "ovi";

export function createRegistry() {
  const entries = new Map();
  let lastId = 0;
  let lastUntitled = 0;
  let lastControl = 0;
  let lastGlobal = 0;

  return {
    /**
     * Opens an entry. With a path that is already open it gives that entry back, so
     * the caller brings its windows to the front instead of opening a second
     * copy. `initialText` is what the windows load; none for a new one. `kind` is an `ENTRY_KINDS`. `format` is what its
     * file is, `ovi` or another's extension (foreign-documents.ts): the text is the model's in all.
     */
    open({ path = null, initialText = null, kind = ENTRY_KINDS.OVI, format = OVI_FORMAT } = {}) {
      const existing = path && [...entries.values()].find((entry) => entry.path === path);
      if (existing) return { entry: existing, alreadyOpen: true };
      const untitledNumber = path ? null : kind === ENTRY_KINDS.CONTROL ? ++lastControl : kind === ENTRY_KINDS.GLOBAL ? ++lastGlobal : ++lastUntitled;
      // `published` and `applied` are a control's: what its instances read, and the text last applied (type-definition-publishing.mjs).
      const entry = { id: String(++lastId), kind, format, path, untitledNumber, initialText, saved: null, current: null, published: null, applied: null };
      entries.set(entry.id, entry);
      return { entry, alreadyOpen: false };
    },
    /** An untitled OVI that had left memory comes back, with the next number (measured: Redo of Create SubVI makes "Untitled 4 (SubVI)" of what was 3). */
    bringBack(entry) {
      entry.untitledNumber = ++lastUntitled;
      entries.set(entry.id, entry);
    },
    get: (id) => entries.get(id),
    list: () => [...entries.values()],
    close: (id) => entries.delete(id),
    findByPath: (path) => [...entries.values()].find((entry) => entry.path === path),
  };
}

/**
 * Where the windows are is saved with the OVI but is never an unsaved change (DT-078). A control with no file yet is
 * unsaved (measured: "Control 5 Type Def *" as soon as Make Type Def. makes it, reports/2026-11-17-typedef-editor-entry.md
 * Q2), but for a new, empty one, which is unsaved only once edited (`cleanUntilEdited`: "Control 3 Control", then
 * "Control 3 Control *" after the first drop, reports/2026-11-25-new-custom-control.md Q1, Q5; DT-107). An untitled
 * global a Global Variable made with Open Front Panel is unsaved from the start (`unsavedFromStart`: its Ctrl+W asks,
 * window report Q6), one from File ▸ New only once edited (Q5).
 */
export const isDirty = (entry) =>
  (entry.kind === ENTRY_KINDS.CONTROL && !entry.path && !entry.cleanUntilEdited) || (!entry.path && entry.unsavedFromStart === true) || (entry.saved !== null && withoutWindows(entry.current) !== withoutWindows(entry.saved));

/** The name LabVIEW gives the entry in its titles and dialogs: its file name, «Untitled N», «Untitled N (SubOVI)» for one Create SubOVI made (measured, DT-164), or «Control N» for a control of a type definition. */
export const oviName = (entry) => (entry.path ? basename(entry.path) : `${UNTITLED_PREFIXES[entry.kind] ?? "Untitled"} ${entry.untitledNumber}${entry.isMadeFromSelection ? " (SubOVI)" : ""}`);
const UNTITLED_PREFIXES = { [ENTRY_KINDS.CONTROL]: "Control", [ENTRY_KINDS.GLOBAL]: "Global" };

/**
 * The title of one of the windows of an entry, with the asterisk of unsaved changes. An OVI open in a project says where:
 * "Untitled 3 Front Panel on NewVI14.lvproj/My Computer" (measured: reports/2026-11-19-project-new-vi.md Q1); `instance`
 * is that "project/target". The control editor's title carries its kind, from the one the entry was opened with
 * (`controlKind`, measured: the title follows the ring only on reopening).
 */
export const windowTitle = (entry, kind, { running = false } = {}) => {
  const where = entry.instance ? ` on ${entry.instance}` : "";
  // While it runs, the Front Panel's title drops "Front Panel" and the asterisk, though the changes are still unsaved
  // (measured: reports/2026-12-18-window-close-labview-3.md). The Block Diagram's while it runs is unmeasured, and an
  // OVI in a project was not measured running: both keep their titles.
  if (running && kind === "front-panel" && entry.kind === ENTRY_KINDS.OVI) return `${oviName(entry)}${where}`;
  const suffix = entry.kind === ENTRY_KINDS.CONTROL ? KIND_TITLES[entry.controlKind ?? "type-def"] : WINDOW_TITLES[kind];
  return `${oviName(entry)} ${suffix}${where}${isDirty(entry) ? " *" : ""}`;
};

/** The windows report the OVI as it is now. The first report is its saved version. */
export function recordChange(entry, text) {
  entry.current = text;
  if (entry.saved === null) entry.saved = text;
}

/** The OVI has been written to `path` with `text`: it is saved there, with no changes pending. One of another format is an `.ovi` from then on. */
export function recordSave(entry, path, text) {
  Object.assign(entry, { path, saved: text, current: text, format: OVI_FORMAT });
}
