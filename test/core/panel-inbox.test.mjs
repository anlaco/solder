// The panel's inbox (DT-127 §5 and its amendment of 2026-12-09): what a viewer writes to the controls reaches the module
// as bytes, and the module checks each entry (a control of the table, enabled, a value that fills exactly its bytes)
// before writing it into the record. Each Run waits for what it shows, never for a time of the wall clock (rule 6).

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { createControlInbox } from "../../core/runtime/panel-inbox-writer.mjs";
import { encodeFlatValue } from "../../core/runtime/flat-value-codec.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const pool = createNodePool(2);
after(() => pool.close());

const WAYS_TO_RUN = [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]];
const RUN_LIMIT_MS = 20_000;
const POINT = { cluster: [{ name: "n", type: "i32" }, { name: "s", type: "string" }] };
const START = { number: 1, text: "a", list: [1], point: [1, "a"] };

/**
 * A While Loop that waits 1 ms a turn, shows its turns, shows each control on an indicator of its own and stops on a
 * Stop button (Latch When Released). With `writtenByLocal`, a For Loop that never runs holds a Local Variable writing
 * `number`, so the outbox walks that control.
 */
function panelLoop({ writtenByLocal = false } = {}) {
  return buildOVI(CAT, (b) => {
    b.loop("w", "while-loop");
    b.node("stop", "bool-control", { style: "stop-button", mechanical: "latch-when-released" }, "w");
    b.node("turns", "indicator", { type: "i32" }, "w");
    b.node("ms", "const", { value: 1 }, "w");
    b.node("wait", "wait-ms", null, "w");
    for (const [name, control, indicator, config] of [
      ["number", "control", "indicator", { type: "i32" }],
      ["text", "str-control", "str-indicator", undefined],
      ["list", "arr-control", "arr-indicator", { type: { array: "number" } }],
      ["point", "cluster-control", "cluster-indicator", { type: POINT }],
    ]) {
      b.node(name, control, config, "w");
      b.node(`${name}Shown`, indicator, config, "w");
      b.wire(`${name}.result`, `${name}Shown.value`);
    }
    b.wire("ms.result", "wait.ms");
    b.wire("stop.result", "w:stop.stop");
    b.wire("w:i.i", "turns.value");
    if (writtenByLocal) {
      b.loop("never", "for-loop");
      b.node("zero", "const", { value: 0, type: "i32" });
      b.node("five", "const", { value: 5, type: "i32" }, "never");
      b.node("write", "local-variable", { link: b.nodeName("number"), write: true }, "never");
      b.wire("zero.result", "never:N.count");
      b.wire("five.result", "write.value");
    }
  });
}

/**
 * Runs `ovi` with the controls at START and calls `onTurn(shown, controlIndex)` at each indicator write once the loop has
 * shown a turn: `shown` has the newest value of each indicator by name. Gives what the Run reported and `shown`.
 */
async function runPanel(ovi, { onTurn, options = {} }) {
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const nameOf = Object.fromEntries(Object.entries(ovi.id).map(([name, id]) => [id, name]));
  const controlIndex = (name) => compiled.controles.findIndex((control) => control.nodo === ovi.id[name]);
  const values = Object.fromEntries(Object.entries(START).map(([name, value]) => [ovi.id[name], value]));
  const shown = {};
  const controlWrites = [];
  await ejecutar(compiled, values, {
    senal: AbortSignal.timeout(RUN_LIMIT_MS),
    alEscribir: (nodeId, value) => {
      shown[nameOf[nodeId]] = value;
      if (shown.turns > 0) onTurn(shown, controlIndex);
    },
    alEscribirControl: (nodeId, value) => controlWrites.push([nameOf[nodeId], value]),
    ...options,
  });
  return { shown, controlWrites, ovi };
}

/** Calls `step` once, the first time `condition()` holds. */
function once(condition, step) {
  let done = false;
  return () => {
    if (done || !condition()) return;
    done = true;
    step();
  };
}

for (const [where, runOptions] of WAYS_TO_RUN) {
  test(`a viewer's writes reach a number, a text, an array and a cluster control ${where}`, async () => {
    const ovi = panelLoop();
    const inbox = createControlInbox();
    const wanted = { number: 42, text: "hello", list: [2.5, 3.5], point: [7, "xyz"] };
    const writeAll = once(() => true, () => Object.entries(wanted).forEach(([name, value]) => inbox.write(ovi.id[name], value)));
    const allShown = (shown) => Object.entries(wanted).every(([name, value]) => JSON.stringify(shown[`${name}Shown`]) === JSON.stringify(value));
    let stopWhenShown;
    const { shown } = await runPanel(ovi, {
      options: { inbox, ...runOptions() },
      onTurn: (current) => {
        writeAll();
        (stopWhenShown ??= once(() => allShown(current), () => inbox.write(ovi.id.stop, true)))();
      },
    });
    for (const [name, value] of Object.entries(wanted)) assert.deepEqual(shown[`${name}Shown`], value, name);
    assert.equal(inbox.refused, 0);
  });
}

