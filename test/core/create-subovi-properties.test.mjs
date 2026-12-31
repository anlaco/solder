// Create SubOVI changes nothing of what a program computes (DT-164): random diagrams, wherever they are drawn, with a random part of them taken out into a SubOVI, against the same diagram left whole.
// SOLDER_PROPERTY_DIAGRAMS and SOLDER_PROPERTY_FIRST_SEED ask for a longer hunt, and SOLDER_PROPERTY_SEED runs one seed alone, as in compiler-properties.test.mjs.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createSubOvi } from "../../core/model/create-subovi.ts";
import { CAT, callerCatalog } from "../helpers.mjs";
import { interestingValues } from "./numeric-oracle.mjs";
import { PLACEMENTS, buildDiagram, randomDiagram, randomSource, resolveTypes } from "./random-diagrams.mjs";

const FIRST_SEED = Number(process.env.SOLDER_PROPERTY_FIRST_SEED ?? 1);
const DIAGRAMS = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 12);
const onlySeed = process.env.SOLDER_PROPERTY_SEED ? Number(process.env.SOLDER_PROPERTY_SEED) : null;
const seeds = onlySeed === null ? Array.from({ length: DIAGRAMS }, (_, index) => FIRST_SEED + index) : [onlySeed];
const NEW_OVI = "/new.ovi";

/** Some of what is drawn beside the nodes of the diagram, and at least one of these. */
function randomSelection(random, diagram, built, { structure }) {
  const nodes = diagram.nodes.filter(() => random.chance(0.5));
  const chosen = nodes.length ? nodes : [diagram.nodes[0]];
  // On the diagram itself, terminals of the panel too: they stay, and their values go through the connector.
  const terminals = structure ? [] : [...diagram.controls.map(({ name }) => name), ...built.shown.map(({ indicator }) => indicator)].filter(() => random.chance(0.15));
  return [...chosen.map(({ name }) => name), ...terminals].map((name) => built.id[name]);
}

test("a random part of a random diagram taken out into a SubOVI gives what it gave", async () => {
  const counts = { same: 0, cycle: 0, refused: 0 };
  for (const seed of seeds) {
    const random = randomSource(seed);
    const diagram = randomDiagram(random, CAT);
    const panel = Object.fromEntries(diagram.controls.map(({ name, type }) => [name, random.pick(interestingValues(type))]));
    for (const placement of PLACEMENTS) {
      const built = buildDiagram(diagram, placement, CAT);
      const selection = randomSelection(random, diagram, built, placement);
      if (!resolveTypes(built, CAT)) continue;
      const where = `seed ${seed}, ${placement.name}`;
      const created = createSubOvi(built.g, CAT, selection);
      if (created.refused) { counts.refused++; assert.match(created.refused, /terminals/, where); continue; }
      if (!created.callerWith) { counts.cycle++; continue; }
      const run = async (g, catalog) => {
        const compiled = compilar(g, catalog);
        assert.ok(!compiled.errores, `${where}: ${JSON.stringify(compiled.errores)}`);
        return ejecutar(compiled, Object.fromEntries(Object.entries(panel).map(([name, value]) => [built.id[name], value])));
      };
      const [whole, split] = [await run(built.g, CAT), await run(created.callerWith(NEW_OVI).g, callerCatalog({ [NEW_OVI]: { g: created.subOvi } }))];
      assert.deepEqual(split, whole, where);
      counts.same++;
    }
  }
  if (process.env.SOLDER_PROPERTY_DIAGRAMS) console.log(JSON.stringify(counts));
  assert.ok(onlySeed !== null || counts.same > seeds.length * 3, `only ${JSON.stringify(counts)}`);
});
