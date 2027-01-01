// User events and dynamic registration in the editor (DT-185): the palette, the nodes and their terminals, the refnums, the wires and
// the dynamic event terminals, as LabVIEW 2026 Q3 has them (labview-captures/reports/2027-01-01-dynamic-events.md,
// 2027-01-01-dynamic-events-look.md and 2027-01-01-dynamic-events-dialog.md, local evidence, never committed). The drawings are ours.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import { createOnTerminal } from "../../core/model/create-on-terminal.ts";
import { withCases, withRegistrationTerminal } from "../../core/model/event-structure-edits.ts";
import { shownItems } from "../../core/model/event-structure.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import { EVENT_NODES } from "../../editor/src/block-diagram/event-node-places.ts";
import * as MN from "../../editor/src/block-diagram/measured-nodes.mjs";
import * as EE from "../../editor/src/block-diagram/edit-events-dialog.mjs";
import { ultimo } from "../../editor/src/common/labview-inventory.mjs";
import { collect } from "../../editor/src/debugging/error-list.mjs";
import * as FP from "../../editor/src/front-panel/front-panel.mjs";
import { celdasSubpaleta } from "../../editor/src/window/window-view.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",");
const EVENTS = "palette.functions.programming.dialog-and-user-interface.events";
const DYNAMIC_TERMINALS = "context.event-structure.visible-items.dynamic-event-terminals";
const TEAL = "#007f7f";
const USER_EVENT = { refnum: "User Event", of: "i32", name: "alpha" };
const REGISTRATION = { refnum: "Event Registration", sources: [] };

const nodeIn = (g, type) => g.nodos.find((node) => node.tipo === type);
const drawn = (g) => D.contenido({ ...ED.inicial(), g }, CTX, Gr.tipos(g, CAT));

/** A diagram that grows by its nodes and wires, as a user places them. */
class Diagram {
  constructor() { this.g = Gr.nuevo(); }
  node(type, config, x = 0, y = 0) {
    const made = Gr.crearNodo(this.g, CAT, type, x, y);
    this.g = config ? Gr.fijarConfig(made.g, made.id, config) : made.g;
    return made.id;
  }
  wire(from, fromPort, to, toPort) {
    const { g, motivo } = Gr.conectar(this.g, CAT, { nodo: from, puerto: fromPort, dir: "out" }, { nodo: to, puerto: toPort, dir: "in" });
    assert.equal(motivo, undefined);
    this.g = g;
  }
  /** A user event called `label`, of the type of the constant `type`. */
  userEvent(label, type = "num-const", config = { type: "i32", value: 0 }) {
    const data = this.node(type, config);
    this.g = { ...this.g, nodos: this.g.nodos.map((node) => (node.id === data ? { ...node, label: { text: label } } : node)) };
    const create = this.node("create-user-event");
    this.wire(data, "result", create, "user-event-datatype");
    return create;
  }
}

/** Two user events registered together, and an Event Structure with its dynamic terminal wired. */
function registered() {
  const diagram = new Diagram();
  const events = [diagram.userEvent("alpha"), diagram.userEvent("beta", "str-const", { value: "" })];
  const register = diagram.node("register-for-events", { inputs: events.length });
  events.forEach((event, row) => diagram.wire(event, "user-event", register, `event-source-${row}`));
  const made = Gr.crearEstructura(diagram.g, CAT, "event-structure", 300, 100, 300, 200);
  diagram.g = withRegistrationTerminal(made.g, CAT, made.id);
  diagram.wire(register, "registration-out", nodeIn(diagram.g, "event-registration").id, "registration");
  return { diagram, structure: made.id, register };
}
const handling = (place) => ({ eventos: [{ event: "user-event", source: { dynamic: place } }] });

test("Events has LabVIEW's cells", () => {
  const cells = celdasSubpaleta(INV, EVENTS).sitios.filter(({ e }) => ultimo(e.id) !== "thumbtack").map(({ fila, columna, e }) => [fila + 1, columna + 1, e.etiqueta]);
  assert.deepEqual(cells, [
    [1, 1, "Register For Events"], [1, 2, "Event Structure"], [1, 3, "Unregister For Events"], [1, 4, "Flush Event Queue"],
    [2, 1, "Create User Event"], [2, 2, "Generate User Event"], [2, 3, "Destroy User Event"],
  ]);
});

