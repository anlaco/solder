// The dialogs of a Run over the panel of a built application (DT-145 §4, DT-176), several at once. The page is one window, so what
// the system does for windows of their own is done here: one is in front and has the keyboard, Tab stays inside it, a press on
// another brings that one to the front, and what is pressed outside the buttons takes the keyboard from nobody.

import { morphInnerHtml } from "../../editor/src/window/dom-morph.mjs";

interface OpenDialog {
  element: HTMLElement;
  /** The button that has the focus while this dialog is in front. */
  focused: HTMLButtonElement | null;
  answer: (button: string | null) => void;
}

const BUTTONS = "button[data-boton]:not([disabled])";

/** What a key does to the dialog in front, or null for one that is not its own. */
export function dialogKey({ key, code, shiftKey }: Pick<KeyboardEvent, "key" | "code" | "shiftKey">): "close" | "press" | "next" | "previous" | null {
  if (key === "Escape") return "close";
  if (key === "Enter" || key === " ") return "press";
  // By its place too: on Linux, Shift+Tab is a key of another name (ISO_Left_Tab).
  if (key === "Tab" || code === "Tab") return shiftKey ? "previous" : "next";
  return null;
}

export function createDialogStack() {
  /** The last one is in front. */
  const open: OpenDialog[] = [];
  const cover = document.createElement("div");
  cover.className = "application-question";

  function showFront(): void {
    open.forEach(({ element }, depth) => (element.style.zIndex = String(depth)));
    open.at(-1)?.focused?.focus();
  }

  function close(dialog: OpenDialog, button: string | null): void {
    const place = open.indexOf(dialog);
    if (place < 0) return;
    open.splice(place, 1);
    dialog.element.remove();
    if (!open.length) cover.remove();
    showFront();
    dialog.answer(button);
  }

  const dialogAt = (target: EventTarget | null) => open.find(({ element }) => element.contains(target as Node));

  cover.addEventListener("mousedown", ({ target }) => {
    const dialog = dialogAt(target);
    if (!dialog) return;
    open.push(...open.splice(open.indexOf(dialog), 1));
    dialog.focused = (target as Element).closest<HTMLButtonElement>(BUTTONS) ?? dialog.focused;
    showFront();
  });
  cover.addEventListener("click", ({ target }) => {
    const button = (target as Element).closest<HTMLButtonElement>(BUTTONS);
    const dialog = dialogAt(target);
    if (button && dialog) close(dialog, button.dataset.boton!);
    // The browser took the focus from the button when the press was not on one.
    else showFront();
  });

  function moveFocus(dialog: OpenDialog, step: number): void {
    const buttons = [...dialog.element.querySelectorAll<HTMLButtonElement>(BUTTONS)];
    const place = dialog.focused ? buttons.indexOf(dialog.focused) : -1;
    dialog.focused = buttons[(place + step + buttons.length) % buttons.length] ?? null;
    showFront();
  }

  // On the window, whatever has the focus; before the panel's own, which is not for the user now.
  addEventListener("keydown", (event) => {
    const front = open.at(-1);
    const does = front && dialogKey(event);
    if (!does) return;
    if (does === "close") close(front, null);
    else if (does === "next") moveFocus(front, 1);
    else if (does === "previous") moveFocus(front, -1);
    // A key held from the dialog before does not answer this one.
    else if (!event.repeat && front.focused) close(front, front.focused.dataset.boton!);
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true });

  return {
    /** Shows the dialog `html` in front, prepared by `prepare` once it is on the page; the button pressed, or null when it is closed with Esc or taken back. */
    show(html: string, prepare: (element: HTMLElement) => void = () => {}, takenBack?: AbortSignal): Promise<string | null> {
      const element = document.createElement("div");
      element.className = "application-dialog";
      morphInnerHtml(element, html);
      cover.append(element);
      if (!cover.isConnected) document.body.append(cover);
      prepare(element);
      return new Promise((answer) => {
        const dialog = { element, focused: element.querySelector<HTMLButtonElement>("[autofocus]"), answer };
        open.push(dialog);
        takenBack?.addEventListener("abort", () => close(dialog, null), { once: true });
        showFront();
      });
    },
    /** The Run is over: nobody waits for an answer. */
    end(): void {
      open.length = 0;
      cover.replaceChildren();
      cover.remove();
    },
  };
}
