// The Formula Node by its properties (DT-152): random programs give what a reference evaluator of the tests gives (random-formulas.mjs), so that a
// fault that no measured formula shows is found. SOLDER_PROPERTY_DIAGRAMS sets how many, SOLDER_PROPERTY_FIRST_SEED where they start.

import assert from "node:assert/strict";
import { test } from "node:test";
import { compilar } from "../../core/compiler/compiler.ts";
import * as Gr from "../../core/model/graph.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { esArray } from "../../core/model/types.ts";
import { randomFormula } from "./random-formulas.mjs";
import { randomSource } from "./random-diagrams.mjs";
import { CAT } from "../helpers.mjs";

const PROGRAMS = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 60);
const FIRST_SEED = Number(process.env.SOLDER_PROPERTY_FIRST_SEED ?? 1);
const PROGRAMS_PER_OVI = 10;

/** Adds a Formula Node with `text` to `g` and an indicator on each of `outputs`; gives the graph and the indicators' ids. */
function withFormula(g, text, outputs) {
  const node = Gr.crearNodo(g, CAT, "formula-node", 0, 0);
  let graph = Gr.fijarConfig(node.g, node.id, { formula: { text, inputs: [], outputs: outputs.map(({ name }, index) => ({ name, at: index * 20 })) } });
  const resolved = Gr.tipos(graph, CAT);
  const shown = outputs.map((_, index) => {
    const type = resolved.salidas.get(`${node.id}.output-${index}`);
    const placed = Gr.crearNodo(graph, CAT, esArray(type) ? "arr-indicator" : "indicator", 0, 0);
    graph = Gr.conectar(Gr.fijarConfig(placed.g, placed.id, { type }), CAT, { nodo: node.id, puerto: `output-${index}`, dir: "out" }, { nodo: placed.id, puerto: "value", dir: "in" }).g;
    return placed.id;
  });
  return { graph, shown };
}

const sayValue = (value) => (Array.isArray(value) ? `[${value.map(sayValue)}]` : Object.is(value, -0) ? "-0" : String(value));

test("a random formula gives what the reference evaluator gives", async () => {
  for (let first = FIRST_SEED; first < FIRST_SEED + PROGRAMS; first += PROGRAMS_PER_OVI) {
    let g = Gr.nuevo();
    const programs = Array.from({ length: PROGRAMS_PER_OVI }, (_, offset) => {
      const program = randomFormula(randomSource(first + offset));
      const { graph, shown } = withFormula(g, program.text, program.outputs);
      g = graph;
      return { ...program, seed: first + offset, shown };
    });
    const compiled = compilar(g, CAT);
    assert.ok(!compiled.errores, `seeds from ${first}: ${JSON.stringify(compiled.errores)}`);
    const written = await ejecutar(compiled, {});
    for (const { seed, text, outputs, shown, expected } of programs) {
      expected().forEach((value, index) => {
        const actual = written[shown[index]];
        assert.equal(sayValue(actual), sayValue(value), `seed ${seed}: ${outputs[index].name} (${outputs[index].type}) of\n${text}`);
      });
    }
  }
});