test("the functions of Events are placed from their palette", () => {
  const blocks = INV.hijos(EVENTS).map((entry) => entry.bloque).filter((block) => block && block !== "event-structure");
  assert.deepEqual([...blocks].sort(), [...Object.keys(EVENT_NODES), "register-for-events"].sort());
  for (const block of blocks) {
    let d = ED.coger(ED.inicial(), block);
    d = ED.pulsar(ED.moverA(d, CTX, { x: 100, y: 100 }), CTX, { tipo: "fondo" }, { x: 100, y: 100 });
    assert.equal(d.g.nodos[0].tipo, block);
    const { ancho, alto } = D.caja(d.g.nodos[0], CTX);
    assert.deepEqual([ancho, alto], block === "register-for-events" ? [94, 35] : [32, 32], block);
    assert.match(drawn(d.g), /<svg/, `${block} is drawn`);
  }
});

test("each terminal is where LabVIEW has it", () => {
  const ends = (block, config) => {
    const diagram = new Diagram();
    diagram.node(block, config);
    return D.terminales(diagram.g.nodos[0], CTX, diagram.g).map(({ puerto, x, y }) => `${puerto} ${x},${y}`);
  };
  assert.deepEqual(ends("generate-user-event"), ["user-event 0,4", "event-data 0,12", "priority 12,0", "error-in 0,28", "user-event-out 32,4", "error-out 32,28"]);
  assert.deepEqual(ends("flush-event-queue").slice(0, 6), ["registration 0,4", "include-static-events 0,12", "event-type 0,20", "error-in 0,28", "oldest-event-time 12,0", "keep-most-recent 12,32"]);
  assert.deepEqual(ends("register-for-events", { inputs: 2 }), ["registration 0,4.5", "error-in 0,13.5", "event-source-0 0,26", "event-source-1 0,42", "registration-out 94,4.5", "error-out 94,13.5"]);
});

test("the rows of Register For Events say what each is registered for", () => {
  const diagram = new Diagram();
  const register = diagram.node("register-for-events", { inputs: 2 });
  assert.match(drawn(diagram.g), /fill="#000000">Event</, "nothing wired");
  diagram.wire(diagram.userEvent("alpha"), "user-event", register, "event-source-0");
  assert.match(drawn(diagram.g), new RegExp(`fill="${TEAL}">User Event<`));
  const control = Gr.crearEnPanel(diagram.g, CAT, "control", 20, 20, "Num");
  diagram.g = control.g;
  const reference = diagram.node("control-reference", { link: control.g.nodos.at(-1).name, type: { refnum: "Numeric" } });
  diagram.wire(reference, "reference", register, "event-source-1");
  assert.match(drawn(diagram.g), new RegExp(`fill="${TEAL}">Value Change<`));
});

test("a user event's wire goes round that of its data, and a registration's is striped", () => {
  assert.deepEqual([USER_EVENT, { refnum: "User Event", of: { cluster: [{ name: "n", type: "i32" }] } }, REGISTRATION].map(D.wireWidth), [5, 5, 3]);
  const html = drawn(registered().diagram.g);
  assert.match(html, /stroke="#00a0a0" stroke-width="5".*stroke="#0000ff" stroke-width="1"/s);
  assert.match(html, new RegExp(`stroke="${TEAL}" stroke-width="3"[^>]*/><polyline[^>]*stroke="#fff" stroke-width="1" stroke-dasharray="2 2"`));
});

test("a constant, a control and an indicator of each refnum are made on a terminal, with LabVIEW's sizes", () => {
  for (const [type, block, port, size] of [[USER_EVENT, "destroy-user-event", "user-event", [76, 48]], [REGISTRATION, "unregister-for-events", "registration", [21, 27]]]) {
    for (const kind of ["constant", "control"]) {
      const diagram = new Diagram();
      const nodo = diagram.node(block, undefined, 200, 60);
      const made = createOnTerminal(diagram.g, CAT, { terminal: { nodo, puerto: port, dir: "in" }, type, kind, x: 60, y: 60, label: "refnum" });
      assert.ok(made.wired, `${block}, ${kind}: ${made.motivo}`);
      const html = kind === "constant" ? drawn(made.g) : FP.contenido({ ...FP.inicial(made.g) }, CTX);
      assert.ok(html.includes(`viewBox="0 0 ${size.join(" ")}"`), `${block}, ${kind}`);
      assert.match(drawn(made.g), /<svg/);
    }
  }
});

