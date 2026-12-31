// The references to OVIs in the editor (DT-181): their palette, look, terminals and menus, the connector that Call By Reference takes, and
// the refnum of an OVI on the panel. Measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-31-ovi-references.md, part 1,
// local evidence, never committed) unless a test says otherwise. The drawings are ours.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import * as Gr from "../../core/model/graph.ts";
import * as Q from "../../core/model/ovi-format.ts";
import { followWiredClusters } from "../../core/model/wired-clusters.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import { nodeToLink } from "../../editor/src/block-diagram/ovi-reference-menus.ts";
import * as SN from "../../editor/src/block-diagram/subovi-nodes.mjs";
import * as G from "../../editor/src/common/glyphs.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import * as Paths from "../../editor/src/common/ovi-paths.mjs";
import { typeLines } from "../../editor/src/context-help/type-lines.ts";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import { buildHierarchy } from "../../editor/src/window/hierarchy-client.mjs";
import { CAT, INV, buildOVI } from "../helpers.mjs";

const PALETTE = "palette.functions.programming.application-control";
const BLOCKS = ["open-ovi-reference", "static-ovi-reference", "close-reference", "call-by-reference"];
const BACKGROUND = { tipo: "fondo" };
const contextOf = (cat) => D.contexto(cat, D.glifosPorBloque(INV), ".", (text) => [...text].length * 6);
const CTX = contextOf(CAT);
const TEAL = "#007f7f";

// ——— Building a diagram as a user does ———

/** The controls and the indicator with their labels, which the builder does not give. */
const LABELS = { control_1: "left", control_2: "right", indicator_1: "result" };
const labelled = (g) => ({ ...g, nodos: g.nodos.map((node) => (node.name in LABELS ? { ...node, label: { text: LABELS[node.name] } } : node)) });

/** `left` op `right` = `result`, on cells 11, 5 and 3 of the pane unless `cells` says otherwise. */
const operation = (block, cells = [11, 5, 3]) => labelled(buildOVI(CAT, (b) => {
  b.node("left", "control", { type: "i32", value: 0 });
  b.node("right", "control", { type: "i32", value: 0 });
  b.node("op", block);
  b.node("result", "indicator", { type: "i32" });
  b.wire("left.result", "op.a");
  b.wire("right.result", "op.b");
  b.wire("op.result", "result.value");
  b.connector([{ name: "left", cell: cells[0] }, { name: "right", cell: cells[1] }], [{ name: "result", cell: cells[2] }]);
}).g);
const textOf = (g) => Q.aTexto(g, CAT);
const TEXTS = { "/p/add.ovi": textOf(operation("add")), "/p/subtract.ovi": textOf(operation("sub")), "/p/turned.ovi": textOf(operation("add", [5, 11, 0])) };

/** The diagram `g` of /p/main.ovi with what it calls, as the window has it. */
const inHierarchy = (g, texts = TEXTS) => buildHierarchy({ rootKey: "/p/main.ovi", rootGraph: g, texts, baseCatalog: CAT, readOVI: Q.leer });

const placedOn = (d, ctx, block, at) => ED.pulsar(ED.moverA(ED.coger(d, block), ctx, at), ctx, BACKGROUND, at);
const only = (g, block) => g.nodos.find((node) => node.tipo === block);

/** A static reference to `path` and a Call By Reference on a diagram, and the catalog that knows the OVI. */
function referenceAndCall(path = "add.ovi", strict = true, texts = TEXTS) {
  let d = placedOn(ED.inicial(), CTX, "static-ovi-reference", { x: 60, y: 100 });
  d = placedOn(d, CTX, "call-by-reference", { x: 260, y: 100 });
  const g = Gr.fijarConfig(d.g, only(d.g, "static-ovi-reference").id, { vi: path, ...(strict && { strict: true }) });
  const { catalog, errors } = inHierarchy(g, texts);
  return { d: { ...d, g }, cat: catalog, ctx: contextOf(catalog), errors, source: only(g, "static-ovi-reference").id, call: only(g, "call-by-reference").id };
}

