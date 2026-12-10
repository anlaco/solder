// Wires on the pixel grid: LabVIEW draws a scalar wire as one pixel row and a 1D array's as two, solid in every
// stretch (labview-captures/reports/2026-12-10-wire-look.md). No browser needed: diagram-view.mjs returns SVG text.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import { ERROR } from "../../core/model/types.mjs";
import { tipos } from "../../core/model/graph.mjs";
import { pixelAlignedPoint, pixelAlignedRoute, pixelOf, strokeCentre } from "../../editor/src/block-diagram/wire-pixels.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",");
const isWhole = (coordinate) => Number.isInteger(coordinate);
const isPixelCentre = (coordinate) => Number.isInteger(coordinate - 0.5);

test("a point belongs to the pixel that contains it, whatever its fraction", () => {
  assert.equal(pixelOf(87.8), 87);
  assert.equal(pixelOf(0.5), 0, "a tunnel's terminal at y = .5 is in pixel 0");
  assert.equal(pixelOf(10), 10, "a constant's terminal at an integer is the pixel that starts there");
  assert.equal(pixelOf(6 - 1e-12), 6, "float noise below a pixel edge does not push the point into the pixel before");
  assert.equal(pixelOf(-0.5), -1, "negative coordinates floor too, the same rule on both sides of the origin");
});

test("an odd stroke is centred on its pixel and an even one on the pixel's edge", () => {
  assert.equal(strokeCentre(12, 1), 12.5);
  assert.equal(strokeCentre(12, 3), 12.5);
  assert.equal(strokeCentre(12, 2), 12, "2 px span pixels 11 and 12");
  assert.equal(strokeCentre(12, 4), 12);
});

test("a whole route keeps one parity so every stretch of the wire looks the same", () => {
  // A DBL constant's wire into a tunnel: x = 80.8 and bends at 87.8; the tunnel's terminal at y = .5, the constant's at 10.
  const route = [[80.8, 10], [87.8, 10], [87.8, 40.5], [120, 40.5], [120.5, 40.5]];
  const scalar = pixelAlignedRoute(route, 1);
  assert.deepEqual(scalar, [[80.5, 10.5], [87.5, 10.5], [87.5, 40.5], [120.5, 40.5], [120.5, 40.5]]);
  assert.ok(scalar.flat().every(isPixelCentre), "1 px: every coordinate on a pixel centre");
  const array = pixelAlignedRoute(route, 2);
  assert.deepEqual(array, [[80, 10], [87, 10], [87, 40], [120, 40], [120, 40]]);
  assert.ok(array.flat().every(isWhole), "2 px: every coordinate on a pixel edge");
});

test("a lone point is placed as the route places it", () => {
  assert.deepEqual(pixelAlignedPoint([87.8, 40.5], 1), [87.5, 40.5]);
  assert.deepEqual(pixelAlignedPoint([87.8, 40.5], 2), [87, 40]);
});

test("the wire width follows the wire's look", () => {
  assert.equal(D.wireWidth("number"), 1);
  assert.equal(D.wireWidth({ array: "number" }), 2);
  assert.equal(D.wireWidth({ array: "number", dims: 2 }), 3);
});

test("every multi-row wire is placed for its whole width, so its rows stay on whole pixels", () => {
  const rowsShiftedByHalf = ["visa-resource", "path", { array: "void" }];
  for (const type of rowsShiftedByHalf) assert.equal(D.wireWidth(type), 2, `${JSON.stringify(type)}: two rows, shifted by half a pixel from an edge`);
  assert.equal(D.wireWidth({ array: "path" }), 3, "an array of paths: three rows, the middle one on the pixel centre");
  assert.equal(D.wireWidth(ERROR), 3);
  assert.equal(D.wireWidth({ cluster: [{ name: "x", type: "number" }] }), 3);
  assert.equal(D.wireWidth("boolean"), 1);
});

/** A DBL constant outside a While Loop, wired to an Increment inside it: the wire goes through a tunnel. */
function constantThroughTunnel() {
  const place = (d, block, at) => ED.pulsar(ED.moverA(ED.coger(d, block), CTX, at), CTX, { tipo: "fondo" }, at);
  let d = place(place(ED.inicial(), "const", { x: 20, y: 200 }), "increment", { x: 300, y: 200 });
  const [constant, increment] = d.g.nodos.map((node) => node.id);
  const terminalOf = (id, port) => {
    const t = D.terminales(d.g.nodos.find((node) => node.id === id), CTX).find((candidate) => candidate.puerto === port);
    return [{ tipo: "terminal", nodo: id, puerto: port, dir: t.dir }, { x: t.x, y: t.y }];
  };
  const [[from, fromAt], [to, toAt]] = [terminalOf(constant, "result"), terminalOf(increment, "x")];
  d = ED.soltar(ED.moverA(ED.pulsar(d, CTX, from, fromAt), CTX, toAt), CTX, to, toAt);
  d = ED.coger(d, "while-loop");
  d = ED.moverA(d, CTX, { x: 250, y: 150 });
  d = ED.pulsar(d, CTX, { tipo: "fondo" }, { x: 250, y: 150 });
  d = ED.moverA(d, CTX, { x: 400, y: 260 });
  return ED.pulsar(d, CTX, { tipo: "fondo" }, { x: 400, y: 260 });
}

test("a DBL wire through a tunnel is 1 px with crisp edges and every coordinate on a pixel centre", () => {
  const d = constantThroughTunnel();
  assert.equal(d.g.nodos.filter((node) => node.tipo === "tunnel-in").length, 1, "the wire goes through a tunnel");
  const raw = D.extremos(d.g, CTX).values();
  assert.ok([...raw].some((terminal) => !isWhole(terminal.x) || !isWhole(terminal.y)), "the terminals really are at sub-pixel positions");
  const html = D.contenido(d, CTX, tipos(d.g, CAT));
  const wires = [...html.matchAll(/<g class="cable[^"]*"[^>]*>([\s\S]*?)<\/g>/g)].map(([, wire]) => wire);
  assert.equal(wires.length, 2, "constant to tunnel, tunnel to Increment");
  for (const wire of wires) {
    const polylines = [...wire.matchAll(/<polyline [^>]*>/g)].map(([polyline]) => polyline);
    assert.equal(polylines.length, 1, "the wire is drawn once, not twice");
    assert.match(polylines[0], /stroke="#ff7f00" stroke-width="1" shape-rendering="crispEdges"/);
    const coordinates = polylines[0].match(/points="([^"]+)"/)[1].split(/[ ,]/).map(Number);
    assert.ok(coordinates.length >= 4 && coordinates.every(isPixelCentre), `every coordinate on a pixel centre: ${coordinates}`);
  }
});
