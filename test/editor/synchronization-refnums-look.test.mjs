// The refnums of queues, notifiers and occurrences in the editor (DT-170): the page on the panel, the terminal, the constant and the wire,
// with the sizes and colours of LabVIEW 2026 Q3 (labview-captures/reports/2026-12-27-synchronization-look.md §3-§6, local evidence, never
// committed).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import { createOnTerminal } from "../../core/model/create-on-terminal.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import { typeLines } from "../../editor/src/context-help/type-lines.ts";
import * as FP from "../../editor/src/front-panel/front-panel.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",", undefined, "windows");
const QUEUE = { refnum: "Queue", of: "number" };
const NOTIFIER = { refnum: "Notifier", of: "string" };
const OCCURRENCE = { refnum: "Occurrence" };
const SIZES = [[QUEUE, [76, 48]], [NOTIFIER, [76, 48]], [OCCURRENCE, [21, 27]]];
const EDGE = "#00a0a0";

/** Create ▸ `kind` on the refnum input of `block`, unwired or wired to a refnum of `type`. */
function created(kind, type, [block, port]) {
  const { g, id } = Gr.crearNodo(Gr.nuevo(), CAT, block, 200, 60);
  return createOnTerminal(g, CAT, { terminal: { nodo: id, puerto: port, dir: "in" }, type, kind, x: 60, y: 60, label: "refnum" });
}
const SINKS = { Queue: ["release-queue", "queue"], Notifier: ["release-notifier", "notifier"], Occurrence: ["set-occurrence", "occurrence"] };
const nodeIn = ({ g, id }) => g.nodos.find((node) => node.id === id);
const diagramOf = (g) => D.contenido({ ...ED.inicial(), g }, CTX, Gr.tipos(g, CAT));

test("Create ▸ Constant on a refnum terminal makes the page of its type, wired", () => {
  for (const [type, size] of SIZES) {
    const made = created("constant", type, SINKS[type.refnum]);
    assert.ok(made.wired, `${type.refnum}: ${made.motivo}`);
    const box = D.caja(nodeIn(made), CTX);
    assert.deepEqual([box.ancho, box.alto], size, type.refnum);
    assert.ok(diagramOf(made.g).includes(`viewBox="0 0 ${size.join(" ")}"`), `${type.refnum}: its page is drawn`);
  }
});

test("the control of a refnum on the panel is its page, and says the type of its data", () => {
  for (const [type, size] of SIZES) {
    const made = created("control", type, SINKS[type.refnum]);
    assert.ok(made.wired, `${type.refnum}: ${made.motivo}`);
    const html = FP.contenido({ ...FP.inicial(made.g) }, CTX);
    assert.ok(html.includes(`viewBox="0 0 ${size.join(" ")}"`), `${type.refnum}: its page`);
    assert.match(html, new RegExp(`width:${size[0]}px;height:${size[1]}px`));
    const word = { Queue: ">DBL<", Notifier: ">abc<" }[type.refnum];
    if (word) assert.ok(html.includes(word), `${type.refnum}: ${word}`);
  }
});

test("each kind of refnum has a terminal of its own", () => {
  const terminals = SIZES.map(([type]) => diagramOf(created("control", type, SINKS[type.refnum]).g));
  assert.match(terminals[0], /#ff33ff/, "a queue's cells");
  assert.match(terminals[1], /#ffcc00/, "a notifier's disc");
  assert.doesNotMatch(terminals[2], /#ff33ff|#ffcc00|#00a000/, "an occurrence's ring");
});

test("the wire of a queue or a notifier goes round the wire of what it carries; an occurrence's is one line", () => {
  assert.deepEqual([QUEUE, NOTIFIER, OCCURRENCE].map(D.wireWidth), [5, 4, 1]);
  const queue = diagramOf(created("constant", QUEUE, SINKS.Queue).g);
  assert.match(queue, new RegExp(`stroke="${EDGE}" stroke-width="5".*stroke="#ff7f00" stroke-width="1"`, "s"));
  const notifier = diagramOf(created("constant", NOTIFIER, SINKS.Notifier).g);
  assert.match(notifier, new RegExp(`stroke="${EDGE}" stroke-width="4".*stroke="#ff00ff" stroke-width="1" stroke-dasharray="3 1"`, "s"));
  assert.doesNotMatch(diagramOf(created("constant", OCCURRENCE, SINKS.Occurrence).g), new RegExp(EDGE));
});

test("Context Help names the type of each refnum's wire, and that of its data below", () => {
  const lines = (type) => typeLines(type, "wire").map((line) => line.type);
  assert.deepEqual(lines({ refnum: "Notifier", of: "number" }), ["(Notifier Refnum)", "(double [64-bit real (~15 digit precision)])"]);
  assert.deepEqual(lines(OCCURRENCE), ["(occurrence)"]);
});
