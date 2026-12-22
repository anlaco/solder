// `solder build` (DT-145 step 6): the folder it writes runs by itself, wherever it is taken, and goes on running with
// newer programs. Solder's programs are the debug ones and the screen is one with no window (fake-screen.mjs).

import assert from "node:assert/strict";
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { after, before, test } from "node:test";

import { defaultCallLibraryConfig } from "../../core/model/call-library.ts";
import { escribir } from "../../core/model/ovi-format.ts";
import { componentsOf } from "../../scripts/build-application-programs.mjs";
import { CAT, RAIZ, buildOVI } from "../helpers.mjs";
import { LIBRARY_HOST, PROGRAM, WINDOWS, buildPrograms, compileLibrary, counting, did, folders, onPanel, putFakeScreen, removeFolders, run, setScript } from "./application-harness.mjs";

const MEMORY_BRIDGE = "memory-bridge/libsolder_memory_bridge.so";
const programs = path.join(folders, "programs");

before(() => {
  buildPrograms();
  if (WINDOWS) return;
  mkdirSync(path.join(programs, "memory-bridge"), { recursive: true });
  copyFileSync(PROGRAM, path.join(programs, "solder-run"));
  copyFileSync(LIBRARY_HOST, path.join(programs, "solder-library-host"));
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

test("an OVI becomes a folder that runs, beside it and with its name", { skip: WINDOWS }, async () => {
  const ovi = saveOvi(counting(), "My Counter.ovi");
  build(ovi);
  const folder = path.join(path.dirname(ovi), "builds", "My Counter");
  assert.deepEqual(readdirSync(folder).sort(), ["My Counter", "application.json", "application.wasm", "components.json", "panel", "solder-screen"], "with nothing for libraries it does not call");
  assert.ok(existsSync(path.join(folder, "panel/index.html")));
  const [turns, stop] = ["turns", "stop"].map((label) => objectNamed(folder, label));
  setScript(folder, { lives: [{ steps: [{ when: { [turns]: 20 }, do: { write: { [stop]: true } } }, { when: "ended", do: "close" }] }] });
  const { code, said, log } = await run(folder, path.join(folder, "My Counter"));
  assert.equal(code, 0, said);
  assert.deepEqual(did(log, "close")[0].ended, { how: "done" });
});

test("a library named by its path goes in the folder, which runs elsewhere with the first one gone", { skip: WINDOWS }, async () => {
  const libraries = path.join(folders, "the libraries");
  compileLibrary(libraries, "answers", ANSWER);
  const ovi = saveOvi(answering(path.join(libraries, "libanswers.*")), "Asks.ovi");
  const built = path.join(folders, "asks");
  build(ovi, "--output", built, "--name", "Asker");
  rmSync(libraries, { recursive: true });
  const moved = path.join(folders, "moved to another place");
  renameSync(built, moved);
  assert.ok(manifestOf(moved).files["libraries/libanswers.so"], "it is checked as the application's own");
  const shown = objectNamed(moved, "shown");
  setScript(moved, { lives: [{ steps: [{ when: "ended", do: "close" }] }] });
  const { said, log } = await run(moved, path.join(moved, "Asker"));
  assert.equal(did(log, "close")[0].shown[shown], 42, said);
});

test("a library of the system is named and not brought, and one that is not there stops the build", { skip: WINDOWS }, () => {
  const output = path.join(folders, "system");
  assert.match(build(saveOvi(answering("libc.so.6"), "System.ovi"), "--output", output), /libraries of the system: libc\.so\.6/);
  assert.deepEqual(manifestOf(output).systemLibraries, ["libc.so.6"]);
  assert.ok(!existsSync(path.join(output, "libraries")));
  const missing = path.join(folders, "missing");
  assert.throws(() => build(saveOvi(answering("/nowhere/lib.so"), "Missing.ovi"), "--output", missing), ({ status, stderr }) => status === 1 && /Missing\.ovi: the library "\/nowhere\/lib\.so" cannot be found/.test(stderr));
  assert.ok(!existsSync(missing), "nothing is written");
});

test("building again replaces what was built and leaves what else is there; a folder of something else is not touched", { skip: WINDOWS }, () => {
  const ovi = saveOvi(counting(), "Again.ovi");
  const output = path.join(folders, "again");
  build(ovi, "--output", output, "--name", "First");
  writeFileSync(path.join(output, "measurements.txt"), "the user's");
  build(ovi, "--output", output, "--name", "Second");
  assert.ok(!existsSync(path.join(output, "First")));
  assert.ok(statSync(path.join(output, "Second")).mode & 0o100, "it can be run");
  assert.equal(readFileSync(path.join(output, "measurements.txt"), "utf8"), "the user's");
  const other = path.join(folders, "other");
  mkdirSync(other);
  writeFileSync(path.join(other, "notes.txt"), "mine");
  assert.throws(() => build(ovi, "--output", other), ({ stderr }) => /has other files and no application/.test(stderr));
  assert.deepEqual(readdirSync(other), ["notes.txt"]);
});

test("the old manifest cannot have the builder delete a file outside the folder", { skip: WINDOWS }, () => {
  const output = path.join(folders, "outside");
  mkdirSync(output);
  const outside = path.join(folders, "outside.txt");
  writeFileSync(outside, "kept");
  writeFileSync(path.join(output, "application.json"), JSON.stringify({ files: { "../outside.txt": "", [outside]: "" } }));
  build(saveOvi(counting(), "Outside.ovi"), "--output", output);
  assert.equal(readFileSync(outside, "utf8"), "kept");
});

test("an application cannot take the name of another file of its folder", { skip: WINDOWS }, () => {
  const ovi = saveOvi(counting(), "Named.ovi");
  for (const name of ["panel", "solder-screen", "a/b", ""]) assert.throws(() => build(ovi, "--output", path.join(folders, "named"), "--name", name), ({ stderr }) => /cannot be named/.test(stderr), name);
});

test("an application runs with its programs replaced", { skip: WINDOWS }, async () => {
  const output = path.join(folders, "patched");
  build(saveOvi(counting(), "Patched.ovi"), "--output", output);
  const program = path.join(output, "Patched");
  // Another file that does the same, as a program with a fault corrected is.
  appendFileSync(program, "patched");
  setScript(output, { lives: [{ steps: [{ when: { [objectNamed(output, "turns")]: 5 }, do: "close" }] }] });
  const { code, said, log } = await run(output, program);
  assert.deepEqual([code, log.length > 1], [0, true], said);
});

// The folder was built on 2026-12-22 (contract 7) and is not built again: if this fails, today's programs no longer run
// the applications already delivered. A new contract adds a folder of its own beside it.
test("an application delivered earlier runs on today's programs", { skip: WINDOWS }, async () => {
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

test("the list of components has each once, and not where it was on the disk", () => {
  const tree = "solder-link v0.1.0 (/home/someone/solder/native/solder-link)|AGPL-3.0-only\nserde v1.0.1|MIT OR Apache-2.0\nserde v1.0.1|MIT OR Apache-2.0 (*)\ndisplaydoc v0.2.5 (proc-macro)|MIT\n";
  assert.deepEqual(componentsOf(tree), [
    { name: "displaydoc", version: "0.2.5", license: "MIT" },
    { name: "serde", version: "1.0.1", license: "MIT OR Apache-2.0" },
    { name: "solder-link", version: "0.1.0", license: "AGPL-3.0-only" },
  ]);
});
