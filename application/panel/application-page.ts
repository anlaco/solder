// The page of a built application (DT-145 §4): it asks for what is new, draws it and says what the user did. The host of
// the window (native/solder-screen) only carries the bytes: `/link/next` answers with the Run's next message when there
// is one, `/link/send` takes the page's, and `/link/dialog` shows one of the system's file dialogs.

import { hostPathRules } from "../../core/model/paths.ts";
import { PROTOCOL_VERSION, TO_RUN, messageBytes } from "../../core/runtime/panel-link.ts";
import { askAboutError, askAboutFile } from "../../core/runtime/user-questions.ts";
import { createCloseQuestion } from "../../editor/src/front-panel/close-question.mjs";
import { createPanelLock } from "../../editor/src/front-panel/panel-lock.mjs";
import { isOnScrollBar, panelTarget } from "../../editor/src/front-panel/panel-operation.mjs";
import { buttonAnswer, buttonDialogHtml } from "../../editor/src/run-error-dialog/button-dialog-view.ts";
import { defaultAnswer, errorDialogHtml } from "../../editor/src/run-error-dialog/error-dialog-view.ts";
import { fitMessage } from "../../editor/src/run-error-dialog/fit-message.ts";
import type { ErrorQuestion } from "../../editor/src/run-error-dialog/error-dialog-view.ts";
import { morphInnerHtml, morphOuterHtml } from "../../editor/src/window/dom-morph.mjs";
import { createApplicationPanel } from "./application-panel.ts";
import { createDialogStack } from "./dialog-stack.ts";
import type { ButtonQuestion, FileDialogs } from "../../core/runtime/user-questions.ts";
import type { RunEnd, RunQuestion } from "./application-panel.ts";

const AUTOMATIC_ERROR = "error-automatico";
const ERROR_HANDLER = "dialogo-error";
const STOP = "parar";

const canvas = document.querySelector<HTMLElement>(".lienzo")!;
const separator = (1.5).toLocaleString(navigator.language).includes(",") ? "," : ".";

const measuring = document.createElement("canvas").getContext("2d")!;
const measure = (text: string): number => {
  measuring.font = `${getComputedStyle(document.documentElement).getPropertyValue("--fuente")} "Segoe UI", "Noto Sans", sans-serif`;
  return measuring.measureText(text).width;
};

const panelFile = await (await fetch("/panel/panel.json")).json();
document.title = panelFile.title;
const lock = createPanelLock();
const panel = createApplicationPanel(panelFile, { separador: separator, medir: measure, pathRules: hostPathRules() }, { onLocked: lock.said, onMayClose: () => closeQuestion.allowed() });

/** Whether the Run is over, and the panel only shows its last values. */
let over = false;

// ——— What the page says ———

/** One after another, since each is a request of its own and the Run has to hear them in order. */
let lastSaid: Promise<unknown> = Promise.resolve();
const say = (messages: Uint8Array[] | null): void => {
  for (const message of messages ?? []) lastSaid = lastSaid.then(() => send(message));
};
async function send(message: Uint8Array): Promise<void> {
  const { ok } = await fetch("/link/send", { method: "POST", body: message as BodyInit });
  // A panel that looks alive and is not heard is worse than one that says so.
  if (!ok && !over) ended({ how: "failed", message: "The window cannot speak to the application." });
}

// ——— Drawing ———

/** Draws what changed. Every text is escaped by the drawing, and the policy of the page runs no script it could hold. */
function paint(): void {
  const changed = panel.changedHtml();
  const drawn = changed?.every(([nodo, html]) => {
    const element = canvas.querySelector(`[data-nodo="${CSS.escape(nodo)}"]`);
    return element && morphOuterHtml(element, html);
  });
  if (!drawn) morphInnerHtml(canvas, panel.html());
}

/** A window that is not seen, as a minimized one, gets no frames, and has to go on hearing the Run. */
const LONGEST_FRAME_MS = 250;
const nextFrame = () => Promise.race([new Promise((resolve) => requestAnimationFrame(resolve)), new Promise((resolve) => setTimeout(resolve, LONGEST_FRAME_MS))]);

