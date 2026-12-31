// Maps and sets on the Block Diagram (DT-179): Functions ▸ Programming ▸ Collection, its functions with LabVIEW's sizes and terminals, and how
// Build Map and Build Set grow, as measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-31-collections.md, local
// evidence, never committed). The drawings are ours.

import assert from "node:assert/strict";
import { test } from "node:test";

import { blockForTerminal } from "../../core/model/create-on-terminal.ts";
import * as Gr from "../../core/model/graph.ts";
import { aspecto } from "../../core/model/types.ts";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as G from "../../editor/src/common/glyphs.mjs";
import { esHueco, ultimo } from "../../editor/src/common/labview-inventory.mjs";
import { celdasSubpaleta } from "../../editor/src/window/window-view.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",", undefined, "windows");
const COLLECTION = "palette.functions.programming.collection";
const [MAP, SET] = [`${COLLECTION}.map`, `${COLLECTION}.set`];
const MAP_BLOCKS = ["build-map", "insert-into-map", "remove-from-map", "look-in-map", "read-map-max-and-min-keys", "map-constant", "collection-size", "empty-collection"];
const SET_BLOCKS = ["build-set", "insert-into-set", "remove-from-set", "element-of-set", "read-set-max-and-min", "set-constant", "collection-size", "empty-collection"];
const cells = (id) => celdasSubpaleta(INV, id).sitios.filter(({ e }) => ultimo(e.id) !== "thumbtack").map(({ fila, columna, e }) => [fila + 1, columna + 1, e.etiqueta]);

test("Collection and its folders have LabVIEW's cells", () => {
  assert.deepEqual(cells(COLLECTION), [[1, 1, "Map"], [1, 2, "Set"]]);
  assert.deepEqual(cells(MAP), [
    [1, 1, "Build Map"], [1, 2, "Insert Into Map"], [1, 3, "Remove From Map"], [1, 4, "Look In Map"], [1, 5, "Read Map Max & Min Keys"],
    [2, 1, "Map Constant"], [2, 2, "Collection Size"], [2, 3, "Empty Collection?"], [2, 4, "Convert Map To Array"], [2, 5, "In Place Map Access"],
    [3, 1, "Registration Map"],
  ]);
  assert.deepEqual(cells(SET), [
    [1, 1, "Build Set"], [1, 2, "Insert Into Set"], [1, 3, "Remove From Set"], [1, 4, "Element of Set?"], [1, 5, "Read Set Max & Min"],
    [2, 1, "Set Constant"], [2, 2, "Collection Size"], [2, 3, "Empty Collection?"], [2, 4, "Convert Set To Array"],
    [3, 1, "Set Union.vim"], [3, 2, "Set Intersection.vim"], [3, 3, "Set Cartesian Product.vim"], [3, 4, "Set Difference.vim"], [3, 5, "Set Symmetric Difference.vim"],
  ]);
  for (const folder of [COLLECTION, MAP, SET]) for (const entry of INV.hijos(folder)) {
    const name = ultimo(entry.id);
    if (name === "thumbtack") continue;
    assert.ok(G.SUBPALETAS[name] || G.FUNCIONES[name], `${entry.id} has an icon`);
    assert.equal(esHueco(entry), !entry.bloque && entry.estado !== "built", `${entry.id}: what is of vi.lib is greyed`);
  }
});

const placed = (block, at = { x: 100, y: 100 }) => ED.pulsar(ED.moverA(ED.coger(ED.inicial(), block), CTX, at), CTX, { tipo: "fondo" }, at);

test("the functions and the constants are placed from their palettes", () => {
  for (const [folder, blocks] of [[MAP, MAP_BLOCKS], [SET, SET_BLOCKS]]) {
    assert.deepEqual(INV.hijos(folder).filter((entry) => entry.bloque).map((entry) => entry.bloque), blocks);
    for (const block of blocks) {
      const d = placed(block);
      assert.equal(d.g.nodos[0].tipo, block);
      assert.match(D.contenido(d, CTX, Gr.tipos(d.g, CAT)), new RegExp(`data-nodo="${d.g.nodos[0].id}"`));
    }
  }
  const functions = [...new Set([...MAP_BLOCKS, ...SET_BLOCKS])];
  assert.equal(new Set(functions.map((block) => G.FUNCIONES[block])).size, functions.length, "each has its own drawing");
});

