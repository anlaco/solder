// The Variant control and indicator on the Front Panel (DT-147): the palette, the box, the text of each kind of data, the
// menu, typing, resizing, arrays of them and the file. Every measure and every text comes from
// labview-captures/reports/2026-12-24-variant-look-panel.md (local evidence, never committed).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as CV from "../../core/model/control-values.ts";
import * as Gr from "../../core/model/graph.ts";
import { createOnTerminal } from "../../core/model/create-on-terminal.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import * as G from "../../editor/src/common/glyphs.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import * as PO from "../../editor/src/front-panel/panel-operation.mjs";
import * as RV from "../../editor/src/window/run-values.mjs";
import { variantLines } from "../../editor/src/front-panel/variant-text.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import { celdasSubpaleta } from "../../editor/src/window/window-view.mjs";
import { CAT, INV, buildOVI } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ".");
const FOLDER = "palette.controls.modern.variant-and-class";
const MENU = "context.variant-control";

const plain = (type, value, attributes = []) => ({ type, value, attributes });
const text = (variant, options) => variantLines(variant, options).map((line) => line.text);
const placed = (block, config, point = { x: 100, y: 100 }) => P.confirmar(P.pulsar(P.moverA(P.coger(P.inicial(), block, config), CTX, point), CTX, { tipo: "fondo" }, point));
const only = (p) => p.g.nodos[0];
const html = (p) => P.objectHtml(p, CTX, only(p).id);
const menuOf = (p) => ED.abrirMenu(p, P.menuDe(only(p)), only(p).id, 0, 0);

test("Controls Modern Variant and Class places a Variant indicator, as LabVIEW does", () => {
  const { columnas, sitios } = celdasSubpaleta(INV, FOLDER);
  assert.equal(columnas, 2);
  assert.deepEqual(sitios.filter((s) => s.e.etiqueta !== "Thumbtack").map((s) => [s.fila, s.columna, s.e.etiqueta]), [[0, 0, "Variant"], [0, 1, "LabVIEW Object"]]);
  assert.ok(esHueco(INV.entrada(`${FOLDER}.labview-object`)));
  assert.ok(G.CONTROLES.variant && G.CONTROLES["labview-object"], "both icons are drawn");
  const p = placed(INV.entrada(`${FOLDER}.variant`).bloque);
  assert.equal(only(p).tipo, "variant-indicator");
  assert.equal(only(p).label.text, "Variant");
  const { ancho, alto } = P.caja(only(p));
  assert.deepEqual([ancho, alto], [150, 75]);
});

test("a control and an indicator are drawn the same: a field with scroll bars that shows nothing while empty", () => {
  for (const block of ["variant-control", "variant-indicator"]) {
    assert.match(html(placed(block)), /class="objeto-panel sd-(control|indicator) sd-variant sd-scrolls"/);
    assert.match(html(placed(block)), /<span class="sd-value"><\/span>/);
  }
});

test("a variant shows its data as LabVIEW writes it, by its type", () => {
  const cases = [
    [undefined, []],
    [{ attributes: [] }, []],
    [plain("i32", 7), ["7"]],
    [{ ...plain("number", 2.5), label: "Voltage" }, ["2.500E+0"]],
    [plain("number", -1.25), ["-1.250E+0"]],
    [plain("string", "abc"), ['"abc"']],
    [plain({ array: "number" }, [1.5, 2.5, 3.5]), ["[3]", "[ 0] -> 1.500E+0", "[ 1] -> 2.500E+0", "[ 2] -> 3.500E+0"]],
    [plain({ array: "boolean" }, [false, true]), ["[2]", "[ 0] -> FALSE", "[ 1] -> TRUE"]],
    [plain("variant", plain("i32", 7)), ["<Variant", ": 7>"]],
    [plain("variant", { attributes: [] }), ["<Variant", ": Empty>"]],
    [plain({ array: "variant" }, [plain("i32", 7), plain("boolean", true)]), ["[2]", "[ 0] -> <Variant", ": 7>", "[ 1] -> <Variant", ": TRUE>"]],
    [plain({ cluster: [{ name: "Count", type: "i32" }, { name: "Name", type: "string" }] }, [0, ""]), ["'Count' -> 0", "'Name' -> \"\""]],
    [plain({ cluster: [{ name: "", type: "i32" }, { name: "", type: "string" }] }, [3, "two\nlines"]), ["'' -> 3", "'' -> \"two", 'lines"']],
  ];
  for (const [variant, lines] of cases) assert.deepEqual(text(variant), lines);
});

