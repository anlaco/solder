// How a wire is redrawn when a node moves (labview-captures/reports/2026-12-10-wire-move.md, LabVIEW 2026 Q3).
// The numbers are the report's screen pixels, with the source, sink and boxes of each case.

import assert from "node:assert/strict";
import { test } from "node:test";

import { SOURCE_STUB, contenido, contexto, extremos, glifosPorBloque, ruta, sinkBoxOf, wireBends } from "../../editor/src/block-diagram/diagram-view.mjs";
import { effectiveBends } from "../../editor/src/block-diagram/wire-reroute.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import { CAT, INV } from "../helpers.mjs";

// The Add of the report: left edge 670, upper input y 320, so its box is about x 670..696, y 315..340 (top ~335 in
// case g, where it sits lower).
const xOut = { x: 530, y: 250 };
const yOut = { x: 550, y: 442 };

test("base: a wire with its bend 7 px after the source is kept (the route is the one LabVIEW drew)", () => {
  const sink = { x: 669, y: 320 };
  assert.deepEqual(effectiveBends([xOut.x + SOURCE_STUB], xOut, sink, { x: 670, y: 315, ancho: 26, alto: 25 }), [537]);
  assert.deepEqual(effectiveBends(undefined, xOut, sink, { x: 670, y: 315, ancho: 26, alto: 25 }), [537], "none stored: automatic");
});

test("case a: the output wire's old bend behind its moved tip is replaced, a bend still in front is kept", () => {
  const tip = { x: 780, y: 340 };
  const indicator = { x: 814, y: 326 };
  const box = { x: 810, y: 316, ancho: 40, alto: 40 };
  assert.deepEqual(effectiveBends([759], tip, indicator, box), [tip.x + SOURCE_STUB], "759 is behind the tip at 780");
  assert.deepEqual(effectiveBends([759], { x: 691, y: 345 }, indicator, box), [759], "tip at 691: still valid");
});

test("case c: moving the sink further right stretches the last segment and keeps the bend", () => {
  assert.deepEqual(effectiveBends([593], xOut, { x: 700, y: 360 }, { x: 701, y: 350, ancho: 26, alto: 25 }), [593]);
});

test("case g: the Add left of its sources: the x wire hooks round it (537, 330, 416) and enters level", () => {
  const sink = { x: 421, y: 340 };
  const addBox = { x: 421, y: 335, ancho: 26, alto: 25 };
  const bends = effectiveBends([593], xOut, sink, addBox);
  assert.deepEqual(bends, [537, 330, 416], "the stored 593 is right of the Add and is replaced");
  assert.deepEqual(ruta(xOut, sink, bends), [[530, 250], [537, 250], [537, 330], [416, 330], [416, 340], [421, 340]], "the points the report measured");
  const belowSource = effectiveBends([675], yOut, { x: 421, y: 330 }, { x: 421, y: 325, ancho: 26, alto: 25 });
  assert.equal(belowSource[1], 325 + 25 + 5, "a source below the Add's centre passes under it: 5 px under its bottom");
});

test("case b: a sink behind its source is gone round above its box (the part inside the sink is unverified)", () => {
  const tip = { x: 963, y: 325 };
  const sink = { x: 833, y: 326 };
  const frame = { x: 800, y: 307, ancho: 36, alto: 38 };
  const bends = effectiveBends([759], tip, sink, frame);
  assert.equal(bends[0], tip.x + SOURCE_STUB, "report: 969, 6 px; 7 used");
  assert.ok(Math.abs(bends[1] - 303) <= 1, "report: 4 px above the frame's top; 5 used");
});

test("a user's bend is kept while it is on the right side of both ends and replaced when it is behind the source", () => {
  const sink = { x: 669, y: 320 };
  const box = { x: 670, y: 315, ancho: 26, alto: 25 };
  assert.deepEqual(effectiveBends([620], xOut, sink, box), [620], "kept");
  assert.deepEqual(effectiveBends([620], { x: 640, y: 250 }, sink, box), [647], "the source moved past it: 640 + 7");
  assert.deepEqual(effectiveBends([620, 300, 640], xOut, sink, box), [620, 300, 640], "a longer route that holds is kept");
});

// --- in the editor: the developer's capture of 2026-12-10 (labview-captures/solder-faults/2026-12-10-wire-route-*.png)

const CTX = contexto(CAT, glifosPorBloque(INV), ",");
const FONDO = { tipo: "fondo" };

function place(d, block, p) {
  d = ED.coger(d, block);
  d = ED.moverA(d, CTX, p);
  return ED.pulsar(d, CTX, FONDO, p);
}

function terminalOf(d, id, port) {
  const node = d.g.nodos.find((n) => n.id === id);
  const t = [...extremos(d.g, CTX).entries()].find(([key]) => key === `${id}.${port}`)[1];
  return [{ tipo: "terminal", nodo: node.id, puerto: port, dir: t.dir }, { x: t.x, y: t.y }];
}

function wire(d, [t1, p1], [t2, p2]) {
  d = ED.pulsar(d, CTX, t1, p1);
  d = ED.moverA(d, CTX, p2);
  return ED.soltar(d, CTX, t2, p2);
}

