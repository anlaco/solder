// The size limits of core/compiler/ (DT-089 §4, CLAUDE.md rule 9): no file over about 400 lines, no function over
// about 30. What was over them when the split ended (2026-11-16) is listed with its size, as a ratchet: it may shrink,
// never grow, and nothing new joins it; the sizes were lowered to what they had become on 2026-12-20 (DT-135 step 4.3).
// A function or file that gets under its limit is taken off the list.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { RAIZ } from "../helpers.mjs";

const COMPILER = path.join(RAIZ, "core/compiler");
const FILE_LIMIT = 400;
const FUNCTION_LIMIT = 30;

/** Files over the limit, with their lines when last measured. node-table.ts is a table, but its inline emitters are code. */
const LONG_FILES = { "node-table.ts": 541, "pool-scheduler.ts": 516, "stackless.ts": 476 };

/** Functions over the limit, by `file::name`, with their lines when last measured. */
const LONG_FUNCTIONS = {
  "case-structure.ts::emitirCase": 152,
  "compile-ovi.ts::compileOVI": 172,
  "compiler.ts::assemble": 72,
  "expression-parser.ts::analizar": 102,
  "expression-parser.ts::atomo": 36,
  "linear-memory.ts::funcionesMemoria": 225,
  "loop-structures.ts::emitirEstructura": 96,
  "node-emission.ts::contexto": 50,
  "node-emission.ts::emitirNodo": 34,
  "nodes/arrays.ts::buildArray2d": 35,
  "nodes/arrays.ts::indexArray2d": 40,
  "nodes/call-library.ts::callLibrary": 76,
  "nodes/property-node.ts::propertyNode": 45,
  "pool-scheduler.ts::schedulerFunctions": 438,
  "scheduler-layout.ts::schedulerData": 48,
  "stackless-tree.ts::liveAfterParkCalls": 33,
  "stackless.ts::emitSequence": 38,
  "stackless.ts::emitStructure": 39,
  "stackless.ts::rewriteFunction": 317,
  "wasm-encoder.ts::codificar": 43,
};

/**
 * A part of compileOVI (`createLoopStructures(ovi)`…) only holds that part's functions, which are measured one by one;
 * the factory itself is not.
 */
const isPartFactory = (name, line) => /^create[A-Z]\w*$/.test(name) && /\(ovi(?:: OviCompilation)?\)/.test(line);

const DECLARATION = /^(\s*)(?:export )?(?:async )?function (\w+)|^(\s*)(?:export )?const (\w+) = \((?:[^()]|\([^)]*\))*\)(?:: [^=]+)? => \{\s*$|^(\s*)(?:export )?const (\w+) = \w+ => \{\s*$/;

/** Every compiler source, as a path relative to core/compiler/. */
const sources = () => readdirSync(COMPILER, { recursive: true }).map(String).filter((file) => file.endsWith(".ts")).map((file) => file.replaceAll("\\", "/"));

/** Each function of a source with its length: from its declaration to the closing brace at its indentation. */
function functionLengths(lines) {
  const lengths = [];
  lines.forEach((line, start) => {
    const match = DECLARATION.exec(line);
    if (!match) return;
    const indentation = match[1] ?? match[3] ?? match[5];
    const name = match[2] ?? match[4] ?? match[6];
    const end = lines.findIndex((other, index) => index > start && other.startsWith(`${indentation}}`));
    if (end > start && !isPartFactory(name, line)) lengths.push({ name, lines: end - start + 1 });
  });
  return lengths;
}

test("no compiler file grows past about 400 lines, and the long ones listed do not grow", () => {
  for (const file of sources()) {
    const text = readFileSync(path.join(COMPILER, file), "utf8");
    const lines = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
    const allowed = LONG_FILES[file] ?? FILE_LIMIT;
    assert.ok(lines <= allowed, `${file} has ${lines} lines, over its limit of ${allowed}`);
  }
});

test("no compiler function grows past about 30 lines, and the long ones listed do not grow", () => {
  for (const file of sources()) {
    for (const { name, lines } of functionLengths(readFileSync(path.join(COMPILER, file), "utf8").split("\n"))) {
      const allowed = LONG_FUNCTIONS[`${file}::${name}`] ?? FUNCTION_LIMIT;
      assert.ok(lines <= allowed, `${file}: ${name} has ${lines} lines, over its limit of ${allowed}`);
    }
  }
});

test("the lists name only what is still there and still over the limit", () => {
  for (const [file, lines] of Object.entries(LONG_FILES)) assert.ok(lines > FILE_LIMIT && sources().includes(file), file);
  const measured = new Map(sources().flatMap((file) => functionLengths(readFileSync(path.join(COMPILER, file), "utf8").split("\n")).map(({ name, lines }) => [`${file}::${name}`, lines])));
  for (const key of Object.keys(LONG_FUNCTIONS)) {
    assert.ok(measured.has(key), `${key} is listed but no longer exists`);
    assert.ok(measured.get(key) > FUNCTION_LIMIT, `${key} is under the limit now: take it off the list`);
  }
});
