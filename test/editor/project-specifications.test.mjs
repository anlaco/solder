// Build specifications in the Project Explorer (DT-145 step 9): the menus, the Properties dialog and what each does to the
// project. Measured in LabVIEW 2026 Q3 (labview-captures/reports/2026-12-22-build-specification-dialog.md).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Project from "../../core/model/project.ts";
import { specificationsOf } from "../../core/model/project-specifications.ts";
import * as Dialog from "../../editor/src/build-specification/specification-state.ts";
import { PAGES } from "../../editor/src/build-specification/specification-pages.ts";
import { specificationDialog } from "../../editor/src/build-specification/specification-view.ts";
import * as Edit from "../../editor/src/project-explorer/project-explorer-edit.mjs";
import { createTreeCommands } from "../../editor/src/project-explorer/project-explorer-commands.mjs";
import * as State from "../../editor/src/project-explorer/project-explorer-state.mjs";
import { selectedSpecification, sourceRows } from "../../editor/src/project-explorer/specification-edit.ts";
import { projectExplorerWindow } from "../../editor/src/project-explorer/project-explorer-view.mjs";
import { INV } from "../helpers.mjs";

const application = (changes = {}) => ({ targetFilename: "Application", destination: "/work/builds/Bench/My Application", startup: "main.ovi", version: [1, 0, 0, 0], autoIncrement: true, ...changes });
const PATHS = ["main.ovi", "other.ovi", "Pt.octl", "Add.sdp", "notes.txt"];
const explorer = () => State.fromProject(Project.addFiles(Project.addFiles(Project.blankProject(), PATHS).project, ["sub/inner.ovi"], "Folder").project, "Bench.sdproj");
const rowOf = (state, label) => State.visibleRows(state).find((row) => row.label === label);

/** The Project Explorer's commands over `state`, with `answers` from the main process; `sent` is what it was asked. */
function commandsOver(state, answers = {}) {
  const page = { state, sent: [] };
  const asked = (what) => (...args) => {
    page.sent.push([what, ...args]);
    return Promise.resolve(what in answers ? answers[what] : what === "saveForSpecification");
  };
  const project = Object.fromEntries(["changed", "saveForSpecification", "editSpecification", "build", "runApplication", "exploreApplication", "openItem"].map((what) => [what, asked(what)]));
  const show = (next) => (page.state = next);
  page.commands = createTreeCommands({ getState: () => page.state, show, update: show, explainHole: () => {}, solder: { project } });
  page.asked = (what) => page.sent.filter(([name]) => name === what).map(([, ...args]) => args);
  return page;
}

/** The explorer with one specification, selected. */
async function withSpecification(answers = {}, changes = {}) {
  const page = commandsOver(explorer(), { editSpecification: { name: "My Application", application: application(changes), build: false }, ...answers });
  await page.commands.newApplication();
  page.sent.length = 0;
  return page;
}

test("the menus of Build Specifications and of an application are LabVIEW's, and what is built works", async () => {
  const labels = (menu) => INV.hijos(`context.project-explorer.${menu}`).map((entry) => `${entry.separado ? "| " : ""}${entry.etiqueta}`);
  assert.deepEqual(labels("application"), ["Build", "Run", "Duplicate", "Clean", "Explore", "| Remove from Project", "| Properties"]);
  assert.deepEqual(labels("build-specifications-with-items"), ["New", "| Build All", "| Find Project Items...", "| Arrange By", "Expand All", "Collapse All", "| Help..."]);
  const menuOn = (state, label) => State.openContextMenu(state, INV, rowOf(state, label).key, { x: 0, y: 0 }).menuBarra.id;
  assert.equal(menuOn(explorer(), "Build Specifications"), "context.project-explorer.build-specifications");
  const { state } = await withSpecification();
  assert.equal(menuOn(state, "Build Specifications"), "context.project-explorer.build-specifications-with-items");
  assert.equal(menuOn(state, "My Application"), "context.project-explorer.application");
  for (const [row, command] of [["build", "buildApplication"], ["run", "runApplication"], ["explore", "exploreApplication"], ["properties", "applicationProperties"], ["remove-from-project", "removeFromProject"]]) {
    assert.equal(State.CONTEXT_COMMANDS[`context.project-explorer.application.${row}`], command);
  }
  for (const menu of ["build-specifications", "build-specifications-with-items"]) assert.equal(State.CONTEXT_COMMANDS[`context.project-explorer.${menu}.new.application-exe`], "newApplication");
  // The row is drawn, with an icon.
  assert.match(projectExplorerWindow(INV, state, (text) => text.length * 6, { width: 374, height: 401 }), /data-kind="exe".*?<svg.*?My Application/);
});

