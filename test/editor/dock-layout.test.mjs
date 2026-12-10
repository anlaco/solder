// Solder's docked view (DT-101): the docked window's layout, its tabs, the preference and the switch.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import * as Dock from "../../editor/electron/dock-layout.mjs";
import {
  DEFAULT_SIZES,
  DIVIDERS,
  MIN_EXPLORER_WIDTH,
  MIN_MIDDLE_WIDTH,
  MIN_PANE_WIDTH,
  createSplitterDrag,
  horizontalLayout,
  resetDivider,
  resizeByDrag,
} from "../../editor/electron/dock-sizes.mjs";
import { dockBarHtml } from "../../editor/src/dock/dock-bar-view.mjs";
import { LAYOUT_ADVICE, layoutSwitchHtml, nextLayout } from "../../editor/src/project-explorer/layout-switch.mjs";

const SIZE = { width: 1200, height: 800 };
const { FRONT_PANEL: FP, BLOCK_DIAGRAM: BD } = Dock;

const { SPLITTER_THICKNESS: GAP } = Dock;

test("docked, one toolbar row across the top; under it the explorer on the left and the active OVI under its tabs", () => {
  const bounds = Dock.dockBounds(SIZE, { hasExplorer: true, split: false });
  const [left, top] = [Dock.LEFT_COLUMN_WIDTH, Dock.TOOLBAR_HEIGHT];
  const middleX = left + GAP;
  assert.deepEqual(bounds.toolbar, { x: 0, y: 0, width: 1200, height: top });
  assert.deepEqual(bounds.explorer, { x: 0, y: top, width: left, height: 800 - top });
  assert.deepEqual(bounds.tabBar, { x: middleX, y: top, width: 1200 - middleX, height: Dock.TAB_BAR_HEIGHT });
  const middle = { x: middleX, y: top + Dock.TAB_BAR_HEIGHT, width: 1200 - middleX, height: 800 - top - Dock.TAB_BAR_HEIGHT };
  assert.deepEqual([bounds[FP], bounds[BD]], [middle, middle], "unsplit, one of the two is shown in the whole middle");
});

test("Ctrl+T splits the middle: the Front Panel left, the Block Diagram right, a splitter's strip between", () => {
  const bounds = Dock.dockBounds(SIZE, { hasExplorer: true, split: true });
  const middleX = Dock.LEFT_COLUMN_WIDTH + GAP;
  assert.equal(bounds[FP].x, middleX);
  assert.equal(bounds[FP].width + GAP + bounds[BD].width, 1200 - middleX, "nothing lost, nothing overlapping");
  assert.equal(bounds[BD].x, bounds[FP].x + bounds[FP].width + GAP);
  assert.equal(bounds[FP].width, Math.round((1200 - middleX - GAP) * Dock.DEFAULT_SIZES.splitRatio), "half by default");
});

test("with no project open the middle takes the whole width; a narrow window keeps half for the middle", () => {
  assert.equal(Dock.dockBounds(SIZE, { hasExplorer: false, split: false }).explorer, null);
  assert.equal(Dock.dockBounds(SIZE, { hasExplorer: false, split: false })[FP].x, 0);
  const narrow = Dock.dockBounds({ width: 400, height: 300 }, { hasExplorer: true, split: false });
  assert.equal(narrow.explorer.width, 400 - GAP - MIN_MIDDLE_WIDTH, "the middle keeps its minimum");
  assert.equal(narrow[FP].x + narrow[FP].width, 400, "the middle still reaches the edge");
  const tiny = Dock.dockBounds({ width: 300, height: 300 }, { hasExplorer: true, split: false });
  assert.equal(tiny.explorer.width, Math.floor((300 - GAP) / 2), "too narrow for both minimums: half and half");
});

const SPLIT_OPEN = { hasExplorer: true, split: true };

