// The functions of Programming ▸ String and Comparison of DT-156 and DT-157 in the editor, as measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-25-string-rest.md
// §A, §C).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as Gr from "../../core/model/graph.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as MN from "../../editor/src/block-diagram/measured-nodes.mjs";
import { STRING_NODES } from "../../editor/src/block-diagram/string-node-places.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = { cat: CAT, glifos: D.glifosPorBloque(INV), medir: (text) => text.length * 6, panelSize: { ancho: 600, alto: 400 } };
const STRING = "palette.functions.programming.string";
/** The comparisons LabVIEW draws a pixel wider than what their terminals take: the triangle's tip (measured on 2026-12-29). */
const TRIANGLES = new Set(["printable", "lexical-class", "empty-array"]);
const placed = (block, config) => {
  const { g, id } = Gr.crearNodo(Gr.nuevo(), CAT, block, 100, 100);
  return { d: { ...ED.inicial(), g: config ? Gr.fijarConfig(g, id, config) : g }, id };
};
const nodeOf = (d, id) => d.g.nodos.find((node) => node.id === id);
const zonesOf = (node, dir) => MN.terminalPlaces(node, dir, D.caja(node, CTX), CAT);
const names = (id) => INV.hijos(id).map((entry) => entry.id.split(".").at(-1));

test("every new node goes on the diagram with the size and the terminals LabVIEW gives it", () => {
  const inPalette = new Set(INV.entradas.map(({ bloque }) => bloque));
  for (const [block, places] of Object.entries(STRING_NODES)) {
    assert.ok(inPalette.has(block), `${block} is in the palette`);
    const { d, id } = placed(block);
    const node = nodeOf(d, id);
    const { ancho, alto } = D.caja(node, CTX);
    assert.deepEqual([[ancho, alto], zonesOf(node, "in"), zonesOf(node, "out")], [[places.size[0] + (TRIANGLES.has(block) ? 1 : 0), places.size[1]], places.in, places.out], block);
    assert.match(D.contenido(d, CTX, Gr.tipos(d.g, CAT)), /<div class="glifo-nodo"[^>]*><svg[^>]*><\w/, `${block} has an icon`);
  }
});

test("every measured node keeps a middle that no terminal takes, to grab it by", () => {
  const measured = INV.entradas.flatMap(({ bloque }) => (bloque && MN.hasMeasuredTerminals({ tipo: bloque }) ? [bloque] : []));
  assert.ok(measured.includes("transpose-2d-array") && measured.length > 40);
  for (const block of new Set(measured)) {
    const node = nodeOf(...Object.values(placed(block)));
    const box = D.caja(node, CTX);
    const zones = D.terminales(node, CTX).map(({ zona }) => zona);
    const isFree = (x, y) => !zones.some((zone) => x >= zone.x && x < zone.x + zone.ancho && y >= zone.y && y < zone.y + zone.alto);
    const free = Array.from({ length: 7 }, (_, step) => box.x + box.ancho / 2 - 3 + step).filter((x) => isFree(x, box.y + box.alto / 2));
    assert.ok(free.length >= 5, `${block}: ${free.length} px free in the middle`);
  }
});

test("a wire ends at the side its terminal touches, and over or under the node when it touches none", () => {
  const node = nodeOf(...Object.values(placed("scan-string-for-tokens")));
  const ends = Object.fromEntries(D.terminales(node, CTX).map(({ puerto, x, y }) => [puerto, [x - 100, y - 100]]));
  assert.deepEqual([ends.string, ends["allow-empty"], ends["use-cached"], ends.token], [[0, 4], [12, 0], [12, 32], [32, 20]]);
});

test("Match Regular Expression is stretched by a submatch every 8 px, from below and from above", () => {
  const { d, id } = placed("match-regular-expression");
  const stretched = (side, dy) => {
    const pressed = ED.pulsar(d, CTX, { tipo: "asa", nodo: id, lado: side }, { x: 116, y: 100 });
    return ED.soltar(ED.moverA(pressed, CTX, { x: 116, y: 100 + dy }), CTX, { tipo: "fondo" }, { x: 116, y: 100 + dy });
  };
  const three = nodeOf(stretched("abajo", 24), id);
  assert.deepEqual([three.config.submatches, D.caja(three, CTX).alto], [3, 65]);
  assert.deepEqual(zonesOf(three, "out").slice(5), [[23, 40, 9, 8], [23, 48, 9, 8], [23, 56, 9, 8]]);
  const { y, alto } = D.caja(nodeOf(stretched("arriba", -16), id), CTX);
  assert.deepEqual([y, alto], [84, 57]);
  assert.equal(nodeOf(stretched("abajo", -80), id).config.submatches, 0, "none is the least");
  const text = aTexto({ ...d.g, nodos: [three] }, CAT);
  assert.equal(leer(text, CAT).nodos[0].config.submatches, 3, "the file keeps them");
});