/** The size of a lone node and its terminals from its corner: `[port, x, y]`, where the wire ends. */
function measured(block, config) {
  const node = { id: "n1", tipo: block, x: 50, y: 70, config };
  const { ancho, alto } = D.caja(node, CTX);
  return { size: [ancho, alto], terminals: D.terminales(node, CTX).map(({ puerto, x, y }) => [puerto, x - 50, y - 70]) };
}

test("the functions have LabVIEW's sizes, and their terminals its places", () => {
  const maxAndMin = (input) => ({ size: [32, 32], terminals: [[input, 0, 4], ["maximum", 32, 4], ["minimum", 32, 20]] });
  const expected = {
    "insert-into-map": { size: [32, 32], terminals: [["map", 0, 4], ["key", 0, 12], ["value", 0, 20], ["map-out", 32, 4], ["included", 32, 12], ["unchanged", 32, 20]] },
    "remove-from-map": { size: [32, 32], terminals: [["map", 0, 4], ["key", 0, 12], ["map-out", 32, 4], ["not-found", 32, 12], ["value", 32, 20]] },
    "look-in-map": { size: [32, 32], terminals: [["map", 0, 4], ["key", 0, 12], ["default-value", 0, 20], ["not-found", 32, 12], ["value", 32, 20]] },
    "read-map-max-and-min-keys": maxAndMin("map"),
    "insert-into-set": { size: [32, 32], terminals: [["set", 0, 4], ["element", 0, 12], ["set-out", 32, 4], ["included", 32, 12]] },
    "remove-from-set": { size: [32, 32], terminals: [["set", 0, 4], ["element", 0, 12], ["set-out", 32, 4], ["not-included", 32, 12]] },
    "element-of-set": { size: [32, 19], terminals: [["set", 0, 4], ["element", 0, 12], ["found", 32, 4]] },
    "read-set-max-and-min": maxAndMin("set"),
    "collection-size": { size: [32, 17], terminals: [["collection", 0, 8.5], ["size", 32, 8.5]] },
    "empty-collection": { size: [32, 17], terminals: [["collection", 0, 8.5], ["empty", 32, 8.5]] },
  };
  for (const [block, look] of Object.entries(expected)) assert.deepEqual(measured(block), look, block);
});

test("Build Map grows by a key and its value, and Build Set by an element", () => {
  assert.deepEqual(measured("build-map"), { size: [32, 17], terminals: [["key-0", 0, 4], ["value-0", 0, 12], ["map", 32, 8.5]] });
  assert.deepEqual(measured("build-map", { inputs: 3 }).size, [32, 49]);
  assert.deepEqual(measured("build-map", { inputs: 2 }).terminals.map(([port, , y]) => [port, y]), [["key-0", 4], ["value-0", 12], ["key-1", 20], ["value-1", 28], ["map", 16.5]]);
  assert.deepEqual(measured("build-set"), { size: [32, 9], terminals: [["element-0", 0, 4], ["set", 32, 4.5]] });
  assert.deepEqual(measured("build-set", { inputs: 3 }).size, [32, 25]);
});

/** Drags a handle of the lone node of `d` by `dy`. */
function dragged(d, side, dy) {
  const [node] = d.g.nodos;
  const from = { x: node.x + 16, y: node.y };
  const to = { ...from, y: from.y + dy };
  const pressed = ED.pulsar({ ...d, seleccion: [node.id] }, CTX, { tipo: "asa", nodo: node.id, lado: side }, from);
  return ED.soltar(ED.moverA(pressed, CTX, to), CTX, { tipo: "fondo" }, to).g.nodos[0];
}

test("a handle of Build Map takes it to as many rows as fit, from below and from above", () => {
  const d = placed("build-map");
  const [node] = d.g.nodos;
  const below = dragged(d, "abajo", 33);
  assert.deepEqual([below.config.inputs, below.y], [3, node.y]);
  const above = dragged(d, "arriba", -32);
  assert.deepEqual([above.config.inputs, above.y], [3, node.y - 32]);
  assert.equal(dragged(d, "abajo", -40).config?.inputs ?? 1, 1, "one row at least");
});