test("New puts the specification in the tree only on OK, selected, and the project has changed", async () => {
  const cancelled = commandsOver(explorer(), { editSpecification: null });
  await cancelled.commands.newApplication();
  assert.deepEqual([specificationsOf(cancelled.state.project), cancelled.asked("changed")], [[], []]);
  const page = commandsOver(explorer(), { editSpecification: { name: "Oven", application: application(), build: false } });
  await page.commands.newApplication();
  assert.equal(page.asked("editSpecification")[0][0], null, "a new one");
  assert.equal(selectedSpecification(page.state), "Oven");
  assert.ok(rowOf(page.state, "Oven"), "in sight");
  assert.equal(page.asked("changed").at(-1)[0], Edit.projectText(page.state.project));
  assert.deepEqual(page.asked("build"), []);
});

test("a project never saved is saved first, and the dialog offers its OVIs as the saved project stores them", async () => {
  const refused = commandsOver(explorer(), { saveForSpecification: false, editSpecification: { name: "Oven", application: application(), build: false } });
  await refused.commands.newApplication();
  assert.deepEqual(refused.sent.map(([what]) => what), ["saveForSpecification"]);
  const unsaved = State.fromProject(Project.addFiles(Project.blankProject(), ["/work/main.ovi"]).project, "Untitled Project 1");
  const page = commandsOver(unsaved, { editSpecification: null, get saveForSpecification() {
    page.state = { ...page.state, project: Project.addFiles(Project.blankProject(), ["main.ovi"]).project };
    return true;
  } });
  await page.commands.newApplication();
  assert.deepEqual(page.asked("editSpecification")[0][1].at(-1), { label: "main.ovi", depth: 1, path: "main.ovi" });
});

test("Properties and a double click open the dialog on the specification, and its Build builds what was just stored", async () => {
  const page = await withSpecification({ build: [1, 0, 0, 1] });
  page.commands.openItem(page.state.selected);
  assert.deepEqual(page.asked("editSpecification").map(([name]) => name), ["My Application"]);
  const again = commandsOver(page.state, { editSpecification: { name: "Oven", application: application({ targetFilename: "Oven" }), build: true }, build: [1, 0, 0, 1] });
  await again.commands.applicationProperties();
  await new Promise(setImmediate);
  assert.deepEqual(again.sent.map(([what]) => what), ["editSpecification", "changed", "build", "changed"], "the project says its new text before it is built");
  assert.deepEqual(again.asked("build"), [["Oven"]]);
  assert.deepEqual(specificationsOf(again.state.project).map((item) => [item.name, item.application.version]), [["Oven", [1, 0, 0, 1]]]);
});

test("a build that raises no version, or that failed, leaves the project as it was", async () => {
  for (const answer of [null, [1, 0, 0, 0]]) {
    const page = await withSpecification({ build: answer });
    const { project } = page.state;
    page.commands.buildApplication();
    await new Promise(setImmediate);
    assert.deepEqual([page.asked("build"), page.state.project === project, page.asked("changed")], [[["My Application"]], true, []]);
  }
});

test("removing or renaming the startup OVI in the tree is followed by the specification", async () => {
  const { state } = await withSpecification();
  const startup = (after) => specificationsOf(after.project)[0].application.startup;
  const main = State.select(state, rowOf(state, "main.ovi").key);
  assert.equal(startup(Edit.confirmRemove(main)), undefined);
  assert.equal(startup(Edit.oviItemRenamed(main, main.selected, "oven.ovi")), "oven.ovi");
  assert.equal(specificationsOf(Edit.confirmRemove(state).project).length, 0, "and the specification itself is removed");
});

test("Source Files offers the project's OVIs, and nothing else can start an application", () => {
  assert.deepEqual(sourceRows(explorer()).map(({ label, depth, path }) => [label, depth, path]), [
    ["My Computer", 0, undefined], ["Folder", 1, undefined], ["inner.ovi", 2, "sub/inner.ovi"], ["Add.sdp", 1, undefined], ["main.ovi", 1, "main.ovi"], ["notes.txt", 1, undefined], ["other.ovi", 1, "other.ovi"], ["Pt.octl", 1, undefined],
  ]);
});

// ——— The dialog ———

const opened = (changes = {}) => Dialog.initialState({ name: "My Application", application: application(changes), otherNames: ["Other"], rows: sourceRows(explorer()) });

test("the dialog lists LabVIEW's eleven pages, and the greyed ones say why and do not open", () => {
  assert.deepEqual(PAGES.map((page) => page.label), ["Information", "Source Files", "Destinations", "Source File Settings", "Icon", "Advanced", "Additional Exclusions", "Version Information", "Run-Time Languages", "Pre/Post Build Actions", "Preview"]);
  const state = opened();
  const html = specificationDialog(state);
  for (const { id, reason } of PAGES) {
    assert.equal(Dialog.selectPage(state, id).page, reason ? "information" : id);
    if (reason) assert.ok(html.includes(`data-page="${id}" title="`), id);
  }
  assert.deepEqual(PAGES.filter((page) => !page.reason).map((page) => page.id), ["information", "source-files", "version-information"]);
});

