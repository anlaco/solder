// The Global Variable in the editor (DT-116 §9): what the Block Diagram shows of it, its menus and its global's window.
// Measured in LabVIEW 2026 Q3: labview-captures/reports/2026-11-29-global-variable-behavior.md, -errors-races.md.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.mjs";
import { GLOBAL_KIND } from "../../core/model/global-variable.mjs";
import * as EL from "../../editor/src/debugging/error-list.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as GV from "../../editor/src/block-diagram/global-variable-geometry.mjs";
import { globalVariableBody, washed } from "../../editor/src/block-diagram/global-variable-view.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import { celdasSubpaleta, ventana } from "../../editor/src/window/window-view.mjs";
import { globalMenuVariant } from "../../editor/src/window/global-window.mjs";
import { CAT, INV, buildOVI, callerCatalog, leer as readJson } from "../helpers.mjs";

const INVENTORY = readJson("docs/schema/inventario-labview.json");

/** A global with one DBL control labelled "g". */
function globalG() {
  const global = buildOVI(CAT, (b) => b.node("g", "control", { value: 3 }));
  const nodos = global.g.nodos.map((node) => (node.id === global.id.g ? { ...node, label: { text: "g" } } : node));
  return { ...global, g: { ...global.g, nodos, vi: { kind: GLOBAL_KIND } } };
}

const errorRows = (ovi, catalog) =>
  EL.collect({ graph: ovi.g, catalog, resolved: Gr.tipos(ovi.g, catalog), compileErrors: [], inventory: INVENTORY, oviName: "Caller.ovi" });

test("the Error List words a Global Variable's errors as LabVIEW does, one row per node (stage 2 Q1)", () => {
  const catalog = callerCatalog({ "G.ovi": globalG() });
  const ovi = buildOVI(catalog, (b) => {
    b.node("alone", "global-variable", { global: "G.ovi", item: "g", write: true });
    b.node("gone", "global-variable", { global: "G.ovi", item: "renamed", write: false });
    b.node("shown", "indicator");
    b.wire("gone.value", "shown.value");
    b.node("missing", "global-variable", { global: "Moved.ovi", item: "g", write: false });
    b.node("shown2", "indicator");
    b.wire("missing.value", "shown2.value");
  });
  const rowsOf = (name) => errorRows(ovi, catalog).filter((row) => row.target?.node === ovi.id[name]).map((row) => row.text);
  assert.deepEqual(rowsOf("alone"), ["Global Variable 'G.ovi': This variable is not connected to anything."]);
  assert.deepEqual(rowsOf("gone"), ["Global Variable 'G.ovi': No item with this name"]);
  assert.deepEqual(rowsOf("missing"), ["Global Variable 'Moved.ovi': Global OVI is missing"]);
});

// ——— The node (reports/2026-11-30-global-variable-look.md) ———

/** A global whose controls have the labels and types of `items` ({ label: type }). */
function globalWith(items) {
  let global = buildOVI(CAT, (b) => Object.entries(items).forEach(([label, type], index) => b.node(`o${index}`, type === "boolean" ? "bool-control" : type === "string" ? "str-control" : "control", type === "boolean" || type === "string" ? {} : { type })));
  const labels = Object.keys(items);
  const nodos = global.g.nodos.map((node) => {
    const index = labels.findIndex((_, i) => global.id[`o${i}`] === node.id);
    return index < 0 ? node : { ...node, label: { text: labels[index] } };
  });
  return { ...global, g: { ...global.g, nodos, vi: { kind: GLOBAL_KIND } } };
}

const LOOK_ITEMS = { ".": "number", a: "number", Numeric: "number", "A much longer label": "number", Boolean: "boolean", String: "string", n: "u8" };
const LOOK_CAT = callerCatalog({ "LG.ovi": globalWith(LOOK_ITEMS) });
const LOOK_CTX = D.contexto(LOOK_CAT, D.glifosPorBloque(INV), ",");
const STRUCTURES = "palette.functions.programming.structures";

const nodeFor = (item, { write = true, global = "LG.ovi" } = {}) => ({ id: 1, tipo: "global-variable", x: 0, y: 0, config: { global, item, write } });
const boxOf = (node) => D.caja(node, LOOK_CTX, undefined, { nodos: [node], cables: [] });
const bodyOf = (node) => globalVariableBody(node, boxOf(node), LOOK_CAT);

