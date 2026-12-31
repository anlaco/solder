// The bytes of a WebAssembly module as they are written, in one buffer that grows: a large function has millions of them, and as arrays of
// numbers they took some thirty times the memory (issue #10).

const FIRST_CAPACITY = 1024;
/** LEB128: seven bits in each byte, and the eighth says that another follows. */
const [BITS_PER_BYTE, LOW_BITS, CONTINUES, SIGN_BIT] = [7, 0x7f, 0x80, 0x40];

export class ByteWriter {
  private bytes = new Uint8Array(FIRST_CAPACITY);
  private length = 0;

  /** What has been written; it is no copy, so nothing is written after it is asked for. */
  written(): Uint8Array {
    return this.bytes.subarray(0, this.length);
  }

  private makeRoomFor(count: number): void {
    const needed = this.length + count;
    if (needed <= this.bytes.length) return;
    const larger = new Uint8Array(Math.max(needed, this.bytes.length * 2));
    larger.set(this.written());
    this.bytes = larger;
  }

  byte(value: number): void {
    this.makeRoomFor(1);
    this.bytes[this.length++] = value;
  }

  append(source: ArrayLike<number>): void {
    this.makeRoomFor(source.length);
    this.bytes.set(source, this.length);
    this.length += source.length;
  }

  /** `source` with its length before it, as a section, a body and a name go. */
  appendSized(source: ArrayLike<number>): void {
    this.unsigned(source.length);
    this.append(source);
  }

  /** An unsigned integer of 32 bits in LEB128. */
  unsigned(value: number): void {
    let rest = value >>> 0;
    for (; rest > LOW_BITS; rest >>>= BITS_PER_BYTE) this.byte((rest & LOW_BITS) | CONTINUES);
    this.byte(rest);
  }

  /** A signed integer in LEB128, of any size. */
  signed(value: number | bigint): void {
    if (typeof value === "number" && value === (value | 0)) return this.signed32(value);
    let rest = BigInt(value);
    for (;;) {
      const low = Number(rest & BigInt(LOW_BITS));
      rest >>= BigInt(BITS_PER_BYTE);
      if (rest === (low & SIGN_BIT ? -1n : 0n)) return this.byte(low);
      this.byte(low | CONTINUES);
    }
  }

  /** The same for one that fits in 32 bits, as nearly all do, without a BigInt. */
  private signed32(value: number): void {
    let rest = value;
    for (;;) {
      const low = rest & LOW_BITS;
      rest >>= BITS_PER_BYTE;
      if (rest === (low & SIGN_BIT ? -1 : 0)) return this.byte(low);
      this.byte(low | CONTINUES);
    }
  }

  /** A float of 4 or 8 bytes. */
  float(value: number, size: 4 | 8): void {
    this.makeRoomFor(size);
    const view = new DataView(this.bytes.buffer, this.length, size);
    if (size === 4) view.setFloat32(0, value, true);
    else view.setFloat64(0, value, true);
    this.length += size;
  }
}
