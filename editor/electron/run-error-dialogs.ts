// A Run's error dialogs (DT-043): the automatic one (Continue / Stop) and Simple Error Handler's (Continue or OK), each
// a window of its own, as LabVIEW's are (DT-137; labview-captures/reports/2026-12-19-error-dialog-window.md). Until
// 0.17.1 they were drawn inside the Front Panel's page, so a Run pressed on the Block Diagram waited on a dialog hidden
// behind it. The Front Panel still hears the Run's question (DT-134 stage c §3) and hands it here, as it hands a Run's
// file dialogs (DT-067); the answer goes back to the Run through it.
//
// What LabVIEW does, measured: the dialog is a window of its own, owned by none of the VI's windows, centred on the
// work area of the screen, modal over the VI's windows. The automatic dialog brings the Block Diagram above the Front
// Panel first, whichever window pressed Run, and leaves it in front after Continue or Stop; a minimized Front Panel
// stays minimized. Simple Error Handler's raises nothing: the window in front stays in front.
//
// One and Two Button Dialog are windows of the same kind (DT-176, reports/2026-12-30-button-dialogs.md): they raise nothing, leave a
// third of the free height above them, and those of parallel branches are open at once.
//
// Electron is given from outside (`host`), so the rules are tried without it (test/editor/run-error-dialogs.test.mjs).

import { DIALOG_CLOSED } from "../../core/runtime/user-questions.ts";
import { BUTTON_DIALOG } from "../src/run-error-dialog/button-dialog-view.ts";

/** What a Run is answered: a word for an error dialog, the place of the button for one of buttons. */
export type DialogAnswer = string | number;

/** The answers the Run understands (run-worker.mjs `preguntar`); the first is the dialog's default button. */
export const ERROR_DIALOG_ANSWERS = Object.freeze({ CONTINUE: "continuar", STOP: "parar", OK: "ok" });
/** The question of the automatic error handling (run-worker.mjs `alErrorAutomatico`). */
const AUTOMATIC_QUESTION = "error-automatico";

/**
 * What closing the dialog answers, by its title-bar ×, Esc or Alt+F4 (measured: the automatic one stops, Simple Error
 * Handler's continues, and one with a Stop button stops, measured on 2026-12-25; reports/2026-12-19-error-dialog-window.md, "Closing it").
 */
export function closingAnswer(question: ErrorQuestion): DialogAnswer {
  if (isButtonDialog(question)) return DIALOG_CLOSED;
  return question.pregunta === AUTOMATIC_QUESTION || question.conStop ? ERROR_DIALOG_ANSWERS.STOP : ERROR_DIALOG_ANSWERS.OK;
}
const isButtonDialog = (question: ErrorQuestion) => question.pregunta === BUTTON_DIALOG;
const DIALOG_PAGE_URL = "solder://editor/run-error-dialog.html";
/** The size the window is opened at, hidden, before its page measures what it drew and the window takes that size. */
const FIRST_SIZE = Object.freeze({ width: 340, height: 200 });

/** A Run's question as the run worker asks it: `{ id, pregunta, status, code, source }`, or `{ id, pregunta, message, buttons }`. */
export interface ErrorQuestion {
  id: number;
  pregunta: string;
  /** What a dialog of buttons says, and their texts from the left. */
  message?: string;
  buttons?: string[];
  status?: boolean;
  code?: number;
  source?: string;
  /** The whole text, as the module composed it, and whether a handler's dialog has Stop and the link that searches the code. */
  mensaje?: string;
  conStop?: boolean;
  conEnlace?: boolean;
}

export interface Rectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A window that a dialog can be owned by: an Electron BaseWindow, or a fake in the tests. */
export interface HostWindow {
  isDestroyed(): boolean;
  isFocused(): boolean;
  getBounds(): Rectangle;
  setEnabled(enabled: boolean): void;
}

/** One of an OVI's windows as page-window.mjs gives it: its own window or a tab of the docked one. */
export interface OVIWindow {
  isDestroyed(): boolean;
  /** Open, in its own window or as a tab, even behind another (page-window.mjs `isShown`). */
  isShown(): boolean;
  isMinimized(): boolean;
  show(): void;
  focus(): void;
}

/** The dialog's own window, as Electron's BrowserWindow gives it. */
export interface DialogWindow {
  isDestroyed(): boolean;
  setContentSize(width: number, height: number): void;
  getBounds(): Rectangle;
  setPosition(x: number, y: number): void;
  show(): void;
  moveTop(): void;
  focus(): void;
  close(): void;
  on(event: "closed", listener: () => void): void;
  loadURL(url: string): void;
  webContents: { id: number };
}

export interface DialogHost {
  /** Opens the dialog's window, not shown yet, modal over `parent`. */
  createWindow(options: { parent: HostWindow; url: string }): DialogWindow;
  /** The window `window` is in now: its own, or the docked one (page-window.mjs `dialogOwner`). */
  hostOf(window: OVIWindow): HostWindow;
  /** The work area of the screen that shows `bounds`. */
  workAreaOf(bounds: Rectangle): Rectangle;
}

