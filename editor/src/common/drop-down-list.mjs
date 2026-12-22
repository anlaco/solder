// The drop-down list of texts that a click opens on a ring or an enum, on the panel as on the diagram, and the measures
// it shares with the menus.

/**
 * The measures of a right-click menu. Rows and separators come from numeric-menu-funcion.png and
 * numeric-menu-constante.png (a video at 150 %: rows of 28.5 px, separators that add 13). The insets
 * were measured again at 1:1 (cluster/w14.png, Unbundle By Name's row menu, 218 px wide): the text
 * starts 22 px from the outer edge, 30 px are left between the longest text and the last pixel of
 * the right border, and a submenu arrow ends 12 px from it; a submenu overlaps its menu by 5 px
 * (reports/2026-10-15-editor-wide.md Q2). `texto`, `derecha` and `flecha` count
 * from the row, which starts 3 px inside the outer edge (the border and the row's own inset).
 */
export const MEDIDAS_MENU = { fila: 19.3, separador: 8.8, arriba: 1.7, texto: 18.6, derecha: 34, flecha: 9, solape: 5, antesAtajo: 12, trasAtajo: 18 };

/**
 * A drop-down list (an Unbundle By Name's names, an enum's items, a Case's frames) has no column for
 * submenu arrows: 25 px between the longest text and its right border (cluster/w13.png, 83 x 61 for
 * status, code and source).
 */
const LIST_RIGHT_INSET = 29;

/** The width of a drop-down list that holds these texts. */
export const listWidth = (texts, ctx) => MEDIDAS_MENU.texto + Math.max(0, ...texts.map((text) => ctx.medir(text))) + LIST_RIGHT_INSET;

const px = (n) => `${Number(n.toFixed(2))}px`;
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * A drop-down list of rows of text at (x, y), a check mark on the `checked` one: an enum's or a ring's items (and the
 * Case's frames look the same). `rows`: `{ text, checked, className, attributes, grey }`; a row is greyed when it is not built.
 */
export function dropDownListHtml({ x, y, rows, minWidth = 0 }, ctx) {
  const M = MEDIDAS_MENU;
  const width = Math.max(minWidth, listWidth(rows.map((row) => row.text), ctx));
  const html = rows
    .map((row, k) => `<div class="item-menu ${row.className}${row.checked ? " marcado" : ""}${row.grey ? " hueco" : ""}" ${row.attributes} style="top:${px(M.arriba + k * M.fila)};height:${px(M.fila)}"><span class="texto-menu" style="left:${px(M.texto)}">${esc(row.text)}</span></div>`)
    .join("");
  return `<div class="menu-contextual lista-marcos" style="left:${px(x)};top:${px(y)};width:${px(width)};height:${px(M.arriba * 2 + rows.length * M.fila)}">${html}</div>`;
}
