// A panel operated while its OVI runs (panel-operation.mjs), in the editor and in a built application (DT-145): each part
// of a control answers wherever it is pressed, and nothing is selected or moved.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as CV from "../../core/model/control-values.ts";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import { pressWhileRunning, releaseWhileRunning, typeInPanel } from "../../editor/src/front-panel/panel-operation.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const CTX = { cat: CAT, separador: ".", medir: (text) => 6 * text.length, pathRules: "posix" };
const PLACE = { x: 100, y: 50 };

/** A panel with one object of `block`, and the graph's node for it. */
function panelWith(block, config) {
  const vi = buildOVI(CAT, (b) => b.node("it", block, config));
  const g = { ...vi.g, nodos: vi.g.nodos.map((node) => ({ ...node, panel: PLACE })) };
  return { panel: P.inicial(g), id: vi.id.it };
}
const valueOf = (panel, id) => CV.currentValue(panel.g.nodos.find((node) => node.id === id));
const press = (panel, target, point = PLACE) => pressWhileRunning(panel, CTX, target, point);
const typed = (panel, ...keys) => keys.reduce((now, key) => typeInPanel(now, { key }), panel);

test("a press at the very edge of a control's box types in it, and neither selects nor moves the control", () => {
  for (const [block, config, text, value] of [["control", { type: "i32", value: 7 }, "42", 42], ["str-control", { value: "" }, "ab", "ab"]]) {
    const { panel, id } = panelWith(block, config);
    const { x, y, casilla } = P.caja(panel.g.nodos[0]);
    for (const inset of [0, 2, 10]) {
      const { panel: writing } = press(panel, { tipo: "casilla", id }, { x: x + casilla + inset, y: y + inset });
      assert.equal(writing.edicion?.nodo, id, `${block}, ${inset} px inside`);
      assert.deepEqual([writing.seleccion, writing.accion], [[], null]);
      const erased = typed(writing, "Backspace", ...text);
      const { panel: confirmed } = press(erased, null);
      assert.equal(valueOf(confirmed, id), value);
    }
  }
});

test("a press inside the text being typed leaves it be, and one anywhere else takes it and does nothing more", () => {
  const { panel, id } = panelWith("control", { type: "i32", value: 7 });
  const box = { tipo: "casilla", id };
  const writing = typed(press(panel, box).panel, "1");
  assert.equal(press(writing, box).panel, writing);
  const { panel: after } = press(writing, { tipo: "paso", id, paso: 1 });
  assert.deepEqual([valueOf(after, id), after.edicion], [71, null], "the arrow did not step it too");
  assert.equal(valueOf(press(after, { tipo: "paso", id, paso: 1 }).panel, id), 72);
});

test("the edge of an array's element types in it, and an indicator's box and element do nothing", () => {
  const { panel, id } = panelWith("arr-control", { type: { array: "i32" }, value: [5, 6] });
  const { panel: writing } = press(panel, { tipo: "elem", id, k: 0 });
  assert.equal(writing.edicion?.elem, 0);
  for (const [block, config, target] of [["indicator", { type: "i32" }, { tipo: "casilla" }], ["arr-indicator", { type: { array: "i32" } }, { tipo: "elem", k: 0 }]]) {
    const shown = panelWith(block, config);
    assert.equal(press(shown.panel, { ...target, id: shown.id }).panel, shown.panel, block);
  }
});

test("a disabled or hidden control is not operated, and a Boolean follows its mechanical action", () => {
  const { panel, id } = panelWith("bool-control", { style: "ok-button", mechanical: "latch-when-released" });
  const button = { tipo: "objeto", id };
  const disabled = { ...panel, runProps: { objects: { [id]: { disabled: 1 } }, keyFocus: null } };
  assert.equal(press(disabled, button).panel, disabled);
  const actions = { "switch-when-pressed": [true, true], "switch-when-released": [false, true], "switch-until-released": [true, false], "latch-when-pressed": [true, true], "latch-when-released": [false, true] };
  for (const [mechanical, [held, released]] of Object.entries(actions)) {
    const { panel: at, id: which } = panelWith("bool-control", { style: "ok-button", mechanical });
    const { panel: down, pressed } = press(at, { tipo: "objeto", id: which });
    assert.deepEqual([!!valueOf(down, which), !!valueOf(releaseWhileRunning(down, pressed), which)], [held, released], mechanical);
  }
});