test("custom sizes place the parts: the explorer's px and the split's fraction", () => {
  const sizes = { explorerWidth: 400, splitRatio: 0.25 };
  const bounds = Dock.dockBounds(SIZE, { ...SPLIT_OPEN, sizes });
  assert.equal(bounds.explorer.width, 400);
  const room = 1200 - 400 - GAP - GAP;
  assert.equal(bounds[FP].width, Math.round(room * 0.25) > 200 ? Math.round(room * 0.25) : 200);
  assert.equal(bounds.splitters.explorer.x, 400);
  assert.equal(bounds.splitters.panes.x, bounds[FP].x + bounds[FP].width);
});

test("dragged too far, the explorer keeps its minimum and the middle its own; each half keeps 200", () => {
  const tooSmall = Dock.dockBounds(SIZE, { hasExplorer: true, split: false, sizes: { explorerWidth: 10, splitRatio: 0.5 } });
  assert.equal(tooSmall.explorer.width, MIN_EXPLORER_WIDTH);
  const tooBig = Dock.dockBounds(SIZE, { hasExplorer: true, split: false, sizes: { explorerWidth: 5000, splitRatio: 0.5 } });
  assert.equal(tooBig[FP].width, MIN_MIDDLE_WIDTH, "the middle is never dragged away");
  const splitTooBig = Dock.dockBounds(SIZE, { ...SPLIT_OPEN, sizes: { explorerWidth: 5000, splitRatio: 0.5 } });
  assert.ok(splitTooBig[FP].width >= MIN_PANE_WIDTH && splitTooBig[BD].width >= MIN_PANE_WIDTH);
  for (const splitRatio of [0.001, 0.999]) {
    const bounds = Dock.dockBounds(SIZE, { ...SPLIT_OPEN, sizes: { explorerWidth: 300, splitRatio } });
    assert.ok(bounds[FP].width >= MIN_PANE_WIDTH && bounds[BD].width >= MIN_PANE_WIDTH, `ratio ${splitRatio}`);
  }
});

test("a window too small for the minimums halves what there is, and no part has a negative width", () => {
  for (const width of [50, 300, 500, 700]) {
    const bounds = Dock.dockBounds({ width, height: 300 }, { ...SPLIT_OPEN });
    const widths = [bounds.explorer.width, bounds[FP].width, bounds[BD].width];
    assert.ok(widths.every((part) => part >= 0), `width ${width}: ${widths}`);
    assert.ok(bounds[BD].x + bounds[BD].width <= Math.max(width, 0), `width ${width} not overflowed`);
  }
});

test("the split's fraction survives the window being resized", () => {
  const sizes = { explorerWidth: 300, splitRatio: 0.3 };
  const ratioIn = (width) => {
    const bounds = Dock.dockBounds({ width, height: 800 }, { ...SPLIT_OPEN, sizes });
    return bounds[FP].width / (bounds[FP].width + bounds[BD].width);
  };
  assert.ok(Math.abs(ratioIn(1600) - ratioIn(2400)) < 0.01);
});

test("a splitter exists only where there is a division: none with no project, none unsplit", () => {
  const some = (hasExplorer, split) => Dock.dockBounds(SIZE, { hasExplorer, split }).splitters;
  assert.deepEqual(Object.keys(some(true, true)).filter((key) => some(true, true)[key]), ["explorer", "panes"]);
  assert.equal(some(true, false).panes, null);
  assert.ok(some(true, false).explorer);
  assert.equal(some(false, true).explorer, null);
  assert.ok(some(false, true).panes);
  assert.deepEqual(some(false, false), { explorer: null, panes: null });
  const strip = some(true, true).explorer;
  assert.equal(strip.width, GAP, "the strip is the gap between the explorer and the middle");
  assert.equal(Dock.dockBounds(SIZE, { hasExplorer: true, split: false }).explorer.x + Dock.dockBounds(SIZE, { hasExplorer: true, split: false }).explorer.width, strip.x);
});

