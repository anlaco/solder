// The variant on the Block Diagram (DT-147): its palette, its five functions, its constant, its wire and the terminals of its control and
// indicator, as measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-24-variant-look-diagram.md, local evidence, never
// committed). The drawings are ours.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import { blockForTerminal } from "../../core/model/create-on-terminal.ts";
import { aspecto } from "../../core/model/types.ts";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as G from "../../editor/src/common/glyphs.mjs";
import { esHueco, ultimo } from "../../editor/src/common/labview-inventory.mjs";
import { clic, inicial, paletaNueva } from "../../editor/src/window/window-state.mjs";
import { celdasSubpaleta, subpaletas } from "../../editor/src/window/window-view.mjs";
import { CAT, INV, buildOVI } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",", undefined, "windows");
const CLUSTERS = "palette.functions.programming.cluster-class-and-variant";
const VARIANTS = `${CLUSTERS}.variant`;
const FUNCTIONS = ["to-variant", "variant-to-data", "set-variant-attribute", "get-variant-attribute", "delete-variant-attribute"];
const PURPLE = "#7f007f";

test("the Variant palette has LabVIEW's nine cells, with the names that were measured", () => {
  const { columnas, sitios } = celdasSubpaleta(INV, VARIANTS);
  assert.equal(columnas, 3);
  assert.deepEqual(sitios.filter((s) => ultimo(s.e.id) !== "thumbtack").map((s) => [s.fila + 1, s.columna + 1, s.e.etiqueta]), [
    [1, 1, "To Variant"], [1, 2, "Variant To Data"], [1, 3, "Variant Constant"],
    [2, 1, "Flattened String To Variant"], [2, 2, "Variant To Flattened String"],
    [3, 1, "Get Variant Attribute"], [3, 2, "Set Variant Attribute"], [3, 3, "Delete Variant Attribute"],
    [4, 3, "Data Type Parsing"],
  ]);
  let state = { ...inicial(), paleta: paletaNueva("palette.functions", 40, 30) };
  const chain = [CLUSTERS, VARIANTS];
  chain.forEach((id, level) => { state = clic(state, INV, id, { x: 10, y: 20 }, level); });
  assert.deepEqual(state.paleta.cascada.map((c) => c.id), chain, "it opens inside its folder");
  assert.match(subpaletas(INV, state.paleta), /variant\.set-variant-attribute"/);
  assert.ok(G.SUBPALETAS.variant && G.SUBPALETAS["data-type-parsing"]);
  for (const slug of ["flattened-string-to-variant", "variant-to-flattened-string", "data-type-parsing"]) assert.ok(esHueco(INV.entrada(`${VARIANTS}.${slug}`)), `${slug} is greyed`);
});

const placeFromPalette = (block, at = { x: 100, y: 100 }) => {
  const d = ED.coger(ED.inicial(), block);
  return ED.pulsar(ED.moverA(d, CTX, at), CTX, { tipo: "fondo" }, at);
};

test("the variant functions and the constant are placed from the Variant palette", () => {
  for (const block of [...FUNCTIONS, "variant-constant"]) {
    const entry = INV.entrada(`${VARIANTS}.${block}`);
    assert.deepEqual([entry.estado, entry.bloque], ["built", block]);
    assert.ok(G.FUNCIONES[block] && G.CAJAS[block], `${block} has its icon and box`);
    const d = placeFromPalette(block);
    assert.equal(d.g.nodos[0].tipo, block);
    Gr.tipos(d.g, CAT); // it resolves with nothing wired
    assert.match(D.contenido(d, CTX, Gr.tipos(d.g, CAT)), new RegExp(`data-nodo="${d.g.nodos[0].id}"`));
  }
  assert.equal(new Set(FUNCTIONS.map((block) => G.FUNCIONES[block])).size, FUNCTIONS.length, "each has its own drawing");
});

/** The size of a lone node of `block` and where its terminals are, from its corner: `[label, side, x, y]`. */
function measured(block) {
  const node = { id: "n1", tipo: block, x: 50, y: 70 };
  const { ancho, alto } = D.caja(node, CTX);
  return { size: [ancho, alto], terminals: D.terminales(node, CTX).map(({ etiqueta, dir, x, y }) => [etiqueta, dir, x - 50, y - 70]) };
}

test("the functions have LabVIEW's sizes, and their terminals its places", () => {
  const error = [["error in (no error)", "in", 0, 28], ["error out", "out", 31, 28]];
  const expected = {
    "to-variant": { size: [26, 11], terminals: [["anything", "in", 0, 5.5], ["Variant", "out", 25, 5.5]] },
    "variant-to-data": { size: [32, 32], terminals: [["Variant", "in", 0, 4], ["type", "in", 12, 0], error[0], ["data", "out", 31, 4], error[1]] },
    "set-variant-attribute": { size: [32, 32], terminals: [["Variant", "in", 0, 4], ["name", "in", 0, 12], ["value", "in", 0, 20], error[0], ["Variant out", "out", 31, 4], ["replaced", "out", 31, 12], error[1]] },
    "get-variant-attribute": { size: [32, 32], terminals: [["Variant", "in", 0, 4], ["name", "in", 0, 12], ["default value (empty Variant)", "in", 0, 20], error[0], ["duplicate Variant", "out", 31, 4], ["names", "out", 31, 12], ["values", "out", 31, 20], error[1]] },
    "delete-variant-attribute": { size: [32, 32], terminals: [["Variant", "in", 0, 4], ["name (all attributes)", "in", 0, 12], error[0], ["Variant out", "out", 31, 4], ["found", "out", 31, 12], error[1]] },
  };
  for (const [block, look] of Object.entries(expected)) assert.deepEqual(measured(block), look, block);
});

test("no two terminals of a function can be hit at the same place", () => {
  for (const block of FUNCTIONS) {
    const zones = D.terminales({ id: "n1", tipo: block, x: 0, y: 0 }, CTX).map(({ zona }) => zona);
    zones.forEach((one, index) => zones.slice(index + 1).forEach((other) => {
      const apart = one.x + one.ancho <= other.x || other.x + other.ancho <= one.x || one.y + one.alto <= other.y || other.y + other.alto <= one.y;
      assert.ok(apart, `${block}: ${JSON.stringify([one, other])}`);
    }));
  }
});

test("with name wired, Get Variant Attribute's names and values are found and value", () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("name", "str-const", { value: "unit" });
    b.node("get", "get-variant-attribute");
    b.wire("name.result", "get.name");
  });
  const node = ovi.g.nodos.find(({ id }) => id === ovi.id.get);
  const outputs = (g) => D.terminales(node, CTX, null, g).filter(({ dir }) => dir === "out").map(({ etiqueta }) => etiqueta);
  assert.deepEqual(outputs(ovi.g), ["duplicate Variant", "found", "value", "error out"]);
  assert.deepEqual(outputs({ ...ovi.g, cables: [] }), ["duplicate Variant", "names", "values", "error out"]);
});

