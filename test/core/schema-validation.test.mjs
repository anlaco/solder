// Every file the core reads is validated against its JSON schema when it is read, after its version is
// migrated, by a validator generated from the schema ahead of time and kept in core/model/schema/ (DT-132,
// issue #14). This suite has one case per row of the issue, the negative corpus of
// docs/schema/examples/casos-no-validos.json case by case, the drift test that fails when a schema changes
// without regenerating its validator, a check that the generated modules import nothing at run time, and the
// test that every .ovi/.octl/.sdp/.sdproj in the repository reads without a schema error (DT-132 §7).

import assert from "node:assert/strict";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { FORMATS, validatorModule } from "../../scripts/build-schema-validators.mjs";
import { compilar } from "../../core/compiler/compiler.ts";
import { startValue } from "../../core/model/control-values.ts";
import { ErrorOvi, VERSION, leer } from "../../core/model/ovi-format.ts";
import { PolymorphicFileError, readPolymorphic } from "../../core/model/polymorphic.ts";
import { ProjectFileError, readProject } from "../../core/model/project.ts";
import { readTypeDefinition } from "../../core/model/type-definition.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, RAIZ, leer as leerJson } from "../helpers.mjs";

/** An OVI in today's format: an indicator `r` on the panel and on the diagram, plus what the case adds. */
const ovi = (extra, frontPanel, blockDiagram) => ({
  solder: VERSION,
  "front-panel": frontPanel ?? [{ name: "r", role: "indicator", type: "number" }],
  "block-diagram": blockDiagram ?? { nodes: [{ name: "r", type: "indicator" }], wires: [] },
  ...extra,
});

/** The reader refuses the file with an ErrorOvi whose message names `name` and matches `pattern`. */
const refusedByReader = (file, name, pattern) =>
  assert.throws(
    () => leer(file, CAT),
    (error) => error instanceof ErrorOvi && error.message.includes(`"${name}"`) && pattern.test(error.message),
  );

// ——— The drift test: a schema edited without regenerating fails here ———

for (const [name, schemaPath] of FORMATS) {
  test(`the committed ${name} validator is what ${schemaPath} generates`, () => {
    assert.equal(readFileSync(path.join(RAIZ, "core/model/schema", `${name}.ts`), "utf8"), validatorModule(schemaPath));
  });

  test(`the committed ${name} validator imports nothing at run time`, () => {
    const code = readFileSync(path.join(RAIZ, "core/model/schema", `${name}.ts`), "utf8");
    assert.doesNotMatch(code, /^\s*import\s/m, "no import statement");
    assert.ok(!code.includes("require("), "no require call: Ajv's runtime helpers are inlined");
  });
}

// ——— One case per row of issue #14 ———

test("a node named \"a b\" is refused, naming the node (spec/02 §3.1)", () => {
  refusedByReader(ovi({}, undefined, { nodes: [{ name: "a b", type: "const", config: { default: 1 } }] }), "a b", /pattern/);
});

test("a node named \"1x\" is refused, naming the node (spec/02 §3.1)", () => {
  refusedByReader(ovi({}, undefined, { nodes: [{ name: "1x", type: "const", config: { default: 1 } }] }), "1x", /pattern/);
});

test("a node with an empty name is refused, naming it (spec/02 §3.1)", () => {
  refusedByReader(ovi({}, undefined, { nodes: [{ name: "", type: "const", config: { default: 1 } }] }), "", /pattern/);
});

test("a file given as text is validated too, not only an already parsed object", () => {
  const file = ovi({}, undefined, { nodes: [{ name: "a b", type: "const", config: { default: 1 } }] });
  assert.throws(() => leer(JSON.stringify(file), CAT), (error) => error instanceof ErrorOvi && error.message.includes(`"a b"`));
});

