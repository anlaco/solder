// Context Regions (DT-131): Solder's own named frames, kept in `layout.context-regions`, ignored by the compiler.

import assert from "node:assert/strict";
import { test } from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import * as Gr from "../../core/model/graph.ts";
import { compilar } from "../../core/compiler/compiler.ts";
import { FREE_LABEL } from "../../core/model/free-label.ts";
import { CONTEXT_REGION, REGION_MINIMUM, REGION_PADDING, REGION_TITLE_HEIGHT, SIZE_MODE, createContextRegion, fitToSize, joinRegions, regionTree, setRegionLabel, setSizeMode, stretchedRect } from "../../core/model/context-region.ts";
import { VERSION, aTexto, leer } from "../../core/model/ovi-format.ts";
import { flattenRegions } from "../../core/model/context-region-nesting.ts";
import { PLACEMENTS, buildDiagram, randomDiagram, randomSource } from "./random-diagrams.mjs";
import { copyFragment, pasteFragment } from "../../core/model/clipboard.ts";
import { CAT, buildAdder, leer as leerJson } from "../helpers.mjs";

const validate = new Ajv2020({ allErrors: true, strict: false }).compile(leerJson("docs/schema/qvi.schema.json"));

/** The box of a node as these tests draw it: a sized node by its size, any other 20 × 20. */
const NODE_SIDE = 20;
const boxOf = (node) => (node.tam ? { x: node.x, y: node.y, ancho: node.tam.ancho, alto: node.tam.alto } : { x: node.x, y: node.y, ancho: NODE_SIDE, alto: NODE_SIDE });

const nodeOf = (g, id) => g.nodos.find((node) => node.id === id);

/** `g` with a region placed at (x, y, width, height), labelled `label`; returns the graph and its id. */
function withRegion(g, x, y, width, height, label) {
  const created = createContextRegion(g, CAT, x, y, width, height);
  return { g: setRegionLabel(created.g, created.id, label), id: created.id };
}

/**
 * The adder with an outer "UI" region (fixed) holding a While Loop and an inner "Acquisition" region (free), which holds
 * the Add and a free label; inside the loop, a third region "Loop body".
 */
function adderWithRegions() {
  let { g, ids } = buildAdder();
  const outer = withRegion(g, 100, 0, 600, 400, "UI");
  const inner = withRegion(outer.g, 120, 20, 200, 120, "Acquisition");
  g = inner.g;
  const loop = Gr.crearEstructura(g, CAT, "while-loop", 400, 100, 200, 150);
  g = loop.g;
  const body = withRegion(g, 420, 120, 100, 80, "Loop body");
  g = Gr.cambiarNodo(body.g, body.id, (node) => ({ ...node, dentro: loop.id }));
  const label = Gr.crearNodo(g, CAT, FREE_LABEL, 130, 100);
  g = Gr.cambiarNodo(label.g, label.id, (node) => ({ ...node, label: { text: "adds" } }));
  g = setSizeMode(g, outer.id, { mode: SIZE_MODE.FIXED });
  const joined = joinRegions(g, [inner.id, ids.add, label.id, loop.id], boxOf);
  assert.equal(joined.refused, undefined);
  return { g: joined.g, ids: { ...ids, outer: outer.id, inner: inner.id, loop: loop.id, body: body.id, label: label.id } };
}

test("regions are written in the layout, valid against the schema, and read back the same", () => {
  const { g } = adderWithRegions();
  const text = aTexto(g, CAT);
  const file = JSON.parse(text);
  assert.ok(validate(file), JSON.stringify(validate.errors));
  assert.equal(file.solder, VERSION);
  assert.deepEqual(file.layout["context-regions"], {
    "context-region_1": { x: 100, y: 0, width: 600, height: 400, size: { mode: "fixed" } },
    "context-region_2": { x: 20, y: 20, width: 200, height: 120 },
    "context-region_3": { x: 320, y: 120, width: 100, height: 80 },
  }, "each from the corner of the region it is in, through a loop too");
  const names = (list) => (list ?? []).map(({ name }) => name);
  const [outer] = file["block-diagram"].regions;
  assert.deepEqual([outer.label, names(outer.nodes), names(outer.structures), names(outer.regions)], ["UI", [], ["while-loop_1"], ["context-region_2"]]);
  assert.deepEqual([names(outer.regions[0].nodes), names(outer.structures[0].body.regions)], [["add_1"], ["context-region_3"]]);
  assert.equal(names(file["block-diagram"].nodes).includes("add_1"), false);
  assert.equal(file["block-diagram"].wires.length, 3, "the wires that cross the border are outside");
  assert.equal(file.layout["free-labels"].diagram[0].region, "context-region_2");
  assert.equal(aTexto(leer(text, CAT), CAT), text);
});