test("a write to an object that is not a control, or of a value whose shape is not the control's type, is refused and the others land", async () => {
  const ovi = panelLoop();
  const inbox = createControlInbox();
  const writeAll = once(() => true, () => {
    inbox.write("no such object", 1);
    inbox.write(ovi.id.turns, 3);
    inbox.write(ovi.id.text, 5);
    inbox.write(ovi.id.list, "not a list");
    inbox.write(ovi.id.point, 5);
    inbox.write(ovi.id.number, 42);
  });
  const { shown } = await runPanel(ovi, {
    options: { inbox },
    onTurn: (current) => {
      writeAll();
      if (current.numberShown === 42) inbox.write(ovi.id.stop, true);
    },
  });
  assert.equal(inbox.refused, 5);
  assert.equal(shown.numberShown, 42);
  assert.equal(shown.textShown, START.text);
  assert.deepEqual(shown.listShown, START.list);
  assert.deepEqual(shown.pointShown, START.point);
});

test("a disabled control refuses a viewer's write, and still starts the Run with its value", async () => {
  const ovi = panelLoop();
  const inbox = createControlInbox();
  const writeOnce = once(() => true, () => inbox.write(ovi.id.number, 9));
  const stopOnce = once(() => inbox.refused === 1, () => inbox.write(ovi.id.stop, true));
  const { shown } = await runPanel(ovi, {
    options: { inbox, estadoPanel: { objects: { [ovi.id.number]: { disabled: 1 } } } },
    onTurn: () => {
      writeOnce();
      stopOnce();
    },
  });
  assert.equal(inbox.refused, 1);
  assert.equal(shown.numberShown, START.number);
});

test("a viewer's write is not sent back as the diagram's, though the control is one the diagram may write", async () => {
  const ovi = panelLoop({ writtenByLocal: true });
  const inbox = createControlInbox();
  const writeOnce = once(() => true, () => inbox.write(ovi.id.number, 42));
  const { controlWrites, shown } = await runPanel(ovi, {
    options: { inbox },
    onTurn: (current) => {
      writeOnce();
      if (current.numberShown === 42) inbox.write(ovi.id.stop, true);
    },
  });
  assert.equal(shown.numberShown, 42);
  assert.deepEqual(controlWrites, []);
});

// ——— Bytes a viewer could send, written by hand ———

const LITTLE_ENDIAN = true;
const i32Bytes = (value) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setInt32(0, value, LITTLE_ENDIAN);
  return bytes;
};
const concat = (...parts) => {
  const bytes = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
};
/** An entry: the index, the byte count (that of `value` unless given) and `value`. */
const entry = (index, value, byteCount = value.length) => concat(i32Bytes(index), i32Bytes(byteCount), value);

/**
 * An inbox that hands the module the blocks of `blocks` one pass at a time, each once the one before was applied and
 * the loop has turned, and keeps what the module refused of each.
 */
function scriptedInbox(blocks) {
  const refusedByBlock = [];
  let next = 0;
  let waiting = false;
  return {
    refusedByBlock,
    turned: () => (waiting = false),
    take: () => {
      if (waiting || next === blocks.length) return null;
      waiting = true;
      return blocks[next++];
    },
    noteRefused: (count) => refusedByBlock.push(count),
  };
}

for (const [where, runOptions] of WAYS_TO_RUN) {
  test(`the module refuses every malformed entry without trapping, skips it by its byte count and applies the rest ${where}`, async () => {
    const ovi = panelLoop();
    const compiled = compilar(ovi.g, CAT);
    const index = (name) => compiled.controles.findIndex((control) => control.nodo === ovi.id[name]);
    const pointValue = (text) => concat(i32Bytes(3), i32Bytes(text.length), new TextEncoder().encode(text));
    const blocks = [
      concat(
        entry(compiled.controles.length + 5, i32Bytes(1)), // no control has this index
        entry(-1, i32Bytes(1)), // nor this one
        entry(index("text"), i32Bytes(-1)), // a string's byte count of −1
        entry(index("text"), concat(i32Bytes(10), new TextEncoder().encode("abc"))), // ten bytes claimed, three held
        entry(index("list"), i32Bytes(0x7fffffff)), // 2³¹ − 1 elements in four bytes
        entry(index("number"), concat(i32Bytes(1), i32Bytes(2))), // eight bytes for an I32
        entry(index("point"), pointValue("xyz").subarray(0, 9)), // a cluster cut in its string
        entry(index("number"), i32Bytes(11)), // the one good entry, after all the bad ones
        entry(index("point"), pointValue("q")),
      ),
      concat(entry(index("text"), encodeFlatValue("string", "lost"), 1000)), // a byte count past the block
      new Uint8Array([1, 2, 3]), // less than an entry's header
      entry(index("stop"), i32Bytes(1)),
    ];
    const inbox = scriptedInbox(blocks);
    const { shown } = await runPanel(ovi, { options: { inbox, ...runOptions() }, onTurn: () => inbox.turned() });
    assert.deepEqual(inbox.refusedByBlock, [7, 1, 1, 0], "seven bad entries in the first block, the overrun and the short block refused once each");
    assert.equal(shown.numberShown, 11);
    assert.deepEqual(shown.pointShown, [3, "q"]);
    assert.equal(shown.textShown, START.text, "the text control never took a bad value");
    assert.deepEqual(shown.listShown, START.list);
  });
}
