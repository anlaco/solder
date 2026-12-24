// The nine palettes of special functions (DT-153), as measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-24-special-functions-look.md §1 to §3).

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { SPECIAL_FUNCTIONS } from "../../core/compiler/nodes/special-math.ts";
import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import * as Gr from "../../core/model/graph.ts";
import { leer } from "../../core/model/ovi-format.ts";
import { cellRect, connectorTerminals } from "../../core/model/connector.ts";
import { automaticChoice, readPolymorphic, renamedByCell } from "../../core/model/polymorphic.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as G from "../../editor/src/common/glyphs.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import { celdasSubpaleta } from "../../editor/src/window/window-view.mjs";
import { CAT, INV, RAIZ } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",");
const ROOT = "palette.functions.mathematics.elementary-and-special-functions";
const FOLDERS = ["gating-functions", "discrete-math", "bessel-functions", "gamma-functions", "hypergeometric-functions", "elliptic-integrals", "exponential-integrals", "error-functions", "elliptic-and-parabolic-functions"];
const entriesOf = (folder) => INV.hijos(`${ROOT}.${folder}`);
/** The names of a palette, row by row. */
const rowsOf = (folder) => {
  const rows = [];
  for (const { e, fila } of celdasSubpaleta(INV, `${ROOT}.${folder}`).sitios) (rows[fila] ??= []).push(e.etiqueta);
  return rows;
};

test("the nine palettes are LabVIEW's, in its places", () => {
  assert.deepEqual(INV.hijos(ROOT).slice(3).map(({ id }) => id.split(".").at(-1)), FOLDERS);
  assert.deepEqual(FOLDERS.map((folder) => rowsOf(folder).map((row) => row.length)), [[3], [5, 2, 2], [3, 2, 3, 2, 2], [4, 4], [3], [2], [3, 3], [3, 2, 2], [2]]);
  assert.deepEqual(rowsOf("discrete-math")[1], ["Permute", "Binomial Coefficient"]);
  assert.deepEqual(rowsOf("bessel-functions")[2], ["Spherical Bessel Function jn", "Spherical Bessel Function yn", "Spherical Hankel Function hn"]);
  assert.deepEqual(rowsOf("gamma-functions")[0], ["Factorial", "(Incomplete) Gamma Function", "Stirling's Formula", "(Incomplete) Beta Function"]);
  const greyed = FOLDERS.flatMap(entriesOf).filter(esHueco).map(({ etiqueta }) => etiqueta);
  assert.deepEqual(greyed, ["(Riemann) Zeta Function", "Hankel Function Hv", "Spherical Hankel Function hn", "Kelvin Functions be", "Kelvin Functions ke"], "those whose value is a complex number");
});

/** The middle of each terminal from the top of the node, inputs and outputs, where the usual 8 and 24 are not it. */
const HEIGHTS = {
  "spike-function": [[16], [16]], "square-function": [[16], [16]], "step-function": [[16], [16]], gcd: [[8, 24], [16]], lcm: [[8, 24], [16]], permute: [[8, 24], [16]],
  "prime-factor": [[4], [4]], "check-prime": [[4], [4]], "airy-functions": [[4], [4, 12]], "gauss-function": [[4, 12, 20, 28], [4]], "jacobian-elliptic-functions": [[4, 12], [4, 12, 20, 28]],
};

