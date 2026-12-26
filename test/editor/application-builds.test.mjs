// The editor's builds (DT-145 step 9): the windows a build shows, Cancel, what a failure says, and what of a project
// reaches the build. Electron is a stand-in; the build itself is test/application/build-application.test.mjs's, and the
// process that makes it is run here on its own port.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

import * as Project from "../../core/model/project.ts";
import { addSpecification } from "../../core/model/project-specifications.ts";
import { createApplicationBuilds } from "../../editor/electron/application-builds.ts";
import { createProjectBuilds } from "../../editor/electron/project-builds.ts";
import { nearestFolder } from "../../editor/electron/specification-dialog.ts";
import { rebaseProjectBody } from "../../editor/electron/project-paths.mjs";
import { projectBody } from "../../editor/electron/project-registry.mjs";
import { buildStatusWindow } from "../../editor/src/build-status/build-status-view.ts";

const folder = mkdtempSync(path.join(tmpdir(), "solder-builds-"));
after(() => rmSync(folder, { recursive: true, force: true }));

/** A host whose processes and windows only write down what is done with them. */
function fakeHost() {
  const host = { processes: [], windows: [], explored: [] };
  host.fork = () => {
    const made = { started: null, killed: false };
    host.processes.push(made);
    return { start: (order) => (made.started = order), onReport: (listener) => (made.report = listener), onExit: (listener) => (made.exit = listener), kill: () => (made.killed = true) };
  };
  host.openWindow = (kind, press) => {
    const window = { kind, press, shown: [], closed: false };
    host.windows.push(window);
    return { show: (status) => window.shown.push(status), close: () => (window.closed = true) };
  };
  host.explore = (place) => host.explored.push(place);
  return host;
}

const order = (outputFolder = "/work/builds/Oven") => ({ ovi: "/work/main.ovi", outputFolder });

test("a build says what it does, ends its process and offers the folder", async () => {
  const host = fakeHost();
  const building = createApplicationBuilds(host).build("Oven", order());
  const [[made], [window]] = [host.processes, host.windows];
  assert.deepEqual(made.started, order());
  made.report({ stage: "loading" });
  assert.match(window.shown.at(-1).message, /main\.ovi/);
  assert.match(buildStatusWindow(window.shown.at(-1)), /data-action="explore" disabled/);
  made.report({ built: { systemLibraries: ["libm.so.6"], pathsFromDiagram: true } });
  assert.equal(await building, true);
  assert.ok(made.killed);
  const done = window.shown.at(-1);
  assert.deepEqual([done.phase, done.folder, done.warnings.length], ["done", path.resolve("/work/builds/Oven"), 2]);
  assert.match(buildStatusWindow(done), /data-action="cancel" disabled/);
  window.press("explore");
  assert.deepEqual([host.explored, window.closed], [[path.resolve("/work/builds/Oven")], true]);
});

test("Cancel ends the build and says nothing more", async () => {
  const host = fakeHost();
  const builds = createApplicationBuilds(host);
  const building = builds.build("Oven", order());
  host.windows[0].press("cancel");
  assert.equal(await building, false);
  assert.ok(host.processes[0].killed && host.windows[0].closed);
  host.processes[0].report({ failed: ["late"] });
  host.processes[0].exit();
  assert.equal(host.windows.length, 1, "no Build Errors");
  builds.build("Oven", order());
  assert.equal(host.processes.length, 2, "it can be built again");
});

test("a failure closes Build status and says every reason in Build Errors, and so does a process that dies", async () => {
  for (const [end, reason] of [[(made) => made.report({ failed: ["one: broken <b>", "two"] }), /one: broken &lt;b&gt;\n\ntwo/], [(made) => made.exit(), /ended without saying why/]]) {
    const host = fakeHost();
    const building = createApplicationBuilds(host).build("Oven", order());
    end(host.processes[0]);
    assert.equal(await building, false);
    const [status, errors] = host.windows;
    assert.deepEqual([status.closed, errors.kind], [true, "errors"]);
    assert.match(buildStatusWindow(errors.shown[0]), reason);
    errors.press("close");
    assert.ok(errors.closed);
  }
});