test("dragging a splitter: the new width is the start plus the move, held at the limits, and nothing past a limit is stored", () => {
  const frame = { width: 1200, hasExplorer: true, split: true };
  const start = horizontalLayout(1200, frame, DEFAULT_SIZES);
  assert.equal(resizeByDrag(DEFAULT_SIZES, DIVIDERS.EXPLORER, start, 80, frame).explorerWidth, 380);
  assert.equal(resizeByDrag(DEFAULT_SIZES, DIVIDERS.EXPLORER, start, -900, frame).explorerWidth, MIN_EXPLORER_WIDTH);
  const farRight = resizeByDrag(DEFAULT_SIZES, DIVIDERS.EXPLORER, start, 900, frame);
  assert.equal(horizontalLayout(1200, frame, farRight).firstPaneWidth, MIN_PANE_WIDTH, "the halves keep theirs");
  assert.ok(farRight.explorerWidth <= 1200 - GAP - (2 * MIN_PANE_WIDTH + GAP), "stored clamped, not 1200");
  const panes = resizeByDrag(DEFAULT_SIZES, DIVIDERS.PANES, start, 100, frame);
  assert.equal(horizontalLayout(1200, frame, panes).firstPaneWidth, start.firstPaneWidth + 100);
  const unsplit = { ...frame, split: false };
  assert.deepEqual(resizeByDrag(DEFAULT_SIZES, DIVIDERS.PANES, start, 100, unsplit), DEFAULT_SIZES, "no division, nothing moves");
  assert.deepEqual(resizeByDrag(DEFAULT_SIZES, DIVIDERS.EXPLORER, start, 100, { ...frame, hasExplorer: false }), DEFAULT_SIZES);
});

test("a drag measures from where the pointer was grabbed, and ends once", () => {
  const frame = { width: 1200, hasExplorer: true, split: false };
  const drag = createSplitterDrag();
  assert.equal(drag.move(500, DEFAULT_SIZES, frame), null, "no drag begun");
  drag.begin(DIVIDERS.EXPLORER, 1000, horizontalLayout(1200, frame, DEFAULT_SIZES));
  assert.equal(drag.move(1050, DEFAULT_SIZES, frame).explorerWidth, 350);
  assert.equal(drag.move(1020, DEFAULT_SIZES, frame).explorerWidth, 320, "from the start, not the last move");
  assert.equal(drag.end(), true);
  assert.equal(drag.end(), false);
  assert.equal(drag.move(1050, DEFAULT_SIZES, frame), null);
});

test("a double click puts a division back to its first size, and only that one", () => {
  const moved = { explorerWidth: 420, splitRatio: 0.7 };
  assert.deepEqual(resetDivider(moved, DIVIDERS.EXPLORER), { explorerWidth: 300, splitRatio: 0.7 });
  assert.deepEqual(resetDivider(moved, DIVIDERS.PANES), { explorerWidth: 420, splitRatio: 0.5 });
});

test("tabs: opening adds one at the end and brings it forward; closing activates the next, or the one before", () => {
  let dock = Dock.emptyDock();
  for (const id of ["a", "b", "c"]) dock = Dock.activateTab(dock, id);
  assert.deepEqual([dock.tabs, dock.active], [["a", "b", "c"], "c"]);
  dock = Dock.activateTab(dock, "a");
  assert.deepEqual([dock.tabs, dock.active], [["a", "b", "c"], "a"], "an open OVI is brought forward, not added again");
  dock = Dock.closeTab(dock, "a");
  assert.equal(dock.active, "b", "the tab after it");
  dock = Dock.closeTab(Dock.activateTab(dock, "c"), "c");
  assert.equal(dock.active, "b", "the last one closed: the one before");
  assert.equal(Dock.closeTab(dock, "b").active, null);
});

