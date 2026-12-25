// Explain Error (DT-159), as measured in LabVIEW 2026 Q3 for Linux (labview-captures/errors-and-run/explain-error-help-menu.png).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as EE from "../../editor/src/run-error-dialog/explain-error-dialog.mjs";
import { openDialog } from "../../editor/src/window/modal-dialog.mjs";
import { CAT, INV, buildOVI } from "../helpers.mjs";

const type = (dialog, text) => [...text].reduce((typed, character) => EE.key(typed, { key: character })?.dialog ?? typed, dialog);
const press = (dialog, part) => EE.click(dialog, `dialog.explain-error.${part}`).dialog;
const explanation = (dialog) => /class="ee-explanation"[^>]*>([^]*?)<\/div>/.exec(EE.view(INV, dialog))[1];

test("Explain Error says what a code means as it is typed, in decimal or in hexadecimal", () => {
  const opened = EE.open();
  assert.deepEqual([opened.status, opened.code, explanation(opened)], [true, 0, ""]);
  const seven = type(opened, "7");
  assert.match(explanation(seven), /^Error 7 occurred at an unidentified location\n\nPossible reason\(s\):\n\nLabVIEW: \(Hex 0x7\)/);
  assert.match(explanation(press(seven, "status")), /^Warning 7/);
  const hexadecimal = type(press(opened, "hex-code"), "FFFFFFFF");
  assert.deepEqual([hexadecimal.code, hexadecimal.codeText], [-1, "-1"]);
  assert.equal(type(opened, "-5").hexText, "FFFFFFFB");
  assert.equal(type(opened, "99999999999").code, 999999999, "the last code that fits in 32 bits stays");
  assert.match(explanation(type(press(seven, "source"), "Here")), /^Error 7 occurred at Here/);
  assert.deepEqual(EE.key(opened, { key: "Escape" }), { cancel: true });
});

test("an Error Ring opens it on its own error", () => {
  const { g, id } = buildOVI(CAT, (b) => b.node("ring", "error-ring", { code: 5000, description: "mine" }));
  const context = D.contexto(CAT, D.glifosPorBloque(INV), ".");
  const state = ED.orden(ED.abrirMenu({ ...ED.inicial(), g }, "context.error-ring", id.ring, 0, 0), "context.error-ring.explain-error", context);
  const open = openDialog(state, null);
  assert.equal(open.mod, EE);
  assert.match(explanation(open.dialog), /^Error 5000 occurred at an unidentified location\n\nPossible reason\(s\):\n\nmine$/);
});
