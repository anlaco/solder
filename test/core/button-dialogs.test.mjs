// One and Two Button Dialog (DT-176): what each gives for each button, for closing and with nobody to ask, their usual names, and that the
// rest of the OVI goes on meanwhile. Measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-30-button-dialogs.md).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { DIALOG_CLOSED } from "../../core/runtime/user-questions.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const OUTPUTS = { "one-button-dialog": "true", "two-button-dialog": "t-button" };

/** An OVI of the dialogs `asked`, `{ type, texts: { input: text } }`, side by side; gives what each answers, in order. */
function runnerOf(asked) {
  const { g, id } = buildOVI(CAT, (b) => {
    asked.forEach(({ type, texts }, index) => {
      b.node(`dialog${index}`, type);
      b.node(`answer${index}`, "bool-indicator");
      b.wire(`dialog${index}.${OUTPUTS[type]}`, `answer${index}.value`);
      for (const [input, value] of Object.entries(texts)) {
        b.node(`${input}${index}`, "str-const", { value });
        b.wire(`${input}${index}.result`, `dialog${index}.${input}`);
      }
    });
  });
  const compiled = compilar(g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  return async (options = {}) => {
    const written = await ejecutar(compiled, {}, options);
    return asked.map((_, index) => written[id[`answer${index}`]]);
  };
}

const ONE = { type: "one-button-dialog", texts: { message: "Hello" } };
const TWO = { type: "two-button-dialog", texts: { message: "Go on?" } };
/** The user who does `answer` to every dialog, and what they were shown. */
function user(answer) {
  const shown = [];
  return { shown, onButtonDialog: async (question) => (shown.push(question), answer) };
}

test("One Button Dialog gives TRUE when it is pressed and when it is closed", async () => {
  const run = runnerOf([ONE]);
  for (const answer of [0, DIALOG_CLOSED]) {
    const { shown, onButtonDialog } = user(answer);
    assert.deepEqual(await run({ onButtonDialog }), [true]);
    assert.deepEqual(shown, [{ message: "Hello", buttons: ["OK"] }]);
  }
});

test("Two Button Dialog gives whether the T button was pressed, and FALSE when it is closed", async () => {
  const run = runnerOf([TWO]);
  for (const [answer, given] of [[0, true], [1, false], [DIALOG_CLOSED, false]]) {
    const { shown, onButtonDialog } = user(answer);
    assert.deepEqual(await run({ onButtonDialog }), [given], `button ${answer}`);
    assert.deepEqual(shown, [{ message: "Go on?", buttons: ["OK", "Cancel"] }]);
  }
});

test("the buttons take the names wired, and an empty one is the usual name", async () => {
  const { shown, onButtonDialog } = user(0);
  await runnerOf([{ type: "one-button-dialog", texts: { message: "", "button-name": "Sí" } }])({ onButtonDialog });
  await runnerOf([{ type: "one-button-dialog", texts: { message: "a\nb", "button-name": "" } }])({ onButtonDialog });
  await runnerOf([{ type: "two-button-dialog", texts: { message: "?", "t-button-name": "", "f-button-name": "No" } }])({ onButtonDialog });
  await runnerOf([{ type: "two-button-dialog", texts: { message: "?", "t-button-name": "Yes", "f-button-name": "" } }])({ onButtonDialog });
  assert.deepEqual(shown, [{ message: "", buttons: ["Sí"] }, { message: "a\nb", buttons: ["OK"] }, { message: "?", buttons: ["OK", "No"] }, { message: "?", buttons: ["Yes", "Cancel"] }]);
});

test("with nobody to ask, as in the command line, both answer as if closed", async () => {
  assert.deepEqual(await runnerOf([ONE, TWO])(), [true, false]);
});

test("the dialogs of parallel branches are open at once, and each gets its own answer", async () => {
  const waiting = [];
  const run = runnerOf([TWO, { ...TWO, texts: { message: "Other" } }]);
  // Each waits until both have been asked: one after the other, the OVI would never end.
  const answers = await run({
    onButtonDialog: ({ message }) => new Promise((answer) => {
      waiting.push(() => answer(message === "Other" ? 0 : 1));
      if (waiting.length === 2) waiting.forEach((goOn) => goOn());
    }),
  });
  assert.deepEqual(answers, [false, true]);
});

test("a loop beside the dialog goes on while it is open", async () => {
  const { g, id } = buildOVI(CAT, (b) => {
    b.node("message", "str-const", { value: "Wait" });
    b.node("dialog", "one-button-dialog");
    b.node("answer", "bool-indicator");
    b.wire("message.result", "dialog.message");
    b.wire("dialog.true", "answer.value");
    b.node("turns", "num-const", { type: "i32", value: 20 });
    b.loop("loop", "for-loop");
    b.node("pause", "wait-ms", null, "loop");
    b.node("ms", "num-const", { type: "u32", value: 1 }, "loop");
    b.node("count", "indicator", { type: "i32" }, "loop");
    b.wire("turns.result", "loop:N.count");
    b.wire("ms.result", "pause.ms");
    b.wire("loop:i.i", "count.value");
  });
  const compiled = compilar(g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  let press;
  let last;
  const pressed = new Promise((resolve) => (press = resolve));
  // The dialog is answered only by the loop's last turn: had the loop waited for it, the OVI would never end.
  const written = await ejecutar(compiled, {}, { onButtonDialog: () => pressed, alEscribir: (node, value) => { if (node === id.count) { last = value; if (value === 19) press(0); } } });
  assert.deepEqual([last, written[id.answer]], [19, true]);
});

test("a dialog open when the Run is aborted does not hold it", async () => {
  const stop = new AbortController();
  const run = runnerOf([ONE])({ senal: stop.signal, onButtonDialog: () => { setTimeout(() => stop.abort(), 5); return new Promise(() => {}); } });
  await assert.rejects(run, (error) => error.abortado);
});
