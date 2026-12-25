// The terminal of an object placed on the panel is never drawn over a structure it is not in.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import { CAT } from "../helpers.mjs";

test("a control placed on the panel where the diagram has a loop leaves its terminal under it, outside", () => {
  let { g } = Gr.crearEstructura(Gr.nuevo(), CAT, "while-loop", 50, 50, 200, 150);
  ({ g } = Gr.crearEstructura(g, CAT, "for-loop", 50, 220, 200, 100));
  const terminalOf = (x, y) => {
    const made = Gr.crearEnPanel(g, CAT, "control", x, y, "Speed");
    return made.g.nodos.find((node) => node.id === made.id);
  };
  const covered = terminalOf(100, 100);
  assert.deepEqual([covered.x, covered.y, covered.dentro], [100, 340, undefined], "under both loops");
  assert.deepEqual([covered.panel.x, covered.panel.y], [100, 100], "its place on the panel is where it was dropped");
  const free = terminalOf(400, 60);
  assert.deepEqual([free.x, free.y], [400, 60]);
});
