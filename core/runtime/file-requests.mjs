// The requests of the file functions computed inside the module (DT-125): each reads what the node's request record
// asks (native/solder-library/src/file_record.rs) and writes the answer back into it. `io.file_request(record)` does it
// on the disk through `io`, `io.file_dialog_request(record)` asks the user through `dialogs` (DT-142); on wasmtime the
// engine answers the disk in Rust (native/solder-engine/src/native_files.rs). Everything else a file function does —its
// paths, its errors and sources, its outputs— the module computes.
//
// `io` is the addon in Node (native/solder-io-node) or the editor's I/O process through a message port (io-protocol.mjs);
// its file operations answer LabVIEW's codes, 0 for none. `dialogs` are the host's (file-dialogs.mjs); a host without
// them answers every dialog Cancel (DT-067, amendment of 2026-10-29).

import { memoryAccess } from "./memory-access.mjs";
import { CANCELLING_DIALOGS, deleteConfirmation, fileDialogOf, fileDialogRequest, replaceConfirmation } from "./file-dialogs.mjs";
import { FILE_DIALOG_CODES } from "../compiler/nodes/files.ts";
import { textToBytes } from "../model/string-bytes.ts";

/** What the import answers its clump with: the answer is in the record. */
const ANSWERED = 0;
const NO_ERROR_CODE = 0;
const NO_CELL = 0;
/** A dialog answered Cancel. */
const CANCELLED = 43;

/** The record's fields the host reads and writes, in bytes (file_record.rs). */
const RECORD = Object.freeze({
  request: 8, refnum: 12, number: 16, secondNumber: 20, count: 24, textIn: 32, textOut: 36, prompt: 40,
  answerError: 44, answerRefnum: 48, answerBoolean: 52, answerSize: 56, name: 68,
});

/** The requests, numbered as file_record.rs `Request`. */
const REQUEST = Object.freeze({
  OPEN: 1, CLOSE: 2, WRITE: 3, WRITE_LINES: 4, READ: 5, READ_LINE: 6, READ_LINES: 7, SIZE: 8, MOVE_TO_END: 9, DELETE: 10,
  NAME: 11, CHOOSE: 12, CONFIRM_REPLACE: 13, CONFIRM_DELETE: 14, FILE_DIALOG: 15,
});
/** File Dialog's texts, whose cells' addresses its request points at, in this order (file_record.rs). */
const FILE_DIALOG_TEXTS = ["defaultName", "pattern", "patternLabel", "buttonLabel"];

/** The functions whose dialog a Choose request asks with, numbered as file_common.rs `Dialog`. */
const DIALOG_FUNCTIONS = ["Open/Create/Replace File", "Write to Text File", "Read from Text File", "Delete", "Write Delimited Spreadsheet", "Read Delimited Spreadsheet"];

/** An array block's header before its elements, and a cell's bytes: an element of an array of strings. */
const ARRAY_HEADER_BYTES = 8;
const CELL_BYTES = 4;

/**
 * The host's dialogs (file-dialogs.mjs): each answers at once or with a promise.
 * @typedef {{
 *   chooseFile: (request: object) => (string | null | Promise<string | null>),
 *   confirm: (question: object) => (boolean | Promise<boolean>),
 *   fileDialog: (request: object) => ({ paths: string[], exists: boolean } | null | Promise<{ paths: string[], exists: boolean } | null>),
 * }} Dialogs
 */

/**
 * The file requests of a Run over `memory`: `file_request(record)` → a promise of ANSWERED, and `closeFilesLeftOpen()`,
 * which closes the files the Run opened and has not closed (LabVIEW closes them when the VI finishes, measured,
 * labview-captures/reports/2026-10-28-file-io-gaps.md Q6). `host` is the Run's createHostFunctions.
 * @param {{ io?: any, dialogs?: Dialogs, host: any, memory: any }} options
 */
