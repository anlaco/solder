// `solder build` (DT-145 step 6): the folder it writes runs by itself, wherever it is taken, and goes on running with
// newer programs. Solder's programs are the debug ones and the screen is one with no window (fake-screen.mjs).

import assert from "node:assert/strict";
import { HOST_CONTRACT_VERSION } from "../../core/compiler/host-imports.ts";
import { appendFileSync, copyFileSync, cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { after, before, test } from "node:test";
import { setTimeout } from "node:timers/promises";

import { MEMORY_BRIDGE, PROGRAMS_FOLDER } from "../../application/build/application-programs.ts";
import { buildOvi } from "../../application/build/build-ovi.ts";
import { writeApplication } from "../../application/build/write-application.ts";
import { defaultCallLibraryConfig } from "../../core/model/call-library.ts";
import { escribir } from "../../core/model/ovi-format.ts";
import { pathFromText } from "../../core/model/paths.ts";
import { componentsOf, tooNewGlibc } from "../../scripts/build-application-programs.mjs";
import { CAT, RAIZ, buildOVI } from "../helpers.mjs";
import { LIBRARY_HOST, PROGRAM, WINDOWS, buildPrograms, compileLibrary, counting, did, executable, folders, libraryFile, onPanel, putFakeScreen, removeFolders, run, setScript } from "./application-harness.mjs";

const programs = path.join(folders, "programs");

before(() => {
  buildPrograms();
  mkdirSync(path.join(programs, "memory-bridge"), { recursive: true });
  copyFileSync(PROGRAM, path.join(programs, executable("solder-run")));
  copyFileSync(LIBRARY_HOST, path.join(programs, executable("solder-library-host")));
  // Only its place matters here: no library of these tests uses it.
  writeFileSync(path.join(programs, MEMORY_BRIDGE), "");
  writeFileSync(path.join(programs, "components.json"), "{}");
  putFakeScreen(programs);
});
after(removeFolders);

/** Runs `solder build` on `ovi`; what it said. A failure is thrown with its `stderr`. */
const build = (ovi, ...options) => execFileSync(process.execPath, [path.join(RAIZ, "cli/solder.mjs"), "build", ovi, "--programs", programs, ...options], { encoding: "utf8", stdio: "pipe" });

function saveOvi(vi, name) {
  const file = path.join(mkdtempSync(path.join(folders, "ovi-")), name);
  writeFileSync(file, JSON.stringify(escribir(vi.g, CAT)));
  return file;
}

const manifestOf = (folder) => JSON.parse(readFileSync(path.join(folder, "application.json"), "utf8"));

/** The id of the panel's object labelled `label`: an OVI saved and read again keeps its labels, not its ids. */
function objectNamed(folder, label) {
  const { nodes } = JSON.parse(readFileSync(path.join(folder, "panel/panel.json"), "utf8"));
  return nodes.find((node) => (node.label?.text ?? node.name) === label).id;
}

/** An OVI that shows what the function `answer` of `library` returns. */
const answering = (library) => onPanel(
  buildOVI(CAT, (b) => {
    b.node("call", "call-library", { ...defaultCallLibraryConfig(), library, function: "answer", "calling-convention": "c", thread: "any", "return-type": { type: "numeric", "data-type": "i32" }, parameters: [] });
    b.node("shown", "indicator", { type: "i32" });
    b.wire("call.return", "shown.value");
  }), "shown");
const ANSWER = `#[unsafe(no_mangle)] pub extern "C" fn answer() -> i32 { 42 }`;

test("an OVI becomes a folder that runs, beside it and with its name", async () => {
  const ovi = saveOvi(counting(), "My Counter.ovi");
  build(ovi);
  const folder = path.join(path.dirname(ovi), "builds", "My Counter");
  assert.deepEqual(readdirSync(folder).sort(), [executable("My Counter"), "application.json", "application.wasm", "components.json", "panel", executable("solder-screen")], "with nothing for libraries it does not call");
  assert.ok(existsSync(path.join(folder, "panel/index.html")));
  const [turns, stop] = ["turns", "stop"].map((label) => objectNamed(folder, label));
  setScript(folder, { lives: [{ steps: [{ when: { [turns]: 20 }, do: { write: { [stop]: true } } }, { when: "ended", do: "close" }] }] });
  const { code, said, log } = await run(folder, path.join(folder, executable("My Counter")));
  assert.equal(code, 0, said);
  assert.deepEqual(did(log, "close")[0].ended, { how: "done" });
});

test("a library named by its path goes in the folder, which runs elsewhere with the first one gone", async () => {
  const libraries = path.join(folders, "the libraries");
  compileLibrary(libraries, "answers", ANSWER);
  const ovi = saveOvi(answering(path.join(libraries, `${WINDOWS ? "" : "lib"}answers.*`)), "Asks.ovi");
  const built = path.join(folders, "asks");
  build(ovi, "--output", built, "--name", "Asker");
  rmSync(libraries, { recursive: true });
  const moved = path.join(folders, "moved to another place");
  renameSync(built, moved);
  assert.ok(manifestOf(moved).files[`libraries/${libraryFile("answers")}`], "it is checked as the application's own");
  const shown = objectNamed(moved, "shown");
  setScript(moved, { lives: [{ steps: [{ when: "ended", do: "close" }] }] });
  const { said, log } = await run(moved, path.join(moved, executable("Asker")));
  assert.equal(did(log, "close")[0].shown[shown], 42, said);
});

const SYSTEM_LIBRARY = WINDOWS ? "kernel32.dll" : "libc.so.6";
test("the editor's build takes an OVI's unsaved text, and the application says its version", () => {
  const ovi = saveOvi(answering("/nowhere/lib.so"), "Edited.ovi");
  const inMemory = JSON.stringify(escribir(counting().g, CAT));
  const outputFolder = path.join(folders, "edited");
  const built = buildOvi({ ovi, files: { catalog: CAT, oviLib: "", readText: (file) => (file === ovi ? inMemory : readFileSync(file, "utf8")) }, addonLibraryFolders: [], name: "Edited", outputFolder, programsFolder: programs, panelStyle: "solder", solder: "9.9.9", version: "1.2.3.4" });
  assert.deepEqual(built, { systemLibraries: [], pathsFromDiagram: false });
  assert.deepEqual([manifestOf(outputFolder).version, manifestOf(outputFolder).solder], ["1.2.3.4", "9.9.9"]);
});

test("a library of the system is named and not brought, and one that is not there stops the build", () => {
  const output = path.join(folders, "system");
  assert.match(build(saveOvi(answering(SYSTEM_LIBRARY), "System.ovi"), "--output", output), new RegExp(`libraries of the system: ${SYSTEM_LIBRARY}`));
  assert.deepEqual(manifestOf(output).systemLibraries, [SYSTEM_LIBRARY]);
  assert.ok(!existsSync(path.join(output, "libraries")));
  const missing = path.join(folders, "missing");
  assert.throws(() => build(saveOvi(answering("/nowhere/lib.so"), "Missing.ovi"), "--output", missing), ({ status, stderr }) => status === 1 && /Missing\.ovi: the library "\/nowhere\/lib\.so" cannot be found/.test(stderr));
  assert.ok(!existsSync(missing), "nothing is written");
});

test("building again replaces what was built and leaves what else is there; a folder of something else is not touched", () => {
  const ovi = saveOvi(counting(), "Again.ovi");
  const output = path.join(folders, "again");
  build(ovi, "--output", output, "--name", "First");
  writeFileSync(path.join(output, "measurements.txt"), "the user's");
  build(ovi, "--output", output, "--name", "Second");
  assert.ok(!existsSync(path.join(output, executable("First"))));
  assert.ok(statSync(path.join(output, executable("Second"))).mode & 0o100 || WINDOWS, "it can be run");
  assert.equal(readFileSync(path.join(output, "measurements.txt"), "utf8"), "the user's");
  const other = path.join(folders, "other");
  mkdirSync(other);
  writeFileSync(path.join(other, "notes.txt"), "mine");
  assert.throws(() => build(ovi, "--output", other), ({ stderr }) => /has other files and no application/.test(stderr));
  assert.deepEqual(readdirSync(other), ["notes.txt"]);
});

test("a build that was interrupted can be made again, and is not taken for a whole one", () => {
  const output = path.join(folders, "interrupted");
  const bytes = new TextEncoder().encode("x");
  const manifest = (files) => new TextEncoder().encode(JSON.stringify({ files, programs: {} }));
  // "panel" is written as a file and then needed as a folder: the write stops there.
  const broken = new Map([["application.wasm", bytes], ["panel", bytes], ["panel/index.html", bytes], ["application.json", manifest({ "application.wasm": "", panel: "", "panel/index.html": "" })]]);
  assert.throws(() => writeApplication(output, broken, new Map()));
  assert.ok(existsSync(path.join(output, "application.json")), "it says what it may have left");
  writeApplication(output, new Map([["panel/index.html", bytes], ["application.json", manifest({ "panel/index.html": "" })]]), new Map());
  assert.deepEqual(readdirSync(output).sort(), ["application.json", "panel"]);
});

test("the old manifest cannot have the builder delete a file outside the folder", () => {
  const output = path.join(folders, "outside");
  mkdirSync(output);
  const outside = path.join(folders, "outside.txt");
  writeFileSync(outside, "kept");
  writeFileSync(path.join(output, "application.json"), JSON.stringify({ files: { "../outside.txt": "", [outside]: "" } }));
  build(saveOvi(counting(), "Outside.ovi"), "--output", output);
  assert.equal(readFileSync(outside, "utf8"), "kept");
});

/** The least a build writes: a page, a program and the manifest that names both. */
function smallBuild() {
  const bytes = new TextEncoder().encode("built");
  const manifest = new TextEncoder().encode(JSON.stringify({ files: { "panel/index.html": "" }, programs: { Oven: "" } }));
  return [new Map([["panel/index.html", bytes], ["application.json", manifest]]), new Map([["Oven", bytes]])];
}

test("a link to a folder inside the application's stops the build before it deletes or writes anything through it", () => {
  for (const manifest of [{ files: { "panel/index.html": "", "old.txt": "" } }, { files: { "old.txt": "" } }]) {
    const root = mkdtempSync(path.join(folders, "linked-folder-"));
    const [output, outside] = ["output", "outside"].map((name) => path.join(root, name));
    for (const folder of [output, outside]) mkdirSync(folder);
    writeFileSync(path.join(outside, "index.html"), "kept");
    writeFileSync(path.join(output, "old.txt"), "of the last build");
    writeFileSync(path.join(output, "application.json"), JSON.stringify(manifest));
    // A junction, which Windows lets anyone make; elsewhere the kind is ignored.
    symlinkSync(outside, path.join(output, "panel"), "junction");
    assert.throws(() => writeApplication(output, ...smallBuild()), /panel is a link to another place/);
    assert.deepEqual([readdirSync(outside), readFileSync(path.join(outside, "index.html"), "utf8")], [["index.html"], "kept"]);
    assert.ok(existsSync(path.join(output, "old.txt")), "nothing of the last build is gone");
  }
});

test("a file of the folder that is a link, or another name of a file outside, is replaced and not written through", { skip: WINDOWS && "a link to a file needs a privilege there" }, () => {
  for (const link of [symlinkSync, linkSync]) {
    const root = mkdtempSync(path.join(folders, "linked-file-"));
    const output = path.join(root, "output");
    mkdirSync(path.join(output, "panel"), { recursive: true });
    const outside = ["application.json", "Oven", "panel/index.html"].map((name) => {
      const file = path.join(root, path.basename(name));
      writeFileSync(file, JSON.stringify({ files: {} }));
      link(file, path.join(output, name));
      return file;
    });
    writeApplication(output, ...smallBuild());
    for (const file of outside) assert.equal(readFileSync(file, "utf8"), JSON.stringify({ files: {} }), file);
    assert.equal(readFileSync(path.join(output, "Oven"), "utf8"), "built");
    assert.deepEqual(readdirSync(output).sort(), ["Oven", "application.json", "panel"]);
  }
});

test("an application cannot take the name of another file of its folder", () => {
  const ovi = saveOvi(counting(), "Named.ovi");
  for (const name of ["panel", "solder-screen", "a/b", "..", ""]) assert.throws(() => build(ovi, "--output", path.join(folders, "named"), "--name", name), ({ stderr }) => /cannot be named/.test(stderr), name);
});

/** An OVI whose structure waits for what its screen does: it adds up what `number` becomes, and ends on `stop` (DT-146). */
const answeringEvents = () => onPanel(
  buildOVI(CAT, (b) => {
    b.node("number", "control");
    b.node("stop", "bool-control", { mechanical: "switch-when-pressed" });
    b.loop("loop", "while-loop");
    b.loop("events", "event-structure");
    b.inside("events", "loop");
    b.frames("events", ["number", "stop"].map((name) => ({ eventos: [{ event: "value-change", source: b.nodeName(name), lock: true }] })));
    b.shiftRegister("sum", "loop");
    b.node("zero", "const", { value: 0 });
    b.wire("zero.result", "sum.left.init");
    b.tunnel("total", "events", "out");
    b.node("data", "event-data-node", { items: ["NewVal"] }, "events", 0);
    b.node("add", "add", null, "events", 0);
    b.wire("sum.left.value", "add.a");
    b.wire("data.row-0", "add.b");
    b.wire("add.result", "total.x-0");
    b.wire("sum.left.value", "total.x-1");
    b.wire("total.y", "sum.right.value");
    b.node("pressed", "event-data-node", { items: ["NewVal"] }, "events", 1);
    b.wire("pressed.row-0", "loop:stop.stop");
    b.node("shown", "indicator");
    b.wire("sum.right.result", "shown.value");
  }), "number", "stop", "shown");

test("an application's structure gets every event of its screen, in order", async () => {
  const output = path.join(folders, "events");
  build(saveOvi(answeringEvents(), "Events.ovi"), "--output", output);
  assert.equal(manifestOf(output).hostContract, HOST_CONTRACT_VERSION);
  const [number, stop, shown] = ["number", "stop", "shown"].map((label) => objectNamed(output, label));
  const writes = [1, 10, 100, 1000].map((value) => ({ do: { write: { [number]: value } } }));
  setScript(output, { lives: [{ steps: [...writes, { do: { write: { [stop]: true } } }, { when: "ended", do: "close" }] }] });
  const { code, said, log } = await run(output, path.join(output, executable("Events")));
  assert.equal(code, 0, said);
  assert.equal(did(log, "close")[0].shown[shown], 1111, said);
});

test("an application runs with its programs replaced", async () => {
  const output = path.join(folders, "patched");
  build(saveOvi(counting(), "Patched.ovi"), "--output", output);
  const program = path.join(output, executable("Patched"));
  // Another file that does the same, as a program with a fault corrected is.
  appendFileSync(program, "patched");
  setScript(output, { lives: [{ steps: [{ when: { [objectNamed(output, "turns")]: 5 }, do: "close" }] }] });
  const { code, said, log } = await run(output, program);
  assert.deepEqual([code, log.length > 1], [0, true], said);
});

// The folder was built on 2026-12-22 (contract 7) and is not built again: if this fails, today's programs no longer run
// the applications already delivered. A new contract adds a folder of its own beside it.
test("an application delivered earlier runs on today's programs", async () => {
  for (const kept of readdirSync(path.join(RAIZ, "test/fixtures/applications"))) {
    const folder = path.join(folders, kept);
    cpSync(path.join(RAIZ, "test/fixtures/applications", kept), folder, { recursive: true });
    putFakeScreen(folder);
    const [turns, number, shown, stop] = ["turns", "number", "shown", "stop"].map((label) => objectNamed(folder, label));
    setScript(folder, { lives: [{ steps: [{ do: { write: { [number]: 7.25 } } }, { when: { [turns]: 20, [shown]: 7.25 }, do: { write: { [stop]: true } } }, { when: "ended", do: "close" }] }] });
    const { code, said, log } = await run(folder);
    assert.equal(code, 0, `${kept}: ${said}`);
    assert.deepEqual(did(log, "close")[0].ended, { how: "done" }, kept);
  }
});

// The only test with the real window. The programs are built by hand (scripts/build-application-programs.mjs), so it runs
// where they are: if it says that the contract differs, they are old.
const REAL_PROGRAMS_BUILT = existsSync(path.join(PROGRAMS_FOLDER, "components.json"));
const HAS_VIRTUAL_DISPLAY = !WINDOWS && spawnSync("which", ["xvfb-run"]).status === 0;
const HAS_KEYBOARD = !WINDOWS && ["xdotool", "xwininfo"].every((program) => spawnSync("which", [program]).status === 0);

/** Waits for `holds`, far longer than it takes even on a busy computer; whether it came. */
async function comesTrue(holds) {
  const deadline = Date.now() + 120_000;
  while (!holds() && Date.now() < deadline) await setTimeout(50);
  return holds();
}

/** Opens the application `program` on a virtual display and ends both once `check(said, display)` has looked at it. */
async function withRealWindow(program, check) {
  const { WAYLAND_DISPLAY: _, ...environment } = process.env;
  const displayFile = `${program}.display`;
  // The virtual display has no graphics card, on which WebKitGTK paints nothing with its compositing on (DT-145).
  // xvfb-run leaves a folder behind when it is ended from outside, so it makes it where the test's own go.
  const env = { ...environment, TMPDIR: folders, GDK_BACKEND: "x11", WEBKIT_DISABLE_COMPOSITING_MODE: "1", XDG_CACHE_HOME: folders, DISPLAY_FILE: displayFile };
  // Without a cookie, so that the test's own tools reach the display too.
  const application = spawn("xvfb-run", ["-a", "-s", "-screen 0 1280x900x24 -ac", "sh", "-c", 'echo "$DISPLAY" > "$DISPLAY_FILE"; exec "$0"', program], { detached: true, stdio: ["ignore", "ignore", "pipe"], env });
  let said = "";
  application.stderr.on("data", (data) => (said += data));
  try {
    assert.ok(await comesTrue(() => existsSync(displayFile) && readFileSync(displayFile, "utf8").endsWith("\n")), said);
    await check(() => said, readFileSync(displayFile, "utf8").trim());
  } finally {
    process.kill(-application.pid, "SIGTERM");
  }
}

test("the window tells the program it has opened, and the OVI runs", { skip: !REAL_PROGRAMS_BUILT || !HAS_VIRTUAL_DISPLAY }, async () => {
  const written = path.join(folders, "written by the OVI");
  const CREATE = { library: "libc.so.6", function: "creat", "calling-convention": "c", thread: "any", "return-type": { type: "numeric", "data-type": "i32" } };
  const vi = onPanel(buildOVI(CAT, (b) => {
    b.node("path", "str-const", { value: written });
    b.node("mode", "const", { value: 0o600, type: "i32" });
    b.node("call", "call-library", { ...defaultCallLibraryConfig(), ...CREATE, parameters: [{ name: "path", type: "string" }, { name: "mode", type: "numeric", "data-type": "i32", pass: "value" }] });
    b.wire("path.result", "call.arg-0-in");
    b.wire("mode.result", "call.arg-1-in");
    b.node("shown", "indicator", { type: "i32" });
    b.wire("call.return", "shown.value");
  }), "shown");
  const output = path.join(folders, "real");
  build(saveOvi(vi, "Real.ovi"), "--output", output, "--programs", PROGRAMS_FOLDER);
  await withRealWindow(path.join(output, "Real"), async (said) => assert.ok(await comesTrue(() => existsSync(written)), said()));
});

/** An OVI that asks the user with File Dialog, and one that asks before deleting the file `kept`. */
const asksForFile = () =>
  onPanel(buildOVI(CAT, (b) => {
    b.node("file", "file-dialog");
    b.node("cancelled", "bool-indicator");
    b.wire("file.cancelled", "cancelled.value");
  }), "cancelled");
const asksToDelete = (kept) =>
  onPanel(buildOVI(CAT, (b) => {
    b.node("path", "path-constant", { value: pathFromText(kept) });
    b.node("yes", "bool-const", { value: true });
    b.node("delete", "delete");
    b.node("cancelled", "bool-indicator");
    b.wire("path.result", "delete.path");
    b.wire("yes.result", "delete.confirm");
    b.wire("delete.cancelled", "cancelled.value");
  }), "cancelled");

test("the system's dialogs open over the window, and close", { skip: !REAL_PROGRAMS_BUILT || !HAS_VIRTUAL_DISPLAY || !HAS_KEYBOARD }, async () => {
  const kept = path.join(folders, "kept.txt");
  writeFileSync(kept, "kept");
  for (const [name, vi] of [["Asks a file", asksForFile()], ["Asks to delete", asksToDelete(kept)]]) {
    const output = path.join(folders, name);
    build(saveOvi(vi, `${name}.ovi`), "--output", output, "--programs", PROGRAMS_FOLDER);
    await withRealWindow(path.join(output, name), async (said, display) => {
      const xwininfo = (...options) => spawnSync("xwininfo", ["-display", display, ...options], { encoding: "utf8" }).stdout;
      const isShown = (id) => xwininfo("-id", id).includes("Map State: IsViewable");
      /** The windows a user sees: GTK has others of a few pixels, and now and then a bigger one that is not on the screen. */
      const windows = () => Array.from(xwininfo("-root", "-tree").matchAll(/(0x\w+) (.*)"Solder-screen"\)\s+\d{3,}x/g), ([, id, title]) => ({ id, title })).filter(({ id }) => isShown(id));
      const what = () => `${name}: ${JSON.stringify(windows())} ${said()}`;
      assert.ok(await comesTrue(() => windows().length === 2), what());
      // Looked for at each press: what is on the screen while the dialog opens may not be the dialog yet.
      const dialogs = () => windows().filter(({ title }) => !title.includes(`"${name}"`));
      // With no window manager on the display, nobody else gives it the keyboard.
      const pressEscape = () => dialogs().forEach(({ id }) => spawnSync("xdotool", ["windowfocus", id, "key", "Escape"], { env: { ...process.env, DISPLAY: display } }));
      // One pressed before the dialog attends to its keys is lost, so it is pressed until it closes.
      assert.ok(await comesTrue(() => windows().length === 1 || void pressEscape()), `it closes: ${what()}`);
    });
  }
  assert.equal(readFileSync(kept, "utf8"), "kept", "Escape is Cancel");
});

