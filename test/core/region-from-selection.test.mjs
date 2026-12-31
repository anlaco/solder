// A Context Region made of a selection, what goes out of a new frame, what stays with its shadow, and Convert to SubOVI (DT-164 §2 and §3.2).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { REGION_PADDING, REGION_TITLE_HEIGHT, SIZE_MODE, createContextRegion, joinRegions, setRegionLabel, setSizeMode } from "../../core/model/context-region.ts";
import { convertRegion } from "../../core/model/convert-region.ts";
import { isForeignTo } from "../../core/model/foreign-objects.ts";
import * as Gr from "../../core/model/graph.ts";
import { overlaps } from "../../core/model/make-room.ts";
import { wrapInRegion } from "../../core/model/region-from-selection.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";

const SIDE = 20;
const boxOf = (node) => ({ x: node.x, y: node.y, ancho: node.tam?.ancho ?? SIDE, alto: node.tam?.alto ?? SIDE });
const BORDER = 6;
const OPTIONS = {
  boxOf,
  boxWithLabelOf: boxOf,
  isHeld: (node) => !!CAT.bloque(node.tipo).borde || node.tipo.startsWith("loop-"),
  insideOf: ({ x, y, tam }) => ({ x: x + BORDER, y: y + BORDER, ancho: tam.ancho - 2 * BORDER, alto: tam.alto - 2 * BORDER }),
};

const nodeOf = (g, id) => g.nodos.find((node) => node.id === id);
const at = (g, id) => [nodeOf(g, id).x, nodeOf(g, id).y];

/** A diagram with one Add at each of `points`. */
function adds(...points) {
  let g = Gr.nuevo();
  const ids = points.map(([x, y]) => {
    const created = Gr.crearNodo(g, CAT, "add", x, y);
    g = created.g;
    return created.id;
  });
  return { g, ids };
}

const wrap = (g, ids) => wrapInRegion(g, CAT, ids, OPTIONS);

test("the region goes round what is selected, which does not move, and leaves its title free", () => {
  const { g, ids } = adds([100, 100], [200, 160], [600, 600]);
  const { g: wrapped, id } = wrap(g, ids.slice(0, 2));
  const { x, y, tam } = nodeOf(wrapped, id);
  assert.deepEqual([x, y, tam], [100 - REGION_PADDING, 100 - REGION_PADDING - REGION_TITLE_HEIGHT, { ancho: 120 + 2 * REGION_PADDING, alto: 80 + 2 * REGION_PADDING + REGION_TITLE_HEIGHT }]);
  assert.deepEqual(ids.map((node) => at(wrapped, node)), [[100, 100], [200, 160], [600, 600]]);
  assert.deepEqual(ids.map((node) => nodeOf(wrapped, node).region), [id, id, undefined]);
});

test("what is under the frame and was not selected goes out by the shortest way, with its wires", () => {
  const { g, ids } = adds([100, 100], [300, 300], [285, 200], [180, 290]);
  const [one, other, right, below] = ids;
  const wired = Gr.conectar(g, CAT, { nodo: right, puerto: "result" }, { nodo: other, puerto: "x" }).g;
  const { g: wrapped, id } = wrap(wired, [one, other]);
  const frame = boxOf(nodeOf(wrapped, id));
  assert.deepEqual(at(wrapped, right), [frame.x + frame.ancho + 1, 200], "to the right, straight");
  assert.deepEqual(at(wrapped, below), [180, frame.y + frame.alto + 1], "down, straight");
  assert.deepEqual(wrapped.cables, wired.cables);
});

test("what cannot go out without covering something stays, and has its shadow", () => {
  const { g, ids } = adds([100, 100], [300, 100], [200, 100], [200, 50], [200, 135]);
  const [one, other, trapped] = ids;
  // Above and below there is something, and walls are put at the sides.
  const walls = [[60, 100], [335, 100]].reduce((graph, [x, y]) => Gr.crearNodo(graph, CAT, "add", x, y).g, g);
  const { g: wrapped, id } = wrap(walls, [one, other]);
  assert.deepEqual(at(wrapped, trapped), [200, 100]);
  assert.equal(nodeOf(wrapped, trapped).region, undefined);
  assert.equal(isForeignTo(wrapped, nodeOf(wrapped, trapped), nodeOf(wrapped, id)), true);
  assert.equal(isForeignTo(wrapped, nodeOf(wrapped, one), nodeOf(wrapped, id)), false, "a member has none");
  const moved = Gr.mover(wrapped, [id], 40, 0);
  assert.deepEqual([at(moved, one), at(moved, trapped)], [[140, 100], [200, 100]], "what is not of the region does not move with it");
});