test("the folder Flatten/Unflatten String is LabVIEW's", () => {
  assert.deepEqual(names(`${STRING}.flatten-unflatten-string`), [
    "thumbtack", "flatten-to-string", "unflatten-from-string", "variant-to-flattened-string", "flattened-string-to-variant", "flatten-to-xml", "unflatten-from-xml", "flatten-to-json", "unflatten-from-json", "install-jsontext-add-on",
  ].filter((name) => names(`${STRING}.flatten-unflatten-string`).includes(name)));
  const greyed = INV.entradas.filter(({ id }) => id.startsWith(STRING)).filter(esHueco).map(({ id }) => id.split(".").at(-1));
  assert.deepEqual(greyed.filter((name) => name !== "thumbtack"), ["build-text", "install-jsontext-add-on"]);
});

test("Flatten To JSON takes no scalar, path or enum, as LabVIEW, and Flatten To String takes them", () => {
  const isBroken = (block, control, type) => {
    let { g, id } = Gr.crearNodo(Gr.nuevo(), CAT, block, 100, 0);
    const source = Gr.crearNodo(g, CAT, control, 0, 0);
    g = Gr.conectar(type ? Gr.fijarConfig(source.g, source.id, { type }) : source.g, CAT, { nodo: source.id, puerto: "result", dir: "out" }, { nodo: id, puerto: "anything", dir: "in" }).g;
    return [...Gr.tipos(g, CAT).cables.values()].some(({ roto }) => roto);
  };
  const cluster = (...types) => ({ cluster: types.map((type, index) => ({ name: `e${index}`, type })) });
  assert.deepEqual([isBroken("flatten-to-json", "control"), isBroken("flatten-to-json", "cluster-control", cluster("path")), isBroken("flatten-to-json", "cluster-control", cluster("number", "string"))], [true, true, false]);
  assert.deepEqual([isBroken("flatten-to-string", "control"), isBroken("flatten-to-string", "cluster-control", cluster("path"))], [false, false]);
  const twins = { cluster: [{ name: "a", type: "number" }, { name: "a", type: "number" }] };
  assert.deepEqual([isBroken("flatten-to-json", "cluster-control", twins), isBroken("flatten-to-xml", "cluster-control", twins)], [true, false]);
});

test("Comparison Mode says how the comparisons take arrays and clusters", () => {
  for (const [block, root] of [["equal", "comparison-function"], ["less-or-equal", "comparison-function"], ["max-and-min", "max-and-min"], ["in-range-and-coerce", "in-range-and-coerce"]]) {
    const { d, id } = placed(block);
    const menu = (state) => ({ ...state, menu: { raiz: `context.${root}`, nodo: id, puerto: null, x: 5, y: 5 } });
    const mode = (state) => ["elements", "aggregates"].filter((name) => ED.marcados(menu(state), CTX).has(`context.${root}.comparison-mode.compare-${name}`));
    assert.equal(D.menuDe(nodeOf(d, id), null, d.g, false, CAT), `context.${root}`);
    assert.deepEqual(mode(d), ["elements"], block);
    const whole = ED.orden(menu(d), `context.${root}.comparison-mode.compare-aggregates`, CTX);
    assert.deepEqual([mode(whole), nodeOf(whole, id).config["compare-aggregates"]], [["aggregates"], true]);
    assert.equal(leer(aTexto(whole.g, CAT), CAT).nodos[0].config["compare-aggregates"], true);
    const back = ED.orden(menu(whole), `context.${root}.comparison-mode.compare-elements`, CTX);
    assert.deepEqual([mode(back), nodeOf(back, id).config?.["compare-aggregates"]], [["elements"], undefined]);
  }
});