/** As the window settles an edit. */
const settled = (d, { cat, ctx }) => ({ ...d, g: followWiredClusters(d.g, cat, ED.terminalPlacer(ctx, d.g)) });
const wired = (scene, from, fromPort, to, toPort, d = scene.d) => {
  const made = Gr.conectar(d.g, scene.cat, { nodo: from, puerto: fromPort, dir: "out" }, { nodo: to, puerto: toPort, dir: "in" });
  assert.ok(!made.motivo, made.motivo);
  return settled({ ...d, g: made.g }, scene);
};
/** The scene with the reference wired to the call. */
const withReferenceWired = (scene) => ({ ...scene, d: wired(scene, scene.source, "reference", scene.call, "reference") });
const labelsOf = (cat, g, id, dir) => cat.puertos(g.nodos.find((node) => node.id === id))[dir].map((port) => port.label);

// ——— The palette, the look and the terminals ———

test("the four are placed from Application Control", () => {
  for (const block of BLOCKS) {
    const entry = INV.entrada(`${PALETTE}.${block}`);
    assert.ok(!esHueco(entry));
    assert.equal(entry.bloque, block);
    const d = placedOn(ED.inicial(), CTX, entry.bloque, { x: 100, y: 100 });
    assert.equal(d.g.nodos[0].tipo, block);
    assert.match(D.contenido(d, CTX, Gr.tipos(d.g, CAT)), new RegExp(`data-nodo="${d.g.nodos[0].id}"`));
  }
  assert.equal(new Set(BLOCKS.map((block) => G.FUNCIONES[block])).size, BLOCKS.length, "each has its own drawing");
});

/** The size of a lone node and its terminals from its corner: [port, x, y], where the wire ends. */
function geometry(block) {
  const node = { id: "n", tipo: block, x: 0, y: 0 };
  const box = D.caja(node, CTX);
  return { size: [box.ancho, box.alto], terminals: D.terminales(node, CTX).map(({ puerto, x, y }) => [puerto, x, y]) };
}

test("the sizes and the terminals are LabVIEW's", () => {
  assert.deepEqual(geometry("static-ovi-reference"), { size: [36, 48], terminals: [["reference", 36, 24]] });
  assert.deepEqual(geometry("open-ovi-reference"), {
    size: [32, 32],
    terminals: [["application-reference", 0, 4], ["type-specifier", 12, 0], ["ovi-path", 0, 12], ["options", 0, 20], ["password", 12, 32], ["error-in", 0, 28], ["ovi-reference", 32, 4], ["error-out", 32, 28]],
  });
  assert.deepEqual(geometry("close-reference"), { size: [32, 32], terminals: [["reference", 0, 4], ["error-in", 0, 28], ["error-out", 32, 28]] });
  assert.deepEqual(geometry("call-by-reference"), { size: [43, 61], terminals: [["reference", 0, 4.5], ["error-in", 0, 13.5], ["reference-out", 43, 4.5], ["error-out", 43, 13.5]] });
});

const drawingOf = ({ d, ctx, cat }) => D.contenido(d, ctx, Gr.tipos(d.g, cat));

test("a static reference is linked to nothing, to an OVI or to one that is not there", () => {
  const unlinked = placedOn(ED.inicial(), CTX, "static-ovi-reference", { x: 100, y: 100 });
  const html = D.contenido(unlinked, CTX, Gr.tipos(unlinked.g, CAT));
  assert.match(html, new RegExp(`stroke="${TEAL}"`));
  assert.match(html, />\?<\/text>/);
  assert.equal(Gr.ejecutable(unlinked.g, CAT, Gr.tipos(unlinked.g, CAT)), false, "linked to nothing, the OVI is broken");
  const linked = referenceAndCall("add.ovi", false);
  assert.doesNotMatch(drawingOf(linked), />\?<\/text>/);
  assert.deepEqual(linked.errors, []);
  const node = linked.d.g.nodos.find(({ id }) => id === linked.source);
  assert.equal(SN.fileToOpen(node, linked.cat, "/p/main.ovi"), "/p/add.ovi", "Open Front Panel");
  assert.ok(SN.namesOVI(node));
  const missing = referenceAndCall("gone.ovi");
  assert.equal(missing.errors.length, 1);
  assert.ok(drawingOf(missing).includes(G.ICONO_OVI_FALTA.replace(/^<svg |<\/svg>$/g, "")), "the icon of an OVI that cannot be found");
});

// ——— The menus ———

const menuOn = (d, id, port = null) => ED.abrirMenu(d, D.menuDe(d.g.nodos.find((node) => node.id === id), port, d.g, false, CAT), id, 0, 0, port);