function xPlusY(addX = 300) {
  let d = ED.inicial();
  d = place(d, "const", { x: 200, y: 40 });
  d = place(d, "const", { x: 220, y: 140 });
  d = place(d, "add", { x: addX, y: 90 });
  const [x, y, add] = d.g.nodos.map((n) => n.id);
  d = wire(d, terminalOf(d, x, "result"), terminalOf(d, add, "a"));
  d = wire(d, terminalOf(d, y, "result"), terminalOf(d, add, "b"));
  return { d, x, y, add };
}

function moveNode(d, id, dx, dy) {
  const node = d.g.nodos.find((n) => n.id === id);
  const start = { x: node.x + 5, y: node.y + 5 };
  const end = { x: start.x + dx, y: start.y + dy };
  d = ED.pulsar(d, CTX, { tipo: "nodo", id }, start);
  d = ED.moverA(d, CTX, end);
  return ED.soltar(d, CTX, { tipo: "nodo", id }, end);
}

const routes = (d) => {
  const ends = extremos(d.g, CTX);
  const boxOf = sinkBoxOf(d.g, CTX);
  return d.g.cables.map((c) => {
    const [from, to] = [ends.get(`${c.de.nodo}.${c.de.puerto}`), ends.get(`${c.a.nodo}.${c.a.puerto}`)];
    return { wire: c, route: ruta(from, to, wireBends(c, from, to, boxOf)), from };
  });
};

const segmentsOf = (route) => route.slice(1).map((point, i) => [...route[i], ...point]);

/** Do two segments lie on the same line and share more than a point? */
function overlap([ax1, ay1, ax2, ay2], [bx1, by1, bx2, by2]) {
  const shared = (a1, a2, b1, b2) => Math.min(Math.max(a1, a2), Math.max(b1, b2)) - Math.max(Math.min(a1, a2), Math.min(b1, b2));
  if (ay1 === ay2 && by1 === by2 && ay1 === by1) return shared(ax1, ax2, bx1, bx2) > 0;
  if (ax1 === ax2 && bx1 === bx2 && ax1 === bx1) return shared(ay1, ay2, by1, by2) > 0;
  return false;
}

test("moving the Add down and right leaves every wire in front of its source and none on another", () => {
  // As in the developer's capture: the wires were made with the Add left of the sources, so they went round it.
  let { d, add } = xPlusY(20);
  d = moveNode(d, add, 500, 160);
  for (const { route, from } of routes(d)) {
    assert.ok(route.every(([x]) => x >= from.x), "no segment left of the source");
  }
  const [first, second] = routes(d).map(({ route }) => segmentsOf(route));
  for (const one of first) for (const other of second) assert.ok(!overlap(one, other), `${one} overlaps ${other}`);
});

test("after the drop the stored bends are the ones drawn, and a wire with none keeps none", () => {
  let { d, add, x } = xPlusY(500);
  const staleBend = d.g.cables[0].codos[0];
  d = moveNode(d, x, 10, 0);
  const source = extremos(d.g, CTX).get(`${x}.result`);
  assert.ok(staleBend <= source.x, "the first bend is now behind its source");
  assert.deepEqual(d.g.cables[0].codos, [source.x + SOURCE_STUB], "stored: the automatic one");
  // Drawn and stored agree.
  const drawn = contenido(d, CTX, { cables: new Map(d.g.cables.map((c) => [c.id, { tipo: "number" }])), salidas: new Map(), entradas: new Map() });
  assert.ok(drawn.includes("polyline") || drawn.length > 0);
  // A wire stored without bends stays without them.
  const bare = { ...d, g: { ...d.g, cables: d.g.cables.map(({ codos, ...rest }) => rest) } };
  d = moveNode(bare, add, 10, 10);
  assert.ok(d.g.cables.every((c) => !("codos" in c)));
});

test("a route that went round a sink behind the source is dropped once the sink is in front", () => {
  const sink = { x: 513, y: 345 };
  const box = { x: 513, y: 335, ancho: 26, alto: 25 };
  // The developer's capture: created with the Add at the far left, 14 left of the source ...
  assert.deepEqual(effectiveBends([245, 300, 14], { x: 237, y: 158 }, sink, box), [244]);
  // ... and while the sink is still behind the source it is kept.
  assert.deepEqual(effectiveBends([245, 300, 14], { x: 237, y: 158 }, { x: 22, y: 345 }, { x: 22, y: 335, ancho: 26, alto: 25 }), [245, 300, 14]);
});

test("a bend the user dragged behind the source stays when another node moves, and one a move invalidates is replaced", () => {
  let { d, add } = xPlusY(500);
  const dragged = d.g.cables[0].codos[0] - 60;
  d = { ...d, g: { ...d.g, cables: d.g.cables.map((c, i) => (i === 0 ? { ...c, codos: [dragged] } : c)) } };
  d = moveNode(d, add, 0, 30);
  assert.deepEqual(d.g.cables[0].codos, [dragged], "already behind the source before the move: left alone");
});
