// A hand-written .ovi that gets past the reader must never crash the compiler or the runtime with a
// JavaScript error: it is refused with a message that names the object (issue #12, spec/03 §1). One case
// per row of the issue: a node whose type is a name of Object.prototype, a Case frame that matches a
// string on an integer selector, a panel type that is an array of arrays (spec/03 §3.3 forbids it) and an
// input tunnel wired from inside its own loop (spec/03 Rule 5c). Before, each one ended in a raw
// TypeError, RangeError or the nameless "Stackless: a sequence ends with values left on the stack."

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ErrorQvi, VERSION, leer } from "../../core/model/qvi-format.mjs";
import { CAT, RAIZ } from "../helpers.mjs";

const ovi = (blockDiagram, frontPanel) => ({
  solder: VERSION,
  "front-panel": frontPanel ?? [{ name: "r", role: "indicator", type: "number" }],
  "block-diagram": blockDiagram,
});

/** The reader refuses the file, with a message that names `name`; no other error may escape. */
const refusedByReader = (file, name, pattern) =>
  assert.throws(
    () => leer(file, CAT),
    (error) => error instanceof ErrorQvi && error.message.includes(`"${name}"`) && pattern.test(error.message),
  );

// ——— A node whose type is a name of Object.prototype ———

test("a node of type \"toString\" is refused by the reader, naming the node", () => {
  const file = ovi({
    nodes: [
      { name: "r", type: "indicator" },
      { name: "k", type: "toString" },
    ],
    wires: [],
  });
  refusedByReader(file, "k", /is not in the catalog/);
});

test("a node of type \"constructor\" is refused by the reader, naming the node", () => {
  const file = ovi({
    nodes: [
      { name: "r", type: "indicator" },
      { name: "k", type: "constructor" },
    ],
    wires: [],
  });
  refusedByReader(file, "k", /is not in the catalog/);
});

// ——— A Case frame that matches a string on an integer selector ———

const caseWithStringMatch = () =>
  ovi({
    nodes: [
      { name: "r", type: "indicator" },
      { name: "k", type: "const", config: { default: 1 } },
      { name: "i", type: "to-long-integer" },
    ],
    structures: [
      {
        name: "case_1",
        kind: "case-structure",
        frames: [
          { match: ["abc"], body: { nodes: [] } },
          { default: true, body: { nodes: [] } },
        ],
      },
    ],
    wires: [
      { from: "k.result", to: "i.number" },
      { from: "i.result", to: "case_1.selector" },
    ],
  });

test("a Case frame that matches a string on an I32 selector is refused, naming the Case", () => {
  const g = leer(caseWithStringMatch(), CAT);
  // The value's kind depends on the selector's wire, so the refusal is the compiler's, with its error
  // list: compiling must not throw (it used to die in the encoder with a NaN).
  let compiled;
  assert.doesNotThrow(() => { compiled = compilar(g, CAT); }, "a wrong match value must not crash the compiler");
  const structure = g.nodos.find((n) => n.name === "case_1");
  const named = compiled.errores.filter((e) => e.nodo === structure.id);
  assert.ok(named.some((e) => /Selector values have wrong type/.test(e.motivo)), `the Case "case_1" is named: ${JSON.stringify(compiled.errores)}`);
});

// ——— A panel type that is an array of arrays ———

test("a panel type that is an array of arrays is refused by the reader, naming the item", () => {
  const file = ovi(
    { nodes: [{ name: "r", type: "arr-indicator" }], wires: [] },
    [{ name: "r", role: "indicator", type: { array: { array: "number" } } }],
  );
  refusedByReader(file, "r", /array of arrays/);
});

test("a node configuration whose type is an array of arrays is refused by the reader, naming the node", () => {
  const file = ovi({
    nodes: [{ name: "a", type: "arr-const", config: { type: { array: { array: "number" } }, value: [[1, 2], [3, 4]] } }],
    wires: [],
  });
  refusedByReader(file, "a", /array of arrays/);
});

// ——— A tunnel wired on the wrong side of its structure ———

test("an input tunnel wired from inside its own loop is refused by the reader, naming the tunnel", () => {
  const file = ovi({
    nodes: [{ name: "r", type: "indicator" }],
    structures: [
      {
        name: "loop_1",
        kind: "while-loop",
        tunnels: [{ name: "t", dir: "in" }],
        body: {
          nodes: [
            { name: "k", type: "const", config: { default: 1 } },
            { name: "stop", type: "bool-const", config: { default: true } },
          ],
          wires: [{ from: "k.result", to: "loop_1.t" }, { from: "stop.result", to: "loop_1.condition" }],
        },
      },
    ],
    wires: [],
  });
  refusedByReader(file, "t", /wired from the wrong side/);
});