test("the destination follows the name while its last folder is the name's, and the target filename does not", () => {
  const named = (state, name) => Dialog.leaveName(Dialog.typeText(state, "name", name));
  const oven = named(opened(), "Oven $& 1");
  assert.deepEqual([oven.application.destination, oven.application.targetFilename], ["/work/builds/Bench/Oven $& 1", "Application"]);
  assert.equal(named(oven, "Second").application.destination, "/work/builds/Bench/Second");
  assert.equal(named(opened({ destination: "C:\\builds\\My Application" }), "Oven").application.destination, "C:\\builds\\Oven");
  const chosen = Dialog.typeText(opened(), "destination", "/elsewhere");
  assert.equal(named(chosen, "Oven").application.destination, "/elsewhere");
});

test("one OVI starts the application: another takes its place, and the arrows work only on what is selected", () => {
  let state = Dialog.selectPage(opened({ startup: undefined }), "source-files");
  assert.equal(Dialog.canAddStartup(state), false);
  state = Dialog.addStartup(Dialog.selectRow(state, "main.ovi"));
  assert.equal(state.application.startup, "main.ovi");
  assert.doesNotMatch(specificationDialog(state), /data-path="main\.ovi"/, "it is greyed in Project Files");
  assert.match(specificationDialog(state), /data-path="other\.ovi"/);
  state = Dialog.addStartup(Dialog.selectRow(state, "other.ovi"));
  assert.equal(state.application.startup, "other.ovi");
  assert.equal(Dialog.removeStartup(state), state, "nothing is selected in the list");
  state = Dialog.removeStartup(Dialog.selectStartup(state));
  assert.ok(!("startup" in state.application));
});

test("the version's numbers are typed only while it does not raise itself", () => {
  const page = (state) => specificationDialog(Dialog.selectPage(state, "version-information"));
  assert.equal(page(opened()).match(/data-version="\d" value="\d+" inputmode="numeric" disabled/g).length, 4);
  const byHand = Dialog.toggleAutoIncrement(opened());
  assert.doesNotMatch(page(byHand), /disabled \/>/);
  assert.deepEqual(Dialog.typeVersion(Dialog.typeVersion(byHand, 1, "7a"), 3, "99999").application.version, [1, 7, 0, 65535]);
  assert.deepEqual(Dialog.typeVersion(byHand, 0, "").application.version, [0, 0, 0, 0]);
});

test("OK with no startup OVI asks whether to go on, and Build does not go on", () => {
  const { state, answer } = Dialog.accept(opened({ startup: undefined }), false);
  assert.deepEqual([answer, state.asksAboutStartup], [undefined, true]);
  assert.match(specificationDialog(state), /role="alertdialog"/);
  assert.equal(Dialog.answerQuestion(state, false).answer, undefined);
  assert.equal(Dialog.answerQuestion(state, false).state.asksAboutStartup, false);
  assert.deepEqual(Dialog.answerQuestion(state, true).answer, { name: "My Application", application: application({ startup: undefined }), build: false });
  const build = Dialog.accept(opened({ startup: undefined }), true);
  assert.deepEqual([build.answer, build.state.asksAboutStartup, build.state.page], [undefined, false, "source-files"]);
  assert.ok(build.state.problem);
  assert.equal(Dialog.accept(opened(), true).answer.build, true);
});

test("a name that is empty, taken or not a folder's, and a target filename that is not a file's, are refused", () => {
  const refused = (state) => {
    const { answer, state: after } = Dialog.accept(state, false);
    return answer === undefined && after.page === "information" && !!after.problem;
  };
  for (const name of ["", "  ", "other", "a/b", "a:b", "end."]) assert.ok(refused(Dialog.typeText(opened(), "name", name)), name);
  for (const name of ["", "a\\b", "a?"]) assert.ok(refused(Dialog.typeText(opened(), "targetFilename", name)), name);
  assert.ok(refused(Dialog.typeText(opened(), "destination", " ")));
  assert.ok(!refused(opened()));
  const { state } = Dialog.accept(Dialog.typeText(opened(), "name", "other"), false);
  assert.equal(Dialog.typeText(state, "name", "another").problem, null, "it is not said once the field changes");
});

test("what the user writes is text in the dialog, never HTML", () => {
  const hostile = `"><img src=x onerror=alert(1)>`;
  let state = Dialog.initialState({ ...opened({ description: hostile, targetFilename: hostile, startup: hostile }), name: hostile, rows: [{ label: hostile, depth: 0, path: hostile }] });
  state = Dialog.accept(state, false).state;
  for (const page of ["information", "source-files"]) assert.doesNotMatch(specificationDialog(Dialog.selectPage(state, page)), /<img/);
});