test("a connector output that is required is refused, naming the terminal (spec/02 §4.5)", () => {
  const file = ovi(
    { connector: { inputs: ["a"], outputs: [{ name: "r", connection: "required" }] } },
    [
      { name: "a", role: "control", type: "number" },
      { name: "r", role: "indicator", type: "number" },
    ],
    { nodes: [{ name: "a", type: "control" }, { name: "r", type: "indicator" }], wires: [] },
  );
  refusedByReader(file, "r", /required/);
});

test("a connector terminal that names no panel element is refused, naming it (DT-132 §5)", () => {
  const file = ovi({ connector: { inputs: ["nope"], outputs: ["r"] } });
  refusedByReader(file, "nope", /front-panel item/);
});

test("a connector that names the same element twice is refused, naming it (DT-132 §5)", () => {
  const file = ovi({ connector: { inputs: ["r", "r"], outputs: [] } });
  refusedByReader(file, "r", /twice/);
});

test("two terminals in one cell of the pattern are refused, naming the cell (DT-132 §5)", () => {
  const file = ovi(
    { connector: { inputs: [{ name: "a", cell: 5 }, { name: "r", cell: 5 }], outputs: [] } },
    [
      { name: "a", role: "control", type: "number" },
      { name: "r", role: "indicator", type: "number" },
    ],
    { nodes: [{ name: "a", type: "control" }, { name: "r", type: "indicator" }], wires: [] },
  );
  refusedByReader(file, "r", /cell 5/);
});

test("a Case frame with neither match nor default reads: its selector is still empty, as Add Case leaves it (spec/02 §5.2)", () => {
  const file = ovi({
    "block-diagram": {
      nodes: [{ name: "r", type: "indicator" }],
      structures: [{ name: "case_1", kind: "case-structure", frames: [{ body: {} }, { default: true, body: {} }] }],
      wires: [],
    },
  });
  assert.doesNotThrow(() => leer(file, CAT));
});

test("a Case frame with an empty match is refused, naming the Case", () => {
  const file = ovi({
    "block-diagram": {
      nodes: [{ name: "r", type: "indicator" }],
      structures: [{ name: "case_1", kind: "case-structure", frames: [{ match: [], body: {} }, { default: true, body: {} }] }],
      wires: [],
    },
  });
  refusedByReader(file, "case_1", /fewer than 1/);
});

test("two Default frames are refused, naming the Case", () => {
  const file = ovi({
    "block-diagram": {
      nodes: [{ name: "r", type: "indicator" }],
      structures: [{ name: "case_1", kind: "case-structure", frames: [{ default: true, body: {} }, { default: true, body: {} }] }],
      wires: [],
    },
  });
  refusedByReader(file, "case_1", /matching items/);
});

test("a cluster without its parameter is refused, naming the item (spec/03 Rule 2b)", () => {
  const file = ovi({}, [{ name: "c", role: "control", type: "cluster" }], { nodes: [], wires: [] });
  refusedByReader(file, "c", /one of/);
});

test("an empty user cluster reads: the editor saves a cluster control with no elements yet as { \"cluster\": [] } (DT-132 §7)", () => {
  const file = ovi(
    {},
    [{ name: "c", role: "control", type: { cluster: [] } }],
    { nodes: [{ name: "c", type: "cluster-control" }], wires: [] },
  );
  assert.doesNotThrow(() => leer(file, CAT));
});

test("an unknown capability section is refused, naming it (spec/02 §4.3)", () => {
  const file = ovi({ capabilities: { bluetooth: { allow: ["*"] } } });
  refusedByReader(file, "bluetooth", /unknown property/);
});

test("a connector that follows the rules still reads", () => {
  const file = ovi(
    { connector: { pattern: 4815, inputs: [{ name: "a", cell: 11, connection: "required" }, "r"], outputs: [{ name: "r2", cell: 3 }] } },
    [
      { name: "a", role: "control", type: "number" },
      { name: "r", role: "control", type: "number" },
      { name: "r2", role: "indicator", type: "number" },
    ],
    {
      nodes: [
        { name: "a", type: "control" },
        { name: "r", type: "control" },
        { name: "r2", type: "indicator" },
      ],
      wires: [],
    },
  );
  assert.doesNotThrow(() => leer(file, CAT));
});