/** The rows of the open menu: each with a line before it when it has one. */
function rowsOf(d, ctx) {
  const html = D.menuContextual(INV, { ...d.menu, x: 0, y: 0 }, ED.marcados(d, ctx), ctx.medir, ED.variantes(d, ctx));
  return [...html.matchAll(/(<div class="separador-menu"[^>]*><\/div>)?<div class="item-menu([^"]*)" data-id="([^"]+)"[^>]*><span class="texto-menu"[^>]*>([^<]*)</g)].map(([, line, classes, , label]) => ({ label: line ? `| ${label}` : label, greyed: /hueco|desactivado/.test(classes) }));
}
const labels = (rows) => rows.map(({ label }) => label);
const greyed = (rows, label) => rows.find((row) => row.label.replace("| ", "") === label).greyed;
const HEAD = ["Visible Items", "Help", "Examples", "Description and Tip...", "| Add Breakpoint", "| Application Control Palette"];

test("the menus have LabVIEW's rows in its order", () => {
  const unlinked = placedOn(ED.inicial(), CTX, "static-ovi-reference", { x: 100, y: 100 });
  const bare = rowsOf(menuOn(unlinked, unlinked.g.nodos[0].id), CTX);
  assert.deepEqual(labels(bare), [...HEAD, "Create", "| Replace", "| Browse for Path...", "| Strictly Typed OVI Reference", "Open Front Panel", "| Remove and Rewire", "| Properties"]);
  assert.ok(greyed(bare, "Strictly Typed OVI Reference") && greyed(bare, "Open Front Panel") && !greyed(bare, "Browse for Path..."));
  const { d, ctx, source, call } = withReferenceWired(referenceAndCall());
  const linked = rowsOf(menuOn(d, source), ctx);
  assert.deepEqual(labels(linked), [...HEAD, "Create", "| Replace", "| Browse for Path...", "| Strictly Typed OVI Reference", "Open Front Panel", "Show OVI Hierarchy", "| Remove and Rewire", "| Properties"]);
  assert.ok(!greyed(linked, "Strictly Typed OVI Reference") && !greyed(linked, "Open Front Panel"));
  const called = rowsOf(menuOn(d, call), ctx);
  assert.deepEqual(labels(called), [...HEAD, "Create", "| Replace", "| Adapt to Reference Input", "OVI Server", "| Call Setup...", "| Remove and Rewire", "| Properties"]);
  assert.ok(greyed(called, "Adapt to Reference Input"));
  const open = placedOn(ED.inicial(), CTX, "open-ovi-reference", { x: 100, y: 100 });
  assert.deepEqual(labels(rowsOf(menuOn(open, open.g.nodos[0].id), CTX)), [...HEAD, "Replace", "| Remove and Rewire", "Create", "| Properties"]);
});

test("Browse for Path is the window's, on the static reference only", () => {
  const { d, source, call } = referenceAndCall();
  assert.equal(nodeToLink(menuOn(d, source), "context.static-ovi-reference.browse-for-path"), source);
  assert.equal(nodeToLink(menuOn(d, source), "context.static-ovi-reference.open-front-panel"), null);
  assert.equal(nodeToLink(menuOn(d, call), "context.static-ovi-reference.browse-for-path"), null);
});

const STRICT_ROW = "context.static-ovi-reference.strictly-typed-ovi-reference";

test("Strictly Typed gives the reference the connector of its OVI and takes it away", () => {
  const { d, cat, ctx, source } = referenceAndCall("add.ovi", false);
  const typeIn = (state) => Gr.tipos(state.g, cat).salidas.get(`${source}.reference`);
  const star = /<polygon[^>]*fill="#ff6633"/;
  assert.deepEqual(typeIn(d), { refnum: "OVI" });
  assert.doesNotMatch(D.contenido(d, ctx, Gr.tipos(d.g, cat)), star);
  const strict = ED.orden(menuOn(d, source), STRICT_ROW, ctx);
  assert.deepEqual(typeIn(strict).connector.terminals.map(({ label, dir, cell }) => [label, dir, cell]), [["left", "in", 11], ["right", "in", 5], ["result", "out", 3]]);
  assert.match(D.contenido(strict, ctx, Gr.tipos(strict.g, cat)), star);
  assert.ok(ED.marcados(menuOn(strict, source), ctx).has(STRICT_ROW));
  const back = ED.orden(menuOn(strict, source), STRICT_ROW, ctx);
  assert.deepEqual(back.g, d.g, "as it was");
});

// ——— Call By Reference ———

