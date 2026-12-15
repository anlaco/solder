// Every window of the editor stays on Solder's own pages (DT-133 §4): a frame that would navigate or be redirected
// elsewhere is stopped, and no page opens a window. Checked here over stand-ins for Electron's app and web contents;
// that Electron fires them was tried in the running editor on 2026-12-15 (DT-133's verification): unguarded, a script
// took the Getting Started window to https://example.com/ with `window.solder` in its reach and `window.open` opened a
// window; guarded, neither.

import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { guardEveryPage, guardNavigation, isEditorPage } from "../../editor/electron/navigation-guard.mjs";

/** A stand-in for a web contents: it emits Electron's events and keeps the window-open handler it is given. */
function fakeContents() {
  const contents = new EventEmitter();
  contents.setWindowOpenHandler = (handler) => {
    contents.windowOpenHandler = handler;
  };
  return contents;
}

/** Emits `eventName` for `url` as Electron does, and says whether a listener cancelled it. */
function navigate(contents, eventName, url) {
  let cancelled = false;
  contents.emit(eventName, { url, preventDefault: () => (cancelled = true) });
  return cancelled;
}

const guarded = () => {
  const contents = fakeContents();
  const refused = [];
  guardNavigation(contents, { warn: (message) => refused.push(message) });
  return { contents, refused };
};

const OUTSIDE_PAGES = [
  "https://example.com/",
  "http://localhost:8080/index.html",
  "file:///home/someone/page.html",
  "data:text/html,<script>solder</script>",
  "javascript:alert(1)",
  "about:blank",
  "solder://other/index.html",
  "solder://editor.example.com/index.html",
  "not a url",
];

test("the editor's own pages are its pages, whatever the path, query or fragment", () => {
  for (const url of ["solder://editor/", "solder://editor/index.html", "solder://editor/core/compiler/x.mjs", "solder://editor/dock-splitter.html#left", "solder://editor/getting-started.html?page=2"]) {
    assert.equal(isEditorPage(url), true, url);
  }
});

test("any other address is not one of the editor's pages", () => {
  for (const url of [...OUTSIDE_PAGES, undefined, null, ""]) assert.equal(isEditorPage(url), false, String(url));
});

test("a frame that goes to another of the editor's pages is let through, without a word", () => {
  const { contents, refused } = guarded();
  assert.equal(navigate(contents, "will-frame-navigate", "solder://editor/new-dialog.html"), false);
  assert.equal(navigate(contents, "will-redirect", "solder://editor/index.html"), false);
  assert.deepEqual(refused, []);
});

test("a frame that would leave the editor's pages is stopped, and the address is told", () => {
  for (const url of OUTSIDE_PAGES) {
    const { contents, refused } = guarded();
    assert.equal(navigate(contents, "will-frame-navigate", url), true, url);
    assert.match(refused[0], /Navigation outside Solder's pages refused/);
    assert.ok(refused[0].endsWith(url));
  }
});

test("a redirect away from the editor's pages is stopped too", () => {
  const { contents } = guarded();
  assert.equal(navigate(contents, "will-redirect", "https://example.com/"), true);
});

test("no page opens a window, not even one of the editor's own pages", () => {
  for (const url of ["https://example.com/", "solder://editor/index.html"]) {
    const { contents, refused } = guarded();
    assert.deepEqual(contents.windowOpenHandler({ url }), { action: "deny" });
    assert.match(refused[0], /A window opened by a page refused/);
  }
});

test("every web contents the application creates is guarded", () => {
  const app = new EventEmitter();
  guardEveryPage(app, { warn: () => {} });
  const contents = fakeContents();
  app.emit("web-contents-created", {}, contents);
  assert.equal(navigate(contents, "will-frame-navigate", "https://example.com/"), true);
  assert.deepEqual(contents.windowOpenHandler({ url: "https://example.com/" }), { action: "deny" });
});

test("the editor's main process guards every page before it opens its first window", () => {
  const main = readFileSync(new URL("../../editor/electron/main.mjs", import.meta.url), "utf8");
  const guard = main.indexOf("\nguardEveryPage(app);");
  assert.ok(guard > 0, "main.mjs calls guardEveryPage(app) at the top level");
  assert.ok(guard < main.indexOf("app.whenReady()"), "before the application is ready, so before any window");
});