test("an output tunnel read from inside its own loop is refused by the reader, naming the tunnel", () => {
  const file = ovi({
    nodes: [{ name: "r", type: "indicator" }],
    structures: [
      {
        name: "loop_1",
        kind: "while-loop",
        tunnels: [{ name: "t", dir: "out" }],
        body: {
          nodes: [
            { name: "s", type: "indicator" },
            { name: "stop", type: "bool-const", config: { default: true } },
          ],
          wires: [{ from: "loop_1.t", to: "s.value" }, { from: "stop.result", to: "loop_1.condition" }],
        },
      },
    ],
    wires: [],
  });
  refusedByReader(file, "t", /wired from the wrong side/);
});

test("a tunnel wired on its right sides still reads", () => {
  const file = ovi({
    nodes: [{ name: "r", type: "indicator" }],
    structures: [
      {
        name: "loop_1",
        kind: "while-loop",
        tunnels: [{ name: "t", dir: "out" }],
        body: {
          nodes: [
            { name: "k", type: "const", config: { default: 1 } },
            { name: "stop", type: "bool-const", config: { default: true } },
          ],
          wires: [{ from: "k.result", to: "loop_1.t" }, { from: "stop.result", to: "loop_1.condition" }],
        },
      },
    ],
    wires: [{ from: "loop_1.t", to: "r.value" }],
  });
  const g = leer(file, CAT);
  assert.ok(g.nodos.length > 0);
});

// ——— The command line refuses them all, with a message and no JavaScript stack ———

const FILES = {
  "to-string.ovi": ovi({
    nodes: [
      { name: "r", type: "indicator" },
      { name: "k", type: "toString" },
    ],
    wires: [],
  }),
  "constructor.ovi": ovi({
    nodes: [
      { name: "r", type: "indicator" },
      { name: "k", type: "constructor" },
    ],
    wires: [],
  }),
  "case-match-string.ovi": caseWithStringMatch(),
  "array-of-arrays.ovi": ovi(
    { nodes: [{ name: "r", type: "arr-indicator" }], wires: [] },
    [{ name: "r", role: "indicator", type: { array: { array: "number" } } }],
  ),
  "tunnel-in-from-inside.ovi": ovi({
    nodes: [{ name: "r", type: "indicator" }],
    structures: [
      {
        name: "loop_1",
        kind: "while-loop",
        tunnels: [{ name: "t", dir: "in" }],
        body: {
          nodes: [
            { name: "k", type: "const", config: { default: 1 } },
            { name: "stop", type: "bool-const", config: { default: true } },
          ],
          wires: [{ from: "k.result", to: "loop_1.t" }, { from: "stop.result", to: "loop_1.condition" }],
        },
      },
    ],
    wires: [{ from: "loop_1.t", to: "r.value" }],
  }),
};

test("check and run refuse every malformed file with a message, never a JavaScript stack", (context) => {
  const dir = mkdtempSync(path.join(tmpdir(), "solder-malformed-"));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  const expectations = {
    "to-string.ovi": /"k".*is not in the catalog/,
    "constructor.ovi": /"k".*is not in the catalog/,
    "case-match-string.ovi": /case_1.*Selector values have wrong type/,
    "array-of-arrays.ovi": /"r".*array of arrays/,
    "tunnel-in-from-inside.ovi": /"t".*wired from the wrong side/,
  };
  for (const [name, file] of Object.entries(FILES)) {
    const pathOfFile = path.join(dir, name);
    writeFileSync(pathOfFile, JSON.stringify(file));
    for (const orden of ["check", "run"]) {
      assert.throws(
        () => execFileSync(process.execPath, [path.join(RAIZ, "cli/solder.mjs"), orden, pathOfFile, "--threads", "1"], { stdio: "pipe", encoding: "utf8" }),
        (error) => {
          assert.equal(error.status, 1, `${orden} ${name} is refused`);
          assert.match(error.stderr, expectations[name], `${orden} ${name} names the object`);
          assert.doesNotMatch(error.stderr, /\n\s+at /, `${orden} ${name} leaves no JavaScript stack`);
          return true;
        },
        `${orden} refuses ${name}`,
      );
    }
  }
});