/** The windows of the OVI that asked: its Front Panel, and its Block Diagram if it has one. */
export interface OVIWindows {
  panel: OVIWindow;
  diagram?: OVIWindow;
}

/** A dialog asked for and not answered yet. */
interface Asked {
  ovi: string;
  question: ErrorQuestion;
  answered: (answer: DialogAnswer | null) => void;
  window: DialogWindow | null;
  answer: Promise<DialogAnswer | null>;
  /** Settled once its window has closed, or at once if it never opened one. */
  gone: Promise<void>;
  wentAway: () => void;
  disabled: HostWindow[];
  parent: OVIWindow | null;
}

const isOpen = (window: OVIWindow | undefined): window is OVIWindow => !!window && !window.isDestroyed();

/**
 * The window the automatic dialog brings forward: the Block Diagram, when it is open (measured: above the Front Panel
 * even when Run was pressed there). Docked, a Block Diagram whose tab is behind the Front Panel's is open, as a window
 * behind it is, and its tab is shown. Simple Error Handler's raises nothing. A Block Diagram closed (hidden) or
 * minimized is left as it is (unmeasured: reports/2026-12-19-error-dialog-window.md, "Unverified").
 */
export function windowToRaise(question: ErrorQuestion, windows: OVIWindows): OVIWindow | null {
  if (question.pregunta !== AUTOMATIC_QUESTION) return null;
  const diagram = windows.diagram;
  return isOpen(diagram) && diagram.isShown() && !diagram.isMinimized() ? diagram : null;
}

/** `size` centred on `workArea`, in whole pixels (measured: the centre of the work area, not the screen's). */
export function centredIn(workArea: Rectangle, size: { width: number; height: number }): { x: number; y: number } {
  return { x: Math.round(workArea.x + (workArea.width - size.width) / 2), y: Math.round(workArea.y + (workArea.height - size.height) / 2) };
}

/** Where a dialog of buttons is: centred across, a third of the free height above it (measured). */
export function placedAsButtonDialog(workArea: Rectangle, size: { width: number; height: number }): { x: number; y: number } {
  return { x: centredIn(workArea, size).x, y: Math.round(workArea.y + (workArea.height - size.height) / 3) };
}

/**
 * The Run's dialogs of every OVI. Those of buttons open at once. Those of errors, one at a time per OVI: a second question (a parallel clump that failed too, or
 * the next node after a Continue) waits until the first's window has closed, not only answered: closing a modal window
 * gives its parent the focus back, and a Block Diagram raised before that ended below the Front Panel (Xvfb trial of
 * 2026-12-19, Simple Error Handler's Continue followed by an automatic dialog). The same question asked again (a Front Panel reloaded in mid-Run hears the
 * pending questions once more, run-viewer.mjs `snapshotMessages`) gets the dialog already open.
 */