/** An OVI that writes the file `written` once its One Button Dialog is closed. */
const asksWithButton = (written) =>
  onPanel(buildOVI(CAT, (b) => {
    const CREATE = { library: "libc.so.6", function: "creat", "calling-convention": "c", thread: "any", "return-type": { type: "numeric", "data-type": "i32" } };
    b.node("message", "str-const", { value: "Hello" });
    b.node("dialog", "one-button-dialog");
    b.wire("message.result", "dialog.message");
    b.node("path", "str-const", { value: written });
    b.node("chosen", "select");
    b.wire("dialog.true", "chosen.s");
    b.wire("path.result", "chosen.t");
    b.wire("path.result", "chosen.f");
    b.node("mode", "const", { value: 0o600, type: "i32" });
    b.node("call", "call-library", { ...defaultCallLibraryConfig(), ...CREATE, parameters: [{ name: "path", type: "string" }, { name: "mode", type: "numeric", "data-type": "i32", pass: "value" }] });
    b.wire("chosen.result", "call.arg-0-in");
    b.wire("mode.result", "call.arg-1-in");
    b.node("shown", "indicator", { type: "i32" });
    b.wire("call.return", "shown.value");
  }), "shown");

test("a dialog of buttons over the panel keeps the keyboard after a press on its text and after Tab", { skip: !REAL_PROGRAMS_BUILT || !HAS_VIRTUAL_DISPLAY || !HAS_KEYBOARD }, async () => {
  const written = path.join(folders, "written after the dialog");
  const output = path.join(folders, "buttons");
  build(saveOvi(asksWithButton(written), "Buttons.ovi"), "--output", output, "--programs", PROGRAMS_FOLDER);
  await withRealWindow(path.join(output, "Buttons"), async (said, display) => {
    const xdotool = (...words) => spawnSync("xdotool", words, { encoding: "utf8", env: { ...process.env, DISPLAY: display } }).stdout.trim();
    // The panel's window, 640 x 480: the dialog is at its centre, 76 px high, and its message 18 px under its top.
    const window = () => xdotool("search", "--onlyvisible", "--name", "^Buttons$").split("\n")[0];
    const press = () => {
      const id = window();
      if (!id) return;
      const [, width, height] = /WIDTH=(\d+)\nHEIGHT=(\d+)/.exec(xdotool("getwindowgeometry", "--shell", id)) ?? [];
      xdotool("windowfocus", id, "mousemove", "--window", id, String(width / 2), String(height / 2 - 20), "click", "1", "key", "Tab", "key", "Return");
    };
    // What is pressed before the dialog opens is lost, so it is pressed until it closes.
    assert.ok(await comesTrue(() => existsSync(written) || void press()), said());
  });
});

test("the list of components has each once, and not where it was on the disk", () => {
  const tree = "solder-link v0.1.0 (/home/someone/solder/native/solder-link)|AGPL-3.0-only\nserde v1.0.1|MIT OR Apache-2.0\nserde v1.0.1|MIT OR Apache-2.0 (*)\ndisplaydoc v0.2.5 (proc-macro)|MIT\n";
  assert.deepEqual(componentsOf(tree), [
    { name: "displaydoc", version: "0.2.5", license: "MIT" },
    { name: "serde", version: "1.0.1", license: "MIT OR Apache-2.0" },
    { name: "solder-link", version: "0.1.0", license: "AGPL-3.0-only" },
  ]);
});

test("a program that asks for a C library newer than Ubuntu 24.04's is told apart", () => {
  assert.deepEqual(tooNewGlibc("(GLIBC_2.2.5) free\n(GLIBC_2.39) pidfd_spawnp\n"), []);
  assert.deepEqual(tooNewGlibc("(GLIBC_2.9) a\n(GLIBC_2.41) b\n(GLIBC_2.41) c\n(GLIBC_3.0) d\n"), ["2.41", "3.0"]);
});
