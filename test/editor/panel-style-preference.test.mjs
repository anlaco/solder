// The panel style kept in the application's preferences (DT-058 §1, editor level): the preferences file has one owner
// and keeps every part's keys, and the panel style manager writes a preference only when a style is chosen, so a user
// who never chose follows each release's default (a featured joke, then Solder again).

import assert from "node:assert/strict";
import { test } from "node:test";

import { createPreferencesFile, preferencesFromText, preferencesToText } from "../../editor/electron/preferences-file.mjs";
import { createPanelStyleManager, panelStyleChoices } from "../../editor/electron/panel-style-manager.mjs";
import { layoutPreferencesFrom, layoutPreferencesOf, LAYOUTS } from "../../editor/electron/dock-layout.mjs";
import { PANEL_STYLES, defaultPanelStyle } from "../../editor/src/front-panel/panel-style.mjs";

/** A preferences file in memory: `disk` is its text, as last written. */
function memoryPreferences(initialText = null) {
  const disk = { text: initialText };
  const file = createPreferencesFile("preferences.json", {
    read: async () => (disk.text === null ? Promise.reject(new Error("no file")) : disk.text),
    write: async (_path, text) => {
      disk.text = text;
    },
  });
  return { file, disk };
}

test("a missing, broken or non-object preferences file reads as no preferences", () => {
  for (const text of [null, "{ not json", "[1, 2]", "42", "null"]) assert.deepEqual(preferencesFromText(text), {}, String(text));
  assert.deepEqual(preferencesFromText(preferencesToText({ layout: "docked" })), { layout: "docked" });
});

test("each part writes its own keys and the others' stay, keys of a newer Solder included", async () => {
  const { file, disk } = memoryPreferences('{"layout":"docked","fromTheFuture":7}');
  await file.load();
  await file.update({ panelStyle: "plain" });
  await file.update(layoutPreferencesOf({ layout: LAYOUTS.FLOATING }));
  const written = JSON.parse(disk.text);
  assert.equal(written.panelStyle, "plain");
  assert.equal(written.layout, LAYOUTS.FLOATING);
  assert.equal(written.fromTheFuture, 7);
  assert.equal(layoutPreferencesFrom(written).layout, LAYOUTS.FLOATING);
});

test("updates are written one after another, so the last one is on disk", async () => {
  const { file, disk } = memoryPreferences();
  await file.load();
  file.update({ panelStyle: "plain" });
  file.update({ panelStyle: "solder" });
  await file.update({ panelStyle: "gummy" });
  assert.equal(JSON.parse(disk.text).panelStyle, "gummy");
});

/** A manager over memory preferences, recording what it broadcasts. */
async function manager({ text = null, isPackaged = true, environmentValue } = {}) {
  const { file, disk } = memoryPreferences(text);
  await file.load();
  const broadcasts = [];
  const styles = createPanelStyleManager({ preferences: file, isPackaged, environmentValue, broadcast: (...message) => broadcasts.push(message), warn: () => {} });
  styles.load();
  return { styles, disk, broadcasts };
}

test("with no preference a release shows its default, and nothing is written until a style is chosen", async () => {
  const { styles, disk } = await manager();
  assert.equal(styles.current(), defaultPanelStyle(true));
  assert.equal(disk.text, null, "no preference written just by starting");
});

test("choosing a style tells every window, keeps it, and the next start shows it", async () => {
  const { styles, disk, broadcasts } = await manager();
  assert.equal(await styles.choose("solder-night"), true);
  assert.equal(styles.current(), "solder-night");
  assert.deepEqual(broadcasts, [["panel-style:changed", "solder-night"]]);
  const restarted = await manager({ text: disk.text });
  assert.equal(restarted.styles.current(), "solder-night");
});

test("a name that is not a style is refused and changes nothing", async () => {
  const { styles, disk, broadcasts } = await manager();
  assert.equal(await styles.choose("toString"), false);
  assert.equal(await styles.choose(undefined), false);
  assert.equal(styles.current(), defaultPanelStyle(true));
  assert.deepEqual(broadcasts, []);
  assert.equal(disk.text, null);
});

test("Options lists every style by its label, in order", () => {
  assert.deepEqual(panelStyleChoices().map(({ name }) => name), Object.keys(PANEL_STYLES));
  assert.deepEqual(panelStyleChoices().map(({ label }) => label), Object.values(PANEL_STYLES).map(({ label }) => label));
});