export function createFileRequests({ io, dialogs = CANCELLING_DIALOGS, host, memory }) {
  const view = () => memoryAccess(memory).view();
  const openedHere = new Set();
  const cells = arrayCells(view, host);
  const answering = (handlers) => (record) => {
    const fields = fieldsOf(view(), record);
    const handler = handlers[fields.request];
    if (!handler) throw new Error(`A file function asked for request ${fields.request}, which this import does not answer.`);
    return Promise.resolve(handler(fields, answerOf(view, host, cells, record))).then(() => ANSWERED);
  };
  return {
    file_request: answering(diskHandlers({ io, host, cells, openedHere })),
    file_dialog_request: answering(dialogHandlers({ dialogs, host, view })),
    /** Closes what the Run left open, once it has finished; an I/O that is gone has nothing left to close. */
    closeFilesLeftOpen: async () => {
      const refnums = [...openedHere];
      openedHere.clear();
      if (io) await Promise.allSettled(refnums.map((refnum) => io.fileClose(refnum)));
    },
  };
}

/** The record's fields a handler reads. */
function fieldsOf(memoryView, record) {
  const word = (offset) => memoryView.getInt32(record + offset, true);
  return {
    record, request: word(RECORD.request), refnum: memoryView.getUint32(record + RECORD.refnum, true), number: word(RECORD.number),
    secondNumber: word(RECORD.secondNumber), count: memoryView.getBigInt64(record + RECORD.count, true),
    textIn: word(RECORD.textIn), prompt: word(RECORD.prompt),
  };
}

/** How a handler writes its answer into the record. */
function answerOf(view, host, cells, record) {
  const textOut = () => view().getUint32(record + RECORD.textOut, true);
  return {
    error: (code) => view().setInt32(record + RECORD.answerError, code, true),
    refnum: (refnum) => view().setUint32(record + RECORD.answerRefnum, refnum, true),
    boolean: (value) => view().setInt32(record + RECORD.answerBoolean, value ? 1 : 0, true),
    size: (size) => view().setBigInt64(record + RECORD.answerSize, BigInt(size), true),
    // A request whose `text out` is 0 asks for no text back (file_delimited.rs closing a file it named).
    text: (bytes) => {
      if (textOut() !== NO_CELL) host.putBytes(textOut(), bytes);
    },
    lines: (lines) => cells.putLines(textOut(), lines),
  };
}

/** Reading and writing a 1D array of strings by its cell, each element as its bytes. */
function arrayCells(view, host) {
  const elementCell = (block, index) => block + ARRAY_HEADER_BYTES + CELL_BYTES * index;
  return {
    putLines: (cell, lines) => {
      host.ponerArray(cell, { tipo: "string", tam: CELL_BYTES, ref: true }, lines.map(() => ""));
      lines.forEach((line, index) => host.putBytes(elementCell(view().getInt32(cell, true), index), line));
    },
    readLines: (cell) => {
      const block = view().getInt32(cell, true);
      const count = block ? view().getInt32(block, true) : 0;
      return Array.from({ length: count }, (_, index) => host.readBytes(elementCell(block, index)));
    },
  };
}

/** The requests that go to the disk, through `io`; the files opened are kept in `openedHere`. */
function diskHandlers({ io, host, cells, openedHere }) {
  const files = () => {
    if (!io) throw new Error("File I/O is not available in this Run.");
    return io;
  };
  return {
    [REQUEST.OPEN]: async ({ textIn, number, secondNumber }, answer) => {
      const { refnum, error } = await files().fileOpen(host.textOf(textIn), number, secondNumber);
      if (error === NO_ERROR_CODE) openedHere.add(refnum);
      answer.error(error);
      answer.refnum(error === NO_ERROR_CODE ? refnum : 0);
    },
    [REQUEST.CLOSE]: async ({ refnum }, answer) => {
      const { name, error } = await files().fileClose(refnum);
      if (error === NO_ERROR_CODE) openedHere.delete(refnum);
      answer.error(error);
      answer.text(textToBytes(error === NO_ERROR_CODE ? name : ""));
    },
    [REQUEST.WRITE]: async ({ refnum, textIn, number }, answer) => answer.error(await files().fileWrite(refnum, host.readBytes(textIn), !!number)),
    [REQUEST.WRITE_LINES]: async ({ refnum, textIn, number }, answer) => answer.error(await files().fileWriteLines(refnum, cells.readLines(textIn), !!number)),
    [REQUEST.READ]: async ({ refnum, count, number }, answer) => {
      const { text, error } = await files().fileRead(refnum, Number(count), !!number);
      answer.error(error);
      answer.text(text);
    },
    [REQUEST.READ_LINE]: async ({ refnum, number }, answer) => {
      const { text, error } = await files().fileReadLine(refnum, !!number);
      answer.error(error);
      answer.text(text);
    },
    // Read Lines' answer is one block of packed lines, from which the module makes the array (DT-142 §3).
    [REQUEST.READ_LINES]: async ({ refnum, count }, answer) => {
      const { lines, error } = await files().fileReadLines(refnum, Number(count));
      answer.error(error);
      answer.text(packLines(lines));
    },
    [REQUEST.SIZE]: async ({ refnum }, answer) => {
      const { size, error } = await files().fileSize(refnum);
      answer.error(error);
      answer.size(size);
    },
    [REQUEST.MOVE_TO_END]: async ({ refnum }, answer) => answer.error(await files().fileMoveToEnd(refnum)),
    [REQUEST.DELETE]: async ({ textIn, number }, answer) => answer.error(await files().fileDelete(host.textOf(textIn), !!number)),
    [REQUEST.NAME]: async ({ refnum }, answer) => answer.text(textToBytes(await files().fileName(refnum))),
  };
}