test("Ctrl+E shows the active OVI's other window; split, both are on screen", () => {
  let dock = Dock.activateTab(Dock.emptyDock(), "a");
  assert.ok(Dock.isOnScreen(dock, "a", FP) && !Dock.isOnScreen(dock, "a", BD), "a new tab shows its Front Panel");
  dock = Dock.toggleShown(dock);
  assert.ok(Dock.isOnScreen(dock, "a", BD) && !Dock.isOnScreen(dock, "a", FP));
  dock = Dock.toggleSplit(dock);
  assert.ok(Dock.isOnScreen(dock, "a", FP) && Dock.isOnScreen(dock, "a", BD));
  dock = Dock.activateTab(dock, "b");
  assert.ok(!Dock.isOnScreen(dock, "a", FP), "only the active OVI is on screen");
  assert.equal(Dock.activateTab(dock, "a").shown.a, BD, "each tab remembers which window it showed");
});

test("the preference is floating unless the file says docked, and is written back as it is read", () => {
  assert.equal(Dock.readPreferences(null).layout, Dock.LAYOUTS.FLOATING, "no file yet");
  assert.equal(Dock.readPreferences("{ not json").layout, Dock.LAYOUTS.FLOATING, "a broken file");
  assert.equal(Dock.readPreferences('{"layout":"sideways"}').layout, Dock.LAYOUTS.FLOATING);
  assert.equal(Dock.readPreferences(Dock.preferencesText({ layout: Dock.LAYOUTS.DOCKED })).layout, Dock.LAYOUTS.DOCKED);
});

test("the sizes are kept beside the layout; an old file without them reads as today's defaults", () => {
  const old = Dock.readPreferences('{"layout":"docked"}');
  assert.deepEqual(old.dockSizes, DEFAULT_SIZES);
  const dockSizes = { explorerWidth: 410, splitRatio: 0.35 };
  const again = Dock.readPreferences(Dock.preferencesText({ layout: Dock.LAYOUTS.DOCKED, dockSizes }));
  assert.deepEqual([again.layout, again.dockSizes], [Dock.LAYOUTS.DOCKED, dockSizes], "round trip loses neither");
  assert.deepEqual(Dock.readPreferences(Dock.preferencesText({ layout: Dock.LAYOUTS.FLOATING })).dockSizes, DEFAULT_SIZES, "layout alone still writes");
  for (const junk of [{ explorerWidth: "wide", splitRatio: 7 }, { explorerWidth: -5, splitRatio: 0 }, null, 12]) {
    assert.deepEqual(Dock.readPreferences(JSON.stringify({ layout: "docked", dockSizes: junk })).dockSizes, DEFAULT_SIZES, JSON.stringify(junk));
  }
});

test("the splitter's page and the drag's messages are wired from the page to the layout manager", () => {
  const read = (file) => readFileSync(new URL(`../../editor/${file}`, import.meta.url), "utf8");
  for (const message of ["splitter-begin", "splitter-drag", "splitter-end", "splitter-reset"]) {
    assert.match(read("electron/preload.cjs"), new RegExp(`"dock:${message}"`));
    assert.match(read("electron/layout-manager.mjs"), new RegExp(`"dock:${message}"`));
  }
  assert.match(read("src/dock/dock-splitter.mjs"), /screenX/, "the pointer is the screen's: the strip moves under it");
  assert.match(read("dock-splitter.html"), /dock-splitter\.mjs/);
});

test("the bar shows the FP / BD switch, the split button and one tab per OVI with its close button", () => {
  const html = dockBarHtml({ tabs: [{ id: "1", label: "main.ovi *", active: true }, { id: "2", label: "a<b>.ovi", active: false }], shown: BD, split: false });
  assert.match(html, /data-dock-kind="front-panel"[^>]*aria-pressed="false"/);
  assert.match(html, /data-dock-kind="block-diagram"[^>]*aria-pressed="true"/);
  assert.match(html, /data-dock-split[^>]*Ctrl\+T/);
  assert.equal((html.match(/data-dock-tab=/g) ?? []).length, 2);
  assert.match(html, /class="dock-tab active"[^>]*data-dock-tab="1"/);
  assert.match(html, /a&lt;b&gt;\.ovi/, "a name is escaped");
  const empty = dockBarHtml({ tabs: [], shown: null, split: false });
  assert.match(empty, /No OVI open/);
  assert.equal((empty.match(/ disabled>/g) ?? []).length, 3, "the switch and the split button wait for an OVI");
});

