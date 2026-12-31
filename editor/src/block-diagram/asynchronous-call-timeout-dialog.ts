// Timeout..., of the right-click menu of a Wait On Asynchronous Call (DT-182): how many milliseconds it waits for a call to end. -1, as it is
// placed, is for ever; a lower one becomes -1. Measured in LabVIEW 2026 Q3 for Linux, but for what says otherwise
// (labview-captures/reports/2026-12-31-asynchronous-calls.md, part 1; references/async-timeout-dialog.png). The sentence is ours.

import { fijarConfig } from "../../../core/model/graph.ts";
import { escapeHtml } from "../common/escape-html.ts";
import type { DiagramNode, Graph } from "../../../core/model/graph-shapes.ts";

/** What the dialog has while it is open. The first key replaces what it opened with, which is all selected. */
export interface TimeoutDialog { nodo: string; original: number; text: string; isAllSelected: boolean }
/** What a key or a click means, as modal-dialog.mjs says. */
type Intent = { dialog: TimeoutDialog } | { accept: true } | { cancel: true } | null;

export const DIALOG_ID = "dialog.asynchronous-call-timeout";
const WAITS_FOR_EVER = -1;
/** The timeout is an I32 of milliseconds; what LabVIEW does with a longer one is not measured. */
const LONGEST_TIMEOUT = 2 ** 31 - 1;

/** The dialog in px from its top left corner: the capture's, 332 x 188, under a title bar. */
const TITLE_HEIGHT = 30;
const LAYOUT = {
  width: 332, height: 188 + TITLE_HEIGHT,
  explanation: { left: 18, top: 16 + TITLE_HEIGHT, width: 296 },
  prompt: { left: 122, top: 103 + TITLE_HEIGHT },
  field: { left: 120, top: 121 + TITLE_HEIGHT, width: 83, height: 22 },
  ok: { left: 63, top: 156 + TITLE_HEIGHT, width: 94, height: 23 },
  cancel: { left: 167, top: 156 + TITLE_HEIGHT, width: 93, height: 23 },
};
const SPIN_WIDTH = 15;

const styleOf = (place: Record<string, number>): string => Object.entries(place).map(([property, value]) => `${property}:${value}px`).join(";");
const partId = (name: string): string => `${DIALOG_ID}.${name}`;

export function open(node: DiagramNode): TimeoutDialog {
  const original = Number(node.config?.timeout ?? WAITS_FOR_EVER);
  return { nodo: node.id, original, text: String(original), isAllSelected: true };
}

/** The timeout the field says: what it opened with when it is not a number. */
function timeoutOf({ text, original }: TimeoutDialog): number {
  if (!/^-?\d+$/.test(text)) return original;
  return Math.min(LONGEST_TIMEOUT, Math.max(WAITS_FOR_EVER, Number(text)));
}

function typed(dialog: TimeoutDialog, key: string): TimeoutDialog {
  const before = dialog.isAllSelected ? "" : dialog.text;
  if (key === "Backspace") return { ...dialog, text: before.slice(0, -1), isAllSelected: false };
  return /^\d$/.test(key) || (key === "-" && before === "") ? { ...dialog, text: before + key, isAllSelected: false } : dialog;
}

function stepped(dialog: TimeoutDialog, step: number): TimeoutDialog {
  const text = String(timeoutOf({ ...dialog, text: String(timeoutOf(dialog) + step) }));
  return { ...dialog, text, isAllSelected: false };
}

/** The keys that are not typed into the field, and the parts that are pressed. The arrow keys are unverified. */
const KEYS: Readonly<Record<string, (dialog: TimeoutDialog) => Intent>> = {
  Enter: () => ({ accept: true }),
  Escape: () => ({ cancel: true }),
  ArrowUp: (dialog) => ({ dialog: stepped(dialog, 1) }),
  ArrowDown: (dialog) => ({ dialog: stepped(dialog, -1) }),
};
const PARTS: Readonly<Record<string, (dialog: TimeoutDialog) => Intent>> = {
  [partId("ok")]: KEYS.Enter!, [partId("cancel")]: KEYS.Escape!, [partId("increment")]: KEYS.ArrowUp!, [partId("decrement")]: KEYS.ArrowDown!,
};

export const key = (dialog: TimeoutDialog, event: { key: string }): Intent => KEYS[event.key]?.(dialog) ?? { dialog: typed(dialog, event.key) };
export const click = (dialog: TimeoutDialog, id: string): Intent => PARTS[id]?.(dialog) ?? null;

/** The OVI with the timeout of the dialog; the one a node is placed with is not kept in the file. */
export function apply(g: Graph, dialog: TimeoutDialog): Graph {
  const timeout = timeoutOf(dialog);
  return fijarConfig(g, dialog.nodo, { timeout: timeout === WAITS_FOR_EVER ? undefined : timeout });
}

export function view(_inventory: unknown, dialog: TimeoutDialog): string {
  const text = dialog.isAllSelected ? `<span class="texto-elegido">${escapeHtml(dialog.text)}</span>` : `<span>${escapeHtml(dialog.text)}</span><span class="caret"></span>`;
  const arrows = `<div class="pv-spin" style="width:${SPIN_WIDTH}px"><div class="pv-spin-up" data-id="${partId("increment")}"></div><div class="pv-spin-down" data-id="${partId("decrement")}"></div></div>`;
  const button = (name: "ok" | "cancel", label: string) => `<div class="pv-boton${name === "ok" ? " defecto" : ""}" data-id="${partId(name)}" style="${styleOf(LAYOUT[name])}">${label}</div>`;
  return `<div class="pv-velo"><div class="pv-dialogo" data-dialogo="${DIALOG_ID}" style="width:${LAYOUT.width}px;height:${LAYOUT.height}px">` +
    `<div class="pv-titulo" style="height:${TITLE_HEIGHT}px"><span>Timeout for Wait On Asynchronous Call</span></div>` +
    `<div class="pv-nota" style="${styleOf(LAYOUT.explanation)}">How long the node waits for a call to end before it gives error 123. With −1 it waits for as long as it takes.</div>` +
    `<div class="pv-nota" style="${styleOf(LAYOUT.prompt)};white-space:nowrap">Timeout (milliseconds)</div>` +
    `<div class="pv-campo" style="${styleOf(LAYOUT.field)}">${text}${arrows}</div>` +
    `${button("ok", "OK")}${button("cancel", "Cancel")}</div></div>`;
}