test("every function goes on the diagram with its terminals where LabVIEW has them", () => {
  const blocks = FOLDERS.flatMap(entriesOf).map(({ bloque }) => bloque).filter((block) => block && block !== "subvi");
  const instances = Object.keys(SPECIAL_FUNCTIONS).filter((block) => !blocks.includes(block));
  assert.deepEqual([blocks.length, new Set(blocks).size, instances.length], [43, 42, 8], "Factorial is in two palettes, and eight are the instances of the polymorphic ones");
  for (const block of blocks) {
    const { g } = Gr.crearNodo(Gr.nuevo(), CAT, block, 100, 100);
    const [node] = g.nodos;
    const { ancho, alto } = D.caja(node, CTX);
    assert.deepEqual([ancho, alto], [32, 32], block);
    assert.ok(G.FUNCIONES[block], `${block} has an icon`);
    const terminals = D.terminales(node, CTX);
    const heights = ["in", "out"].map((dir) => terminals.filter((terminal) => terminal.dir === dir).map((terminal) => terminal.y - 100));
    if (block === "kummer-function" || block === "tricomi-function") assert.deepEqual(heights.map((side) => side.map(Math.round)), [[5, 16, 27], [5]]);
    else assert.deepEqual(heights, HEIGHTS[block] ?? [[8, 24].slice(0, heights[0].length), [8, 24].slice(0, heights[1].length)], block);
  }
  assert.deepEqual(CAT.puertos({ tipo: "jacobian-elliptic-functions" }).out.map(({ label }) => label), ["cn", "dn", "sn", "phi"]);
  assert.deepEqual(CAT.puertos({ tipo: "fresnel-integrals" }).out.map(({ label }) => label), ["C(x)", "S(x)"]);
});

const libraryText = (file) => readFileSync(path.join(RAIZ, "ovi.lib", "gmath", file), "utf8");
const POLYMORPHIC = FOLDERS.flatMap(entriesOf).filter(({ bloque }) => bloque === "subvi");

test("the four polymorphic functions are OVIs of ovi.lib with their selector shown", async () => {
  const names = POLYMORPHIC.map(({ config }) => readPolymorphic(libraryText(path.basename(config.vi))).instances.map(({ selectorName }) => selectorName));
  assert.deepEqual(names, [["Gamma", "Incomplete Gamma"], ["Beta", "Incomplete Beta"], ["Complete K(k)", "Incomplete F(k,a)"], ["Complete E(k)", "Incomplete E(k,a)"]]);
  for (const { config } of POLYMORPHIC) {
    assert.equal(config.selector, true);
    const polymorphic = readPolymorphic(libraryText(path.basename(config.vi)));
    assert.match(polymorphic.icon, /^<svg/);
    assert.ok(!/var\(/.test(polymorphic.icon), "an image has none of the page's colours");
    const graphs = polymorphic.instances.map((instance) => { assert.ok(existsSync(path.join(RAIZ, "ovi.lib", "gmath", instance.path))); return leer(libraryText(instance.path), CAT); });
    const ports = graphs.map((g) => renamedByCell(Gr.connectorPorts({ g, cat: CAT })));
    const cellsOf = (index) => ports[index].in.map(({ name }) => name);
    const extra = cellsOf(1).filter((cell) => !cellsOf(0).includes(cell));
    assert.equal(extra.length, 1);
    const wired = (cells) => automaticChoice(ports, new Map(cells.map((cell) => [cell, "number"])));
    assert.deepEqual([wired([]), wired(cellsOf(0)), wired(cellsOf(1)), wired(extra)], [0, 0, 1, 1], "wiring the input that only the second has picks it");
  }
});

test("the instances have LabVIEW's connector, and give the function's value", async () => {
  const places = (file) => connectorTerminals(leer(libraryText(file), CAT).vi.connector).map(({ cell }) => { const { x, y } = cellRect(cell); return [x, y].join(); }).sort();
  const [ONE, TWO, THREE] = [["0,0", "24,0"], ["0,0", "0,8", "24,0"], ["0,0", "0,16", "0,8", "24,0"]];
  const expected = {
    "Gamma Function": ONE, "Incomplete Gamma Function": TWO, "Beta Function": TWO, "Incomplete Beta Function": THREE,
    "Complete Elliptic Integral K": ONE, "Incomplete Elliptic Integral F": TWO, "Complete Elliptic Integral E": ONE, "Incomplete Elliptic Integral E": TWO,
  };
  for (const [file, cells] of Object.entries(expected)) assert.deepEqual(places(`${file}.ovi`), cells, file);
  const g = leer(libraryText("Incomplete Beta Function.ovi"), CAT);
  const idOf = (label) => g.nodos.find((node) => node.label?.text === label).id;
  const shown = await ejecutar(compilar(g, CAT), { [idOf("x")]: 2, [idOf("y")]: 3, [idOf("a")]: 0.5 });
  assert.ok(Math.abs(shown[idOf("b(x, y, a)")] - 0.6875) < 1e-15);
});
