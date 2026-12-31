// The Tab Control in a Run (DT-188): its value is the page, which a program reads and writes, and what is on a page that is not
// shown runs as if there were no pages.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { copyFragment, cutFragment, pasteFragment } from "../../core/model/clipboard.ts";
import { withPageNamed } from "../../core/model/tab-control.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";

const PAGES = { enum: ["Setup", "Run", "Results"] };

/** A Tab Control wired to another one, and a number on its third page added to one and shown on its first. */
const program = () => buildOVI(CAT, (b) => {
  b.node("tab", "tab-control", { type: PAGES });
  b.node("shown", "tab-indicator", { type: PAGES });
  b.wire("tab.result", "shown.value");
  b.node("number", "control", { type: "i32" });
  b.node("sum", "increment");
  b.node("next", "indicator", { type: "i32" });
  b.wire("number.result", "sum.x");
  b.wire("sum.result", "next.value");
});
const onPage = (vi, places) => ({ ...vi, g: { ...vi.g, nodos: vi.g.nodos.map((node) => ({ ...node, panel: { x: 0, y: 0, ...(places[node.id] !== undefined && { page: { tab: vi.id.tab, index: places[node.id] } }) } })) } });

test("its value is the page shown, and what is on another page is read and written all the same", async () => {
  const vi = program();
  const paged = onPage(vi, { [vi.id.number]: 2, [vi.id.next]: 0 });
  const compiled = compilar(paged.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const written = await ejecutar(compiled, { [vi.id.tab]: 1, [vi.id.number]: 6 });
  assert.deepEqual([written[vi.id.shown], written[vi.id.next]], [1, 7]);
  assert.deepEqual(compiled.bytes, compilar(onPage(vi, {}).g, CAT).bytes, "the pages are of the presentation: the module is the same");
});

test("copying, cutting and deleting a Tab Control take what is on its pages; a copy alone keeps the page of the original while it is there", () => {
  const vi = program();
  const { g } = onPage(vi, { [vi.id.number]: 2, [vi.id.next]: 0 });
  assert.deepEqual(copyFragment(g, [vi.id.tab]).nodes.map(({ id }) => id), [vi.id.tab, vi.id.number, vi.id.next]);
  const { fragment, g: rest } = cutFragment(g, [vi.id.tab]);
  assert.deepEqual(rest.nodos.map(({ id }) => id), [vi.id.shown, vi.id.sum]);
  const pasted = pasteFragment(rest, fragment);
  assert.deepEqual(pasted.g.nodos.slice(2).map(({ panel }) => panel.page?.tab), [undefined, pasted.ids[0], pasted.ids[0]]);
  const alone = copyFragment(g, [vi.id.number]);
  assert.deepEqual(pasteFragment(g, alone).g.nodos.at(-1).panel.page, { tab: vi.id.tab, index: 2 });
  assert.equal(pasteFragment(rest, alone).g.nodos.at(-1).panel.page, undefined);
});

test("a page takes any name but an empty one or one of another page", () => {
  const { g, id } = program();
  const namesAfter = (index, name) => withPageNamed(g, id.tab, index, name).nodos[0].config.type.enum;
  assert.deepEqual(namesAfter(1, "Go"), ["Setup", "Go", "Results"]);
  assert.equal(withPageNamed(g, id.tab, 1, "Setup"), g);
  assert.equal(withPageNamed(g, id.tab, 1, ""), g);
});

test("a value past the last page is kept as the last one, whoever writes it: a terminal, a local or a Property Node", async () => {
  const LAST = 2;
  const written = (write) => buildOVI(CAT, (b) => {
    b.node("tab", "tab-indicator", { type: PAGES });
    b.node("number", "control", { type: "u16" });
    write(b);
  });
  const programs = {
    terminal: (b) => b.wire("number.result", "tab.value"),
    local: (b) => { b.node("writer", "local-variable", { link: b.nodeName("tab"), write: true }); b.wire("number.result", "writer.value"); },
    property: (b) => { b.node("writer", "property-node", { class: "TabControl", link: b.nodeName("tab"), rows: [{ property: "Value", write: true }] }); b.wire("number.result", "writer.row-0"); },
    "property beside another": (b) => { b.node("writer", "property-node", { class: "TabControl", link: b.nodeName("tab"), rows: [{ property: "Value", write: true }, { property: "Visible" }] }); b.wire("number.result", "writer.row-0"); },
    reference: (b) => {
      b.node("reference", "control-reference", { type: { refnum: "TabControl" }, link: b.nodeName("tab") });
      b.node("writer", "property-node", { class: "TabControl", link: null, rows: [{ property: "Value", write: true }] });
      b.wire("reference.reference", "writer.reference");
      b.wire("number.result", "writer.row-0");
    },
  };
  for (const [name, write] of Object.entries(programs)) {
    const vi = written(write);
    const compiled = compilar(vi.g, CAT);
    assert.ok(!compiled.errores, `${name}: ${JSON.stringify(compiled.errores)}`);
    assert.equal((await ejecutar(compiled, { [vi.id.number]: 7 }))[vi.id.tab], LAST, name);
  }
});

test("a subOVI's Tab Control keeps its last page too, for what its caller gives and for what its diagram writes", async () => {
  const sub = buildOVI(CAT, (b) => {
    b.node("given", "tab-control", { type: PAGES });
    b.node("shown", "tab-indicator", { type: { enum: ["One", "Two"] } });
    b.node("local", "local-variable", { link: b.nodeName("given"), write: false });
    b.node("asLocal", "indicator", { type: "u16" });
    b.wire("given.result", "shown.value");
    b.wire("local.value", "asLocal.value");
    b.connector(["given"], ["shown", "asLocal"]);
  });
  const cat = callerCatalog({ "sub.qvi": sub });
  const main = buildOVI(cat, (b) => {
    b.node("number", "control", { type: "u16" });
    b.node("call", "subvi", { vi: "sub.qvi" });
    b.wire("number.result", `call.${sub.g.nodos[0].name}`);
    for (const [name, output] of [["shown", 1], ["asLocal", 3]]) { b.node(name, "indicator", { type: "u16" }); b.wire(`call.${sub.g.nodos[output].name}`, `${name}.value`); }
  });
  const compiled = compilar(main.g, cat);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const written = await ejecutar(compiled, { [main.id.number]: 7 });
  assert.deepEqual([written[main.id.shown], written[main.id.asLocal]], [1, 2]);
});