export function createRunErrorDialogs(host: DialogHost) {
  /** By `${ovi}:${question id}`. */
  const asked = new Map<string, Asked>();
  /** The last dialog of each OVI, the one the next must wait for. */
  const lastOf = new Map<string, Promise<unknown>>();

  const keyOf = (ovi: string, id: number) => `${ovi}:${id}`;
  const byContents = (contentsId: number) => [...asked.values()].find((entry) => entry.window && !entry.window.isDestroyed() && entry.window.webContents.id === contentsId);

  function finish(entry: Asked, answer: DialogAnswer | null) {
    if (!asked.delete(keyOf(entry.ovi, entry.question.id))) return;
    const stillOpen = [...asked.values()].filter(({ ovi, window }) => ovi === entry.ovi && window);
    for (const window of entry.disabled) if (!window.isDestroyed() && !stillOpen.some(({ disabled }) => disabled.includes(window))) window.setEnabled(true);
    entry.answered(answer);
    if (entry.window && !entry.window.isDestroyed()) entry.window.close();
    else entry.wentAway();
    // Another dialog of the OVI that is still open keeps the front.
    if (!stillOpen.length && isOpen(entry.parent ?? undefined)) entry.parent!.focus();
  }

  /** The newest dialog of `ovi` still open takes the front and the keyboard, which the system gives to the window under the one that closed. */
  function frontOfRemaining(ovi: string) {
    const window = [...asked.values()].filter((entry) => entry.ovi === ovi).findLast(({ window }) => window && !window.isDestroyed())?.window;
    window?.moveTop();
    window?.focus();
  }

  /** Raises what LabVIEW raises and opens the window, modal over the OVI's window in front; shown once it has a size. */
  function open(entry: Asked, windows: OVIWindows) {
    if (!asked.has(keyOf(entry.ovi, entry.question.id))) return;
    const raised = windowToRaise(entry.question, windows);
    if (raised) {
      raised.show();
      raised.focus();
    }
    const candidates = [windows.diagram, windows.panel].filter(isOpen);
    const owner = raised ?? candidates.find((window) => host.hostOf(window).isFocused()) ?? windows.panel;
    const parent = host.hostOf(owner);
    entry.parent = owner;
    // Modal over every window of the OVI, as measured: clicks on either are refused while it is up.
    const others = new Set(candidates.map((window) => host.hostOf(window)).filter((window) => window !== parent));
    entry.disabled = [...others].filter((window) => !window.isDestroyed());
    for (const window of entry.disabled) window.setEnabled(false);
    entry.window = host.createWindow({ parent, url: DIALOG_PAGE_URL });
    entry.window.on("closed", () => {
      finish(entry, closingAnswer(entry.question));
      entry.wentAway();
      frontOfRemaining(entry.ovi);
    });
    entry.window.loadURL(DIALOG_PAGE_URL);
  }

  return {
    /**
     * Shows the question `question` of the Run of OVI `ovi`, whose windows are `windows`, and gives the answer (closing
     * the window answers `closingAnswer`), or `null` if the Run ended and the dialog went with it.
     */
    ask(ovi: string, question: ErrorQuestion, windows: OVIWindows): Promise<DialogAnswer | null> {
      const existing = asked.get(keyOf(ovi, question.id));
      if (existing) return existing.answer;
      let answered: (answer: DialogAnswer | null) => void = () => {};
      const answer = new Promise<DialogAnswer | null>((resolve) => (answered = resolve));
      let wentAway: () => void = () => {};
      const gone = new Promise<void>((resolve) => (wentAway = resolve));
      const entry: Asked = { ovi, question, answered, answer, gone, wentAway, window: null, disabled: [], parent: null };
      asked.set(keyOf(ovi, question.id), entry);
      if (isButtonDialog(question)) {
        open(entry, windows);
        return answer;
      }
      const previous = lastOf.get(ovi) ?? Promise.resolve();
      lastOf.set(ovi, previous.then(() => gone));
      previous.then(() => open(entry, windows));
      return answer;
    },
    /** The question the dialog window `contentsId` shows, for its page to draw. */
    questionOf: (contentsId: number): ErrorQuestion | null => byContents(contentsId)?.question ?? null,
    /** The page has drawn itself at `size`: the window takes that size, centred on the work area, and shows. */
    shown(contentsId: number, size: { width: number; height: number }) {
      const entry = byContents(contentsId);
      const window = entry?.window;
      if (!window) return;
      window.setContentSize(Math.ceil(size.width), Math.ceil(size.height));
      const bounds = window.getBounds();
      const { x, y } = (isButtonDialog(entry.question) ? placedAsButtonDialog : centredIn)(host.workAreaOf(bounds), bounds);
      window.setPosition(x, y);
      window.show();
    },
    /** A button of the dialog `contentsId` was pressed, or `null`: it was closed with Esc. */
    answer(contentsId: number, answer: DialogAnswer | null) {
      const entry = byContents(contentsId);
      if (entry) finish(entry, answer ?? closingAnswer(entry.question));
    },
    /** The Run of OVI `ovi` takes back its question `id` (DT-189): its dialog goes, unanswered; nothing if it is closed already. */
    takeBack(ovi: string, id: number) {
      const entry = asked.get(keyOf(ovi, id));
      if (entry) finish(entry, null);
    },
    /** The Run of OVI `ovi` ended (or the OVI left memory): its dialogs go, unanswered. */
    closeFor(ovi: string) {
      for (const entry of [...asked.values()]) if (entry.ovi === ovi) finish(entry, null);
    },
  };
}

/** What `electronDialogHost` needs of Electron and of the main process. */
interface ElectronParts {
  BrowserWindow: new (options: object) => DialogWindow & { setMenuBarVisibility(visible: boolean): void; on(event: string, listener: (event: { preventDefault(): void }) => void): void };
  screen: { getDisplayMatching(bounds: Rectangle): { workArea: Rectangle } };
  hostOf: (window: OVIWindow) => HostWindow;
  icon: string;
  backgroundColor: string;
  preload: string;
}

/** The host of the editor: Electron's windows, the dialog page's preload, the screen's work areas. */
export function electronDialogHost({ BrowserWindow, screen, hostOf, icon, backgroundColor, preload }: ElectronParts): DialogHost {
  return {
    createWindow({ parent }) {
      // The system's frame with no title, the program's icon and the close box, as LabVIEW's (measured); not resizable.
      const window = new BrowserWindow({
        ...FIRST_SIZE,
        useContentSize: true,
        parent,
        modal: true,
        resizable: false,
        minimizable: false,
        maximizable: false,
        title: "",
        icon,
        backgroundColor,
        show: false,
        webPreferences: { contextIsolation: true, sandbox: true, preload },
      });
      window.setMenuBarVisibility(false);
      window.on("page-title-updated", (event) => event.preventDefault());
      return window;
    },
    hostOf,
    workAreaOf: (bounds) => screen.getDisplayMatching(bounds).workArea,
  };
}
