// Tools ▸ Options: LabVIEW's dialog with only its Front Panel page working, where the panel style is chosen. The state
// decides (which page, which style OK applies) and the view is a string; the four windows with a Tools menu open it.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { MENU_COMMANDS as GETTING_STARTED_COMMANDS } from "../../editor/src/getting-started/getting-started-state.mjs";
import { CATEGORIES, NOT_AVAILABLE } from "../../editor/src/options-dialog/options-categories.mjs";
import * as State from "../../editor/src/options-dialog/options-state.mjs";
import { optionsDialog } from "../../editor/src/options-dialog/options-view.mjs";
import { MENU_COMMANDS as EXPLORER_COMMANDS } from "../../editor/src/project-explorer/project-explorer-state.mjs";
import { INV, RAIZ } from "../helpers.mjs";

const CHOICES = [
  { name: "old-school", label: "Old School" },
  { name: "plain", label: "Plain" },
  { name: "gummy", label: "Gummy" },
];
const start = (current = "plain") => State.initialState({ current, choices: CHOICES });
const matches = (html, pattern) => [...html.matchAll(pattern)].map(([, ...groups]) => groups);

test("the dialog lists LabVIEW's thirteen categories in order and only Front Panel is enabled", () => {
  const html = optionsDialog(start());
  const rows = matches(html, /<div class="od-category([^"]*)" data-category="([^"]+)"[^>]*>.*?<span class="od-category-label">([^<]*)</g);
  assert.deepEqual(rows.map(([, , label]) => label), ["Front Panel", "Block Diagram", "Controls/Functions Palettes", "Environment", "Paths", "Printing", "Source Control", "Menu Shortcuts", "Revision History", "Security", "Shared Variable Engine", "OVI Server", "Web Server"]);
  assert.equal(CATEGORIES.length, 13);
  assert.deepEqual(rows.filter(([classes]) => !classes.includes("desactivado")).map(([, , label]) => label), ["Front Panel"]);
  assert.ok(html.includes(`title="${NOT_AVAILABLE}"`), "a greyed category says why");
  assert.match(html, /<div class="od-page-header">Front Panel</);
  for (const caption of ["Category", ">OK<", ">Cancel<", ">Help<"]) assert.ok(html.includes(caption), caption);
});

test("a greyed category does nothing when clicked and Front Panel stays selected", () => {
  const state = start();
  assert.equal(State.selectCategory(state, "environment"), state);
  assert.equal(State.selectCategory(state, "no-such-category"), state);
  assert.equal(State.selectCategory(state, "front-panel").category, "front-panel");
});

test("the Front Panel page draws LabVIEW's groups greyed with its defaults, and Panel Style after Control Style", () => {
  const html = optionsDialog(start());
  const titles = matches(html, /<h3 class="od-group-title">([^<]*)</g).map(([title]) => title);
  assert.deepEqual(titles, ["General", "Tip Strips and Labeling", "Control Style for New OVIs", "Panel Style", "Front Panel Grid"]);
  const radios = matches(html, /<div class="pv-radio od-option( marcada)? desactivado"[^>]*>.*?<span class="pv-texto">([^<]*)</g);
  assert.deepEqual(radios.map(([marked, label]) => [label, !!marked]), [["Modern style", true], ["Classic style", false], ["System style", false], ["Silver style", false], ["Fuse Design System", false]]);
  assert.match(html, /pv-check od-option marcada desactivado[^>]*>.*?Use numbers in icons of new OVIs/);
  assert.match(html, /<span>1000<\/span>/, "the blink delay");
  assert.match(html, /<span>12<\/span>/, "the grid size");
});

test("Panel Style has a radio per style on offer, the current one checked and all of them enabled", () => {
  const html = optionsDialog(start("plain"));
  const styles = matches(html, /<div class="pv-radio od-option od-style( marcada)?" data-style="([^"]+)"[^>]*>.*?<span class="pv-texto">([^<]*)</g);
  assert.deepEqual(styles.map(([marked, name, label]) => [name, label, !!marked]), [["old-school", "Old School", false], ["plain", "Plain", true], ["gummy", "Gummy", false]]);
  assert.ok(html.includes("Solder's own: how every Front Panel is drawn. Applied to the open windows at once."));
  const chosen = State.selectPanelStyle(start("plain"), "gummy");
  assert.ok(optionsDialog(chosen).includes('class="pv-radio od-option od-style marcada" data-style="gummy"'));
});

test("OK applies the style chosen only when it differs from the one in force", () => {
  assert.equal(State.styleToApply(start("plain")), null, "nothing chosen");
  const gummy = State.selectPanelStyle(start("plain"), "gummy");
  assert.equal(State.styleToApply(gummy), "gummy");
  assert.equal(State.styleToApply(State.selectPanelStyle(gummy, "plain")), null, "back to the style in force");
  assert.equal(State.selectPanelStyle(start("plain"), "toString").selectedStyle, "plain", "a name that is not on offer is ignored");
});

test("the Tools menus of the four windows open Options", () => {
  const TOOLS_ROWS = ["Measurement & Automation Explorer...", "Instrumentation", "Real-Time Module", "Compare", "Merge", "Profile", "Security", "User Name...", "Build Application (EXE) from OVI...", "Source Control", "OVI Analyzer", "LLB Manager...", "Import", "Shared Variable", "Distributed System Manager", "Create Data Link...", "Find OVIs on Disk...", "Prepare Example OVIs for NI Example Finder...", "Remote Panel Connection Manager...", "Web Publishing Tool...", "Control and Simulation", "Find Solder Add-ons...", "Hobbyist", "UTF-8 Migration Tool...", "Advanced", "Options..."];
  for (const window of ["front-panel", "block-diagram"]) {
    const rows = INV.hijos(`window.${window}.menu.tools`);
    assert.deepEqual(rows.map((row) => row.etiqueta), TOOLS_ROWS, window);
    assert.equal(INV.resolver(`window.${window}.menu.tools`).estado, "built", `${window}'s Tools menu opens`);
  }
  for (const window of ["front-panel", "block-diagram", "getting-started", "project-explorer"]) {
    const options = INV.resolver(`window.${window}.menu.tools.options`);
    assert.equal(options.estado, "built", window);
    assert.ok(options.prueba.includes("the_Tools_menus_of_the_four_windows_open_Options"), window);
    // Everything else in the menu waits.
    const others = INV.hijos(`window.${window}.menu.tools`).filter((row) => row.etiqueta !== "Options...");
    assert.ok(others.every((row) => row.estado === "todo"), `${window}: only Options... is built`);
  }
  assert.equal(GETTING_STARTED_COMMANDS.options, "options");
  assert.equal(EXPLORER_COMMANDS.options, "options");
  // The OVI windows' menus run their commands by the last segment of a row's id (editor-window.mjs).
  const source = readFileSync(path.join(RAIZ, "editor/src/window/editor-window.mjs"), "utf8");
  assert.match(source, /options: \(\) => window\.solder\?\.options\.open\(\)/);
});