// ——— The other three formats are validated on read too ———

test("an .octl that does not validate is refused with a named message", () => {
  assert.throws(
    () => readTypeDefinition({ solder: VERSION, "type-definition": "type-def", objects: [{ x: 1, y: 2 }] }, CAT),
    (error) => error instanceof ErrorOvi && /objects/.test(error.message) && /"kind"/.test(error.message),
  );
});

test("an .sdp that does not validate is refused with a named message", () => {
  assert.throws(
    () => readPolymorphic(JSON.stringify({ "solder-polymorphic": 2, instances: [{ "menu-name": "x" }] })),
    (error) => error instanceof PolymorphicFileError && /instance/.test(error.message) && /"ovi"/.test(error.message),
  );
});

test("an .sdproj that does not validate is refused with a named message", () => {
  assert.throws(
    () => readProject(JSON.stringify({ "solder-project": 2, items: [{ name: "x", kind: "bogus" }] })),
    (error) => error instanceof ProjectFileError && error.message.includes(`"x"`) && /one of/.test(error.message),
  );
});

// ——— The negative corpus, case by case ———

const corpus = leerJson("docs/schema/examples/casos-no-validos.json");

for (const caso of corpus.casos) {
  test(`the negative corpus refuses "${caso.nombre}"`, () => {
    assert.throws(
      () => leer(caso.doc, CAT),
      (error) => error instanceof ErrorOvi && error.message.length > 0 && !error.message.includes("\n"),
      `"${caso.nombre}" must be refused with a one-line message: ${caso.porque}`,
    );
  });
}

// ——— The specification's examples (spec/02 §7) ———

const EXAMPLES = { "suma-basica": 8, "while-loop-suma": 45, "escalar-array": [12, true] }; // a cluster, its elements in order

for (const [example, expected] of Object.entries(EXAMPLES)) {
  test(`the example ${example} of the specification reads, compiles and gives its result`, async () => {
    const graph = leer(leerJson(`docs/schema/examples/${example}.qvi.json`), CAT);
    const compiled = compilar(graph, CAT);
    assert.equal(compiled.errores, undefined);
    const nodes = new Map(graph.nodos.map((node) => [node.id, node]));
    const controls = Object.fromEntries(compiled.controles.map(({ nodo }) => [nodo, startValue(nodes.get(nodo))]));
    assert.deepEqual(Object.values(await ejecutar(compiled, controls)), [expected]);
  });
}

// ——— DT-132 §7: every file of the four formats in the repository reads without a schema error ———

/** Every file of the four formats under `directory`, skipping what is not the project's (build output, local context). */
function formatFiles(directory, found = []) {
  for (const entry of readdirSync(directory)) {
    if (["node_modules", "labview-captures", "temp", ".git", ".claude", "target", "dist", "books"].includes(entry)) continue;
    const full = path.join(directory, entry);
    const stats = lstatSync(full);
    if (stats.isSymbolicLink()) continue;
    if (stats.isDirectory()) formatFiles(full, found);
    else if (/\.(ovi|sdg|qvi|octl|sdp|sdproj)$/.test(entry)) found.push(full);
  }
  return found;
}

test("every .ovi, .octl, .sdp and .sdproj in the repository reads without a schema error", () => {
  const files = formatFiles(RAIZ).sort();
  assert.ok(files.length >= 50, `the repository holds the examples, the library and the fixtures: ${files.length} files`);
  const failures = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    try {
      if (/\.(ovi|sdg|qvi)$/.test(file)) leer(text, CAT);
      else if (/\.octl$/.test(file)) readTypeDefinition(text, CAT);
      else if (/\.sdp$/.test(file)) readPolymorphic(text);
      else readProject(text);
    } catch (error) {
      failures.push(`${path.relative(RAIZ, file)}: ${error.message}`);
    }
  }
  assert.deepEqual(failures, [], "every file in the repository must read");
});