test("Call By Reference takes the terminals of the strict reference wired to it", () => {
  const scene = withReferenceWired(referenceAndCall());
  const { d, cat, ctx, call } = scene;
  assert.deepEqual(labelsOf(cat, d.g, call, "in"), ["reference", "error in (no error)", "left", "right"]);
  assert.deepEqual(labelsOf(cat, d.g, call, "out"), ["reference out", "error out", "result"]);
  const node = d.g.nodos.find(({ id }) => id === call);
  const at = Object.fromEntries(D.terminales(node, ctx).map(({ puerto, x, y, lado }) => [puerto, [x - node.x, y - node.y, lado]]));
  // The pane starts at (5, 23): cell 11 is its top left corner, 3 its top right one and 5 the top of one of its middle columns.
  assert.deepEqual([at["terminal-0"], at["terminal-1"], at["terminal-2"]], [[0, 27, undefined], [25, 0, "top"], [43, 27, undefined]]);
  // Its terminals do not go when its wire does (DT-181).
  const unwired = settled({ ...d, g: { ...d.g, cables: [] } }, scene);
  assert.deepEqual(labelsOf(cat, unwired.g, call, "in").slice(2), ["left", "right"]);
});

test("a reference that is not strict breaks the wire, and the call keeps what it had", () => {
  const scene = withReferenceWired(referenceAndCall());
  const loose = settled(ED.orden(menuOn(scene.d, scene.source), STRICT_ROW, scene.ctx), scene);
  const [wire] = loose.g.cables;
  assert.match(Gr.tipos(loose.g, scene.cat).cables.get(wire.id).roto, /must be a strict OVI reference/);
  assert.deepEqual(labelsOf(scene.cat, loose.g, scene.call, "in").slice(2), ["left", "right"]);
});

/** The scene with a constant wired to `left` and another to `right`. */
function withInputsWired(scene) {
  let { d } = scene;
  for (const [index, y] of [[0, 200], [1, 240]]) {
    d = placedOn(d, scene.ctx, "num-const", { x: 60, y });
    const { id } = d.g.nodos.at(-1);
    d = { ...d, g: Gr.fijarConfig(d.g, id, { type: "i32", value: 7 - 2 * index }) };
    d = wired(scene, id, "result", scene.call, `terminal-${index}`, d);
  }
  return { ...scene, d };
}

/** The scene after its reference is linked to another OVI. */
function relinked(scene, path) {
  const g = Gr.fijarConfig(scene.d.g, scene.source, { vi: path });
  const { catalog } = inHierarchy(g);
  return { ...scene, cat: catalog, d: settled({ ...scene.d, g }, { ...scene, cat: catalog }) };
}
const endsOf = ({ d, call }) => d.g.cables.filter(({ a }) => a.nodo === call && a.puerto !== "reference").map(({ a }) => a.puerto);

test("a wire stays on its cell when the connector changes, and is left with a loose end when the cell has nothing (ours: not measured)", () => {
  const scene = withInputsWired(withReferenceWired(referenceAndCall()));
  assert.deepEqual(endsOf(relinked(scene, "subtract.ovi")), ["terminal-0", "terminal-1"]);
  // In turned.ovi `left` is on cell 5 and `right` on cell 11: what was wired to cell 11 is the second terminal now.
  assert.deepEqual(endsOf(relinked(scene, "turned.ovi")), ["terminal-1", "terminal-0"]);
  const onlyLeft = { ...TEXTS, "/p/add.ovi": textOf(buildOVI(CAT, (b) => {
    b.node("left", "control", { type: "i32", value: 0 });
    b.connector([{ name: "left", cell: 11 }], []);
  }).g) };
  const { catalog } = inHierarchy(scene.d.g, onlyLeft);
  const fewer = { ...scene, cat: catalog, d: settled(scene.d, { ...scene, cat: catalog }) };
  assert.deepEqual(endsOf(fewer), ["terminal-0"]);
  const loose = fewer.d.g.cables.filter(({ a }) => a.suelto);
  assert.equal(loose.length, 1);
  const lost = D.terminales(scene.d.g.nodos.find(({ id }) => id === scene.call), scene.ctx).find(({ puerto }) => puerto === "terminal-1");
  assert.deepEqual(loose[0].a.suelto, [lost.x, lost.y], "where the terminal was");
});