const [MAP_TYPE, SET_TYPE] = [{ map: { key: "string", value: "i32" } }, { set: "string" }];
const [BLUE, PINK, ORANGE] = ["#0000ff", "#ff00ff", "#ff7f00"];

/** The constant `name` as its palette gives it, at (100, 100). */
function constant(name) {
  const entry = INV.entrada(`${name === "map-constant" ? MAP : SET}.${name}`);
  const at = { x: 100, y: 100 };
  const d = ED.pulsar(ED.moverA(ED.coger(ED.inicial(), entry.bloque, entry.config), CTX, at), CTX, { tipo: "fondo" }, at);
  return { ...d, g: { ...d.g, nodos: d.g.nodos.map((node) => ({ ...node, ...at })) } };
}

test("a constant is born typed, empty, with LabVIEW's size and menu", () => {
  const looks = { "map-constant": [MAP_TYPE, [51, 66], BLUE], "set-constant": [SET_TYPE, [42, 66], PINK] };
  for (const [name, [type, size, color]] of Object.entries(looks)) {
    const d = constant(name);
    const [node] = d.g.nodos;
    assert.deepEqual(node.config.type, type);
    const { ancho, alto } = D.caja(node, CTX);
    assert.deepEqual([ancho, alto], size);
    const html = D.contenido(d, CTX, Gr.tipos(d.g, CAT));
    assert.match(html, />Size: 0</);
    assert.ok(html.includes(`stroke="${color}"`));
    const menu = D.menuDe(node, undefined, d.g, false, CAT);
    assert.equal(menu, `context.${name}`);
    const palette = name === "map-constant" ? "Map Palette" : "Set Palette";
    assert.deepEqual(INV.hijos(menu).map((entry) => entry.etiqueta), [
      "Visible Items", "Change to Control", "Change to Indicator", "Change to Array", "Make Type Def.", "Description and Tip...", palette, "Create", "Replace",
      "Data Operations", "Advanced", ...(name === "map-constant" ? ["Auto Arrange Key Value"] : []), "Properties",
    ]);
  }
});

/** `d` with `block` dropped from the palette so that it is grabbed at (x, y). */
const droppedAt = (d, block, x, y, config) => ED.pulsar(ED.moverA(ED.coger(d, block, config), CTX, { x, y }), CTX, { tipo: "fondo" }, { x, y });

test("a constant dropped on a place of a map or a set gives it its type, and goes", () => {
  const typeAfter = (name, block, x, y, config) => {
    const { g } = droppedAt(constant(name), block, x, y, config);
    return [g.nodos.length, g.nodos[0].config.type];
  };
  assert.deepEqual(typeAfter("map-constant", "const", 135, 130), [1, { map: { key: "string", value: "number" } }]);
  assert.deepEqual(typeAfter("map-constant", "bool-const", 110, 130), [1, { map: { key: "boolean", value: "i32" } }]);
  assert.deepEqual(typeAfter("set-constant", "num-const", 110, 130, { type: "i32", value: 42 }), [1, { set: "i32" }]);
  assert.deepEqual(typeAfter("set-constant", "map-constant", 110, 130, { type: MAP_TYPE }), [1, { set: MAP_TYPE }]);
  assert.deepEqual(typeAfter("set-constant", "arr-const", 110, 130, { type: { array: "void" } }), [2, SET_TYPE], "one with no type yet stays loose");
  assert.deepEqual(typeAfter("set-constant", "add", 110, 130), [2, SET_TYPE]);
  assert.deepEqual(typeAfter("set-constant", "const", 110, 110), [2, SET_TYPE], "over the count it is not inside");
});

test("a constant that was loose is dragged into its place the same", () => {
  const loose = droppedAt(constant("set-constant"), "const", 300, 300);
  const number = loose.g.nodos.find(({ tipo }) => tipo === "const");
  const from = { x: number.x + 2, y: number.y + 2 };
  const pressed = ED.pulsar(loose, CTX, { tipo: "nodo", id: number.id }, from);
  const { g } = ED.soltar(ED.moverA(pressed, CTX, { x: 112, y: 132 }), CTX, { tipo: "nodo", id: number.id }, { x: 112, y: 132 });
  assert.deepEqual(g.nodos.map(({ config }) => config.type), [{ set: "number" }]);
});

