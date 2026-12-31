// The page of a build specification's Properties dialog (DT-145 step 9): a window of its own over the Project Explorer.
// The main process gives what it shows and takes what it closes with (editor/electron/specification-dialog.ts).

import { installPageFont } from "../common/page-font.mjs";
import * as State from "./specification-state.ts";
import { specificationDialog } from "./specification-view.ts";
import type { PageId } from "./specification-pages.ts";
import type { Accepted, SpecificationAnswer, SpecificationRequest, SpecificationState, TextField } from "./specification-state.ts";

interface SpecificationBridge {
  request(): Promise<SpecificationRequest>;
  /** The system's dialog to choose a folder, starting at `folder`; null if cancelled. */
  chooseFolder(folder: string): Promise<string | null>;
  /** Closes the dialog; null for Cancel. */
  close(answer: SpecificationAnswer | null): void;
}

const bridge = (window as unknown as { solder: { buildSpecification: SpecificationBridge } }).solder.buildSpecification;

installPageFont();
let state = State.initialState(await bridge.request());

/** Draws the state again, with the keyboard where it was. */
function show(next: SpecificationState): void {
  state = next;
  const focused = document.activeElement?.id;
  document.body.innerHTML = specificationDialog(state);
  if (focused) document.getElementById(focused)?.focus();
  document.querySelector<HTMLElement>(".bs-question .defecto")?.focus();
}

function finish({ state: next, answer }: Accepted): void {
  if (answer) bridge.close(answer);
  else show(next);
}

async function browse(): Promise<void> {
  const folder = await bridge.chooseFolder(state.application.destination);
  if (folder !== null) show(State.typeText(state, "destination", folder));
}

const ACTIONS: Record<string, () => void> = {
  browse,
  add: () => show(State.addStartup(state)),
  remove: () => show(State.removeStartup(state)),
  "auto-increment": () => show(State.toggleAutoIncrement(state)),
  build: () => finish(State.accept(state, true)),
  ok: () => finish(State.accept(state, false)),
  cancel: () => bridge.close(null),
  yes: () => finish(State.answerQuestion(state, true)),
  no: () => finish(State.answerQuestion(state, false)),
};

document.addEventListener("click", (event) => {
  const target = event.target as Element;
  const action = target.closest<HTMLElement>("[data-action]")?.dataset.action;
  if (action) return ACTIONS[action]?.();
  const page = target.closest<HTMLElement>("[data-page]")?.dataset.page;
  if (page) return show(State.selectPage(State.leaveName(state), page as PageId));
  if (target.closest("[data-startup]")) return show(State.selectStartup(state));
  const path = target.closest<HTMLElement>("[data-path]")?.dataset.path;
  if (path !== undefined) show(State.selectRow(state, path));
});

// Typing does not draw again, which would move the caret; a version's number is drawn as it was read when it is left.
document.addEventListener("input", (event) => {
  const { dataset, value } = event.target as HTMLInputElement;
  if (dataset.field) state = State.typeText(state, dataset.field as TextField, value);
  else if (dataset.version) state = State.typeVersion(state, Number(dataset.version), value);
  document.querySelector(".bs-problem")!.textContent = state.problem ?? "";
});

/** What was written in a field is read once it is left: the destination follows the name (measured: on Tab). */
document.addEventListener("change", (event) => {
  const { dataset, value } = event.target as HTMLInputElement;
  if (dataset.version) (event.target as HTMLInputElement).value = String(state.application.version[Number(dataset.version)]);
  if (dataset.field !== "name" || !value) return;
  state = State.leaveName(state);
  document.querySelector<HTMLInputElement>("#destination")!.value = state.application.destination;
});

document.addEventListener("keydown", (event) => {
  // Enter in the description is a new line, and on a button presses it.
  if (event.key === "Enter" && !(event.target as Element).closest("textarea, button")) return finish(state.asksAboutStartup ? State.answerQuestion(state, true) : State.accept(state, false));
  if (event.key !== "Escape") return;
  if (state.asksAboutStartup) return finish(State.answerQuestion(state, false));
  bridge.close(null);
});

show(state);