// ——— What the user does ———

const pointOf = (event: MouseEvent) => {
  const corner = canvas.getBoundingClientRect();
  return { x: event.clientX - corner.left + canvas.scrollLeft, y: event.clientY - corner.top + canvas.scrollTop };
};
/** Does `step` to the panel, now or as an event of the OVI lets go of it (panel-lock.mjs, DT-146). */
const operate = (step: () => Uint8Array[], options?: { replaces: string | null }): void =>
  lock.act(() => {
    say(step());
    paint();
    return panel.tookLock();
  }, options);
const operable = (): boolean => !over && !document.querySelector(".application-question");

/** What is under the pointer now: a held button sends every move and its release to where it was pressed. */
const under = (event: MouseEvent) => panelTarget(document.elementFromPoint(event.clientX, event.clientY));
const isInWindow = ({ clientX, clientY }: MouseEvent) => clientX >= 0 && clientY >= 0 && clientX < innerWidth && clientY < innerHeight;
/** Tells the Run of what the mouse did, when it changes no control. */
function tellOfMouse(kind: Parameters<typeof panel.mouse>[0], event: MouseEvent, replaces: string | null = null): void {
  if (!panel.hearsOperator || !operable()) return;
  const [over, point] = [under(event), pointOf(event)];
  operate(() => panel.mouse(kind, over, point, event), { replaces });
}

addEventListener("mousedown", (event) => {
  if (event.button !== 0) return tellOfMouse("press", event);
  if (!operable() || isOnScrollBar(event)) return;
  const target = panelTarget(event.target as Element);
  if (target) event.preventDefault();
  const point = pointOf(event);
  operate(() => panel.press(target, point, event));
});
addEventListener("mouseup", (event) => {
  if (event.button !== 0) return tellOfMouse("release", event);
  const [over, point] = [under(event), pointOf(event)];
  operate(() => panel.release(over, point, operable() ? event : undefined));
});
addEventListener("mousemove", (event) => tellOfMouse(isInWindow(event) ? "move" : "leave", event, panel.moveLocks ? "move" : null));
document.documentElement.addEventListener("mouseleave", (event) => tellOfMouse("leave", event));
addEventListener("wheel", (event) => {
  const over = under(event);
  if (operable() && !event.ctrlKey && panel.scrolls(over)) return operate(() => panel.wheel(over, Math.sign(event.deltaY), pointOf(event), event));
  tellOfMouse("wheel", event);
});
addEventListener("keydown", (event) => {
  if (!operable() || !(panel.hearsOperator || lock.isHolding() || panel.types(event))) return;
  event.preventDefault();
  const { key, code, ctrlKey, metaKey, shiftKey, altKey, timeStamp } = event;
  operate(() => panel.type({ key, code, ctrlKey, metaKey, shiftKey, altKey, timeStamp }, event) ?? []);
});
addEventListener("keyup", (event) => {
  if (panel.hearsOperator && operable()) operate(() => panel.keyUp(event));
});
addEventListener("blur", () => operate(() => panel.confirm()));
addEventListener("contextmenu", (event) => event.preventDefault());

// ——— The window's closing ———

const closeWindow = (): void => void fetch("/link/close", { method: "POST" });
const closeQuestion = createCloseQuestion({
  lock,
  ask() {
    say(panel.askToClose());
    return panel.answersForWindow;
  },
  close: closeWindow,
});

// ——— The Run's questions ———

const dialogs = createDialogStack();

/** Shows an error dialog and gives the button pressed; closing it is Stop where there is one, and else Continue (DT-137 §4, DT-159). */
async function showErrorDialog(question: Omit<ErrorQuestion, "id">, takenBack: AbortSignal): Promise<string> {
  const asked = { id: 0, ...question };
  return (await dialogs.show(errorDialogHtml(asked), undefined, takenBack)) ?? (question.pregunta === AUTOMATIC_ERROR || question.conStop ? STOP : defaultAnswer(asked));
}