test("the wire is three rows in the colour of the element or of the value, and four for an array", () => {
  const colorOf = (type) => aspecto(type).color;
  assert.deepEqual([{ set: "i32" }, SET_TYPE, MAP_TYPE, { map: { key: "i32", value: "number" } }, { array: { set: "i32" } }].map(colorOf), [BLUE, PINK, BLUE, ORANGE, BLUE]);
  assert.deepEqual([D.wireWidth(MAP_TYPE), D.wireWidth({ array: SET_TYPE })], [3, 4]);
  /** The pixels of `row`, 8 of them, by its dashes and where they begin. */
  const pixels = (dashes, offset) => {
    const lengths = dashes.split(" ").map(Number);
    const period = lengths.reduce((sum, length) => sum + length, 0);
    return Array.from({ length: 8 }, (_, x) => {
      let rest = (x + offset) % period;
      const at = lengths.findIndex((length) => (rest -= length) < 0);
      return at % 2 ? "." : "#";
    }).join("");
  };
  const rowsOf = (type) => [...D.wireStrokes([[0, 0], [50, 0]], type).matchAll(/stroke-dasharray="([^"]+)" stroke-dashoffset="(\d+)"/g)].map(([, dashes, offset]) => pixels(dashes, Number(offset)));
  assert.deepEqual(rowsOf(MAP_TYPE), ["####.#.#", "...#...#", ".#.#####"]);
  assert.deepEqual(rowsOf({ array: SET_TYPE }), ["####.#.#", "...#...#", "...#...#", ".#.#####"]);
});

test("the terminal of a control becomes an indicator's from its menu, and back, and is drawn small without View As Icon", () => {
  const { g } = Gr.crearEnPanel(Gr.nuevo(), CAT, "map-control", 40, 40, "Map", { type: MAP_TYPE });
  const [{ id }] = g.nodos;
  const root = "context.collection-terminal";
  const pick = (d, row) => ED.orden({ ...d, menu: { raiz: root, nodo: id } }, `${root}.${row}`, CTX, INV);
  const start = { ...ED.inicial(), g };
  assert.equal(D.menuDe(g.nodos[0], undefined, g, false, CAT), root);
  const flipped = pick(start, "change-to-indicator");
  assert.equal(flipped.g.nodos[0].tipo, "map-indicator");
  const { rotulos, ocultos } = ED.variantes({ ...flipped, menu: { raiz: root, nodo: id } }, CTX, INV);
  assert.deepEqual(["find-control", "hide-control", "change-to-indicator"].map((row) => rotulos.get(`${root}.${row}`)), ["Find Indicator", "Hide Indicator", "Change to Control"]);
  assert.ok(ocultos.has(`${root}.set-palette`) && !ocultos.has(`${root}.map-palette`));
  assert.equal(pick(flipped, "change-to-indicator").g.nodos[0].tipo, "map-control");
  const small = pick(start, "view-as-icon");
  const sizeOf = (d) => { const { ancho, alto } = D.caja(d.g.nodos[0], CTX); return [ancho, alto]; };
  assert.deepEqual([sizeOf(start), sizeOf(small)], [[38, 38], [32, 16]]);
  const drawn = [start, small, flipped].map((d) => D.contenido(d, CTX, Gr.tipos(d.g, CAT)));
  assert.equal(new Set(drawn).size, 3);
  for (const html of drawn) assert.ok(html.includes(BLUE) && !html.includes("map of"), "in the colour of the value, with no word");
});

test("Create on a terminal of a function makes a constant, a control and an indicator of its type", () => {
  assert.deepEqual(blockForTerminal(MAP_TYPE, "constant"), { tipo: "map-constant", config: { type: MAP_TYPE } });
  assert.deepEqual(blockForTerminal(SET_TYPE, "control"), { tipo: "set-control", config: { type: SET_TYPE } });
  assert.deepEqual(blockForTerminal(SET_TYPE, "indicator"), { tipo: "set-indicator", config: { type: SET_TYPE } });
});