test("the Global Variable is placeable from Structures and a dropped one writes, has no item and is 32 x 16", () => {
  const entry = INV.entrada(`${STRUCTURES}.global-variable`);
  assert.equal(entry.estado, "built");
  assert.equal(esHueco(entry), false);
  assert.ok(celdasSubpaleta(INV, STRUCTURES).sitios.some((site) => site.e.id === entry.id), "it is in the folder's grid");
  const dropped = ED.pulsar(ED.moverA(ED.coger(ED.inicial(), entry.bloque), LOOK_CTX, { x: 100, y: 100 }), LOOK_CTX, { tipo: "fondo" }, { x: 100, y: 100 });
  const placed = dropped.g.nodos[0];
  assert.equal(placed.tipo, "global-variable");
  assert.equal(placed.config?.item ?? null, null, "no item (stage 2 Q6)");
  assert.notEqual(placed.config?.write, false, "a writing node (stage 1 Q7)");
  const box = D.caja(placed, LOOK_CTX, undefined, dropped.g);
  assert.deepEqual([box.ancho, box.alto], [32, 16], "Q2");
  assert.ok(Math.abs(box.x + 16 - 100) <= 1 && Math.abs(box.y + 8 - 100) <= 1, "centred on the click");
});

test("the palette icon is the 32 x 18 framed picture with the arrow and a black globe, drawn anew (Q1)", async () => {
  const { FUNCIONES } = await import("../../editor/src/common/glyphs.mjs");
  const icon = FUNCIONES["global-variable"];
  assert.match(icon, /<rect x="0" y="0" width="32" height="18"[^>]*fill="#000"/);
  assert.match(icon, /<rect x="1" y="1" width="30" height="16"[^>]*fill="#f0f0f0"/);
  assert.match(icon, /<rect x="13" y="4" width="4" height="1"[^>]*fill="#000"/, "the globe's top row, columns 3 to 6 from (10, 4)");
  assert.doesNotMatch(icon, /#00ccff/, "only black and grey in the palette");
});

test("a global node is its item's width plus 27 px wide, writing or reading, and keeps it when the item or the file is gone (Q4, Q7)", () => {
  const measured = { ".": 30, a: 33, Numeric: 69, "A much longer label": 130, Boolean: 70, String: 58, n: 34 };
  for (const [item, width] of Object.entries(measured)) {
    for (const write of [true, false]) {
      const box = boxOf(nodeFor(item, { write }));
      assert.ok(Math.abs(box.ancho - width) <= 2, `"${item}" ${write ? "write" : "read"}: ${box.ancho} against ${width}`);
      assert.equal(box.alto, 16);
    }
  }
  assert.equal(boxOf(nodeFor("Numeric", { global: "Moved.ovi" })).ancho, boxOf(nodeFor("Numeric")).ancho, "a missing global keeps the width");
  assert.equal(boxOf(nodeFor("deleted")).ancho > 32, true, "a deleted item keeps its text, not '?'");
  assert.equal(boxOf(nodeFor(null)).ancho, 32);
});

test("the border, arrow and text take the item's type colour; the globe is black and cyan whatever the type (Q3, Q5)", () => {
  for (const [item, color] of [["Numeric", "#ff7f00"], ["n", "#0000ff"], ["Boolean", "#007f00"], ["String", "#ff00ff"]]) {
    const body = bodyOf(nodeFor(item));
    assert.match(body, new RegExp(`<rect x="0" y="0" width="[0-9.]+" height="16" fill="${color}"/>`), `${item}: the border`);
    assert.match(body, new RegExp(`<polygon [^>]*fill="${color}"/>`), `${item}: the arrow`);
    assert.match(body, new RegExp(`<text [^>]*fill="${color}">${item}</text>`), `${item}: the text`);
    assert.match(body, /fill="#00ccff"/, `${item}: the globe's sea`);
  }
});

test("writing, the arrow is at columns 4 to 9 and the globe at 11 to 20 with the text from 23; reading, the globe at 5 with the text from 17 and the arrow at w − 9 (Q2, Q3)", () => {
  const write = bodyOf(nodeFor("a"));
  assert.match(write, /<polygon points="4,5 4,12 10,8.5"/);
  assert.match(write, /<rect x="14" y="3" width="4" height="1" fill="#000000"\/>/, "the globe's top row at columns 3 to 6 from 11");
  assert.match(write, /<text [^>]*x="23"/);
  assert.match(write, /<rect x="1" y="1" width="[0-9.]+" height="14" fill="#ffffff"\/>/, "a 1 px border");
  const readNode = nodeFor("a", { write: false });
  const read = bodyOf(readNode);
  const width = boxOf(readNode).ancho;
  assert.match(read, new RegExp(`<polygon points="${width - 9},5 ${width - 9},12 ${width - 3},8.5"`));
  assert.match(read, /<rect x="8" y="3" width="4" height="1" fill="#000000"\/>/);
  assert.match(read, /<text [^>]*x="17"/);
  assert.match(read, /<rect x="2" y="2" width="[0-9.]+" height="12" fill="#ffffff"\/>/, "a 2 px border");
  const [writeTerminal] = GV.globalVariableTerminals(nodeFor("a"), { x: 50, y: 40, ancho: 33, alto: 16 });
  const [readTerminal] = GV.globalVariableTerminals(readNode, { x: 50, y: 40, ancho: 33, alto: 16 });
  assert.deepEqual([writeTerminal.dir, writeTerminal.x, writeTerminal.y], ["in", 50, 48], "the wire at the left edge, row 8");
  assert.deepEqual([readTerminal.dir, readTerminal.x, readTerminal.y], ["out", 83, 48], "at the right edge reading");
});

test("no item and an item the global no longer has are black; a missing global is washed 60 % toward white (Q2, Q7)", () => {
  assert.match(bodyOf(nodeFor(null)), /<text [^>]*fill="#000000">\?<\/text>/);
  const deleted = bodyOf(nodeFor("deleted"));
  assert.match(deleted, /<text [^>]*fill="#000000">deleted<\/text>/);
  assert.match(deleted, /fill="#00ccff"/, "the globe unchanged");
  assert.equal(washed("#ff7f00"), "#ffcc99", "the measured DBL border");
  assert.equal(washed("#000000"), "#999999");
  assert.equal(washed("#00ccff"), "#99ebff");
  const missing = bodyOf(nodeFor("Numeric", { global: "Moved.ovi" }));
  assert.match(missing, /fill="#99ebff"/);
  assert.doesNotMatch(missing, /fill="#00ccff"/);
  assert.match(missing, /<text [^>]*fill="#999999">Numeric<\/text>/, "the type of a missing global is not known: washed black");
});

// ——— The global's window (reports/2026-11-30-global-variable-window.md) ———

test("a global's window keeps the places of Run, Abort and Pause empty, has no Search and one corner box with the globe (Q1)", () => {
  const html = ventana(INV, "front-panel", { paleta: null }, { global: { number: 2 } });
  for (const item of ["run", "run-continuously", "abort-execution", "pause", "search"]) {
    assert.match(html, new RegExp(`data-id="window\\.front-panel\\.toolbar\\.${item}"[^>]*visibility:hidden`), item);
  }
  assert.doesNotMatch(html, /data-id="window\.front-panel\.toolbar\.align-objects"[^>]*visibility:hidden/, "Align stays");
  assert.doesNotMatch(html, /data-id="window\.front-panel\.connector-pane"/, "no connector pane");
  assert.match(html, /#00ccff/, "the globe");
  assert.match(html, />2<\/text>/, "its number");
  const standard = ventana(INV, "front-panel", { paleta: null }, {});
  assert.match(standard, /data-id="window\.front-panel\.connector-pane"/);
  assert.doesNotMatch(standard, /data-id="window\.front-panel\.toolbar\.run"[^>]*visibility:hidden/);
});

test("a global's File menu says Global Properties and its Window menu greys Show Block Diagram and the Tile rows (Q2)", () => {
  const file = globalMenuVariant("window.front-panel.menu.file");
  assert.equal(file.rotulos.get("window.front-panel.menu.file.vi-properties"), "Global Properties");
  assert.equal(file.desactivados.size, 0);
  const windowMenu = globalMenuVariant("window.front-panel.menu.window");
  assert.deepEqual([...windowMenu.desactivados].sort(), ["window.front-panel.menu.window.show-block-diagram", "window.front-panel.menu.window.tile-left-and-right", "window.front-panel.menu.window.tile-up-and-down"]);
  assert.equal(globalMenuVariant("window.front-panel.menu.edit").desactivados.size, 0);
});

test("while a caller runs, a global's Edit menu greys Make Current Values Default and keeps Reinitialize (2026-12-03 Q1, Q5)", () => {
  const edit = globalMenuVariant("window.front-panel.menu.edit", { callerRuns: true });
  assert.deepEqual([...edit.desactivados], ["window.front-panel.menu.edit.make-selected-values-default"]);
  assert.equal(globalMenuVariant("window.front-panel.menu.file", { callerRuns: true }).desactivados.size, 0);
});

// ——— Placing a saved global (window report stage 5) ———

test("Select an OVI... on a global places a writing Global Variable on its first item in creation order, not by name", async () => {
  const { placedGlobalConfig, isGlobalText } = await import("../../core/model/global-variable.mjs");
  const global = globalWith({ g: "number", arr: "number", n: "u8" });
  assert.deepEqual(placedGlobalConfig("globals/G.ovi", { g: global.g, cat: CAT }), { global: "globals/G.ovi", item: "g", write: true });
  assert.equal(placedGlobalConfig("E.ovi", { g: { ...Gr.nuevo(), vi: { kind: GLOBAL_KIND } }, cat: CAT }).item, null, "a global with no item: '?'");
  assert.equal(isGlobalText('{"solder":12,"kind":"global"}'), true);
  assert.equal(isGlobalText('{"solder":12}'), false);
  assert.equal(isGlobalText("not json"), false);
  const page = (await import("node:fs")).readFileSync(new URL("../../editor/src/window/editor-window.mjs", import.meta.url), "utf8");
  assert.match(page, /if \(isGlobalText\(texts\[absolutePath\]\)\) return carryGlobalNode/, "the page asks before taking it for a subOVI");
});

test("a Global Variable dropped with a global the hierarchy has not read asks for it once", () => {
  const g = { nodos: [{ id: 1, tipo: "global-variable", config: { global: "G.ovi" } }, { id: 2, tipo: "global-variable", config: { global: null } }, { id: 3, tipo: "subvi", config: { vi: "S.ovi" } }], cables: [] };
  assert.deepEqual(GV.unknownGlobalKeys(g, [], "/work/main.ovi", ""), ["/work/G.ovi"]);
  assert.deepEqual(GV.unknownGlobalKeys(g, ["/work/G.ovi"], "/work/main.ovi", ""), []);
});

test("a Run that uses globals gets its port to the I/O process, which holds their store (tried in the editor: it stopped with no store)", async () => {
  const { runReachesIoProcess } = await import("../../editor/src/window/run-io.mjs");
  const { compilar } = await import("../../core/compiler/compiler.mjs");
  const catalog = callerCatalog({ "G.ovi": globalG() });
  const writer = buildOVI(catalog, (b) => {
    b.node("k", "const", { value: 5 });
    b.node("w", "global-variable", { global: "G.ovi", item: "g", write: true });
    b.wire("k.result", "w.value");
  });
  assert.equal(runReachesIoProcess(compilar(writer.g, catalog)), true);
  const plain = buildOVI(CAT, (b) => b.node("k", "const", { value: 5 }));
  assert.equal(runReachesIoProcess(compilar(plain.g, CAT)), false);
  // On V8 the engine connection fills the port in (DT-126 §8); on wasmtime the session has Solder's I/O itself.
  const connection = (await import("node:fs")).readFileSync(new URL("../../editor/src/window/v8-connection.mjs", import.meta.url), "utf8");
  assert.match(connection, /const ioPort = runReachesIoProcess\(message\.compilado\) \? await instrumentIoPort\(\) : null/);
});

test("a node linked to an untitled global made for it has only the unwired row, naming its Global N (stage 2 Q1a; tried in the editor)", () => {
  const empty = { ...Gr.nuevo(), vi: { kind: GLOBAL_KIND } };
  const catalog = Gr.conSubOVIs(CAT, (path) => (path === "untitled:6" ? { key: path, g: empty, cat: CAT } : null));
  const ovi = buildOVI(catalog, (b) => b.node("alone", "global-variable", { global: "untitled:6", item: null, write: true }));
  const rows = EL.collect({ graph: ovi.g, catalog, resolved: Gr.tipos(ovi.g, catalog), compileErrors: [], inventory: INVENTORY, oviName: "U.ovi", untitledGlobalName: (key) => (key === "untitled:6" ? "Global 3" : undefined) });
  assert.deepEqual(rows.filter((row) => row.target?.node === ovi.id.alone).map((row) => row.text), ["Global Variable 'Global 3': This variable is not connected to anything."]);
});