test("nothing that goes out ends over anything, nor out of its loop, in random diagrams", () => {
  let seed = 7;
  const below = (limit) => (seed = (seed * 48271) % 2147483647) % limit;
  let [went, stayed] = [0, 0];
  for (let turn = 0; turn < 300; turn++) {
    const points = [];
    while (points.length < 14) {
      const point = [20 + below(340), 20 + below(340)];
      if (points.every(([x, y]) => Math.abs(x - point[0]) >= SIDE || Math.abs(y - point[1]) >= SIDE)) points.push(point);
    }
    let { g, ids } = adds(...points);
    const isInLoop = turn % 2 === 0;
    if (isInLoop) {
      const loop = Gr.crearEstructura(g, CAT, "while-loop", 10, 10, 400, 400);
      g = Gr.meter(loop.g, CAT, ids, loop.id);
    }
    const chosen = ids.slice(0, 3);
    const { g: wrapped, id } = wrap(g, chosen);
    const frame = boxOf(nodeOf(wrapped, id));
    const others = ids.slice(3);
    for (const node of others.filter((other) => String(at(wrapped, other)) !== String(at(g, other)))) {
      went++;
      const box = boxOf(nodeOf(wrapped, node));
      assert.ok(!overlaps(box, frame), `turn ${turn}: out of the frame`);
      assert.ok(ids.every((other) => other === node || !overlaps(box, boxOf(nodeOf(wrapped, other)))), `turn ${turn}: over nothing`);
      if (isInLoop) assert.ok(box.x >= 16 && box.y >= 16 && box.x + SIDE <= 404 && box.y + SIDE <= 404, `turn ${turn}: in its loop`);
    }
    stayed += others.filter((other) => overlaps(boxOf(nodeOf(wrapped, other)), frame)).length;
  }
  assert.ok(went > 100 && stayed > 0, `both happen: ${went} went, ${stayed} stayed`);
});

test("half of a loop, or a member of a region with something from outside, is refused; members of one make a region inside it", () => {
  const { g, ids } = adds([100, 100], [200, 100], [500, 100]);
  const loop = Gr.crearEstructura(g, CAT, "while-loop", 480, 80, 100, 100);
  const inLoop = Gr.meter(loop.g, CAT, [ids[2]], loop.id);
  assert.match(wrap(inLoop, [ids[0], ids[2]]).refused, /inside a structure/);
  assert.ok(wrap(inLoop, [ids[0], ids[2], loop.id]).g, "with the whole loop it is all of one place");
  const outer = wrap(inLoop, [ids[0], ids[1]]);
  assert.match(wrap(outer.g, [ids[0], loop.id]).refused, /Context Region/);
  const inner = wrap(outer.g, [ids[0]]);
  assert.equal(nodeOf(inner.g, inner.id).region, outer.id);
  assert.equal(nodeOf(inner.g, ids[0]).region, inner.id);
  assert.deepEqual(wrap(g, []), { nothing: true });
});

test("in a fixed region it is refused when it does not fit", () => {
  const { g, ids } = adds([110, 115], [200, 200]);
  const outer = createContextRegion(g, CAT, 100, 100, 200, 200);
  const fixed = joinRegions(setSizeMode(outer.g, outer.id, { mode: SIZE_MODE.FIXED }), ids, boxOf).g;
  assert.match(wrap(fixed, [ids[0]]).refused, /fixed size/);
  assert.ok(wrap(fixed, [ids[1]]).g);
});

test("a region over which another lies, and what each holds: only what is beside the frame is foreign to it", () => {
  const { g, ids } = adds([100, 100], [140, 140]);
  const first = wrap(g, [ids[0]]);
  const both = wrap(first.g, [ids[1]]);
  const [one, other] = [nodeOf(both.g, first.id), nodeOf(both.g, both.id)];
  assert.equal(isForeignTo(both.g, other, one), true);
  assert.equal(isForeignTo(both.g, nodeOf(both.g, ids[1]), one), false, "its region has the shadow");
  const parent = wrap(both.g, [first.id, both.id]);
  assert.equal(isForeignTo(parent.g, nodeOf(parent.g, first.id), nodeOf(parent.g, parent.id)), false);
  assert.equal(isForeignTo(parent.g, nodeOf(parent.g, parent.id), nodeOf(parent.g, first.id)), false);
});

// ——— Convert to SubOVI ———