test("Create makes what fits the reference, with its strict type", () => {
  const { d, cat, ctx, source, call } = withReferenceWired(referenceAndCall());
  const made = (id, port, kind) => {
    const root = D.menuDe(d.g.nodos.find((node) => node.id === id), port, d.g, false, cat);
    const after = ED.orden(menuOn(d, id, port), `${root}.create.${kind}`, ctx);
    return { after, node: after.g.nodos.find((node) => !d.g.nodos.some((old) => old.id === node.id)) };
  };
  const strict = Gr.tipos(d.g, cat).salidas.get(`${source}.reference`);
  const indicator = made(source, null, "indicator");
  assert.deepEqual([indicator.node.tipo, indicator.node.config.type], ["refnum-indicator", strict]);
  assert.ok(indicator.after.g.cables.some(({ a }) => a.nodo === indicator.node.id), "on the body too: the whole box is the terminal");
  assert.deepEqual([made(source, "reference", "constant").node.tipo, made(source, "reference", "constant").node.config.type], ["refnum-constant", strict]);
  assert.equal(made(call, "terminal-0", "constant").node.tipo, "num-const");
});

// ——— The refnum on the panel and the help ———

test("the refnum of an OVI on the panel is a page with its connector, or with an icon", () => {
  const { d, cat, source } = referenceAndCall();
  const strict = Gr.tipos(d.g, cat).salidas.get(`${source}.reference`);
  const entry = INV.entrada("palette.controls.modern.refnum.ovi-refnum");
  assert.deepEqual([entry.bloque, entry.config], ["refnum-control", { type: { refnum: "OVI" } }]);
  const drawn = (type) => {
    const panel = Gr.crearEnPanel(Gr.nuevo(), CAT, "refnum-control", 10, 30, "OVI Refnum", { type });
    const box = P.cajaObjeto("refnum-control", 0, 0, { type });
    assert.deepEqual([box.ancho, box.alto], [36, 48]);
    return { panel: P.contenido(P.inicial(panel.g), CTX), diagram: D.contenido({ ...ED.inicial(), g: panel.g }, CTX, Gr.tipos(panel.g, CAT)) };
  };
  const pane = G.strictReferencePane(strict).replace(/^<svg /, "");
  for (const html of Object.values(drawn(strict))) assert.ok(html.includes(pane));
  for (const html of Object.values(drawn({ refnum: "OVI" }))) assert.ok(html.includes(G.iconoOVI().replace(/^<svg /, "")));
});

test("Context Help names the reference and lists the terminals of a strict one, those with nothing too", () => {
  const { d, cat, source } = referenceAndCall();
  const strict = Gr.tipos(d.g, cat).salidas.get(`${source}.reference`);
  assert.deepEqual(typeLines({ refnum: "OVI" }).map(({ type }) => type), ["(Generic OVI Reference)"]);
  const lines = typeLines(strict);
  assert.deepEqual(lines.slice(0, 2).map(({ depth, type }) => [depth, type]), [[0, "(Strictly typed OVI Reference)"], [1, "(function)"]]);
  assert.equal(lines.length, 2 + 12, "a line for each terminal of the pattern");
  assert.deepEqual(lines.slice(2).map(({ name }) => name), ["", "", "", "result", "", "right", "", "", "", "", "", "left"]);
});

// ——— From the diagram to the Run ———

test("what is drawn with them is saved, read, compiled and run", async () => {
  const scene = withInputsWired(withReferenceWired(referenceAndCall("subtract.ovi")));
  const { d, cat, ctx, call } = scene;
  const after = ED.orden(menuOn(d, call, "terminal-2"), "context.call-by-reference.create.indicator", ctx);
  const text = Q.aTexto(after.g, cat);
  assert.deepEqual(Paths.subOVIPathsInFile(JSON.parse(text)), ["subtract.ovi"], "its file is read with the OVI's");
  const opened = buildHierarchy({ rootKey: "/p/main.ovi", rootText: text, texts: TEXTS, baseCatalog: CAT, readOVI: Q.leer });
  assert.deepEqual(opened.errors, []);
  assert.ok(Gr.ejecutable(opened.graph, opened.catalog, Gr.tipos(opened.graph, opened.catalog)));
  assert.deepEqual(followWiredClusters(opened.graph, opened.catalog), opened.graph, "opening it changes nothing");
  const results = await ejecutar(compilar(opened.graph, opened.catalog));
  const indicator = opened.graph.nodos.find(({ tipo }) => tipo === "indicator");
  assert.equal(results[indicator.id], 7 - 5);
});