test("a free label of a region that is not in the file is refused, and a region with no place has one", () => {
  const file = JSON.parse(aTexto(adderWithRegions().g, CAT));
  const lost = structuredClone(file);
  lost.layout["free-labels"].diagram[0].region = "context-region_9";
  assert.throws(() => leer(lost, CAT), /context-region_9/);
  delete file.layout["context-regions"]["context-region_1"];
  assert.equal(leer(file, CAT).nodos.filter((node) => node.tipo === CONTEXT_REGION).length, 3);
});

test("moving a region changes one place of the file, and no line of what is in it", () => {
  const { g: withoutWire, ids } = adderWithRegions();
  // A bent wire between two members of the inner region.
  const other = Gr.crearNodo(withoutWire, CAT, "add", 200, 60);
  const wired = Gr.conectar(other.g, CAT, { nodo: ids.add, puerto: "result", dir: "out" }, { nodo: other.id, puerto: "a", dir: "in" }, [190, 70, 195]);
  assert.ok(wired.id, wired.motivo);
  const g = Gr.cambiarNodo(wired.g, other.id, (node) => ({ ...node, region: ids.inner }));
  assert.deepEqual(JSON.parse(aTexto(g, CAT)).layout.wires, { "add_2.a": { bends: [70, 50, 75] } }, "from the corner of its region, 120, 20");
  const [before, after] = [g, Gr.mover(g, [ids.outer], 35, 17)].map((graph) => JSON.parse(aTexto(graph, CAT)));
  assert.deepEqual([after.layout["context-regions"]["context-region_1"].x, after.layout["context-regions"]["context-region_1"].y], [135, 17]);
  after.layout["context-regions"]["context-region_1"] = before.layout["context-regions"]["context-region_1"];
  assert.deepEqual(after, before);
});

/** The graph with nothing that depends on the order things were created in: by their names. */
function byNames(g) {
  const nameOf = new Map(g.nodos.map((node) => [node.id, node.name ?? `"${node.label?.text}"`]));
  const end = ({ nodo, puerto, suelto }) => suelto ?? `${nameOf.get(nodo)}.${puerto}`;
  // The bends of a wire that ends nowhere are not kept in the file: they are written by its destination.
  return {
    nodes: Object.fromEntries(g.nodos.map(({ id, dentro, region, config, ...node }) => [nameOf.get(id), { ...node, dentro: nameOf.get(dentro), region: nameOf.get(region), config: { ...config, par: nameOf.get(config?.par) } }])),
    wires: g.cables.map(({ de, a, codos }) => JSON.stringify([end(a), end(de), a.suelto ? undefined : codos])).sort(),
  };
}

test("random diagrams in random regions, with structures, bent and loose wires, come back as they were, in the same text", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const random = randomSource(seed);
    const built = buildDiagram(randomDiagram(random, CAT), random.pick(PLACEMENTS), CAT);
    let { g } = built;
    const scopeOf = (node) => ({ dentro: node.dentro, marco: node.marco });
    const isMovable = (node) => !CAT.bloque(node.tipo).borde && !["loop-iteration", "loop-condition", "loop-count"].includes(node.tipo) && node.tipo !== CONTEXT_REGION;
    g = { ...g, nodos: g.nodos.map((node) => (node.x === undefined ? node : { ...node, x: random.below(900), y: random.below(700) })), cables: g.cables.map((wire) => (random.chance(0.3) ? { ...wire, codos: [random.below(500), random.below(500), random.below(500)] } : wire)) };
    for (let count = 0; count < 4; count++) {
      const anchor = random.pick(g.nodos.filter((node) => isMovable(node) || node.tipo === CONTEXT_REGION));
      const isScope = (node) => node.dentro === anchor.dentro && node.marco === anchor.marco && node.region === anchor.region;
      const made = createContextRegion(g, CAT, random.below(900), random.below(700), 60 + random.below(300), 60 + random.below(300));
      const members = new Set(g.nodos.filter((node) => (isMovable(node) || node.tipo === CONTEXT_REGION) && isScope(node) && random.chance(0.5)).map((node) => node.id));
      g = { ...made.g, nodos: made.g.nodos.map((node) => (node.id === made.id ? { ...node, ...JSON.parse(JSON.stringify({ ...scopeOf(anchor), region: anchor.region })) } : members.has(node.id) ? { ...node, region: made.id } : node)) };
    }
    if (random.chance(0.5)) g = Gr.borrarDejandoCables(g, [random.pick(g.nodos.filter((node) => isMovable(node) && !CAT.bloque(node.tipo).estructura)).id]);
    const text = aTexto(g, CAT);
    assert.ok(validate(JSON.parse(text)), `seed ${seed}: ${JSON.stringify(validate.errors?.slice(0, 2))}`);
    const read = leer(text, CAT);
    assert.deepEqual(byNames(read), byNames(leer(aTexto(read, CAT), CAT)), `seed ${seed}`);
    assert.deepEqual(byNames(read).wires, byNames(g).wires, `seed ${seed}: the wires`);
    // The Timeout terminal is always at one place of its structure, and is not written.
    const places = (graph) => Object.fromEntries(Object.entries(byNames(graph).nodes).filter(([name]) => !name.startsWith("event-timeout")).map(([name, { x, y, dentro, region, marco }]) => [name, { x, y, dentro, region, marco }]));
    assert.deepEqual(places(read), places(g), `seed ${seed}: the places`);
    assert.equal(aTexto(read, CAT), text, `seed ${seed}: the text`);
  }
});