test("Visible Items ▸ Dynamic Event Terminals shows one on each side, 14 x 12 and 20 px from the top, and hides them", () => {
  const diagram = new Diagram();
  const { g, id } = Gr.crearEstructura(diagram.g, CAT, "event-structure", 300, 100, 300, 200);
  const toggled = (from) => {
    const d = { ...ED.inicial(), g: from };
    const menu = D.menuDe(from.nodos.find((node) => node.id === id), null, from, false, CAT);
    return ED.orden(ED.abrirMenu(d, menu, id, 5, 5, null), DYNAMIC_TERMINALS, CTX, INV).g;
  };
  const shown = toggled(g);
  assert.deepEqual(D.caja(nodeIn(shown, "event-registration"), CTX), { x: 300, y: 120, ancho: 14, alto: 12 });
  assert.match(drawn(shown), /class="right-dynamic-terminal" style="position:absolute;left:286px;top:20px"/);
  assert.equal(nodeIn(toggled(shown), "event-registration"), undefined);
});

test("a case is named by its user event, and its event data node gives the event's refnum and data", () => {
  const { diagram, structure } = registered();
  const g = withCases(diagram.g, CAT, structure, [{ eventos: [{ event: "timeout" }], de: 0 }, handling(0)], 1);
  const html = drawn(g);
  assert.match(html, /\[1\]<\/tspan> &lt;alpha&gt;: User Event/);
  const node = g.nodos.find((candidate) => candidate.tipo === "event-data-node" && candidate.marco === 1);
  assert.deepEqual(shownItems(node), ["Source", "Type", "Time", "UsrEvtRef", "data:alpha"]);
  assert.match(html, />alpha<\/text>/, "the row shows the label alone");
  assert.doesNotMatch(html, />data:/);
  assert.equal(Gr.ejecutable(g, CAT, Gr.tipos(g, CAT)), true);
});

test("the error list says that a case's event is not in the registration any more", () => {
  const { diagram, structure } = registered();
  const g = withCases(diagram.g, CAT, structure, [{ eventos: [{ event: "timeout" }], de: 0 }, handling(5)], 1);
  const rows = JSON.stringify(collect({ graph: g, catalog: CAT, resolved: Gr.tipos(g, CAT), inventory: INV }));
  assert.match(rows, /the registration wired to it does not have/);
});

// ——— Edit Events and the menus ———

/** A third row, with the reference of the panel's numeric `Num`, in the diagram of `registered`. */
function withControlReference({ diagram, structure, register }) {
  const control = Gr.crearEnPanel(diagram.g, CAT, "control", 20, 20, "Num");
  diagram.g = Gr.fijarConfig(control.g, register, { inputs: 3 });
  const reference = diagram.node("control-reference", { link: control.g.nodos.at(-1).name, type: { refnum: "Numeric" } });
  diagram.wire(reference, "reference", register, "event-source-2");
  return { diagram, structure, register };
}
const editEvents = (g, structure, on = "new") => EE.open(g, CAT, g.nodos.find((node) => node.id === structure), on);
const clicked = (dialog, ...parts) => parts.reduce((open, part) => EE.click(open, `${EE.DIALOG_ID}.${part}`).dialog, dialog);
const sourceTexts = (dialog) => EE.sourceRows(dialog).map(({ text, unavailable }) => (unavailable ? `${text} (grey)` : text));

test("Edit Events lists what the registration brings, each with its event", () => {
  const { diagram, structure } = withControlReference(registered());
  const dialog = editEvents(diagram.g, structure);
  const [first, second, ...rest] = sourceTexts(dialog);
  assert.deepEqual([first, second, ...rest.slice(0, 5)], ["<Application>", "<This OVI>", "Dynamic", "<alpha>: User Event", "<beta>: User Event", "<Num>: Value Change", "Panes"]);
  const onAlpha = clicked(dialog, "dynamic-0");
  const html = EE.view(INV, onAlpha);
  assert.match(html, /Dynamic: &lt;alpha&gt;<\/span><span>User Event/, "its specifier, with the event already chosen");
  assert.match(html, /\[1\] &lt;alpha&gt;: User Event/, "its case");
  assert.deepEqual(EE.eventRows(onAlpha).map(({ text, hole }) => [text, hole]), [["User Event", false]]);
  assert.doesNotMatch(html, /Lock panel|Limit maximum|Instances/, "neither lock nor limit");
  assert.match(EE.view(INV, dialog), /Lock panel/);
  const ofControl = EE.eventRows(clicked(dialog, "dynamic-2"));
  assert.deepEqual(ofControl.map(({ text }) => text), ["Key", "Mouse", "Drag", "Shortcut Menu", "Value Change"]);
  assert.equal(ofControl.at(-1).event, "value-change");
});