test("a float has three decimals and an exponent that goes three by three", () => {
  const shown = [[0, "0.000E+0"], [1e-5, "10.000E-6"], [0.05, "50.000E-3"], [0.9996, "999.600E-3"], [999.9994, "999.999E+0"], [999.9996, "1.000E+3"], [1e6, "1.000E+6"],
    [123456.789, "123.457E+3"], [-0.0005, "-500.000E-6"], [1e-300, "1.000E-300"], [607.25, "607.250E+0"], [425600, "425.600E+3"],
    // Not in the measure: a rounding that adds a digit and stays in its three.
    [9.9996, "10.000E+0"], [NaN, "NaN"], [-Infinity, "-Inf"]];
  for (const [value, expected] of shown) assert.deepEqual(text(plain("number", value)), [expected]);
  assert.deepEqual(text(plain("sgl", Math.fround(0.1))), ["100.000E-3"]);
  const withComma = D.contexto(CAT, D.glifosPorBloque(INV), ",");
  const p = placed("variant-indicator", { value: plain("number", 2.5) });
  assert.match(P.objectHtml(p, withComma, only(p).id), />2\.500E\+0</, "a point, also where the panel's other numbers have a comma");
});

test("an array or a cluster inside something else is written close", () => {
  const PAIR = { cluster: [{ name: "", type: "i32" }, { name: "", type: "string" }] };
  const holding = (type, value) => plain({ cluster: [{ name: "", type: "i32" }, { name: "", type }] }, [1, value]);
  assert.deepEqual(text(holding(PAIR, [3, "two"])), ["'' -> 1", "'' -> {3, \"two\"}"]);
  assert.deepEqual(text(holding({ array: "string" }, ["s", "s"])), ["'' -> 1", "'' -> [2]", '("s", "s")']);
  assert.deepEqual(text(holding({ array: "i32" }, [])), ["'' -> 1", "'' -> [0]", "()"]);
  assert.deepEqual(text(holding({ array: "number", dims: 2 }, [[1, 2, 3], [4, 5, 6]])), ["'' -> 1", "'' -> [2x3]"]);
  assert.deepEqual(text(plain({ array: PAIR }, [[3, "two"], [3, "two"]])), ["[2]", '[ 0] -> {3, "two"}', '[ 1] -> {3, "two"}']);
  assert.deepEqual(text(plain({ array: "i32", dims: 2 }, [[7, 7, 7], [7, 7, 7]])), ["[2x3]"], "an array of two dimensions says only its size");
  assert.deepEqual(text(plain({ array: "i32" }, [])), ["[0]"]);
});

test("a path is quoted, an enum is its item, and a variant inside another tells no attributes", () => {
  assert.match(text(plain("path", { kind: 0, components: ["tmp", "a b.txt"] }), { rules: "posix" })[0], /^".*a b\.txt"$/);
  assert.deepEqual(text(plain({ enum: ["Bake", "Grill"] }, 1)), ["Grill"]);
  const unit = [{ name: "unit", variant: plain("string", "V") }];
  assert.deepEqual(text(plain("variant", plain("i32", 7, unit))), ["<Variant", ": 7>"]);
  assert.deepEqual(text(plain("variant", { attributes: unit })), ["<Variant", ": <void", ">>"]);
});

test("only the first line of an attribute goes further in", () => {
  const attributes = [{ name: "cal", variant: plain({ array: "number" }, [1.5, 1.5]) }, { name: "s", variant: plain("string", "one\ntwo") }];
  assert.deepEqual(variantLines({ attributes }).slice(1).map(({ text: shown, indent }) => [shown, indent]),
    [["'cal' -> [2]", 9], ["(1.500E+0, 1.500E+0)", 0], ["'s' -> \"one", 9], ['two"', 0]]);
});

test("the attributes go below the data, further in, and a blank line parts them", () => {
  const attributes = [{ name: "channel", variant: plain("i32", 2) }, { name: "unit", variant: plain("string", "V") }];
  assert.deepEqual(variantLines(plain("i32", 7, attributes)), [
    { text: "7", indent: 0 }, { text: "", indent: 0 }, { text: "2 Attribute(s):", indent: 0 }, { text: "'channel' -> 2", indent: 9 }, { text: "'unit' -> \"V\"", indent: 9 },
  ]);
  assert.deepEqual(text({ attributes: attributes.slice(1) }), ["1 Attribute(s):", "'unit' -> \"V\""], "a variant with no data");
});

test("a long variant is cut: a window is not stopped by an array of a million", () => {
  const lines = text(plain({ array: "i32" }, new Array(1e6).fill(1)));
  assert.equal(lines.length, 1002);
  assert.deepEqual([lines[0], lines.at(-1)], ["[1000000]", "…"]);
  const many = Array.from({ length: 3000 }, (_, index) => ({ name: `a${index}`, variant: plain("i32", index) }));
  assert.equal(text({ attributes: many }).length, 1002);
  const inside = text({ attributes: [{ name: "long", variant: plain({ array: "i32" }, new Array(1e6).fill(1)) }] });
  assert.ok(inside.at(-1).length < 5000 && inside.at(-1).endsWith("…)"), "inside something else too");
});

