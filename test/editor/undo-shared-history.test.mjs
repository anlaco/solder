// One history of Undo for the two windows of an OVI, and what a Run does to it (DT-165), as measured in LabVIEW 2026 Q3 (labview-captures/reports/2026-12-25-undo-history.md).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import * as CV from "../../core/model/control-values.ts";
import * as H from "../../editor/src/block-diagram/undo-history.mjs";
import { historyAfterRun, isOnlyOnDiagram, moveBetween, stepName, touchedBy } from "../../editor/src/window/undo-steps.mjs";
import { CAT, buildAdder } from "../helpers.mjs";

/** Two windows of an OVI: each has its copy of the history, and hears what the other does. */
function twoWindows(first) {
  const windows = { panel: H.nuevo(first), diagram: H.nuevo(first) };
  const other = (name) => (name === "panel" ? "diagram" : "panel");
  const tell = (name, change) => (windows[other(name)] = H.follow(windows[other(name)], change, windows[name].base));
  return {
    windows,
    edit(name, g, step) { windows[name] = H.registrar(windows[name], g, step); tell(name, { kind: H.CHANGE.STEP, name: step }); },
    undo(name) { windows[name] = H.deshacer(windows[name]).h; tell(name, { kind: H.CHANGE.UNDO }); return windows[name].base; },
    redo(name) { windows[name] = H.rehacer(windows[name]).h; tell(name, { kind: H.CHANGE.REDO }); return windows[name].base; },
  };
}

test("what is done in one window is undone and done again from either, the last first", () => {
  const states = ["none", "a moved", "Add moved", "b moved"].map((what) => ({ what }));
  const ovi = twoWindows(states[0]);
  ovi.edit("panel", states[1], "Move");
  ovi.edit("diagram", states[2], "Move");
  ovi.edit("panel", states[3], "Move");
  assert.deepEqual([ovi.undo("diagram"), ovi.undo("diagram"), ovi.undo("panel")].map(({ what }) => what), ["Add moved", "a moved", "none"]);
  assert.deepEqual([ovi.redo("panel"), ovi.redo("diagram")].map(({ what }) => what), ["a moved", "Add moved"]);
  assert.deepEqual(ovi.windows.panel, ovi.windows.diagram, "both menus say the same");
  assert.deepEqual([H.undoName(ovi.windows.panel), H.redoName(ovi.windows.diagram)], ["Move", "Move"]);
});

test("a move of the other window that this one cannot make is taken as an edit, and what is read again as no step", () => {
  const history = H.nuevo("a");
  assert.deepEqual(H.follow(history, { kind: H.CHANGE.UNDO }, "b").antes, ["a"]);
  assert.deepEqual(H.follow(H.registrar(history, "b"), { kind: H.CHANGE.REPLACE }, "b2"), { ...H.registrar(history, "b"), base: "b2" });
  assert.deepEqual(H.follow(history, undefined, "b").antes, ["a"], "a message that says nothing of it");
});

// Measured: labview-captures/reports/2026-12-26-arrow-undo-and-constants.md §A.
test("one Undo takes back a whole run of arrow presses, and the drag before it", () => {
  const arrow = (...ids) => H.moveOf("diagram", ids, { byArrow: true });
  const drag = (...ids) => H.moveOf("diagram", ids, { byArrow: false });
  const statesAfter = (...moves) => {
    const history = moves.reduce((all, move, index) => H.registrar(all, index + 1, "Move", move), H.nuevo(0));
    return [...history.antes, history.base];
  };
  assert.deepEqual(statesAfter(arrow("a"), arrow("a"), arrow("a")), [0, 3]);
  assert.deepEqual(statesAfter(drag("a"), arrow("a")), [0, 2], "the drag too");
  assert.deepEqual(statesAfter(arrow("a"), drag("a"), drag("a")), [0, 1, 2, 3], "a drag is a step of its own");
  assert.deepEqual(statesAfter(arrow("a"), arrow("b"), arrow("a")), [0, 1, 2, 3], "another object splits the run");
  assert.deepEqual(statesAfter(arrow("a"), undefined, arrow("a")), [0, 1, 2, 3], "and so does another edit");
  assert.deepEqual(statesAfter(arrow("a", "b"), arrow("b", "a")), [0, 2], "in whatever order they were selected");
  assert.deepEqual(statesAfter(H.moveOf("panel", ["a"], { byArrow: true }), arrow("a")), [0, 1, 2], "a control and its terminal are two objects");
});

test("a run of arrow presses is undone and done again whole, from either window, and one after an Undo is another step", () => {
  const move = H.moveOf("diagram", ["a"], { byArrow: true });
  const press = (history, state) => H.follow(history, { kind: H.CHANGE.STEP, name: "Move", move }, state);
  const run = press(press(H.nuevo(0), 1), 2);
  const undone = H.deshacer(run);
  assert.deepEqual([undone.g, H.rehacer(undone.h).g, H.undoName(run)], [0, 2, "Move"]);
  assert.deepEqual(press(H.deshacer(press(H.registrar(H.nuevo(0), 1), 2)).h, 3).antes, [0, 1]);
});

test("what moves is what an arrow key moves and what a drag lets go of, and not a copy nor a click", () => {
  const g = { nodos: [{ id: "a" }], cables: [] };
  const [dragging, dropped] = [{ g, seleccion: ["a"], accion: { tipo: "mover" } }, { g, seleccion: ["a"], accion: null }];
  assert.deepEqual(moveBetween("panel", dragging, dropped, false), { moved: "panel:a", byArrow: false });
  assert.deepEqual(moveBetween("panel", dropped, dropped, true), { moved: "panel:a", byArrow: true });
  assert.equal(moveBetween("panel", dropped, dropped, false), undefined);
  assert.equal(moveBetween("panel", { ...dragging, accion: { tipo: "mover", duplicar: true } }, dropped, false), undefined);
});

