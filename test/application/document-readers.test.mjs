// Files of other formats (application/build/document-readers.ts), with a reader made here: Solder brings none.

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

import { readForeignDocument, readerFor } from "../../application/build/document-readers.ts";
import { besideAsOvi, openDocument, saveAsOvi } from "../../cli/documents.ts";
import { leer } from "../../core/model/ovi-format.ts";
import { goesOnToSaveAs, saveForeignQuestion } from "../../editor/electron/foreign-documents.ts";
import { CAT, RAIZ } from "../helpers.mjs";

const folder = mkdtempSync(path.join(tmpdir(), "solder-readers-"));
after(() => rmSync(folder, { recursive: true, force: true }));
const inFolder = (name) => path.join(folder, name);

/** Reads a file that holds a number, as a diagram with that numeric constant; "?" is something Solder does not have. */
const NUMBER_READER = {
  extension: ".number",
  open(bytes, { catalog, graph }) {
    const text = Buffer.from(bytes).toString();
    if (text === "") throw new Error("It is empty.");
    const { g, id } = graph.crearNodo(graph.nuevo(), catalog, "num-const", 10, 20);
    return { graph: graph.cambiarNodo(g, id, (node) => ({ ...node, config: { type: "i32", value: Number(text) } })), missing: text === "?" ? ["1 × a question"] : [] };
  },
};
const written = (name, text) => {
  writeFileSync(inFolder(name), text);
  return inFolder(name);
};

test("a reader is chosen by the extension, and an .ovi has none", () => {
  assert.equal(readerFor([NUMBER_READER], "/a/b.NUMBER"), NUMBER_READER);
  for (const file of ["/a/b.ovi", "/a/number", "/a/b.number.ovi"]) assert.equal(readerFor([NUMBER_READER], file), undefined, file);
});

test("a file of another format is a diagram of Solder, and is saved as an .ovi", () => {
  const graph = readForeignDocument(NUMBER_READER, written("five.number", "5"), CAT);
  saveAsOvi({ isForeign: true, graph, catalog: CAT }, inFolder("five.ovi"));
  assert.equal(leer(readFileSync(inFolder("five.ovi"), "utf8"), CAT).nodos[0].config.value, 5);
  assert.throws(() => saveAsOvi({ isForeign: true, graph, catalog: CAT }, inFolder("five.ovi")), /already there/);
  saveAsOvi({ isForeign: true, graph, catalog: CAT }, inFolder("five.ovi"), { replace: true });
});

test("one that Solder does not have whole is not opened, and says what is missing; one that cannot be read, why", () => {
  assert.throws(() => readForeignDocument(NUMBER_READER, written("unknown.number", "?"), CAT), ({ lines }) => lines.length === 2 && lines[1].trim() === "1 × a question");
  assert.throws(() => readForeignDocument(NUMBER_READER, written("empty.number", ""), CAT), /empty\.number: It is empty\./);
});

test("an .ovi is opened as always", async () => {
  const file = path.join(RAIZ, "test/fixtures/command-line/Add After Wait.sdg");
  assert.equal((await openDocument(file, { catalog: CAT, oviLib: undefined })).isForeign, false);
  assert.equal(besideAsOvi("/a/Add After Wait.sdg"), "/a/Add After Wait.ovi");
});

const main = readFileSync(path.join(RAIZ, "editor/electron/main.mjs"), "utf8");
/** The source of the main process's function `name`, which has no window to run in here. */
const functionSource = (name) => main.slice(main.indexOf(`async function ${name}(`), main.indexOf("\n}", main.indexOf(`async function ${name}(`)));

test("the editor never writes over a file of another format: both ways of saving look first, and Save offers an .ovi or nothing", () => {
  for (const name of ["askAndWriteOVI", "saveDeferred"]) {
    const source = functionSource(name), guard = source.indexOf("entry.format !== OVI_FORMAT"), write = source.indexOf("await writeFile(");
    assert.ok(guard > 0 && write > guard, `${name} writes without looking at the format`);
  }
  const { buttons, cancelId } = saveForeignQuestion("a.number");
  assert.deepEqual(buttons.map((_, response) => goesOnToSaveAs(response)), [true, false]);
  assert.equal(goesOnToSaveAs(cancelId), false);
});