/** The requests that ask the user, through the host's `dialogs`, whose words file-dialogs.mjs writes. */
function dialogHandlers({ dialogs, host, view }) {
  const textOrNull = (cell) => (cell ? host.textOf(cell) : null);
  return {
    [REQUEST.CHOOSE]: async ({ number, secondNumber, prompt }, answer) => {
      const chosen = await dialogs.chooseFile(fileDialogOf(DIALOG_FUNCTIONS[number], { operation: secondNumber, prompt: textOrNull(prompt) }));
      answer.boolean(chosen !== null);
      answer.text(textToBytes(chosen ?? ""));
    },
    [REQUEST.CONFIRM_REPLACE]: async ({ textIn }, answer) => answer.boolean(await dialogs.confirm(replaceConfirmation(host.textOf(textIn)))),
    [REQUEST.CONFIRM_DELETE]: async ({ textIn, prompt }, answer) => answer.boolean(await dialogs.confirm(deleteConfirmation(host.textOf(textIn), textOrNull(prompt)))),
    [REQUEST.FILE_DIALOG]: async ({ record, number, secondNumber, refnum, textIn, prompt }, answer) => {
      const multiple = refnum !== 0;
      const config = { selection: FILE_DIALOG_CODES.selection[number], existence: FILE_DIALOG_CODES.existence[secondNumber], multiple };
      const [defaultName, pattern, patternLabel, buttonLabel] = FILE_DIALOG_TEXTS.map((_, index) => host.textOf(view().getUint32(textIn + CELL_BYTES * index, true)));
      const startPath = host.textOf(record + RECORD.name) || null;
      const chosen = await dialogs.fileDialog(fileDialogRequest(config, { defaultName, pattern, patternLabel, buttonLabel, prompt: host.textOf(prompt), startPath }));
      if (!chosen) return answer.error(CANCELLED);
      answer.error(NO_ERROR_CODE);
      answer.boolean(chosen.exists);
      if (multiple) answer.lines(chosen.paths.map(textToBytes));
      else answer.text(textToBytes(chosen.paths[0]));
    },
  };
}

/** A packed line's length before its bytes (file_record.rs `LINE_LENGTH_BYTES`). */
const LINE_LENGTH_BYTES = 4;

/** Lines packed as file_record.rs `packed_lines` reads them: each its length (little-endian) and its bytes. */
export function packLines(lines) {
  const packed = new Uint8Array(lines.reduce((total, line) => total + LINE_LENGTH_BYTES + line.length, 0));
  const view = new DataView(packed.buffer);
  let at = 0;
  for (const line of lines) {
    view.setUint32(at, line.length, true);
    packed.set(line, at + LINE_LENGTH_BYTES);
    at += LINE_LENGTH_BYTES + line.length;
  }
  return packed;
}

/** The names of the file imports, the ones a pool thread hands to the coordinator. */
export const FILE_FUNCTION_NAMES = ["file_request", "file_dialog_request"];
