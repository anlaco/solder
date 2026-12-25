// What a page sends to the Context Help window (DT-162): the help of what the pointer has been over for a while. A page of an OVI has one of these; with the window closed or locked it does nothing.

import { pointedSubject, subjectKey } from "./pointed-subject.ts";
import type { HelpContent, HelpWindowState } from "./help-content.ts";
import type { HelpSubject } from "./pointed-subject.ts";

/** From the pointer's arrival to the change of the window (measured: 639 to 660 ms, also while it goes on moving inside the object). */
export const HELP_DELAY_MS = 650;

export interface HelpSenderHost {
  isPanel: boolean;
  /** The help of a subject as the OVI is now, or null when it has none. */
  helpOf(subject: HelpSubject, isFull: boolean): HelpContent | null;
  send(content: HelpContent): void;
  later?(action: () => void, milliseconds: number): unknown;
  cancel?(timer: unknown): void;
}

export function createHelpSender({ isPanel, helpOf, send, later = setTimeout, cancel = (timer) => clearTimeout(timer as number) }: HelpSenderHost) {
  let state: HelpWindowState = { isOpen: false, isLocked: false, isFull: false };
  let waiting: { key: string; timer: unknown } | null = null;
  /** What was sent last, and the terminal of it that was pointed at: it stays while the pointer is on the same function (measured). */
  let shown: { key: string; subject: HelpSubject } | null = null;

  function show(subject: HelpSubject): void {
    const isSameNode = shown?.subject.kind === "node" && subject.kind === "node" && shown.subject.id === subject.id;
    const whole = isSameNode && subject.port === undefined ? shown!.subject : subject;
    const content = helpOf(whole, state.isFull);
    if (!content) return;
    shown = { key: subjectKey(whole), subject: whole };
    send(content);
  }

  function forget(): void {
    if (waiting) cancel(waiting.timer);
    waiting = null;
  }

  return {
    /** The window opened, closed, was locked or shows more or less: what it shows is drawn again. */
    stateChanged(changed: HelpWindowState): void {
      const redraws = shown !== null && changed.isOpen && !changed.isLocked && changed.isFull !== state.isFull;
      state = changed;
      if (!state.isOpen || state.isLocked) forget();
      if (!state.isOpen) shown = null;
      if (redraws) show(shown!.subject);
    },
    /** Another page has sent what the window shows now. */
    shownElsewhere(): void {
      shown = null;
    },
    /** The pointer is over `element`; with a button held nothing changes (measured). */
    pointerOver(element: Element | null, buttons: number): void {
      if (!state.isOpen || state.isLocked) return;
      const subject = buttons ? null : pointedSubject(element, isPanel);
      const key = subjectKey(subject);
      if (waiting?.key === key) return;
      forget();
      if (!subject || key === shown?.key) return;
      waiting = { key, timer: later(() => ((waiting = null), show(subject)), HELP_DELAY_MS) };
    },
  };
}
