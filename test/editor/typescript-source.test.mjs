// What solder:// serves for a .ts file (DT-135 §3, editor/electron/typescript-source.mjs): its JavaScript with the
// types blanked out, every line and column where it was written, and a refusal for syntax that cannot be deleted.

import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { isTypeScript, javascriptOfTypeScriptFile } from "../../editor/electron/typescript-source.mjs";

const SOURCE = `export function area(side: number): number {\n  const square: number = side * side;\n  return square;\n}\n`;

function fileWith(text) {
  const file = path.join(mkdtempSync(path.join(tmpdir(), "solder-ts-")), "probe.ts");
  writeFileSync(file, text);
  return file;
}

test("a .ts file is served with its types deleted and every line and column kept", async () => {
  const javascript = await javascriptOfTypeScriptFile(fileWith(SOURCE));
  assert.doesNotMatch(javascript, /: number/);
  assert.equal(javascript.length, SOURCE.length);
  assert.deepEqual(javascript.split("\n").map((line) => line.length), SOURCE.split("\n").map((line) => line.length));
  assert.equal(javascript.indexOf("side * side"), SOURCE.indexOf("side * side"));
  const area = (await import(`data:text/javascript,${encodeURIComponent(javascript)}`)).area;
  assert.equal(area(3), 9);
});

test("syntax that cannot be deleted is refused, not served", async () => {
  await assert.rejects(javascriptOfTypeScriptFile(fileWith("enum Direction { Up }\n")), { code: "ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX" });
});

test("only .ts files are served as TypeScript", () => {
  assert.equal(isTypeScript("/editor/src/window/page.ts"), true);
  for (const file of ["/editor/src/window/page.mjs", "/editor/index.html", "/editor/src/types.d.ts.map"]) assert.equal(isTypeScript(file), false);
});
