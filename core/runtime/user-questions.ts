// The questions a Run asks its user, answered by the Run's caller: the error dialogs (DT-141), the dialogs with buttons
// (DT-176) and the file functions' (DT-142). The module decides what is asked and what an answer means; the host only carries both, the JavaScript one
// through the node's record (dialog-requests.mjs, file-requests.mjs) and the Rust one through rust-host.ts. Here is what
// the two share: which words the dialogs show, and the bytes an answer becomes.

import { FILE_DIALOG_CODES } from "../model/file-dialog-codes.ts";
import { textToBytes } from "../model/string-bytes.ts";
import { CANCELLING_DIALOGS, deleteConfirmation, fileDialogOf, fileDialogRequest, replaceConfirmation } from "./file-dialogs.mjs";
import type { NodeId } from "../model/graph-shapes.ts";

/** An error dialog the module asks for: automatic error handling's, about one node, or an error handler's. */
export interface ErrorQuestion {
  automatic: boolean;
  /** The `type of dialog` of a handler, with WITHOUT_SEARCH_LINK added when the dialog has no link (error_dialogs.rs). */
  dialogType: number;
  status: boolean;
  code: number;
  source: string;
  message: string;
  nodo: NodeId | undefined;
}

/** A message with buttons, from the left (One and Two Button Dialog). */
export interface ButtonQuestion {
  message: string;
  buttons: string[];
}

/** What a dialog of buttons answers when it is closed with none pressed; the module says what it means (dialog_record.rs). */
export const DIALOG_CLOSED = -1;

/** What the Run's caller offers to show them, each with the signal that the question was taken back (open-questions.ts), which closes its dialog; without it, an automatic error ends the Run, the handler does not wait and a dialog of buttons is closed. */
export interface UserDialogs {
  /** Gives the place of the button pressed, or DIALOG_CLOSED. */
  onButtonDialog?: (question: ButtonQuestion, takenBack?: AbortSignal) => number | Promise<number>;
  alErrorAutomatico?: (error: { status: boolean; code: number; source: string; mensaje: string; nodo: NodeId | undefined }, takenBack?: AbortSignal) => unknown;
  alDialogoError?: (error: { status: boolean; code: number; source: string; mensaje: string; conStop: boolean; conEnlace: boolean }, takenBack?: AbortSignal) => unknown;
}

/** The types of dialog with a Stop button: continue or stop, and the same with warnings. */
const DIALOG_TYPES_WITH_STOP = [2, 4];
const WITHOUT_SEARCH_LINK = 16;

const isPromise = (value: unknown): value is Promise<unknown> => typeof (value as { then?: unknown } | null)?.then === "function";

/**
 * Asks `dialogs` the error question; `true` when the Run goes on and `false` for Stop, at once or as a promise. Throws
 * the error that ends the Run when nobody can be asked about an automatic one (the command line).
 */
export function askAboutError({ automatic, dialogType, status, code, source, message, nodo }: ErrorQuestion, dialogs: UserDialogs, takenBack?: AbortSignal): boolean | Promise<boolean> {
  const error = { status, code, source };
  const conStop = DIALOG_TYPES_WITH_STOP.includes(dialogType & ~WITHOUT_SEARCH_LINK);
  if (automatic && !dialogs.alErrorAutomatico) throw Object.assign(new Error(`Error ${code} occurred at ${source}`), { error, nodo });
  const answer = automatic ? dialogs.alErrorAutomatico?.({ ...error, mensaje: message, nodo }, takenBack) : dialogs.alDialogoError?.({ ...error, mensaje: message, conStop, conEnlace: !(dialogType & WITHOUT_SEARCH_LINK) }, takenBack);
  const goesOn = (button: unknown) => !(automatic || conStop) || button !== "parar";
  return isPromise(answer) ? answer.then(goesOn) : goesOn(answer);
}

/** Asks `dialogs` to show a message with buttons; the place of the one pressed, at once or as a promise. */
export const askWithButtons = (question: ButtonQuestion, dialogs: UserDialogs, takenBack?: AbortSignal): number | Promise<number> => dialogs.onButtonDialog?.(question, takenBack) ?? DIALOG_CLOSED;

