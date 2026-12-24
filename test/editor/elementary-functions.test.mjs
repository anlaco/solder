// The palettes and the nodes of Mathematics ▸ Elementary & Special Functions (DT-151), as measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-24-elementary-math.md §1, §2).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as Gr from "../../core/model/graph.ts";
import { ELEMENTARY_FUNCTIONS } from "../../core/compiler/nodes/elementary-math.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as G from "../../editor/src/common/glyphs.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import { tamanoSubpaleta } from "../../editor/src/window/window-view.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",");
const ROOT = "palette.functions.mathematics";
const ELEMENTARY = `${ROOT}.elementary-and-special-functions`;
const labels = (id) => INV.hijos(id).map((entry) => entry.etiqueta);
const BUILT_PALETTES = ["trigonometric-functions", "exponential-functions", "hyperbolic-functions"];

test("the palettes are LabVIEW's, in its order", () => {
  assert.deepEqual(labels(ROOT), ["Numeric", "Elementary & Special Functions", "Linear Algebra", "Fitting", "Interpolation & Extrapolation", "Integration & Differentiation", "Probability & Statistics", "Optimization", "Differential Equations", "Geometry", "Polynomial", "Scripts & Formulas"]);
  assert.deepEqual(labels(ELEMENTARY).slice(0, 3), ["Trigonometric Functions", "Exponential Functions", "Hyperbolic Functions"]);
  assert.deepEqual(labels(`${ELEMENTARY}.trigonometric-functions`).slice(-3), ["Sine & Cosine", "Sinc", "Inverse Tangent (2 Input)"]);
  assert.deepEqual(BUILT_PALETTES.map((palette) => labels(`${ELEMENTARY}.${palette}`).length), [15, 11, 12]);
  assert.ok(INV.hijos(ELEMENTARY).slice(3).every(esHueco), "the rest look the same, greyed");
  for (const id of [ROOT, ELEMENTARY]) for (const entry of INV.hijos(id)) assert.ok(G.SUBPALETAS[entry.id.split(".").at(-1)], `${entry.id} has a drawing`);
});

test("every function goes on the diagram with LabVIEW's terminals, 32 by 32", () => {
  const entries = BUILT_PALETTES.flatMap((palette) => INV.hijos(`${ELEMENTARY}.${palette}`));
  assert.deepEqual(entries.map((entry) => entry.bloque).sort(), Object.keys(ELEMENTARY_FUNCTIONS).sort());
  for (const { bloque } of entries) {
    const { g, id } = Gr.crearNodo(Gr.nuevo(), CAT, bloque, 100, 100);
    const [node] = g.nodos;
    const { ancho, alto } = D.caja(node, CTX);
    assert.deepEqual([node.id, ancho, alto], [id, 32, 32], bloque);
    assert.match(G.FUNCIONES[bloque], /<path d="M/, `${bloque} draws its curve`);
    assert.ok(!/NaN|Infinity/.test(G.FUNCIONES[bloque]));
  }
  const portsOf = (block) => { const { in: ins, out } = CAT.puertos({ tipo: block }); return [ins.map((port) => port.label), out.map((port) => port.label)]; };
  assert.deepEqual(portsOf("inverse-tangent-2-input"), [["y", "x"], ["atan2(y,x)"]]);
  assert.deepEqual(portsOf("sine-and-cosine"), [["x"], ["sin(x)", "cos(x)"]]);
  assert.deepEqual(portsOf("inverse-hyperbolic-sine"), [["x"], ["argsinh(x)"]]);
});

test("a palette is as wide as its title asks, and no wider than its columns when it fits", () => {
  const FIT_IN_THREE_COLUMNS = tamanoSubpaleta(INV, ROOT).ancho;
  assert.ok(tamanoSubpaleta(INV, ELEMENTARY).ancho > FIT_IN_THREE_COLUMNS, "Elementary & Special Functions has three columns too, and a longer title");
});
