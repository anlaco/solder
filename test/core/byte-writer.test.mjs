// The bytes of a module (core/compiler/byte-writer.ts): LEB128 as the WebAssembly specification writes it (§5.2.2), and a buffer that grows.

import assert from "node:assert/strict";
import { test } from "node:test";

import { ByteWriter } from "../../core/compiler/byte-writer.ts";

const written = (write) => {
  const out = new ByteWriter();
  write(out);
  return [...out.written()];
};

/** Decodes a signed LEB128 of any size: the reference, written apart from the writer. */
const decoded = (bytes) => BigInt.asIntN(bytes.length * 7, bytes.reduceRight((value, byte) => (value << 7n) | BigInt(byte & 0x7f), 0n));

test("a signed integer is written in its shortest form, the same as a number and as a BigInt", () => {
  assert.deepEqual(written((out) => out.signed(-123456)), [0xc0, 0xbb, 0x78], "the specification's own example");
  for (const value of [0, 1, -1, 63, 64, -64, -65, 8191, 8192, -8192, -8193, 2 ** 31 - 1, -(2 ** 31), 2 ** 31, 2 ** 32 - 1, -(2 ** 31) - 1]) {
    const bytes = written((out) => out.signed(value));
    assert.deepEqual(bytes, written((out) => out.signed(BigInt(value))), String(value));
    assert.equal(decoded(bytes), BigInt(value));
  }
  for (const value of [2n ** 63n - 1n, -(2n ** 63n)]) assert.equal(decoded(written((out) => out.signed(value))), value);
});

test("an unsigned integer goes up to 32 bits", () => {
  assert.deepEqual(written((out) => out.unsigned(624485)), [0xe5, 0x8e, 0x26], "the specification's own example");
  assert.deepEqual(written((out) => out.unsigned(127)), [0x7f]);
  assert.deepEqual(written((out) => out.unsigned(2 ** 32 - 1)), [0xff, 0xff, 0xff, 0xff, 0x0f]);
});

test("what was written stays as the buffer grows, floats at its edge included", () => {
  const FLOATS = 1000;
  const bytes = new Uint8Array(written((out) => {
    out.byte(7);
    for (let index = 0; index < FLOATS; index++) out.float(index + 0.5, 8);
    out.appendSized(new Uint8Array(5000).fill(9));
  }));
  const view = new DataView(bytes.buffer);
  assert.equal(bytes[0], 7);
  for (let index = 0; index < FLOATS; index++) assert.equal(view.getFloat64(1 + index * 8, true), index + 0.5);
  assert.deepEqual([...bytes.slice(1 + FLOATS * 8, 3 + FLOATS * 8)], [0x88, 0x27], "5000 in LEB128");
  assert.equal(bytes.length, 1 + FLOATS * 8 + 2 + 5000);
});
