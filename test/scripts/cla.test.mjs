// The Contributor License Agreement (DT-117): the bot of `.github/workflows/cla.yml` records a signature only when a
// comment is exactly its sign phrase, so the phrase CLA.md and CONTRIBUTING.md tell contributors to write must be the
// one the workflow waits for, and the workflow must point at this repository's CLA.md.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { RAIZ } from "../helpers.mjs";

/** The action's default sign phrase, which the workflow's `if` must match (contributor-assistant/github-action v2.6.1). */
const SIGN_PHRASE = "I have read the CLA Document and I hereby sign the CLA";

const readRepositoryFile = (relativePath) => readFileSync(path.join(RAIZ, relativePath), "utf8");

test("the CLA, the contributing guide and the workflow give the same sign phrase", () => {
  const workflow = readRepositoryFile(".github/workflows/cla.yml");
  assert.ok(workflow.includes(`github.event.comment.body == '${SIGN_PHRASE}'`), "the workflow waits for another phrase");
  for (const document of ["CLA.md", "CONTRIBUTING.md"]) {
    assert.ok(readRepositoryFile(document).includes(`> ${SIGN_PHRASE}\n`), `${document} gives another phrase`);
  }
});

test("the workflow points contributors at this repository's CLA on main", () => {
  const workflow = readRepositoryFile(".github/workflows/cla.yml");
  assert.match(workflow, /path-to-document: https:\/\/github\.com\/anlaco\/solder\/blob\/main\/CLA\.md\n/);
});
