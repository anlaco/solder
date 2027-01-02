// The questions that wait for the user and may be taken back (DT-189), by the record of who asks.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { CLUMP_BYTES } from "../../core/compiler/scheduler-layout.ts";
import { createOpenQuestions } from "../../core/runtime/open-questions.ts";

const RECORD = 64;

test("a question taken back is answered as closed at once, its signal says so, and the user's answer comes too late", async () => {
  const questions = createOpenQuestions();
  let [answer, signal] = [null, null];
  const asked = questions.ask(RECORD, (takenBack) => ((signal = takenBack), new Promise((resolve) => (answer = resolve))), "closed");
  questions.takeBack(RECORD + 4);
  assert.equal(signal.aborted, false, "another's is not this one");
  questions.takeBack(RECORD);
  answer("pressed");
  assert.deepEqual([await asked, signal.aborted], ["closed", true]);
});

test("one already answered has nothing to take back, and the next of the same node is not touched", async () => {
  const questions = createOpenQuestions();
  assert.equal(await questions.ask(RECORD, async () => "pressed", "closed"), "pressed");
  questions.takeBack(RECORD);
  assert.equal(await questions.ask(RECORD, async () => "again", "closed"), "again");
  assert.equal(questions.ask(RECORD, () => "at once", "closed"), "at once");
});

test("the Rust host knows how long a clump's record is, which it reads to say why a Run cannot go on", () => {
  const coordinator = readFileSync(new URL("../../native/solder-engine/src/run_host/coordinator.rs", import.meta.url), "utf8");
  assert.equal(Number(/const CLUMP_BYTES: usize = (\d+);/.exec(coordinator)[1]), CLUMP_BYTES);
});