/** The host's dialogs about files (file-dialogs.mjs): each answers at once or with a promise. */
export interface FileDialogs {
  chooseFile(request: object): string | null | Promise<string | null>;
  confirm(question: object): boolean | Promise<boolean>;
  fileDialog(request: object): FileDialogChoice | null | Promise<FileDialogChoice | null>;
}
interface FileDialogChoice {
  paths: string[];
  exists: boolean;
}

/** A file function's question, its request and numbers as native/solder-library/src/file_record.rs numbers them. */
export interface FileQuestion {
  request: number;
  number: number;
  secondNumber: number;
  multiple: boolean;
  /** The file it is about, or File Dialog's default name, pattern, pattern label and button label. */
  texts: string[];
  prompt: string | null;
  /** The name File Dialog starts at, empty for none. */
  start: string;
}

/** The answer: LabVIEW's code (0, or 43 for a Cancel), a yes or a no, and the text or the packed names. */
export interface FileAnswer {
  error: number;
  yes: boolean;
  text: Uint8Array | null;
}

const NO_ERROR_CODE = 0;
const CANCELLED = 43;
/** The answer of a file question that was taken back: a Cancel. */
export const FILE_QUESTION_CLOSED: FileAnswer = { error: CANCELLED, yes: false, text: null };

/** The functions whose dialog a Choose request asks with, numbered as file_common.rs `Dialog`. */
const DIALOG_FUNCTIONS = ["Open/Create/Replace File", "Write to Text File", "Read from Text File", "Delete", "Write Delimited Spreadsheet", "Read Delimited Spreadsheet"];

/** The questions about files, by their request's number (file_record.rs `Request`). */
const FILE_QUESTIONS: Record<number, (question: FileQuestion, dialogs: FileDialogs) => Promise<FileAnswer>> = {
  12: chooseFile,
  13: async ({ texts: [name] }, dialogs) => yesOrNo(await dialogs.confirm(replaceConfirmation(name))),
  14: async ({ texts: [name], prompt }, dialogs) => yesOrNo(await dialogs.confirm(deleteConfirmation(name, prompt))),
  15: fileDialog,
};

const yesOrNo = (yes: boolean): FileAnswer => ({ error: NO_ERROR_CODE, yes, text: null });

async function chooseFile({ number, secondNumber, prompt }: FileQuestion, dialogs: FileDialogs): Promise<FileAnswer> {
  const chosen = await dialogs.chooseFile(fileDialogOf(DIALOG_FUNCTIONS[number], { operation: secondNumber, prompt }));
  return { error: NO_ERROR_CODE, yes: chosen !== null, text: textToBytes(chosen ?? "") };
}

async function fileDialog({ number, secondNumber, multiple, texts, prompt, start }: FileQuestion, dialogs: FileDialogs): Promise<FileAnswer> {
  const config = { selection: FILE_DIALOG_CODES.selection[number], existence: FILE_DIALOG_CODES.existence[secondNumber], multiple };
  const [defaultName, pattern, patternLabel, buttonLabel] = texts;
  const chosen = await dialogs.fileDialog(fileDialogRequest(config, { defaultName, pattern, patternLabel, buttonLabel, prompt: prompt ?? "", startPath: start || null }));
  if (!chosen) return { error: CANCELLED, yes: false, text: null };
  const names = chosen.paths.map((name) => textToBytes(name));
  return { error: NO_ERROR_CODE, yes: chosen.exists, text: multiple ? packLines(names) : names[0] };
}

/** Asks `dialogs` a file function's question; a host without them answers Cancel (DT-067, amendment of 2026-10-29). */
export async function askAboutFile(question: FileQuestion, dialogs: FileDialogs = CANCELLING_DIALOGS): Promise<FileAnswer> {
  const ask = FILE_QUESTIONS[question.request];
  if (!ask) throw new Error(`A file function asked for request ${question.request}, which is no question to the user.`);
  return ask(question, dialogs);
}

/** A packed line's length before its bytes (file_record.rs `LINE_LENGTH_BYTES`). */
const LINE_LENGTH_BYTES = 4;

/** Lines packed as file_record.rs `packed_lines` reads them: each its length (little-endian) and its bytes. */
export function packLines(lines: Uint8Array[]): Uint8Array {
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