test("a variant's wire is 3 px and an array's 4, purple outside and checkered inside", () => {
  assert.deepEqual([aspecto("variant").color, D.wireWidth("variant")], [PURPLE, 3]);
  assert.deepEqual([aspecto({ array: "variant" }).color, D.wireWidth({ array: "variant" })], [PURPLE, 4]);
  const drawn = (steps) => { const { g } = buildOVI(CAT, steps); return D.contenido({ ...ED.inicial(), g }, CTX, Gr.tipos(g, CAT)); };
  const scalar = drawn((b) => { b.node("c", "variant-constant"); b.node("d", "delete-variant-attribute"); b.wire("c.result", "d.variant"); });
  assert.match(scalar, new RegExp(`stroke="${PURPLE}" stroke-width="3"[^>]*/><polyline[^>]*stroke="#fff" stroke-width="1" stroke-dasharray="1 1"`));
  const array = drawn((b) => { b.node("g", "get-variant-attribute"); b.node("s", "array-size"); b.wire("g.values", "s.array"); });
  assert.match(array, new RegExp(`stroke="${PURPLE}" stroke-width="4"`));
  assert.equal(array.match(/stroke="#fff" stroke-width="1" stroke-dasharray="1 1" stroke-dashoffset="[01]"/g).length, 2, "two inner rows, one ahead of the other");
});