test("Show Type and Show Data choose what the variant shows of itself", () => {
  const voltage = { ...plain("number", 2.5, [{ name: "unit", variant: plain("string", "V") }]), label: "Voltage" };
  const type = "'Voltage': DBL (64-bit floating point)";
  assert.deepEqual(text(voltage, { showType: true }), [type, "", "2.500E+0", "", "1 Attribute(s):", "'unit' -> \"V\""]);
  assert.deepEqual(text(voltage, { showType: true, showData: false }), [type], "without the data the attributes go too");
  assert.deepEqual(text({ attributes: [] }, { showType: true }), ["'': void"]);
  assert.deepEqual(variantLines(plain({ array: "u8" }, []), { showType: true, showData: false }), [{ text: "'': 1D array of", indent: 0 }, { text: "'': U8 (8-bit unsigned integer)", indent: 12 }]);

  let p = placed("variant-indicator", { value: voltage });
  const ticked = () => ["show-type", "show-data"].filter((row) => ED.marcados(menuOf(p), CTX).has(`${MENU}.${row}`));
  assert.deepEqual(ticked(), ["show-data"], "as LabVIEW leaves a new one");
  p = ED.orden(menuOf(p), `${MENU}.show-type`, CTX);
  assert.deepEqual(ticked(), ["show-type", "show-data"]);
  assert.match(html(p), /&#39;Voltage|'Voltage': DBL/);
  p = ED.orden(menuOf(ED.orden(menuOf(p), `${MENU}.show-type`, CTX)), `${MENU}.show-data`, CTX);
  assert.deepEqual(ticked(), []);
  assert.doesNotMatch(html(p), /sd-scrolls|sd-line/, "with neither, the scroll bars go too");
  const reopened = leer(aTexto(p.g, CAT), CAT).nodos[0];
  assert.equal(reopened.config["show-data"], false, "the file keeps it");
  p = ED.orden(menuOf(p), `${MENU}.show-data`, CTX);
  assert.equal("show-data" in JSON.parse(JSON.stringify(only(p).config)), false, "the default is not kept");
});

test("the Variant control has its measured menu on the panel", () => {
  const rows = (root) => INV.hijos(root).map((entry) => entry.etiqueta);
  assert.deepEqual(rows(MENU), ["Visible Items", "Find Terminal", "Change to Indicator", "Change to Array", "Make Type Def.", "Description and Tip...", "Create", "Replace", "Data Operations", "Advanced",
    "Fit Control to Pane", "Scale Object with Pane", "Show Type", "Show Data", "Properties"]);
  assert.deepEqual(rows(`${MENU}.data-operations`), ["Reinitialize to Default Value", "Make Current Value Default", "Cut Data", "Copy Data", "Paste Data", "Clear Data"]);
  assert.deepEqual(rows(`${MENU}.visible-items`), ["Label", "Caption", "Scrollbar"]);
  const { rotulos } = ED.variantes(menuOf(placed("variant-indicator")), CTX, INV);
  assert.equal(rotulos.get(`${MENU}.change-to-indicator`), "Change to Control");
  assert.equal(rotulos.get(`${MENU}.advanced.hide-control`), "Hide Indicator");
});

test("Change to Control turns the indicator into a control and back, with its wire", () => {
  const { g, id } = buildOVI(CAT, (b) => { b.node("source", "to-variant"); b.node("shown", "variant-indicator"); b.wire("source.variant", "shown.value"); });
  const change = (graph) => ED.orden(ED.abrirMenu({ ...ED.inicial(), g: graph }, MENU, id.shown, 0, 0), `${MENU}.change-to-indicator`, CTX).g;
  const kindAndPort = (graph) => [graph.nodos.find((n) => n.id === id.shown).tipo, graph.cables[0].a.puerto];
  assert.deepEqual(kindAndPort(change(g)), ["variant-control", "result"]);
  assert.deepEqual(kindAndPort(change(change(g))), ["variant-indicator", "value"]);
});

test("Data Operations of a variant makes its current value its default, and the file keeps it", () => {
  const value = { ...plain("i64", 2n ** 62n + 1n, [{ name: "limit", variant: plain("number", NaN) }]), label: "Big" };
  const p = placed("variant-control");
  const withValue = { ...p, g: CV.setCurrentValue(p.g, only(p).id, value) };
  const made = ED.orden(menuOf(withValue), `${MENU}.data-operations.make-current-value-default`, CTX);
  assert.deepEqual(CV.defaultValue(only(made)), value);
  assert.deepEqual(leer(aTexto(made.g, CAT), CAT).nodos[0].config.value, value, "every digit of the I64, and NaN");
  const back = ED.orden(menuOf({ ...withValue }), `${MENU}.data-operations.reinitialize-to-default-value`, CTX);
  assert.deepEqual(CV.currentValue(only(back)) ?? CV.EMPTY_VARIANT, CV.EMPTY_VARIANT);
});

test("a file whose variant is not one, or whose data is not of its type, is refused by name", () => {
  for (const bad of [5, { attributes: "none" }, { type: "string", value: 5, attributes: [] }, { value: 5, attributes: [] }, { attributes: [{ name: "x", variant: 3 }] }]) {
    const file = JSON.parse(aTexto(placed("variant-control").g, CAT));
    file["front-panel"][0].default = bad;
    assert.throws(() => leer(JSON.stringify(file), CAT), /"variant-control_1" holds .* must be a variant/, JSON.stringify(bad));
  }
});

test("Create Control and Create Indicator on a variant terminal make them, wired", () => {
  const { g, id } = buildOVI(CAT, (b) => b.node("set", "set-variant-attribute"));
  for (const [kind, port, dir] of [["control", "variant", "in"], ["indicator", "variant-out", "out"]]) {
    const made = createOnTerminal(g, CAT, { terminal: { nodo: id.set, puerto: port, dir }, type: "variant", kind, x: 0, y: 0, label: "Variant" });
    assert.equal(made.wired, true);
    assert.equal(made.g.nodos.find((n) => n.id === made.id).tipo, `variant-${kind}`);
  }
});

test("nothing is typed into a variant, editing or running, alone or in an array", () => {
  const p = placed("variant-control");
  assert.equal(P.typesInValueBox(only(p)), false);
  assert.doesNotMatch(html(p), /data-casilla/, "a press on the text is one on the object");
  const array = placed("arr-control", { type: { array: "variant" }, value: [plain("i32", 7)] });
  assert.equal(P.editarElemento(array, CTX, only(array).id, 0, false).edicion, null);
});

test("an array of variants shows each one's text in a cell of a Variant's size", () => {
  for (const type of [{ array: "variant" }, { array: "variant", dims: 2 }]) {
    const variant = plain("i32", 7, [{ name: "unit", variant: plain("string", "V") }]);
    const p = placed("arr-indicator", { type, value: type.dims ? [[variant]] : [variant] });
    assert.match(html(p), /sd-element-variant"><span class="sd-value"><span class="sd-line">7<\/span>/);
    assert.match(html(p), /width:150px;height:75px"/);
  }
});

test("a variant is resized both ways down to 16 by 22, where it has no scroll bars", () => {
  const p = placed("variant-indicator");
  const selected = { ...p, seleccion: [only(p).id] };
  const { x, y, ancho, alto } = P.caja(only(p));
  const corner = { x: x + ancho, y: y + alto };
  const dragged = P.moverA(P.pulsar(selected, CTX, { tipo: "asa-control", id: only(p).id, lado: "se" }, corner), CTX, { x: x + 1, y: y + 1 });
  const smallest = P.caja(only(dragged));
  assert.deepEqual([smallest.ancho, smallest.alto], [16, 22]);
  assert.doesNotMatch(html(dragged), /sd-scrolls/);
});

test("a press on a scroll bar scrolls, and nothing else", () => {
  const field = { clientLeft: 1, clientTop: 1, clientWidth: 124, clientHeight: 53, scrollHeight: 200, getBoundingClientRect: () => ({ left: 100, top: 100 }) };
  const target = { closest: (selector) => (selector.includes("sd-scrolls") ? field : null) };
  assert.equal(PO.isOnScrollBar({ target, clientX: 150, clientY: 120 }), false, "on the text");
  assert.equal(PO.isOnScrollBar({ target, clientX: 230, clientY: 120 }), true, "on the vertical one");
  assert.equal(PO.isOnScrollBar({ target, clientX: 150, clientY: 160 }), true, "on the horizontal one");
  assert.equal(PO.wheelScrollsText({ target }), true);
  assert.equal(PO.isOnScrollBar({ target: { closest: () => null }, clientX: 0, clientY: 0 }), false);
});

test("what a Run leaves in a variant indicator is its current value", () => {
  const p = placed("variant-indicator");
  const shown = plain("i64", 5n);
  const first = RV.afterRun(p.g, { [only(p).id]: shown });
  assert.deepEqual(CV.currentValue(first.graph.nodos[0]), shown);
  const second = RV.afterRun(first.graph, { [only(p).id]: plain("i64", 6n) });
  assert.deepEqual(CV.currentValue(second.graph.nodos[0]), plain("i64", 6n));
});