/** total = (a + b) * a with the two functions in a region called "Scale", and what else `more` adds. */
function withRegion(more = () => {}, members = ["add", "mul"]) {
  const ovi = buildOVI(CAT, (b) => {
    b.node("a", "control");
    b.node("b", "control");
    b.node("add", "add");
    b.node("mul", "mul");
    b.node("total", "indicator");
    b.wire("a.result", "add.a");
    b.wire("b.result", "add.b");
    b.wire("add.result", "mul.a");
    b.wire("a.result", "mul.b");
    b.wire("mul.result", "total.value");
    more(b);
  });
  const names = new Map(Object.entries(ovi.id).map(([name, id]) => [id, name]));
  let g = { ...ovi.g, nodos: ovi.g.nodos.map((node, index) => ({ ...node, x: 60 * index, y: 30 * index, ...(CAT.bloque(node.tipo).panel && { label: { text: names.get(node.id) } }) })) };
  const made = createContextRegion(g, CAT, 0, 0, 900, 900);
  g = setRegionLabel(made.g, made.id, "Scale");
  g = { ...g, nodos: g.nodos.map((node) => (members.some((name) => ovi.id[name] === node.id) ? { ...node, region: made.id } : node)) };
  return { ...ovi, g, region: made.id };
}

const WAIT = CAT.puertos({ tipo: "wait-ms" });
const NEW_OVI = "/new.ovi";
const labelsOf = (g, side) => g.vi.connector[side].map(({ name }) => g.nodos.find((node) => node.name === name).label.text).sort();

test("a region converted gives the same, and its outputs take the names of their indicators", async () => {
  const ovi = withRegion();
  const converted = convertRegion(ovi.g, CAT, ovi.region, boxOf);
  assert.deepEqual([labelsOf(converted.subOvi, "inputs"), labelsOf(converted.subOvi, "outputs")], [["a", "b"], ["total"]]);
  const { g, call } = converted.callerWith(NEW_OVI);
  assert.equal(nodeOf(g, ovi.region), undefined, "the region is gone");
  assert.ok(!g.nodos.some((node) => node.region === ovi.region), "and nobody is of it");
  assert.equal(nodeOf(g, call).tipo, "subvi");
  const compiled = compilar(g, callerCatalog({ [NEW_OVI]: { g: converted.subOvi } }));
  assert.equal(compiled.errores, undefined);
  const shown = await ejecutar(compiled, { [ovi.id.a]: 3, [ovi.id.b]: 4 });
  assert.equal(shown[ovi.id.total], 21);
  assert.deepEqual(converted.leavesLater, []);
});

test("of several indicators the highest gives the name, and with none the output is named as LabVIEW names it", () => {
  const several = withRegion((b) => {
    b.node("upper", "indicator");
    b.wire("mul.result", "upper.value");
  });
  several.g = { ...several.g, nodos: several.g.nodos.map((node) => (node.id === several.id.upper ? { ...node, y: -50 } : node)) };
  assert.deepEqual(labelsOf(convertRegion(several.g, CAT, several.region, boxOf).subOvi, "outputs"), ["upper"]);
  const inner = withRegion(() => {}, ["add"]);
  assert.notDeepEqual(labelsOf(convertRegion(inner.g, CAT, inner.region, boxOf).subOvi, "outputs"), ["total"]);
});

test("the call is of the region the converted one was in", () => {
  const ovi = withRegion();
  const outer = createContextRegion(ovi.g, CAT, -20, -20, 1000, 1000);
  const g = Gr.cambiarNodo(outer.g, ovi.region, (node) => ({ ...node, region: outer.id }));
  const { g: caller, call } = convertRegion(g, CAT, ovi.region, boxOf).callerWith(NEW_OVI);
  assert.equal(nodeOf(caller, call).region, outer.id);
});

test("a region whose value comes back into it is refused, and an empty one too", () => {
  const ovi = withRegion((b) => {
    b.node("outside", "sub");
    b.node("last", "sub");
    b.wire("add.result", "outside.a");
    b.wire("outside.result", "last.a");
  }, ["add", "last"]);
  assert.match(convertRegion(ovi.g, CAT, ovi.region, boxOf).refused, /wait for itself/);
  const empty = createContextRegion(Gr.nuevo(), CAT, 0, 0, 100, 100);
  assert.match(convertRegion(empty.g, CAT, empty.id, boxOf).refused, /no code/);
});

test("a value that leaves beside a wait is warned of, and one that waits for it already is not", () => {
  const beside = withRegion((b) => {
    b.node("ms", "control");
    b.node("wait", "wait-ms");
    b.wire("ms.result", `wait.${WAIT.in[0].name}`);
  }, ["add", "mul", "wait"]);
  assert.equal(convertRegion(beside.g, CAT, beside.region, boxOf).leavesLater.length, 1);
  const after = withRegion((b) => {
    b.node("ms", "control");
    b.node("late", "indicator");
    b.node("wait", "wait-ms");
    b.wire("ms.result", `wait.${WAIT.in[0].name}`);
    b.wire(`wait.${WAIT.out[0].name}`, "late.value");
  }, ["wait"]);
  assert.deepEqual(convertRegion(after.g, CAT, after.region, boxOf).leavesLater, []);
});
