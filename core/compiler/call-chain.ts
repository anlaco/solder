// The call chain of a module as data (DT-120): the table the runtime library reads to name, in an error's source, the
// OVIs a function ran in, "Format Into String in Parse Reply.ovi->Instrument Protocol.ovi" (spec/04 Rule 21k;
// native/solder-library/src/error_out.rs). One entry of CALL_CHAIN_ENTRY_BYTES for each OVI of the module, by its
// index in `module.callChain`: the address of its name's block, [length][bytes] (0 for an unnamed top level), and the
// cell where its caller writes its own index before calling it (NO_CALLER for the top level). The names follow the
// table in the same reserved region.

import { textToBytes } from "../model/string-bytes.ts";
import type { CallChainEntry } from "./compiler-shapes.ts";
import type { DataSegment } from "./wasm-encoder.ts";

const CALL_CHAIN_ENTRY_BYTES = 8;
const NO_CALLER = -1;
const STRING_HEADER_BYTES = 4;
const WORD_ALIGNMENT = 4;

const aligned = (bytes: number): number => (bytes + WORD_ALIGNMENT - 1) & ~(WORD_ALIGNMENT - 1);

/** The call chain's table, written into a region `reserve(bytes)` gives: its address and its bytes as module data. */
export function callChainData(callChain: CallChainEntry[], reserve: (bytes: number) => number): { address: number; data: DataSegment } {
  const names = callChain.map(({ name }) => (name ? textToBytes(name) : null));
  const tableBytes = callChain.length * CALL_CHAIN_ENTRY_BYTES;
  const namesBytes = names.reduce((total, name) => total + (name ? aligned(STRING_HEADER_BYTES + name.length) : 0), 0);
  const region = new DataView(new ArrayBuffer(Math.max(tableBytes + namesBytes, WORD_ALIGNMENT)));
  const address = reserve(region.byteLength);
  let nameAt = tableBytes;
  callChain.forEach(({ callerCell }, index) => {
    const entry = index * CALL_CHAIN_ENTRY_BYTES;
    const name = names[index];
    region.setInt32(entry + 4, callerCell ?? NO_CALLER, true);
    if (!name) return;
    region.setInt32(entry, address + nameAt, true);
    region.setInt32(nameAt, name.length, true);
    new Uint8Array(region.buffer, nameAt + STRING_HEADER_BYTES, name.length).set(name);
    nameAt += aligned(STRING_HEADER_BYTES + name.length);
  });
  return { address, data: { desde: address, bytes: new Uint8Array(region.buffer) } };
}
