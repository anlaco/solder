// The Call Library Function Node's calls on V8 (DT-144): `io.library_request(record)` carries the call's message, which
// the module encoded, to the addon that makes it (native/solder-io/src/library_request.rs) and its answer back. Nothing
// is computed here; on wasmtime the engine answers in Rust (native/solder-engine/src/native_library.rs).

/** The record's cells: the call's message and the answer's (native/solder-library/src/library_call.rs). */
const ANSWER_CELL = 4;
/** What the import answers its clump with: the answer is in the record. */
const ANSWERED = 0;

/**
 * LabVIEW's code for a fault inside the library's code (measured on strlen(NULL)). In Solder the library runs in the
 * I/O process, so a fault ends that process instead of the editor, and the call answers this alone (DT-080 §2).
 */
const EXTERNAL_CODE_EXCEPTION = 1097;
const externalCodeException = () => new Uint8Array(Int32Array.of(EXTERNAL_CODE_EXCEPTION).buffer);

/** `library_request(record)` → a promise of ANSWERED, over `io` (native/solder-io-node); `host` is the Run's createHostFunctions. */
export function createLibraryRequests({ io, host }) {
  return {
    library_request: async (record) => {
      if (!io) throw new Error("Instrument I/O is not available in this Run.");
      // The bytes are copied before the clump parks: the message of the next call goes in the same block.
      const answer = await io.libraryRequest(host.readBytes(record).slice()).catch(externalCodeException);
      host.putBytes(record + ANSWER_CELL, answer);
      return ANSWERED;
    },
  };
}

/** The name of the node's import, the one a pool thread hands to the coordinator. */
export const LIBRARY_FUNCTION_NAMES = ["library_request"];
