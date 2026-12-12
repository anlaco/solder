// A repeated name is refused when the file is read, with a message that names it (issue #5; spec/02 §3.1 and
// spec/03 Rule 6: the namespace is flat, every name unique across the whole OVI — nodes, structures, tunnels,
// shift registers and panel items alike). Before, the second name silently won in the reader's maps: `check`
// accepted two nodes named `k`, and a shift register repeated in two loops failed with a nameless
// "The type of one of the ends cannot be determined."

import test from "node:test";
import assert from "node:assert/strict";
import { ErrorQvi, VERSION, leer } from "../../core/model/qvi-format.mjs";
import { CAT } from "../helpers.mjs";

const ovi = (blockDiagram, frontPanel) => ({
  solder: VERSION,
  "front-panel": frontPanel ?? [{ name: "r", role: "indicator", type: "number" }],
  "block-diagram": blockDiagram,
});

const named = (error, name) => error instanceof ErrorQvi && error.message.includes(`"${name}"`) && /repeated/.test(error.message);

test("two nodes with the same name are refused, naming the name", () => {
  const file = ovi({
    nodes: [
      { name: "r", type: "indicator" },
      { name: "k", type: "const", config: { default: 1 } },
      { name: "k", type: "const", config: { default: 2 } },
    ],
    wires: [{ from: "k.result", to: "r.value" }],
  });
  assert.throws(() => leer(file, CAT), (error) => named(error, "k"));
});

test("a shift register name repeated in two loops is refused, naming it", () => {
  // The shift register's initial value comes from a constant outside the loop: wired from the iteration
  // terminal inside, the wire would cross the border the wrong way (spec/03 Rule 5c) and be refused for
  // that, not for the repeated name this test is about.
  const loop = (name) => ({
    name,
    kind: "for-loop",
    "shift-registers": [{ name: "sr" }],
    body: { nodes: [], wires: [] },
  });
  const file = ovi({
    nodes: [
      { name: "r", type: "indicator" },
      { name: "k", type: "const", config: { default: 1 } },
    ],
    structures: [loop("for_1"), loop("for_2")],
    wires: [
      { from: "k.result", to: "for_1.sr" },
      { from: "k.result", to: "for_2.sr" },
    ],
  });
  assert.throws(() => leer(file, CAT), (error) => named(error, "sr"));
});

test("a tunnel name repeated in two structures is refused, naming it", () => {
  const loop = (name) => ({ name, kind: "while-loop", tunnels: [{ name: "t", dir: "out" }], body: { nodes: [] } });
  const file = ovi({ nodes: [{ name: "r", type: "indicator" }], structures: [loop("while_1"), loop("while_2")], wires: [] });
  assert.throws(() => leer(file, CAT), (error) => named(error, "t"));
});

test("a front-panel item repeated is refused, naming it", () => {
  const file = ovi(
    { nodes: [{ name: "r", type: "indicator" }] },
    [
      { name: "r", role: "indicator", type: "number" },
      { name: "r", role: "control", type: "number" },
    ],
  );
  assert.throws(() => leer(file, CAT), (error) => named(error, "r"));
});

test("a structure and a node with the same name are refused, naming it", () => {
  const file = ovi({
    nodes: [{ name: "r", type: "indicator" }, { name: "for_1", type: "const", config: { default: 1 } }],
    structures: [{ name: "for_1", kind: "for-loop", body: { nodes: [] } }],
    wires: [],
  });
  assert.throws(() => leer(file, CAT), (error) => named(error, "for_1"));
});

test("distinct names everywhere still read", () => {
  const file = ovi({
    nodes: [
      { name: "r", type: "indicator" },
      { name: "k", type: "const", config: { default: 1 } },
    ],
    structures: [
      {
        name: "for_1",
        kind: "for-loop",
        "shift-registers": [{ name: "sr" }],
        tunnels: [{ name: "t", dir: "out" }],
        body: { nodes: [{ name: "k2", type: "const", config: { default: 2 } }], wires: [{ from: "k2.result", to: "for_1.t" }] },
      },
    ],
    wires: [{ from: "for_1.t", to: "r.value" }],
  });
  const g = leer(file, CAT);
  assert.ok(g.nodos.length > 0);
});
