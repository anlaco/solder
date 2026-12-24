// The examples are files as Solder saves them: opened and saved again they do not change, and nothing in them is a copy that the first edit or Run
// would refresh. Burst Bench and Settings Bench were not: they were marked modified after a Run, and saving them then lost names of fields.

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { loadOviFiles } from "../../application/build/ovi-files.ts";
import { VERSION, aTexto } from "../../core/model/ovi-format.ts";
import { adaptPolymorphicNodes } from "../../core/model/graph.ts";
import { followWiredClusters } from "../../core/model/wired-clusters.ts";
import { CAT, RAIZ } from "../helpers.mjs";

const EXAMPLES = path.join(RAIZ, "examples");
const files = readdirSync(EXAMPLES, { recursive: true }).map(String).filter((file) => file.endsWith(".ovi"));

/** An example with its hierarchy, and with what the editor settles when it opens it. */
function opened(file) {
  const { graph, catalog } = loadOviFiles(path.join(EXAMPLES, file), { catalog: CAT, oviLib: path.join(RAIZ, "ovi.lib") });
  return { graph, catalog, settled: followWiredClusters(adaptPolymorphicNodes(graph, catalog), catalog) };
}

for (const file of files) {
  test(`${file} holds no stale copy, and one of the current version saves back to the same text`, () => {
    const text = readFileSync(path.join(EXAMPLES, file), "utf8");
    const { graph, catalog, settled } = opened(file);
    assert.equal(aTexto(settled, catalog), aTexto(graph, catalog), "opening it changes nothing");
    // One of an older version is migrated as it is read (format-versions.test.mjs).
    if (JSON.parse(text).solder === VERSION) assert.equal(aTexto(settled, catalog).trim(), text.trim());
  });
}