test("with nothing registered Dynamic is grey and does nothing", () => {
  const { g, id } = Gr.crearEstructura(Gr.nuevo(), CAT, "event-structure", 300, 100, 300, 200);
  const dialog = editEvents(g, id);
  assert.ok(sourceTexts(dialog).includes("Dynamic (grey)"));
  assert.deepEqual(EE.click(dialog, `${EE.DIALOG_ID}.source-dynamic`).dialog.cases, dialog.cases);
});

test("OK gives the structure its dynamic case, and two user events may share one", () => {
  const { diagram, structure } = registered();
  const both = clicked(editEvents(diagram.g, structure), "dynamic-0", "add", "dynamic-1");
  const g = EE.apply(diagram.g, both);
  assert.match(drawn(g), /\[1\]<\/tspan> &lt;alpha&gt;, &lt;beta&gt;: User Event/);
  const shownIn = (graph) => shownItems(graph.nodos.find((node) => node.tipo === "event-data-node" && node.marco === 1));
  assert.deepEqual(shownIn(g), ["Source", "Type", "Time"]);
  assert.equal(Gr.ejecutable(g, CAT, Gr.tipos(g, CAT)), true);
  const alone = EE.apply(g, clicked(editEvents(g, structure, "this"), "row-1", "remove"));
  assert.deepEqual(shownIn(alone), ["Source", "Type", "Time", "UsrEvtRef", "data:alpha"]);
  assert.deepEqual(alone.nodos.find((node) => node.id === structure).config.marcos[1].eventos, [{ source: { dynamic: 0 }, event: "user-event" }]);
});

test("with its wire gone a dynamic case stays and breaks the OVI", () => {
  const { diagram, structure } = registered();
  const g = EE.apply(diagram.g, clicked(editEvents(diagram.g, structure), "dynamic-0"));
  const terminal = nodeIn(g, "event-registration");
  const unwired = { ...g, cables: g.cables.filter((wire) => wire.a.nodo !== terminal.id) };
  assert.equal(Gr.ejecutable(unwired, CAT, Gr.tipos(unwired, CAT)), false);
  assert.match(drawn(unwired), /: User Event/);
});

const menuOn = (g, id, port) => ED.abrirMenu({ ...ED.inicial(), g }, D.menuDe(g.nodos.find((node) => node.id === id), port, g, false, CAT), id, 5, 5, port);
const menuRows = (d) => {
  const html = D.menuContextual(INV, d.menu, ED.marcados(d, CTX), () => 50, ED.variantes(d, CTX, INV), { width: 2000, height: 2000 });
  return [...html.matchAll(/class="texto-menu"[^>]*>([^<]*)/g)].map(([, text]) => text.replaceAll("&amp;", "&"));
};

test("the menus of the dynamic terminal and of a row of Register For Events have LabVIEW's rows in their order", () => {
  const { diagram, register } = withControlReference(registered());
  const terminal = nodeIn(diagram.g, "event-registration").id;
  assert.deepEqual(menuRows(menuOn(diagram.g, terminal, "registration")), ["Create Constant", "Create Control", "Create Indicator", "Events Palette", "Remove and Rewire", "Properties"]);
  const own = ["Visible Items", "Help For Register For Events", "Examples", "Description and Tip...", "Add Breakpoint", "Events", "Add Element", "Remove Element"];
  const after = ["Create", "Replace", "Name Format", "Remove and Rewire", "Properties"];
  assert.deepEqual(menuRows(menuOn(diagram.g, register, "event-source-0")), [...own, "Events Palette", ...after]);
  assert.deepEqual(menuRows(menuOn(diagram.g, register, "event-source-2")), [...own, "Lock Panel Until Handler Completes", "Events Palette", "Application Control Palette", ...after]);
});

