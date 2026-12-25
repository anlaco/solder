// Cluster Size..., of the right-click menu of an Array To Cluster: how many elements its cluster has (labview-captures/array-rest/cluster-size-dialog.png). It
// takes 1 to 256: 0 becomes 1 and, with more, OK leaves it open with the size it had (measured, reports/2026-12-25-array-rest.md). It has
// no Cancel; Escape closes it as it was.

import { esHueco } from "../common/labview-inventory.mjs";
import { escapeHtml } from "../common/escape-html.ts";
import * as Gr from "../../../core/model/graph.ts";

export const DIALOG_ID = "dialog.cluster-size";
export const DEFAULT_SIZE = 9;
const LARGEST_SIZE = 256;

/** The dialog in px from its top left corner. */
const LAYOUT = {
  width: 178, height: 134, titleHeight: 30,
  prompt: { x: 12, y: 42, width: 160, text: "Number of elements in cluster" },
  field: { x: 60, y: 66, width: 58, height: 22 },
  button: { y: 102, width: 74, height: 22, ok: 11, help: 91 },
};
const px = (n) => `${Number(n.toFixed(2))}px`;

export const open = (node) => {
  const size = node.config?.["cluster-size"] ?? DEFAULT_SIZE;
  return { nodo: node.id, original: size, text: String(size), isAllSelected: true };
};

function typed(dialog, key) {
  const before = dialog.isAllSelected ? "" : dialog.text;
  if (key === "Backspace") return { ...dialog, text: before.slice(0, -1), isAllSelected: false };
  return /^[0-9]$/.test(key) ? { ...dialog, text: before + key, isAllSelected: false } : dialog;
}

/** OK: accepts, or puts back the size it opened with when this one is too large. */
const ok = (dialog) => (Number(dialog.text) > LARGEST_SIZE ? { dialog: { ...dialog, text: String(dialog.original), isAllSelected: true } } : { accept: true });

/** What a key means in the dialog, as modal-dialog.mjs says. */
export function key(dialog, event) {
  if (event.key === "Enter") return ok(dialog);
  if (event.key === "Escape") return { cancel: true };
  return { dialog: typed(dialog, event.key) };
}

/** What a click on the part `id` means. */
export const click = (dialog, id) => (id === `${DIALOG_ID}.ok` ? ok(dialog) : { explain: true });

/** The OVI with the size of the dialog. */
export const apply = (g, dialog) => Gr.fijarConfig(g, dialog.nodo, { "cluster-size": Math.max(1, Number(dialog.text)) });

export function view(inventory, dialog) {
  const L = LAYOUT;
  const text = dialog.isAllSelected ? `<span class="texto-elegido">${escapeHtml(dialog.text)}</span>` : `<span>${escapeHtml(dialog.text)}</span><span class="caret"></span>`;
  const button = (name, label) => {
    const id = `${DIALOG_ID}.${name}`;
    const classes = `pv-boton${name === "ok" ? " defecto" : ""}${esHueco(inventory.resolver(id) ?? { estado: "todo" }) ? " hueco" : ""}`;
    return `<div class="${classes}" data-id="${id}" style="left:${px(L.button[name])};top:${px(L.button.y)};width:${px(L.button.width)};height:${px(L.button.height)}">${label}</div>`;
  };
  return `<div class="pv-velo"><div class="pv-dialogo" data-dialogo="${DIALOG_ID}" style="width:${px(L.width)};height:${px(L.height)}">` +
    `<div class="pv-titulo" style="height:${px(L.titleHeight)}"><span>Cluster Size</span></div>` +
    `<div class="pv-nota" style="left:${px(L.prompt.x)};top:${px(L.prompt.y)};width:${px(L.prompt.width)}">${L.prompt.text}</div>` +
    `<div class="pv-campo" style="left:${px(L.field.x)};top:${px(L.field.y)};width:${px(L.field.width)};height:${px(L.field.height)}">${text}</div>` +
    `${button("ok", "OK")}${button("help", "Help")}</div></div>`;
}