/** Shows a message with buttons (DT-176) and tells the Run the place of the one pressed. */
async function answerButtons(question: number, asked: ButtonQuestion, takenBack: AbortSignal): Promise<void> {
  const pressed = await dialogs.show(buttonDialogHtml(asked), (dialog) => fitMessage(dialog, asked), takenBack);
  if (takenBack.aborted) return;
  say([messageBytes(TO_RUN.ANSWER, { question, button: buttonAnswer(pressed) })]);
}

/** One of the system's dialogs, shown by the window's host. */
const systemDialog = async (kind: string, request: object) => (await fetch("/link/dialog", { method: "POST", body: JSON.stringify({ kind, request }) })).json();
const FILE_DIALOGS: FileDialogs = {
  chooseFile: (request) => systemDialog("choose", request),
  confirm: (request) => systemDialog("confirm", request),
  fileDialog: (request) => systemDialog("file", request),
};
const hexadecimal = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

async function answer(asked: Exclude<RunQuestion, { buttons: ButtonQuestion }>, takenBack: AbortSignal): Promise<void> {
  // Taken back while it waited for the one before it to close.
  if (takenBack.aborted) return;
  if ("error" in asked) {
    let isStopped = false;
    // The words and the buttons are those the editor's dialogs have, which the same function decides.
    const asking = (pregunta: string) => async (error: object) => {
      const button = await showErrorDialog({ pregunta, ...error } as Omit<ErrorQuestion, "id">, takenBack);
      isStopped = button === STOP;
      return button;
    };
    await askAboutError({ ...asked.error, nodo: undefined }, { alErrorAutomatico: asking(AUTOMATIC_ERROR), alDialogoError: asking(ERROR_HANDLER) });
    if (takenBack.aborted) return;
    return say([messageBytes(TO_RUN.ANSWER, { question: asked.question, stop: isStopped })]);
  }
  const { error, yes, text } = await askAboutFile(asked.file, FILE_DIALOGS);
  say([messageBytes(TO_RUN.ANSWER, { question: asked.question, file: { error, yes, text: text && hexadecimal(text) } })]);
}

/** The Run is over: the panel stays with its last values. One that failed says why. */
function ended({ how, message }: RunEnd): void {
  over = true;
  lock.end();
  closeQuestion.end();
  dialogs.end();
  if (how !== "failed") return;
  const cover = document.createElement("div");
  cover.className = "application-question";
  cover.textContent = `The OVI stopped with an error. ${message ?? ""}`;
  cover.addEventListener("click", () => cover.remove());
  document.body.append(cover);
}

// ——— What the Run says ———

/** One question at a time, as a modal dialog; but those with buttons, which are open at once (DT-176). */
let lastAsked: Promise<unknown> = Promise.resolve();
/** What closes the dialog of each question the Run has asked, when it takes it back (DT-189). */
const asked = new Map<number, AbortController>();

say(panel.greeting({ protocol: PROTOCOL_VERSION, decimalSeparator: separator }));
paint();
for (;;) {
  const next = await fetch("/link/next", { cache: "no-store" });
  if (!next.ok) break; // the Run is gone, and the window with it
  const reaction = panel.receive(new Uint8Array(await next.arrayBuffer()));
  if (reaction === "close-asked") {
    if (over) closeWindow();
    else closeQuestion.asked();
    continue;
  }
  if (reaction && "question" in reaction) {
    const { question } = reaction;
    const controller = new AbortController();
    asked.set(question.question, controller);
    const answered = "buttons" in question ? answerButtons(question.question, question.buttons, controller.signal) : (lastAsked = lastAsked.then(() => answer(question, controller.signal)));
    answered.finally(() => asked.delete(question.question));
  }
  if (reaction && "questionClosed" in reaction) asked.get(reaction.questionClosed)?.abort();
  if (reaction && "ended" in reaction) ended(reaction.ended);
  if (!reaction || !("paint" in reaction)) continue;
  await nextFrame();
  paint();
  say([panel.painted()]);
}