test("Events ticks what a row is registered for, and greys a control's other events", () => {
  const { diagram, register } = withControlReference(registered());
  const row = "context.register-for-events-source.events";
  const events = (port) => {
    const d = menuOn(diagram.g, register, port);
    const { submenus, redirigidos, desactivados } = ED.variantes(d, CTX, INV);
    const ticked = ED.marcados(d, CTX);
    return submenus.get(row).map(({ id, etiqueta }) => `${ticked.has(id) ? "✓ " : ""}${etiqueta}${redirigidos.has(id) || desactivados.has(id) ? " (grey)" : ""}`);
  };
  assert.deepEqual(events("event-source-0"), ["✓ User Event"]);
  const ofControl = events("event-source-2");
  assert.deepEqual([ofControl.length, ofControl[0], ofControl.at(-1)], [24, "Drag Ended (grey)", "✓ Value Change"]);
});

test("rows of Register For Events are added and removed from their menu", () => {
  const { diagram, register } = registered();
  const choose = (g, name, port) => ED.orden(menuOn(g, register, port), `context.register-for-events-source.${name}`, CTX, INV).g;
  const inputs = (g) => g.nodos.find((node) => node.id === register).config.inputs;
  const added = choose(diagram.g, "add-element", "event-source-0");
  assert.equal(inputs(added), 3);
  assert.deepEqual(added.cables.filter((wire) => wire.a.nodo === register).map((wire) => wire.a.puerto), ["event-source-0", "event-source-2"], "a wire stays on its row");
  assert.equal(inputs(choose(added, "remove-element", "event-source-1")), 2);
});

test("a dynamic terminal that is wired is not hidden", () => {
  const { diagram, structure } = registered();
  assert.ok(ED.variantes(menuOn(diagram.g, structure, null), CTX, INV).desactivados.has(DYNAMIC_TERMINALS));
});

test("Create Constant on a wired dynamic terminal makes a registration of its type, with no wire", () => {
  const { diagram } = registered();
  const d = ED.orden(menuOn(diagram.g, nodeIn(diagram.g, "event-registration").id, "registration"), "context.dynamic-event-terminal.create-constant", CTX, INV);
  assert.equal(nodeIn(d.g, "refnum-constant").config.type.sources.length, 2);
  assert.equal(d.g.cables.length, diagram.g.cables.length);
});

test("a row of Register For Events is its terminal from side to side, and its header moves the node", () => {
  const { diagram, register } = registered();
  const node = diagram.g.nodos.find((candidate) => candidate.id === register);
  const row = D.terminales(node, CTX, diagram.g).find(({ puerto }) => puerto === "event-source-0");
  assert.deepEqual([row.zona.ancho, row.zona.alto], [94, 16]);
  const header = D.terminales(node, CTX, diagram.g).filter(({ puerto }) => !puerto.startsWith("event-source"));
  assert.ok(header.every(({ zona }) => zona.ancho < 20));
});

test("Register For Events grows by its two edges, and its wires stay on their rows", () => {
  const { diagram, register } = registered();
  const nodeOf = (g) => g.nodos.find((candidate) => candidate.id === register);
  const node = nodeOf(diagram.g);
  assert.deepEqual(MN.growthHandles(node, D.caja(node, CTX)).map(({ side }) => side), ["arriba", "abajo"]);
  const above = MN.stretchedNode(diagram.g, CAT, register, "arriba", -16);
  assert.deepEqual([nodeOf(above).config.inputs, nodeOf(above).y], [3, node.y - 16]);
  assert.deepEqual(above.cables.filter((wire) => wire.a.nodo === register).map((wire) => wire.a.puerto), ["event-source-1", "event-source-2"]);
  assert.equal(nodeOf(MN.stretchedNode(diagram.g, CAT, register, "abajo", 16)).config.inputs, 3);
});

test("a right-click on a wired row opens the row's menu, and on the refnum's terminal the wire's", () => {
  const { diagram, register } = registered();
  const over = (puerto, dir) => ED.wireForMenu(diagram.g, { tipo: "terminal", nodo: register, puerto, dir });
  assert.equal(over("event-source-0", "in"), undefined);
  assert.equal(over("registration-out", "out")?.de.nodo, register);
});
