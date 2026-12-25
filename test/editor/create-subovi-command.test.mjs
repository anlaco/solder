// Create SubOVI in the editor (DT-164): what it asks, and what becomes of the new OVI when it is undone, redone and saved, as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-25-create-subvi-1-basic.md §7, -2-hard-cases.md).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { confirmationBoxFor } from "../../editor/electron/file-dialog-options.mjs";
import { createRegistry, isDirty, oviName, recordChange } from "../../editor/electron/ovi-registry.mjs";
import { untitledDefinitionsOf } from "../../editor/electron/unsaved-files.mjs";
import { rebaseStoredPath, relinkUntitledFile, relinkUntitledFileText, untitledKey } from "../../editor/src/common/ovi-paths.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as H from "../../editor/src/block-diagram/undo-history.mjs";
import { createSubOVISteps, questionBefore } from "../../editor/src/window/create-subovi-command.mjs";
import { INV } from "../helpers.mjs";
import { editMenuVariants } from "../../editor/src/window/edit-menu.mjs";

const KEY = untitledKey("7");
const calling = (vi) => ({ nodos: [{ id: "n1", tipo: "subvi", config: { vi } }], cables: [] });
const nothing = { nodos: [], cables: [] };

test("it warns of what may change the program, with Cancel for Enter, and offers an OVI apart when the code would wait for itself", () => {
  const quiet = { terminalsInLoops: [], hasEventStructure: false };
  assert.equal(questionBefore({ warnings: quiet, callerWith: () => {} }), null);
  const loop = questionBefore({ warnings: { ...quiet, terminalsInLoops: [{ label: { text: "stop" } }] }, callerWith: () => {} });
  assert.match(loop.detail, /"stop"/);
  assert.equal(confirmationBoxFor(loop).defaultId, confirmationBoxFor(loop).cancelId);
  assert.ok(questionBefore({ warnings: { ...quiet, hasEventStructure: true }, callerWith: () => {} }).isRisky);
  const cycle = confirmationBoxFor(questionBefore({ warnings: quiet, callerWith: null }));
  assert.notEqual(cycle.defaultId, cycle.cancelId);
});

test("the new OVI is Untitled N (SubOVI), unsaved from the start, and takes the next number when Redo brings it back", () => {
  const registry = createRegistry();
  registry.open();
  const { entry } = registry.open({ initialText: "{}" });
  Object.assign(entry, { isMadeFromSelection: true, unsavedFromStart: true });
  recordChange(entry, "{}");
  assert.deepEqual([oviName(entry), isDirty(entry)], ["Untitled 2 (SubOVI)", true]);
  registry.close(entry.id);
  registry.open();
  registry.bringBack(entry);
  assert.equal(oviName(entry), "Untitled 4 (SubOVI)");
  assert.equal(registry.get(entry.id), entry);
});

test("Undo asks about the OVI that has lost its call and Redo brings it back, in whichever window of the OVI", async () => {
  const heard = [];
  const windowOf = () => createSubOVISteps({ undone: async (key) => heard.push(["undone", key]), returns: async (key) => heard.push(["returns", key]) });
  const [panel, diagram] = [windowOf(), windowOf()];
  await diagram.undone(calling(KEY), calling(KEY));
  await diagram.undone(calling("/a/Saved.ovi"), nothing);
  assert.deepEqual(heard, [], "one still called, or with a file, is in no danger");
  await panel.undone(calling(KEY), nothing);
  assert.equal(diagram.callsAgain(nothing, calling(KEY)), true, "it has to be read again, though its connector is still known");
  assert.equal(diagram.callsAgain(calling(KEY), calling(KEY)), false);
  await diagram.returning(nothing, calling(KEY));
  assert.deepEqual(heard, [["undone", KEY], ["returns", KEY]]);
  diagram.saved(KEY, "/a/Filter.ovi");
  assert.equal(diagram.asOfNow(calling(KEY), "/a/Main.ovi").nodos[0].config.vi, "Filter.ovi", "the steps of the history call its file");
});

test("over several wires selected the menu has only the row that takes them all", () => {
  const cables = ["c1", "c2"].map((id) => ({ id, de: {}, a: {} }));
  const over = (seleccion, wire) => ED.wireMenuRoot({ g: { nodos: [], cables }, seleccion }, wire);
  assert.deepEqual([over(["c1#0", "c2#1"], "c1"), over(["c1#0", "c1#1"], "c1"), over(["c1", "c2"], "c3"), over([], "c1")], ["context.wire.create", "context.wire", "context.wire", "context.wire"]);
  const state = { ...ED.inicial(), menu: { raiz: "context.wire.create", nodo: "c1" } };
  const hidden = ED.variantes(state, null, INV).ocultos;
  assert.deepEqual(INV.hijos("context.wire.create").map(({ id }) => id).filter((id) => !hidden.has(id)), ["context.wire.create.create-subvi-from-selected-wires"]);
});

test("a caller cannot be saved before the OVI made from it, and calls its file once it has one", () => {
  const text = JSON.stringify({ solder: 21, "block-diagram": { nodes: [{ name: "call", type: "subvi", config: { vi: KEY } }] } });
  assert.deepEqual(untitledDefinitionsOf(text), [KEY]);
  assert.deepEqual(untitledDefinitionsOf(relinkUntitledFileText(text, KEY, "/a/Filter.ovi")), []);
  assert.equal(relinkUntitledFile(calling(KEY), KEY, "/a/Filter.ovi", "/a/Main.ovi").nodos[0].config.vi, "Filter.ovi");
});

test("what goes into an OVI with no file is stored with its whole path", () => {
  assert.equal(rebaseStoredPath("parts/Sensor.ovi", "/bench/Main.ovi", null), "/bench/parts/Sensor.ovi");
  assert.equal(rebaseStoredPath("<ovilib>/x.ovi", "/bench/Main.ovi", null), "<ovilib>/x.ovi");
});

test("the row is greyed with nothing selected", () => {
  const greyed = (hasSelection) => editMenuVariants("block-diagram", { hasSelection }).desactivados.has("window.block-diagram.menu.edit.create-subvi");
  assert.deepEqual([greyed(false), greyed(true)], [true, false]);
});

test("what is read again with no edit is no step to undo, and leaves what was undone to be done again", () => {
  const [first, second, readAgain] = [{ step: 1 }, { step: 2 }, { step: 1, isReadAgain: true }];
  const undone = H.deshacer(H.registrar(H.nuevo(first), second, "Create SubOVI")).h;
  const replaced = H.replaceCurrent(undone, readAgain);
  assert.equal(H.registrar(replaced, readAgain), replaced, "it is where it was");
  assert.deepEqual([H.redoName(replaced), H.rehacer(replaced).g], ["Create SubOVI", second]);
});

test("the keys of Undo and Redo do what the rows of the Edit menu do", () => {
  const source = readFileSync(new URL("../../editor/src/window/editor-window.mjs", import.meta.url), "utf8");
  assert.equal(source.match(/ev\.shiftKey \? rehacerPaso\(\) : deshacerPaso\(\)/g).length, 2);
  assert.doesNotMatch(source, /volver\(ev\.shiftKey/);
});