test("two builds never write in one folder at once", async () => {
  const host = fakeHost();
  const builds = createApplicationBuilds(host);
  builds.build("One", order());
  assert.equal(await builds.build("Two", order("/work/builds/../builds/Oven")), false);
  assert.equal(host.processes.length, 1);
  builds.build("Three", order("/work/builds/Other"));
  assert.equal(host.processes.length, 2);
});

// ——— The project's side ———

const specification = (changes = {}) => ({ targetFilename: "Oven", destination: "../builds/Bench/Oven", startup: "sub/main.ovi", version: [1, 0, 0, 4], autoIncrement: true, ...changes });
const entryOf = (project, file = "/work/Bench.sdproj") => ({ path: file, untitledNumber: file ? null : 1, current: projectBody(project) });
const projectOf = (changes) => addSpecification(Project.addFiles(Project.blankProject(), ["sub/main.ovi"]).project, "Oven", specification(changes));

function fakeProjectHost({ answer = null, built = true } = {}) {
  const calls = [];
  const said = (what, result) => (...args) => (calls.push([what, ...args]), result);
  return {
    calls,
    builds: { build: said("build", Promise.resolve(built)), showErrors: said("errors") },
    editSpecification: said("edit", Promise.resolve(answer)),
    oviTexts: async (key) => ({ [key]: "its text" }),
    buildSettings: () => ({ programsFolder: "/programs", panelStyle: "solder", solder: "9.9.9", oviLibRoot: "/ovi.lib" }),
    run: said("run"), explore: said("explore"), say: said("say"),
  };
}

test("a build takes the OVI's texts from the editor and its folder from beside the project's, and leaves the next version", async () => {
  const host = fakeProjectHost();
  assert.deepEqual(await createProjectBuilds(host).build(entryOf(projectOf()), "Oven"), [1, 0, 0, 5]);
  assert.deepEqual(host.calls, [["build", "Oven", { ovi: "/work/sub/main.ovi", texts: { "/work/sub/main.ovi": "its text" }, name: "Oven", outputFolder: path.resolve("/builds/Bench/Oven"), version: "1.0.0.4", programsFolder: "/programs", panelStyle: "solder", solder: "9.9.9", oviLibRoot: "/ovi.lib" }]]);
  assert.deepEqual(await createProjectBuilds(fakeProjectHost()).build(entryOf(projectOf({ autoIncrement: false })), "Oven"), [1, 0, 0, 4]);
  assert.equal(await createProjectBuilds(fakeProjectHost({ built: false })).build(entryOf(projectOf()), "Oven"), null, "a build that failed raises nothing");
});

test("a specification with no startup OVI is a build error", async () => {
  const host = fakeProjectHost();
  assert.equal(await createProjectBuilds(host).build(entryOf(projectOf({ startup: undefined })), "Oven"), null);
  assert.deepEqual(host.calls.map(([what]) => what), ["errors"]);
});

test("the dialog shows the destination whole and the project stores it from its own folder", async () => {
  const asked = fakeProjectHost({ answer: { name: "New", application: specification({ destination: path.resolve("/work/out") }), build: false } });
  const answer = await createProjectBuilds(asked).edit(entryOf(projectOf()), null, []);
  const [, request] = asked.calls[0];
  assert.deepEqual([request.name, request.application.targetFilename, request.application.destination, request.application.startup, request.otherNames], ["My Application", "Application", path.resolve("/builds/Bench/My Application"), undefined, ["Oven"]]);
  assert.equal(answer.application.destination, "out");
  const existing = fakeProjectHost();
  assert.equal(await createProjectBuilds(existing).edit(entryOf(projectOf()), "Oven", []), null);
  assert.deepEqual([existing.calls[0][1].name, existing.calls[0][1].otherNames], ["Oven", []]);
});