test("a file of version 21, whose members name their region, opens the same", () => {
  const { g } = adderWithRegions();
  const nested = JSON.parse(aTexto(g, CAT));
  const flat = { ...flattenRegions(nested), solder: 21 };
  assert.equal(flat.layout.diagram.add_1.region, "context-region_2");
  assert.equal(flat.layout.diagram.add_1.x, g.nodos.find((node) => node.name === "add_1").x, "from the corner of the diagram");
  assert.equal(aTexto(leer(flat, CAT), CAT), aTexto(g, CAT));
  const lost = structuredClone(flat);
  lost.layout.diagram.add_1.region = "context-region_9";
  assert.ok(leer(lost, CAT).nodos.some((node) => node.name === "add_1"), "a member of no region that is there is not lost");
});

test("a version 13 file opens and is saved as the current version", () => {
  const file = JSON.parse(aTexto(buildAdder().g, CAT));
  file.solder = 13;
  assert.equal(JSON.parse(aTexto(leer(file, CAT), CAT)).solder, VERSION);
});

test("regions do not change what an OVI compiles to", () => {
  const { g, ids } = buildAdder();
  const region = withRegion(g, 100, 0, 200, 200, "Sum");
  const grouped = compilar(joinRegions(region.g, [ids.add], boxOf).g, CAT);
  const plain = compilar(g, CAT);
  assert.equal(grouped.errores, undefined);
  assert.deepEqual(grouped.bytes, plain.bytes);
});

test("an object joins the innermost region of its own scope that holds its centre", () => {
  const { g, ids } = adderWithRegions();
  assert.equal(nodeOf(g, ids.add).region, ids.inner);
  assert.equal(nodeOf(g, ids.inner).region, ids.outer);
  assert.equal(nodeOf(g, ids.loop).region, ids.outer);
  assert.equal(nodeOf(g, ids.body).region, undefined, "inside the loop it is in another scope than the UI region");
  const moved = joinRegions(Gr.mover(g, [ids.add], 1000, 0), [ids.add], boxOf).g;
  assert.equal(nodeOf(moved, ids.add).region, undefined, "dropped outside every region, it leaves");
});

test("a free region grows to hold a member dropped on its border; a fixed one refuses", () => {
  let { g, id } = withRegion(Gr.nuevo(), 0, 0, 100, 100, "free");
  const add = Gr.crearNodo(g, CAT, "add", 85, 40);
  g = add.g;
  const grown = joinRegions(g, [add.id], boxOf);
  assert.deepEqual(nodeOf(grown.g, id).tam, { ancho: 85 + NODE_SIDE + REGION_PADDING, alto: 100 });
  const fixed = setSizeMode(g, id, { mode: SIZE_MODE.FIXED });
  assert.deepEqual(joinRegions(fixed, [add.id], boxOf), { g: fixed, refused: id });
});