test("the Project Explorer's switch says it is experimental, in red, and gives the developer's advice", () => {
  const off = layoutSwitchHtml("floating");
  assert.match(off, /role="switch" aria-checked="false"/);
  assert.match(off, /class="pe-experimental">Experimental</);
  assert.ok(off.includes(`title="${LAYOUT_ADVICE}"`));
  assert.match(LAYOUT_ADVICE, /come from LabVIEW, use the floating windows; if you start from scratch, use the docked view/);
  assert.match(layoutSwitchHtml("docked"), /aria-checked="true"/);
  assert.equal(nextLayout("floating"), "docked");
  assert.equal(nextLayout("docked"), "floating");
});

test("found in the editor: what kept the docked view from starting, showing its switch or filling its bar", () => {
  const source = (file) => readFileSync(new URL(`../../editor/${file}`, import.meta.url), "utf8");
  // `screen` can only be asked once the application is ready, and the layout manager is made when main.mjs loads.
  assert.match(source("electron/layout-manager.mjs"), /bounds: dockBounds, /);
  assert.match(source("electron/dock-window.mjs"), /\.\.\.options\.bounds\(\)/);
  // LabVIEW's toolbar is wider than the explorer and clipped: the switch has a strip of its own under the tree.
  const view = source("src/project-explorer/project-explorer-view.mjs");
  assert.doesNotMatch(view, /pe-toolbar[^\n]*layoutSwitchHtml/);
  assert.match(view, /\$\{tree\(state\)\}\s*\$\{layoutSwitchHtml\(state\.layout\)\}/);
  // The bar asks for its state once it listens; a page leaving the dock is drawn again in its own window.
  assert.match(source("src/dock/dock-bar.mjs"), /layout\.requestState\(\);\n$/);
  // Electron crashed when a page's window was destroyed in the task its "Save changes?" box returned: a tick later.
  assert.match(source("electron/page-window.mjs"), /this\.emit\("closed"\);[\s\S]*setTimeout\(\(\) => \{\s*dock\?\.detach\(this\);[\s\S]*this\.frame\.destroy\(\);\s*\}, 0\);/);
  // A dialog given a page instead of a window came out as an empty box with one Ok button.
  assert.match(source("electron/main.mjs"), /const owner = dialogOwner\(primaryWindow\(open\)\);\n\s+if \(!force && !\(await canDiscard\(open, owner\)\)\)/);
  assert.doesNotMatch(source("electron/main.mjs"), /writeOVI\(open, primaryWindow\(open\)/);
  assert.match(source("electron/project-manager.mjs"), /const owner = dialogOwner\(windowOf\(entry\)\);[\s\S]{0,120}confirmDiscard\(items, owner\)/);
  assert.match(source("electron/page-window.mjs"), /addChildView\(this\.view\);\s*\/\/[^\n]*\n\s*this\.view\.setVisible\(true\)/);
});

test("an OVI page that joins before it has painted opens its tab behind the active one, which stays on screen", () => {
  let dock = Dock.activateTab(Dock.emptyDock(), "a");
  dock = Dock.openTabBehind(dock, "b");
  assert.deepEqual([dock.tabs, dock.active, dock.shown.b], [["a", "b"], "a", FP]);
  assert.equal(Dock.openTabBehind(dock, "b"), dock, "a tab already open is left as it is");
  dock = Dock.activateTab(dock, "b");
  assert.equal(dock.active, "b", "shown once painted");
  assert.equal(Dock.openTabBehind(Dock.emptyDock(), "c").active, "c", "with no tab active there is nothing else to show");
});