test("a project saved for the first time, or elsewhere, keeps its specifications' OVI and folder", () => {
  const absolute = projectOf({ startup: "/work/sub/main.ovi", destination: "/builds/Oven" });
  const read = (body) => Project.readProject(body).items[0].items.at(-1).items[0].application;
  const saved = read(rebaseProjectBody(projectBody(absolute), null, "/work/Bench.sdproj"));
  assert.deepEqual([saved.startup, saved.destination], ["sub/main.ovi", "../builds/Oven"]);
  const moved = read(rebaseProjectBody(projectBody(projectOf()), "/work/Bench.sdproj", "/work/projects/Bench.sdproj"));
  assert.deepEqual([moved.startup, moved.destination], ["../sub/main.ovi", "../../builds/Bench/Oven"]);
});

test("Browse starts in the destination, or in the nearest folder above it that is there", () => {
  assert.equal(nearestFolder(path.join(folder, "builds", "Bench", "Oven")), folder);
  assert.equal(nearestFolder(folder), folder);
  assert.equal(nearestFolder("/a/b", () => false), path.resolve("/"));
});

const PROGRAM = process.platform === "win32" ? "Oven.exe" : "Oven";
/** What Run and Explore did on a project in `place`, and the last thing each said. */
function runAndExplore(place, changes) {
  const host = fakeProjectHost();
  const builds = createProjectBuilds(host);
  const entry = entryOf(projectOf(changes), path.join(place, "Bench.sdproj"));
  builds.run(entry, "Oven");
  builds.explore(entry, "Oven");
  return host.calls;
}
const newPlace = () => mkdtempSync(path.join(folder, "place-"));
/** What a build leaves in `built`, with a manifest that names `programs`. */
function leaveBuild(built, programs = { [PROGRAM]: "" }) {
  mkdirSync(built, { recursive: true });
  writeFileSync(path.join(built, PROGRAM), "");
  writeFileSync(path.join(built, "application.json"), JSON.stringify({ files: {}, programs }));
}

test("Run and Explore open what was built, and say so when there is nothing", () => {
  const place = newPlace();
  const built = path.join(place, "built");
  assert.deepEqual(runAndExplore(place, { destination: "built" }).map(([what, , , message]) => [what, message.includes(built)]), [["say", true], ["say", true]]);
  leaveBuild(built);
  assert.deepEqual(runAndExplore(place, { destination: "built" }), [["run", path.join(built, PROGRAM)], ["explore", built]]);
});

test("Explore opens no file, which the system would open with its program", () => {
  const place = newPlace();
  writeFileSync(path.join(place, "readme.desktop"), "[Desktop Entry]");
  assert.deepEqual(runAndExplore(place, { destination: "readme.desktop" }).map(([what]) => what), ["say", "say"]);
});

test("Run starts only a program that the folder's manifest says a build left there", () => {
  const ran = (prepare, changes) => {
    const place = newPlace();
    prepare(path.join(place, "built"));
    return runAndExplore(place, { destination: "built", ...changes }).some(([what]) => what === "run");
  };
  assert.ok(ran((built) => leaveBuild(built)));
  assert.ok(!ran((built) => { leaveBuild(built); rmSync(path.join(built, "application.json")); }), "a program with no application");
  assert.ok(!ran((built) => leaveBuild(built, { Another: "" })), "a program that is not the application's");
  assert.ok(!ran((built) => { leaveBuild(built); writeFileSync(path.join(built, "application.json"), "null"); }), "a manifest that is not one");
  assert.ok(!ran((built) => { leaveBuild(built); rmSync(path.join(built, PROGRAM)); mkdirSync(path.join(built, PROGRAM)); }), "a folder with its name");
  const outside = (built) => { leaveBuild(built, { [`../${PROGRAM}`]: "" }); writeFileSync(path.join(built, "..", PROGRAM), ""); };
  assert.ok(!ran(outside, { targetFilename: "../Oven" }), "a program outside the folder, whatever the manifest says");
});