test("the windows say which presses are an arrow's, and tell each other what moved", () => {
  const source = readFileSync(new URL("../../editor/src/window/editor-window.mjs", import.meta.url), "utf8");
  assert.equal(source.match(/\.flecha\(.*\{ byArrow: true \}\)/g)?.length, 2);
  assert.match(source, /H\.registrar\(historial, shared, name, move\)/);
  assert.match(source, /kind: H\.CHANGE\.STEP, name, move \}/);
});

test("99 steps are kept", () => {
  let history = H.nuevo(0);
  for (let step = 1; step <= 150; step++) history = H.registrar(history, step, "Move");
  assert.deepEqual([history.antes.length, history.names.antes.length, history.antes[0]], [99, 99, 51]);
});

const adder = () => {
  const { g, ids } = buildAdder();
  return { g, ids };
};
const moved = (g, id, dx) => ({ ...g, nodos: g.nodos.map((node) => (node.id === id ? { ...node, x: node.x + dx } : node)) });

test("a step is called what LabVIEW calls it, and nothing when its name was not read", () => {
  const { g, ids } = adder();
  assert.equal(stepName(g, moved(g, ids.add, 5)), "Move");
  assert.equal(stepName(g, Gr.moverEnPanel(g, [ids.x], 5, 0)), "Move");
  assert.equal(stepName(g, Gr.borrar(g, [ids.add])), "Delete");
  assert.equal(stepName(g, Gr.crearNodo(g, CAT, "sub", 0, 0).g), "Create");
  assert.equal(stepName(g, CV.setCurrentValue(g, ids.x, 5)), "Data Change");
  assert.equal(stepName(g, CV.makeCurrentValuesDefault(CV.setCurrentValue(g, ids.x, 5))), "Data Change");
  assert.equal(stepName(g, Gr.fijarEtiqueta(g, ids.x, "other")), undefined);
  assert.equal(stepName(g, { ...g, cables: [] }), undefined);
  const cluster = (x, value) => ({ nodos: [{ id: "c", tipo: "cluster-control", panel: { x: 0, y: 0 }, config: { value: [value], elements: [{ tipo: "control", x, y: 0, config: { value } }] } }], cables: [] });
  assert.deepEqual([stepName(cluster(0, 1), cluster(9, 1)), stepName(cluster(0, 1), cluster(0, 2))], ["Move", "Data Change"], "of an element of a cluster too");
});

test("Undo selects what it has put back, in the window it is in, and opens the diagram for what is only there", () => {
  const { g, ids } = adder();
  const [addMoved, xMoved] = [moved(g, ids.add, 5), Gr.moverEnPanel(g, [ids.x], 5, 0)];
  assert.deepEqual([touchedBy(addMoved, g, false), touchedBy(addMoved, g, true)], [[ids.add], []]);
  assert.deepEqual([touchedBy(xMoved, g, true), touchedBy(xMoved, g, false)], [[ids.x], []]);
  assert.deepEqual(touchedBy(Gr.borrar(g, [ids.add]), g, false), [ids.add]);
  const cluster = (x) => ({ nodos: [{ id: "c", tipo: "cluster-control", panel: { x: 0, y: 0 }, config: { elements: [{ tipo: "control", x, y: 0 }] } }], cables: [] });
  assert.deepEqual(touchedBy(cluster(0), cluster(9), false), [], "an element moved in its cluster is nothing of the diagram");
  assert.deepEqual([isOnlyOnDiagram(addMoved, g), isOnlyOnDiagram(xMoved, g)], [true, false]);
});

test("a Run is no step: Undo leaves what it shows, and what had been undone is done again", () => {
  const { g, ids } = adder();
  const withMove = H.registrar(H.nuevo(g), moved(g, ids.add, 5), "Move");
  const run = (history) => historyAfterRun(history, CV.setCurrentValue(history.base, ids.sum, 9));
  const shows = (state) => state.nodos.find((node) => node.id === ids.sum).currentValue;
  const afterRun = run(withMove);
  assert.equal(H.undoName(afterRun), "Move");
  const undone = H.deshacer(afterRun);
  assert.deepEqual([shows(undone.g), undone.g.nodos.find((node) => node.id === ids.add).x], [9, g.nodos.find((node) => node.id === ids.add).x], "Add goes back and the indicator stays");
  const undoneBefore = run(H.deshacer(withMove).h);
  assert.equal(H.redoName(undoneBefore), "Move");
  assert.equal(shows(H.rehacer(undoneBefore).g), 9);
});

test("what the operator did to a control during the Run is a step, and what the program wrote in one is not", () => {
  const { g, ids } = adder();
  const after = CV.setCurrentValue(CV.setCurrentValue(g, ids.x, 4), ids.sum, 4);
  const operated = historyAfterRun(H.nuevo(g), after);
  assert.equal(H.undoName(operated), "Data Change");
  const undone = H.deshacer(operated).g;
  const value = (state, id) => state.nodos.find((node) => node.id === id).currentValue;
  assert.deepEqual([value(undone, ids.x), value(undone, ids.sum)], [undefined, 4]);
  assert.equal(historyAfterRun(H.nuevo(g), after, new Set([ids.x])).antes.length, 0);
});

test("both windows know what the operator did in a Run from what the program did, whichever window it was done in", () => {
  const source = readFileSync(new URL("../../editor/src/window/editor-window.mjs", import.meta.url), "utf8");
  assert.match(source, /if \(!byOperator\) writtenByRun\.add\(nodo\);/);
  assert.match(source, /controlesEscritos \?\? \{\}\)\) setControlFromRun\(nodo, valor, data\);/);
});