test("a number wired in shows a coercion dot only where LabVIEW shows one", () => {
  const dotted = (block, port) => {
    const ovi = buildOVI(CAT, (b) => { b.node("number", "const", { value: 1 }); b.node("node", block); b.wire("number.result", `node.${port}`); });
    const [wire] = Gr.tipos(ovi.g, CAT).cables.values();
    assert.equal(wire.roto, null, `${block}.${port}`);
    return wire.coercion;
  };
  for (const block of ["set-variant-attribute", "get-variant-attribute", "delete-variant-attribute"]) assert.equal(dotted(block, "variant"), true, block);
  assert.equal(dotted("variant-indicator", "value"), true);
  for (const [block, port] of [["to-variant", "anything"], ["set-variant-attribute", "value"], ["variant-to-data", "variant"]]) assert.equal(dotted(block, port), false, `${block}.${port}`);
});

test("the constant is an empty box in the variant's colour, with the menu that was measured", () => {
  const d = placeFromPalette("variant-constant");
  const [constant] = d.g.nodos;
  const { ancho, alto } = D.caja(constant, CTX);
  assert.deepEqual([ancho, alto], [15, 20]);
  assert.match(D.contenido(d, CTX, Gr.tipos(d.g, CAT)), new RegExp(`class="constante" style="[^"]*border:1px solid ${PURPLE}"></div>`));
  assert.equal(D.menuDe(constant, undefined, d.g, false, CAT), "context.variant-constant");
  assert.deepEqual(INV.hijos("context.variant-constant").map((entry) => entry.etiqueta), [
    "Visible Items", "Change to Control", "Change to Indicator", "Change to Array", "Make Type Def.", "Description and Tip...", "Variant Palette", "Create", "Replace",
    "Data Operations", "Advanced", "Size To Text", "Show Type", "Show Data", "Properties",
  ]);
  assert.deepEqual(blockForTerminal("variant", "constant"), { tipo: "variant-constant" });
});

test("a variant control's terminal and an indicator's are drawn in its colour, as an icon and small", () => {
  for (const compacto of [false, true]) {
    const drawings = ["variant-control", "variant-indicator"].map((tipo) => {
      const node = { id: "n1", tipo, x: 0, y: 0, vista: { compacto } };
      const { ancho, alto } = D.caja(node, CTX);
      assert.deepEqual([ancho, alto], compacto ? [32, 16] : [38, 38]);
      return G.terminalVariant(tipo === "variant-control", compacto);
    });
    assert.ok(drawings.every((drawing) => drawing.includes(PURPLE)));
    assert.notEqual(drawings[0], drawings[1], "the arrow and the frame say which is which");
  }
});

test("the terminal of an array of variants says so in a tag that fits", () => {
  for (const compact of [false, true]) {
    const { g } = Gr.crearEnPanel(Gr.nuevo(), CAT, "arr-indicator", 40, 40, "Values", { type: { array: "variant" } });
    const drawn = { ...g, nodos: g.nodos.map((n) => ({ ...n, vista: { compacto: compact } })) };
    const html = D.contenido({ ...ED.inicial(), g: drawn }, CTX, Gr.tipos(drawn, CAT));
    assert.match(html, />var</);
    assert.doesNotMatch(html, />variant</);
  }
});
