// Several OVIs open at once (DT-045 consequence b): each with its own file, its
// own number and its own unsaved changes. The main process only adds windows to
// what ovi-registry.mjs decides, so the rules are tested without Electron.

import assert from "node:assert/strict";
import { test } from "node:test";

import { OVI_FORMAT, WINDOW_KINDS, createRegistry, isDirty, recordChange, recordSave, oviName, windowTitle } from "../../editor/electron/ovi-registry.mjs";

test("an open file of another format keeps it until it is saved as an .ovi", () => {
  const registry = createRegistry();
  const { entry } = registry.open({ path: "/files/add.other", initialText: "{}", format: "other" });
  recordChange(entry, "a");
  assert.equal(isDirty(entry), false, "just opened, it has no changes");
  recordChange(entry, "b");
  assert.equal(windowTitle(entry, "front-panel"), "add.other Front Panel *");
  assert.equal(entry.format, "other", "editing it does not change what it is");
  recordSave(entry, "/files/add.ovi", "b");
  assert.deepEqual([entry.format, oviName(entry)], [OVI_FORMAT, "add.ovi"]);
  assert.equal(registry.open({ path: "/ovis/other.ovi" }).entry.format, OVI_FORMAT);
});

test("several VIs can be open, each with its own file, number and unsaved changes", () => {
  const registry = createRegistry();
  const first = registry.open().entry;
  const second = registry.open().entry;
  const fromDisk = registry.open({ path: "/ovis/add2.qvi", initialText: "{}" }).entry;
  assert.deepEqual([first.id, second.id, fromDisk.id], ["1", "2", "3"]);
  assert.deepEqual([oviName(first), oviName(second), oviName(fromDisk)], ["Untitled 1", "Untitled 2", "add2.qvi"], "LabVIEW numbers the new VIs");
  assert.equal(registry.list().length, 3);
  assert.deepEqual(WINDOW_KINDS, ["front-panel", "block-diagram"], "each VI has its two windows");

  // The first thing the windows report is the saved version; what differs afterwards is a change.
  recordChange(first, "a");
  assert.equal(isDirty(first), false);
  recordChange(first, "b");
  assert.equal(isDirty(first), true);
  assert.equal(isDirty(second), false, "the other VIs are not touched");
  assert.equal(windowTitle(first, "front-panel"), "Untitled 1 Front Panel *");
  assert.equal(windowTitle(first, "block-diagram"), "Untitled 1 Block Diagram *");
  assert.equal(windowTitle(second, "front-panel"), "Untitled 2 Front Panel");

  // Saving gives it a file and a name, and clears the asterisk; its number stays.
  recordSave(first, "/ovis/main.qvi", "b");
  assert.equal(isDirty(first), false);
  assert.equal(windowTitle(first, "front-panel"), "main.qvi Front Panel");
  assert.equal(first.untitledNumber, 1);
  assert.equal(registry.findByPath("/ovis/main.qvi"), first);
});

test("opening a VI that is already open gives back its windows", () => {
  const registry = createRegistry();
  const { entry } = registry.open({ path: "/ovis/add2.qvi", initialText: "{}" });
  const again = registry.open({ path: "/ovis/add2.qvi", initialText: "{}" });
  assert.equal(again.alreadyOpen, true);
  assert.equal(again.entry, entry);
  assert.equal(registry.list().length, 1);
});

test("closing a VI leaves the others open", () => {
  const registry = createRegistry();
  const a = registry.open().entry;
  const b = registry.open({ path: "/ovis/add2.qvi" }).entry;
  registry.close(a.id);
  assert.deepEqual(registry.list().map((entry) => entry.id), [b.id]);
  assert.equal(registry.get(a.id), undefined);
  // An OVI closed can be opened again, as a new one.
  assert.equal(registry.open({ path: "/ovis/add2.qvi" }).alreadyOpen, true);
  registry.close(b.id);
  assert.equal(registry.open({ path: "/ovis/add2.qvi" }).alreadyOpen, false);
});

test("an Untitled number is never given again, even after its VI closes", () => {
  const registry = createRegistry();
  const first = registry.open().entry;
  registry.close(first.id);
  assert.equal(oviName(registry.open().entry), "Untitled 2");
});

test("a global is a Front Panel alone, numbered Global N from its own count; one made for a node is unsaved from the start (DT-116 §1)", async () => {
  const { ENTRY_KINDS, hasOviWindows, windowKindsOf } = await import("../../editor/electron/ovi-registry.mjs");
  const registry = createRegistry();
  registry.open();
  const first = registry.open({ kind: ENTRY_KINDS.GLOBAL }).entry;
  const second = registry.open({ kind: ENTRY_KINDS.GLOBAL }).entry;
  assert.deepEqual([oviName(first), oviName(second), oviName(registry.open().entry)], ["Global 1", "Global 2", "Untitled 2"], "window report Q4, Q6");
  assert.deepEqual(windowKindsOf(first), ["front-panel"]);
  assert.equal(hasOviWindows(first), false, "Ctrl+E and Ctrl+T do nothing (Q2, Q3)");
  recordChange(first, "empty");
  assert.equal(isDirty(first), false, "a new empty global closes with no question (Q5)");
  assert.equal(windowTitle(first, "front-panel"), "Global 1 Front Panel");
  second.unsavedFromStart = true;
  recordChange(second, "empty");
  assert.equal(isDirty(second), true, "made by Open Front Panel on a node, it asks (Q6)");
  recordSave(second, "/work/G.ovi", "empty");
  assert.equal(isDirty(second), false);
});

test("while it runs, the Front Panel's title drops 'Front Panel' and the asterisk; the changes stay unsaved (reports/2026-12-18-window-close-labview-3.md)", () => {
  const registry = createRegistry();
  const { entry } = registry.open({ path: "/ovis/Loop.ovi", initialText: "a" });
  recordChange(entry, "a");
  recordChange(entry, "b");
  assert.equal(windowTitle(entry, "front-panel", { running: true }), "Loop.ovi");
  assert.equal(isDirty(entry), true);
  assert.equal(windowTitle(entry, "block-diagram", { running: true }), "Loop.ovi Block Diagram *", "unmeasured: kept");
  assert.equal(windowTitle(entry, "front-panel"), "Loop.ovi Front Panel *", "idle again, as before");
});