test("stretching a fixed region is refused; a free one stays above the minimum and around its members", () => {
  const region = (size) => ({ x: 0, y: 0, tam: { ancho: 300, alto: 200 }, config: { size } });
  const wanted = { x: 0, y: 0, ancho: 30, alto: 30 };
  assert.equal(stretchedRect(region({ mode: SIZE_MODE.FIXED }), wanted), undefined);
  assert.deepEqual(stretchedRect(region({ mode: SIZE_MODE.FREE }), wanted), { x: 0, y: 0, ancho: REGION_MINIMUM, alto: REGION_MINIMUM });
  const members = { x: 10, y: 30, ancho: 100, alto: 20 };
  assert.deepEqual(stretchedRect(region({ mode: SIZE_MODE.FREE }), wanted, members), { x: 0, y: 0, ancho: 110 + REGION_PADDING, alto: 50 + REGION_PADDING });
  const onTitle = stretchedRect(region({ mode: SIZE_MODE.FREE }), wanted, { ...members, y: 10 });
  assert.equal(onTitle.y, 10 - REGION_PADDING - REGION_TITLE_HEIGHT, "its title is left free");
});

test("Fit to Visible Area gives a region the size seen, keeping its corner and mode, unless its members or a fixed parent refuse", () => {
  const { g, ids } = adderWithRegions();
  const fitted = fitToSize(g, ids.inner, { ancho: 300, alto: 200 }, boxOf);
  assert.equal(fitted.refused, undefined);
  assert.deepEqual(nodeOf(fitted.g, ids.inner).tam, { ancho: 300, alto: 200 });
  assert.equal(nodeOf(fitted.g, ids.inner).x, 120);
  assert.deepEqual(fitToSize(g, ids.inner, { ancho: 30, alto: 30 }, boxOf), { g, refused: ids.inner }, "the Add would be left outside");
  assert.deepEqual(fitToSize(g, ids.inner, { ancho: 900, alto: 200 }, boxOf), { g, refused: ids.outer }, "the fixed UI region cannot hold it");
});

test("moving and deleting a region take its members, at any depth", () => {
  const { g, ids } = adderWithRegions();
  const moved = Gr.mover(g, [ids.outer], 10, 5);
  for (const id of [ids.inner, ids.add, ids.label, ids.loop, ids.body]) assert.equal(nodeOf(moved, id).x, nodeOf(g, id).x + 10);
  const deleted = Gr.borrar(g, [ids.inner]);
  assert.deepEqual([ids.inner, ids.add, ids.label].map((id) => nodeOf(deleted, id)), [undefined, undefined, undefined]);
  assert.ok(nodeOf(deleted, ids.loop), "a member of the outer region stays");
});

test("a region put into a structure takes its members along; a member put in alone leaves it", () => {
  const { g, ids } = adderWithRegions();
  const together = Gr.meter(g, CAT, [ids.inner], ids.loop);
  assert.equal(nodeOf(together, ids.add).dentro, ids.loop);
  assert.equal(nodeOf(together, ids.add).region, ids.inner);
  assert.equal(nodeOf(together, ids.inner).region, undefined, "the UI region stays outside the loop");
  const alone = Gr.meter(g, CAT, [ids.add], ids.loop);
  assert.equal(nodeOf(alone, ids.add).region, undefined);
});

test("a pasted region keeps its members; a member pasted alone belongs to none", () => {
  const { g, ids } = adderWithRegions();
  const pasted = pasteFragment(g, copyFragment(g, [ids.inner]), { dx: 0, dy: 600 });
  const regions = pasted.g.nodos.filter((node) => node.tipo === CONTEXT_REGION);
  const copy = regions.at(-1);
  assert.equal(regions.length, 4);
  assert.equal(copy.region, undefined, "the copy is not in the UI region until it is dropped there");
  assert.equal(pasted.g.nodos.filter((node) => node.region === copy.id).length, 2);
  const lone = pasteFragment(g, copyFragment(g, [ids.add]), { dy: 600 });
  assert.equal(nodeOf(lone.g, lone.ids[0]).region, undefined);
});

test("the index is a tree through regions and structures, in reading order", () => {
  const { g, ids } = adderWithRegions();
  const second = withRegion(g, 0, 450, 50, 50, "Logging");
  assert.deepEqual(regionTree(second.g), [
    {
      id: ids.outer,
      label: "UI",
      children: [
        { id: ids.inner, label: "Acquisition", children: [] },
        { id: ids.body, label: "Loop body", children: [] },
      ],
    },
    { id: second.id, label: "Logging", children: [] },
  ]);
});
