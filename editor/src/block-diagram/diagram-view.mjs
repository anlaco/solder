// El contenido del Block Diagram: nodos, terminales, cables y menús de clic
// derecho, como HTML.
//
// Geometría y pintado puros, sin DOM, para que la vista y los tests midan lo
// mismo. Las posiciones son píxeles CSS dentro del lienzo. Lo que se calca sale
// de labview-captures/block-diagram/numeric-*.png y del vídeo del que se
// sacaron (numeric-cablear.mp4); las medidas, en píxeles del vídeo, que son los
// de la pantalla a 150 %, entre 1,5.

import { timeStampText } from "../common/time-stamp-text.mjs";
import { typeDefinitionMarkHtml } from "./type-definition-mark.mjs";
import * as Et from "../common/labels.mjs";
import * as FL from "../common/free-labels.mjs";
import { isFreeLabel, isPanelFreeLabel } from "../../../core/model/free-label.ts";
import * as G from "../common/glyphs.mjs";
import { esHueco, ultimo } from "../common/labview-inventory.mjs";
import * as CV from "../../../core/model/control-values.ts";
import { PANE_SIZE } from "../../../core/model/connector.ts";
import { isSubOVI, portsWithAnchors } from "./subovi-nodes.mjs";
import * as FN from "./format-nodes.mjs";
import * as UN from "./unbundle-by-name.mjs";
import * as BN from "./bundle-nodes.mjs";
import * as BM from "./bundle-menus.mjs";
import * as VN from "./visa-nodes.mjs";
import * as CL from "./call-library-nodes.mjs";
import * as CLT from "./call-library-terminal-menu.mjs";
import * as FB from "./feedback-node-geometry.mjs";
import * as SM from "./string-menus.mjs";
import { feedbackBody } from "./feedback-node-view.mjs";
import * as EV from "./event-structure-view.mjs";
import * as LV from "./local-variable-geometry.mjs";
import { localVariableBody } from "./local-variable-view.mjs";
import * as GV from "./global-variable-geometry.mjs";
import { globalVariableBody } from "./global-variable-view.mjs";
import * as FileNodes from "./file-nodes.mjs";
import { isCollectionObject } from "../common/collection-typing.ts";
import * as CollectionView from "./collection-view.ts";
import { isListPanelObject } from "../../../core/model/list-controls.ts";
import { LIST_TERMINAL_MENU } from "../front-panel/list-menus.ts";
import { TAB_TERMINAL_MENU } from "../front-panel/tab-menus.ts";
import { tabTerminalDrawing } from "../common/tab-glyphs.ts";
import { isTab } from "../../../core/model/tab-control.ts";
import { listTerminalDrawing } from "../common/list-glyphs.ts";
import * as CarriedWire from "./carried-wire.ts";
import { REGISTER_FOR_EVENTS } from "../../../core/model/dynamic-events.ts";
import * as RegisterRows from "./register-for-events-rows.ts";
import * as RefnumGlyphs from "../common/refnum-glyphs.ts";
import * as SynchronizationNodes from "./synchronization-nodes.ts";
import * as Invoke from "./invoke-node-view.ts";
import * as OviReferences from "./ovi-reference-nodes.ts";
import * as OviReferenceMenus from "./ovi-reference-menus.ts";
import * as VariantNodes from "./variant-nodes.mjs";
import * as ExpressNodes from "./express-nodes.mjs";
import * as SpreadsheetNodes from "./spreadsheet-nodes.mjs";
import * as PolymorphicNodes from "./polymorphic-nodes.mjs";
import { selectorLines } from "../../../core/model/polymorphic-menu.ts";
import * as PN from "./property-nodes.mjs";
import * as CR from "./control-references.mjs";
import * as VSR from "./ovi-server-references.mjs";
import { isDisableStructure } from "../../../core/model/disable-structure.ts";
import * as DM from "./disable-structure-menus.mjs";
import * as DV from "./disable-structure-view.mjs";
import * as FE from "./formula-node-editing.mjs";
import * as SF from "./special-function-nodes.mjs";
import * as ER from "./error-ring-node.mjs";
import * as MN from "./measured-nodes.mjs";
import * as FV from "./formula-node-view.mjs";
import * as SR from "./stacked-registers.mjs";
import { registerElements } from "../../../core/model/shift-register.ts";
import * as TM from "./tunnel-modes.mjs";
import { isConditionalTunnel, tunnelModeOf } from "../../../core/model/loop-tunnels.ts";
import * as Gr from "../../../core/model/graph.ts";
import { EMPTY_PATH, hostPathRules, pathToText } from "../../../core/model/paths.ts";
import { brokenWireMarks, endPoint } from "./broken-wire.mjs";
import { junctionPoints } from "./wire-tree.mjs";
import { pixelAlignedPoint, pixelAlignedRoute } from "./wire-pixels.mjs";
import { SOURCE_STUB, effectiveBends } from "./wire-reroute.mjs";
import { CONSTANTES_MATEMATICAS } from "../../../core/model/math-constants.ts";
import { isErrorFrameValue, isNoError } from "../../../core/model/error-case.ts";
import { shownText } from "../../../core/model/backslash-codes.ts";
import { COLORES, CONSTANT_DIGITS, PATH, VARIANT, VISA_RESOURCE, aspecto, isCollection, isUndefinedArray, esArray, esCluster, esEntero, esEnum, esError, esNumerico, formatear, nombre } from "../../../core/model/types.ts";
import { clippedTo } from "./auto-grow.mjs";
import { shadowsOn } from "./shadows-view.mjs";
import * as ConstantLabels from "./constant-labels.ts";
import { GRAPH_KINDS, labelShown } from "../front-panel/graph-state.mjs";
import { elementMenuRoot } from "../common/array-typing.mjs";
import { MAX_EDITOR_DIMENSIONS, cellAddress, dimensionsOfNode, firstShown, isDefined, readCell, visibleGrid } from "../common/array-grid.mjs";
import { holdsValue, ringItems, ringText } from "../../../core/model/ring.ts";
import { isPanelRing, isRingConstant, ringMenuRoot } from "../common/ring-editing.mjs";
import { constantTerminalZone, panelTerminalZone } from "./panel-terminal-zone.mjs";
import { borderTerminalZones } from "./border-node-zone.mjs";
import { ELEMENT_MENU, FRAME_MENU, clusterBox, isClusterConstant, isElementNode, outputTerminal } from "./cluster-constant-geometry.mjs";
import { clusterConstantBody, clusterConstantHandles } from "./cluster-constant-view.mjs";
import { reorderLayerHtml } from "./cluster-constant-reorder-view.mjs";
import * as RV from "./context-region-view.mjs";
import { MEDIDAS_MENU, dropDownListHtml, listWidth } from "../common/drop-down-list.mjs";

export { MEDIDAS_MENU };
/** For the Context Help window, which draws a node by itself with a stretch of wire out of each terminal (DT-162). */
export { nodo as nodeHtml, trazo as wireStrokes };
/** The picture a block has in the palette, or undefined. */
export const paletteGlyph = (block, ctx) => G.FUNCIONES[ctx.glifos.get(block)];

const esNumericoNoEntero = (t) => typeof t === "string" && esNumerico(t) && !esEntero(t);

const px = (n) => `${Number(n.toFixed(2))}px`;
const f2 = (n) => Number(n.toFixed(2));
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The glyph of each block: that of the palette entry that places it, from the inventory's `bloque`; a block no palette places, as those inside the
 * OVIs of ovi.lib, has the glyph of its own name. A subOVI's icon is its OVI's, never an entry's.
 */
export function glifosPorBloque(inv) {
  const m = new Map();
  for (const e of inv.entradas) if (e.bloque && e.bloque !== "subvi" && G.FUNCIONES[ultimo(e.id)] && !m.has(e.bloque)) m.set(e.bloque, ultimo(e.id));
  for (const name of Object.keys(G.FUNCIONES)) if (!m.has(name)) m.set(name, name);
  return m;
}

/**
 * Lo que comparten la geometría y el pintado: el catálogo, los glifos, el
 * separador decimal del sistema y cómo se mide un texto en la fuente de la
 * ventana, para las etiquetas.
 */
/**
 * What the diagram and the panel need to draw and to measure. `pathRules` is the host's by default ("windows" or
 * "posix"): the rules a path is shown and read with (core/model/paths.ts).
 */
export const contexto = (cat, glifos, separador = ".", medir = Et.medirAproximado, pathRules = hostPathRules()) => ({ cat, glifos, separador, medir, pathRules });

/** The nodes that grow by 8 px for each dimension beyond the first, as LabVIEW stretches them by itself (array-2d/indexarray-2d-node-icon.png). */
const NODOS_POR_DIMENSION = new Set(["index-array", "initialize-array"]);
const tieneDosDimensiones = (n) => NODOS_POR_DIMENSION.has(n.tipo) && n.config?.dims === 2;

/**
 * Where the inputs of those nodes with two dimensions sit, from the top of the node, in px: the array (or the element)
 * and then one index (or size) per dimension 8 px apart (measured in array-2d/initializearray-contexthelp.png).
 */
export const ENTRADAS_DOS_DIMENSIONES = [9.5, 22.5, 30.5];
export const PASO_ENTRADAS_DOS_DIMENSIONES = 8;

/** El glifo de un nodo: el de su elemento de la paleta; el de una constante booleana, según su valor; el de dos dimensiones, el suyo. */
const glifoDe = (n, ctx) => {
  if (n.tipo === "bool-const") return n.config?.value ? "true-constant" : "false-constant";
  const glifo = ctx.glifos.get(n.tipo);
  // Read from Text File draws another icon with Read Lines on (reports/2026-10-28-file-nodes-look.md §5).
  if (n.tipo === "read-from-text-file" && n.config?.["read-lines"]) return `${glifo}-lines`;
  return tieneDosDimensiones(n) ? `${glifo}-2d` : glifo;
};

const tipoConfig = (n, ctx) => n.config?.type ?? ctx.cat.bloque(n.tipo).config?.default?.type ?? "number";

/**
 * Constantes que LabVIEW pinta en el diagrama como una caja con su valor, y no
 * con su icono de la paleta; el borde es el color de su tipo. `editable`: se
 * escribe en ellas con doble clic.
 */
export const CONSTANTES = {
  "num-const": { editable: true, texto: (n, ctx) => formatear(n.config?.value ?? 0, tipoConfig(n, ctx), ctx.separador, CONSTANT_DIGITS) },
  const: { editable: true, texto: (n, ctx) => formatear(n.config?.value ?? 0, "number", ctx.separador, CONSTANT_DIGITS) },
  "positive-infinity": { texto: () => "+Inf" },
  "negative-infinity": { texto: () => "-Inf" },
  ...Object.fromEntries(Object.entries(CONSTANTES_MATEMATICAS).map(([n, k]) => [n, { texto: () => k.simbolo }])),
  // Cadenas: una caja con el borde rosa. La de la paleta se escribe, con varias líneas
  // (Intro baja de línea y se confirma con Enter Text o con un clic fuera); las fijas
  // llevan un signo y no se editan.
  // It shows its value in its display style: Normal, or '\' Codes (DT-110).
  "str-const": { editable: true, cadena: true, texto: (n) => shownText(n.config?.value, n.config) },
  // A VISA resource name: a box in the type's colour with an I/O glyph, the resource's text, a divider and a dropdown
  // arrow (labview-captures/reports/2026-10-26-visa-resource-name-look.md Q1). One line only.
  "visa-resource-constant": { editable: true, visa: true, growsRight: true, texto: (n) => n.config?.value ?? "" },
  // A DAQ name constant looks as a VISA resource name's, frame, I/O glyph, divider and arrow (measured,
  // reports/2026-11-06-daqmx-types.md); its dropdown, menus and name filter are not built.
  "daq-name-constant": { editable: true, visa: true, growsRight: true, texto: (n) => n.config?.value ?? "" },
  // A path (DT-067): a teal box with the path glyph and, when it has a value, its text as the host system writes it.
  // Typing parses the text as String To Path does. The empty path and Not A Path have constants of their own, which are not typed into.
  "path-constant": { editable: true, path: true, growsRight: true, texto: (n, ctx) => pathToText(n.config?.value ?? EMPTY_PATH, ctx.pathRules) },
  "empty-path-constant": { path: true, fixed: "empty", texto: () => "" },
  "not-a-path-constant": { path: true, fixed: "not-a-path", texto: () => "" },
  // A time stamp: two lines in a brown border, 71 × 36 (time-and-compare/time-stamp-diagram-3x.png).
  "time-stamp-constant": { editable: true, cadena: true, timeStamp: true, texto: (n, ctx) => timeStampText(n.config?.value, ctx.separador) },
  // A variant that holds nothing: an empty box (reports/2026-12-24-variant-look-diagram.md Q5).
  "variant-constant": { variant: true, texto: () => "" },
  // Not A Refnum of a queue, a notifier, an occurrence (DT-170) or an OVI (DT-181): the page of its type.
  "refnum-constant": { refnum: true, texto: () => "" },
  // A map or a set (DT-179): how many it has and the first of them.
  "map-constant": { collection: true, texto: () => "" },
  "set-constant": { collection: true, texto: () => "" },
  ...Object.fromEntries(Object.entries(G.SIGNOS_CADENA).map(([id, signo]) => [id, { cadena: true, texto: () => signo }])),
  // La constante de error (labview-captures/errores/202.png): tres celdas, status, code y source;
  // un clic en la del status la alterna, y un doble clic en las otras escribe en ellas.
  "error-cluster-constant": { editable: true, error: true, texto: () => "" },
  // La constante de array (labview-captures/array/constante-array.png): el índice y una caja con sus elementos.
  "arr-const": { editable: true, array: true, texto: () => "" },
  // An enum or a ring shows the name of its current item and widens with it (measured,
  // enum report 2026-10-14, question 6; DT-049).
  "enum-const": { texto: (n) => (n.config?.type?.enum ?? [])[n.config?.value ?? 0] ?? "", selector: true },
  // A ring shows the text of the item with its value, or <value> when none has it (DT-091).
  "ring-const": { texto: (n) => ringText(ringItems(n.config), n.config?.value ?? 0), selector: true },
};

/** Medidas de una constante: «32» ocupa 27 × 27 px del vídeo y «43,3», 39 × 27. */
export const MEDIDAS_CONSTANTE = { alto: 18, borde: 2, relleno: 5, minimo: 13 };
/**
 * Una constante de cadena (labview-captures/string/bd-string-constant*.png, a 1:1): 15 × 19 px
 * vacía, y 22 × 34 con «ab» y «cd» en dos líneas; es decir, 15 px de alto por línea más 4, y
 * el texto más 8 de ancho, con 15 de mínimo.
 */
/**
 * La constante de error, medida en labview-captures/errores/202.png ampliada ×6: 22 × 57 px con
 * un marco oliva de 1 px y, dentro, la celda del status (F, borde verde), la del code (0, borde
 * azul) y la del source (borde rosa, con su hueco blanco), de 11, 19 y 19 px de alto.
 */
export const MEDIDAS_CONSTANTE_ERROR = { ancho: 22, alto: 57, celdas: [11, 19, 19], borde: 3 };
/** The box of a Time Stamp Constant (measured, time-and-compare/time-stamp-diagram-3x.png). */
const TIME_STAMP_CONSTANT = { width: 71, height: 36 };

export const MEDIDAS_CADENA = { linea: 15, vertical: 4, horizontal: 8, minimo: 15 };
/**
 * The constant of a VISA resource name, measured at 1:1 in labview-captures/visa/resource-name-c0.png (empty) and
 * -c3.png ("TCPIP0::10.0.2.2::5125::SOCKET"): 20 px tall; from the left edge, the 14 px of the border and the I/O
 * glyph, the text area (9 px empty; the text and 5 px of padding otherwise: Size To Text grows it to the right),
 * and 12 px of divider, arrow cell and border. Empty it is 35 px wide; with that text 191, in LabVIEW's font, which
 * is not identified, so the width of a text is `anchoTexto`'s estimate.
 */
export const MEDIDAS_VISA_CONSTANT = { alto: 20, textoDesde: 14, areaVacia: 9, relleno: 5, derecha: 12 };
const visaConstantSize = (text) => {
  const M = MEDIDAS_VISA_CONSTANT;
  return { ancho: M.textoDesde + (text ? anchoTexto(text) + M.relleno : M.areaVacia) + M.derecha, alto: M.alto };
};
/**
 * The constants of a path, measured in LabVIEW 2026 Q3 (reports/2026-10-26-path-type.md §2, path-diagram-compare.md Q3): a
 * 2 px frame of the type's colour round the glyph. A Path Constant is 19 px tall and 21 wide with no value, and grows to
 * the right with its text (Size To Text): the text starts 12 px in and ends 4 px (`relleno`) before the frame's right
 * edge (`C:\a\b.txt` is 49 px of text and a 65 px constant). The width of the text is `ctx.medir`'s, which the window
 * measures in the font it draws with; the Empty Path Constant is 15 x 16 and Not A Path 17 x 17. Its output wire leaves
 * at row 8-9 (`salida`), one row above the centre.
 */
export const MEDIDAS_PATH_CONSTANT = { alto: 19, vacia: 21, textoDesde: 12, relleno: 4, salida: 9, empty: { ancho: 15, alto: 16 }, "not-a-path": { ancho: 17, alto: 17 } };
const pathConstantSize = (fixed, text, ctx) => {
  if (fixed) return MEDIDAS_PATH_CONSTANT[fixed];
  const M = MEDIDAS_PATH_CONSTANT;
  return { ancho: text ? M.textoDesde + Math.ceil(ctx.medir(text)) + M.relleno : M.vacia, alto: M.alto };
};
/**
 * The array constant, measured at 1:1 in labview-captures/array/constante-array.png, array-typing/const-num.png and
 * defined-const.png (an I32 element, [5, 7] shown in three): the index, 32 × 21 px, and against its right the shell,
 * 25 px tall: a line, 1 px of white and a second line (3 px on each side) round tiles as wide as a 2D constant's
 * (13 × 19 for one digit), which abut.
 */
export const MEDIDAS_ARRAY = { indice: 32, altoIndice: 21, alto: 25, margenCaja: 3 };
/**
 * A constant with two dimensions, measured at 1:1 in labview-captures/array-2d/constant-2d-empty.png,
 * constant-2d-2x3-values.png and constant-2d-stretched-4x9-empty.png (DBL, #ff7f00):
 * - the index block is 32 × 38: a 1 px frame, 1 px of white and another frame around two 15 px cells
 *   (the first at y + 3, the second at y + 20) that a 2 px bar of the type color separates; each cell is
 *   a 5 px spinner, a 2 px bar and a 19 px field;
 * - the element box sits flush against the index block, at the top, with the same three layers (frame,
 *   white, frame) and then the tiles: 13 px wide (the white cell is 9) and 19 px tall (15), no gaps;
 *   13 × columns + 6 wide and 19 × rows + 6 tall, so the empty constant is 51 × 38;
 * - a tile the value defines is solid in the type color; one outside the value is pale (#ffcc99 for
 *   DBL) with a grey default.
 */
export const MEDIDAS_ARRAY_2D = { indice: 32, altoIndice: 38, margenCaja: 3, anchoCelda: 13, altoCelda: 19, textoExtra: 6 };

/** The type of the elements of an array constant, and its values. */
export const tipoElementoArray = (n) => n.config?.type?.array ?? "number";
export const valoresArray = (n) => n.config?.value ?? [];
/** How many elements the constant shows: the ones it was stretched to (one by default). */
export const visiblesArray = (n) => visibleGrid(n.config).columns;
const textoElemento = (v, t, sep) => (t === "string" ? String(v ?? "") : t === "boolean" ? (v ? "T" : "F") : formatear(v ?? 0, t, sep, CONSTANT_DIGITS));

/** The address of the cell that sits at that row and column of the box. */
function addressShown(n, rowInBox, columnInBox) {
  const dimensions = dimensionsOfNode(n.config);
  const first = firstShown(n.config);
  return cellAddress(dimensions, first.row + rowInBox, first.column + columnInBox);
}

/** The text a cell shows: what is being typed into it, or its element. */
function cellText(n, address, ctx, edicion) {
  if (edicion?.nodo === n.id && edicion.elem === address) return edicion.texto;
  return textoElemento(readCell(valoresArray(n), dimensionsOfNode(n.config), address), tipoElementoArray(n), ctx.separador);
}

/** The widest text among the cells the constant shows. */
function widestShownText(n, ctx, edicion) {
  const { rows, columns } = visibleGrid(n.config);
  let widest = 0;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) widest = Math.max(widest, anchoTexto(cellText(n, addressShown(n, row, column), ctx, edicion)));
  }
  return widest;
}

/**
 * The width of each element's tile, which is also the pitch: the widest of the ones shown, 13 px at least, with one
 * dimension or two.
 */
export function anchoElementoArray(n, ctx, edicion) {
  const widest = widestShownText(n, ctx, edicion);
  return Math.max(MEDIDAS_ARRAY_2D.anchoCelda, Math.ceil(widest) + MEDIDAS_ARRAY_2D.textoExtra);
}

/** The size of the box of elements of a constant with two dimensions. */
function box2D(n, ctx, edicion) {
  const { rows, columns } = visibleGrid(n.config);
  const margin = 2 * MEDIDAS_ARRAY_2D.margenCaja;
  return { ancho: columns * anchoElementoArray(n, ctx, edicion) + margin, alto: rows * MEDIDAS_ARRAY_2D.altoCelda + margin };
}
const ANCHOS = { ",": 3, ".": 3, "-": 4, "+": 7, " ": 3 };
/** El ancho de un texto en la fuente del diagrama, a falta de medirlo en pantalla. */
export const anchoTexto = (t) => [...t].reduce((s, c) => s + (ANCHOS[c] ?? (/\d/.test(c) ? 6.4 : 7)), 0);

/** Glifos con forma de triángulo: su vista de terminales se recorta así. */
const TRIANGULOS = new Set([
  "equal", "not-equal", "greater", "less", "greater-or-equal", "less-or-equal", "equal-to-0", "not-equal-to-0", "greater-than-0", "less-than-0", "greater-or-equal-to-0", "less-or-equal-to-0",
  "not-a-number-path-refnum",
  "add", "subtract", "multiply", "divide", "increment", "decrement", "add-array-elements", "multiply-array-elements", "and-array-elements", "or-array-elements",
  "absolute-value", "round-to-nearest", "round-toward-negative-infinity", "round-toward-positive-infinity",
  "scale-by-power-of-2", "square-root", "square", "negate", "reciprocal", "sign",
]);

/**
 * Compound Arithmetic no se pinta con su icono de la paleta: es una columna de
 * celdas, una por entrada, y a su derecha el símbolo del modo. Es un píxel más
 * ancho que Add (22 px): 23. Las proporciones, de compound-and.png, donde mide
 * 36 px del vídeo de ancho, con la columna izquierda de 19 y celdas de 12.
 */
const ANCHO_COMPUESTO = 23;
export const MEDIDAS_COMPUESTO = {
  izquierda: ANCHO_COMPUESTO * (19 / 36),
  derecha: ANCHO_COMPUESTO * (17 / 36),
  celda: ANCHO_COMPUESTO * (12.1 / 36),
  asa: 4,
};
const esCompuesto = (n, ctx) => ctx.cat.bloque(n.tipo).in === "dynamic:compound-inputs";
/**
 * Concatenate Strings, que se estira como Compound Arithmetic, mide 32 × 17 px con dos
 * entradas (measured on 2026-12-29): 16 de columna de terminales, 16 de
 * símbolo y 8,5 por celda.
 */
const MEDIDAS_CONCATENAR = { izquierda: 16, derecha: 16, celda: 8.5, asa: 4 };
/** Merge Errors mide 32 × 18 px con dos entradas (labview-captures/errores/71.png, a 1:1). */
const MEDIDAS_MERGE = { izquierda: 16, derecha: 16, celda: 9, asa: 4 };
export const medidasCompuesto = (n, ctx) => {
  const b = ctx.cat.bloque(n.tipo);
  return b.medidas === "merge" ? MEDIDAS_MERGE : b.simbolo ? MEDIDAS_CONCATENAR : MEDIDAS_COMPUESTO;
};

/**
 * Expression Node: tres celdas, el terminal de entrada, el texto y el de salida
 * (block-diagram/numeric-expression-node.png: 24 × 17 px con «x»; 7,5 px a cada
 * lado). El ancho sigue al texto.
 */
export const MEDIDAS_EXPRESION = { alto: 17, lado: 7.5, minimoTexto: 8.7, relleno: 2 };
const esExpresion = (n) => n.tipo === "expression-node";
const textoExpresion = (n, edicion) => (edicion?.nodo === n.id ? edicion.texto : (n.config?.expression ?? "x"));

/** El texto que enseña una constante: el que se está escribiendo, si es ella. */
function textoConstante(n, ctx, edicion) {
  if (edicion?.nodo === n.id) return edicion.texto;
  return CONSTANTES[n.tipo].texto(n, ctx);
}

/**
 * El terminal de un control o un indicador: con vista de icono, 38 × 38 px, y
 * compacto, 32 × 16, medidos a 1:1 en block-diagram/boolean-terminales-icono.png
 * y boolean-terminal-compacto.png (y los de Numeric, que son los mismos).
 * `flecha` es la altura de su flecha, por donde entra o sale el cable.
 */
export const MEDIDAS_TERMINAL_PANEL = { icono: { ancho: 38, alto: 38, flecha: 19.5 }, compacto: { ancho: 32, alto: 16, flecha: 8.5 } };
/** The terminal of a path control or indicator is as big as the others' (38 x 38 as an icon, 32 x 16 without) but its wire leaves one row higher: rows 18-19 and 7-8 (reports/2026-10-26-path-diagram-compare.md Q2). */
export const MEDIDAS_TERMINAL_PATH = { icono: { ancho: 38, alto: 38, flecha: 19 }, compacto: { ancho: 32, alto: 16, flecha: 8 } };
const isPathTerminal = (n) => n.tipo === "path-control" || n.tipo === "path-indicator";
/**
 * The terminal of a control refnum, 38 × 38 (measured, reports/2026-11-03-control-reference-solder-compare.md 3a). Its
 * compact view was not seen: it keeps the icon.
 */
export const MEDIDAS_TERMINAL_REFNUM = { ancho: 38, alto: 38, flecha: 19 };
const isRefnumTerminal = (n) => n.tipo === "refnum-control" || n.tipo === "refnum-indicator";
const esDelPanel = (n, ctx) => !!ctx.cat.bloque(n.tipo).panel;
const medidasPanel = (n) => (isRefnumTerminal(n) ? MEDIDAS_TERMINAL_REFNUM : (isPathTerminal(n) ? MEDIDAS_TERMINAL_PATH : MEDIDAS_TERMINAL_PANEL)[n.vista?.compacto ? "compacto" : "icono"]);

/** Separación entre un terminal del panel y su etiqueta, en el diagrama. */
const HUECO_ETIQUETA = 3;

// ——— Structures (M4, DT-041) ———
//
// A While Loop or a For Loop is a node with `tam`; what sits on its border
// —iteration, condition and count terminals, tunnels and shift registers— are
// small nodes with `dentro` stuck to it, and their position (x, y) is set by
// `fijarBordes` in diagram-editing.mjs. Measured from labview-captures/structures/, at 1:1.
export const MEDIDAS_ESTRUCTURA = {
  minimo: 48, // tamaño mínimo, y el de un bucle que se suelta con un clic
  borde: 6, // grosor del marco de un While
  terminal: 16, // «i», «N» y la condición
  izquierdaI: 10, // de la izquierda del bucle a «i»
  sobreElPie: 26, // de arriba de «i» y de la condición al pie del bucle
  // The conditional terminal of a For Loop: its top left is this far from the loop's box's bottom right corner, both
  // ways. LabVIEW's 16 × 16 box ends 15 px before the frame's black line (reports/2026-12-03-for-loop-conditional-
  // look.md Q2, Q5), and that line is 5 px inside the box, before the two shadow lines: 5 + 15 + 16 = 36. Tried in the
  // editor against LabVIEW's crop on the same loop (reports/2026-12-03-for-loop-conditional-editor-try.md).
  condicionDelFor: 36,
  asa: 6, // las asas de estirar: cuadritos azules de 6 × 6 metidos en las esquinas y en el centro de los lados
};
/** Tamaño de cada nodo del borde de una estructura. */
export const TAM_BORDE = {
  "loop-iteration": [16, 16], "loop-condition": [16, 16], "loop-count": [16, 16],
  "tunnel-in": [9, 9], "tunnel-out": [9, 9],
  "shift-register-left": [16, 12], "shift-register-right": [16, 12],
  "case-selector": [8, 12], "case-tunnel-out": [9, 9],
  "event-timeout": EV.TIMEOUT_TERMINAL_SIZE, "event-registration": EV.DYNAMIC_TERMINAL_SIZE,
};
/** How thick the border of a structure is, but for the sequences'. */
export const grosorBorde = (structure) => (EV.isEventStructure(structure) ? EV.FRAME_WIDTH : MEDIDAS_ESTRUCTURA.borde);
/** The size of a border node: a tunnel with the conditional terminal is taller than the table says (DT-119). */
export const tamBorde = (n) => TM.conditionalTunnelSize(n) ?? SR.registerSize(n) ?? TAM_BORDE[n.tipo];
export const esEstructura = (n, ctx) => !!ctx.cat.bloque(n.tipo).estructura;
export const esBorde = (n) => n.tipo in TAM_BORDE;
/** Is `node` on the border of a structure, or hung from it? It goes where the structure does, and is nobody else's. */
export const isHeldByStructure = (node) => esBorde(node) || EV.isEventNode(node);

/** The inside of a structure: of the frame `frame` of a Flat Sequence, or of all of them with none. */
export function insideOfStructure(structure, frame) {
  const { x, y, tam } = structure;
  if (!esSecuencia(structure)) {
    const border = grosorBorde(structure);
    return { x: x + border, y: y + border, ancho: tam.ancho - 2 * border, alto: tam.alto - 2 * border };
  }
  const { lado, banda } = G.MEDIDAS_SECUENCIA;
  const [left, width] = esFlat(structure) && frame !== undefined ? [izquierdasMarcos(structure)[frame], anchosMarcos(structure)[frame]] : [lado, tam.ancho - 2 * lado];
  return { x: x + left, y: y + banda, ancho: width, alto: tam.alto - 2 * banda };
}

// ——— Case Structure (M4, DT-041) ———
//
// Sus marcos viven en `config.marcos` y el que se ve en `config.activo`; cada
// nodo de un marco lleva `marco: k`. Sólo se pinta, y sólo se pulsa, lo del marco
// que se ve. Medidas de labview-captures/structures/case-*.png.
export const esCase = (n) => n.tipo === "case-structure";
export const marcosDe = (n) => n.config?.marcos ?? [];
export const activoDe = (n) => Math.min(n.config?.activo ?? 0, Math.max(0, marcosDe(n).length - 1));
/** ¿Los marcos del Case son de un selector booleano (False y True)? */
export const esBooleano = (n) => marcosDe(n).some((m) => (m.valores ?? []).some((v) => typeof v === "boolean"));

/** The kind of a Case whose selector is an error cluster: its frames are No Error and frames of codes (DT-083). */
export const ERROR_SELECTOR = "error";

/** How an error Case's border is hatched: "no-error" while No Error is in view, "error" for any other frame; undefined for other Cases. */
function errorFrameInView(caseNode, d, resolved) {
  if (selectorKind(d.completo ?? d.g, caseNode, resolved) !== ERROR_SELECTOR) return undefined;
  return (marcosDe(caseNode)[activoDe(caseNode)]?.valores ?? []).some(isNoError) ? "no-error" : "error";
}

/**
 * What a Case selector carries, as far as its frames are concerned: `"string"`,
 * an enum type (`{ enum: [...] }`), `ERROR_SELECTOR` for an error cluster or
 * `undefined` for a Boolean or a number. Read from the wire into the selector
 * terminal, from `resolved` (the types of the graph, `Gr.tipos`).
 */
export function selectorKind(graph, caseNode, resolved) {
  // An Event Structure has no selector: its cases are named by their events (DT-146).
  if (EV.isEventStructure(caseNode)) return { caseTexts: EV.caseTexts(graph, caseNode, resolved) };
  if (isDisableStructure(caseNode)) return { caseTexts: DV.frameTexts(caseNode) };
  const selector = graph.nodos.find((n) => n.dentro === caseNode.id && n.tipo === "case-selector");
  const wire = selector && graph.cables.find((c) => c.a.nodo === selector.id);
  const type = wire && resolved?.cables.get(wire.id)?.tipo;
  if (esError(type)) return ERROR_SELECTOR;
  return type === "string" || esEnum(type) ? type : undefined;
}

const quoted = (text) => `"${text}"`;

/**
 * One value of a frame as its selector shows it: strings and enum items in quotes, enum
 * items by name (a frame's enum values are the item names, DT-049).
 */
function labelOfValue(value, kind) {
  const bound = (v) => (v === undefined || v === null ? "" : typeof v === "string" ? quoted(v) : String(v));
  // An error frame says its codes as a numeric one does, after "Error"; a string typed in it stays quoted (DT-083).
  if (kind === ERROR_SELECTOR && isNoError(value)) return "No Error";
  if (kind === ERROR_SELECTOR && isErrorFrameValue(value)) return `Error ${labelOfValue(value)}`;
  if (typeof value === "boolean") return value ? "True" : "False";
  if (value && typeof value === "object") {
    // LabVIEW shows two adjacent enum items as a list, not as a range (enum report, point 5).
    if (esEnum(kind) && kind.enum.indexOf(value.max) - kind.enum.indexOf(value.min) === 1) return `${bound(value.min)}, ${bound(value.max)}`;
    return `${bound(value.min)}..${bound(value.max)}`;
  }
  return bound(value);
}

/**
 * Whether every value of a frame names an item of the enum selector. A name that is
 * not an item — a stale one, left by deleting the item in Edit Items — is drawn in
 * red and breaks the Case, as in LabVIEW (measured, DT-049).
 */
export function frameMatchesItems(m, kind) {
  const isItem = (name) => kind.enum.includes(name);
  return (m.valores ?? []).every((v) => (typeof v === "string" ? isItem(v) : v && typeof v === "object" ? (v.min === undefined || isItem(v.min)) && (v.max === undefined || isItem(v.max)) : false));
}

/**
 * How a frame is called: its values separated by commas (ranges, «2..4») and
 * «Default» at the end if it is («0, Default»); False and True in a Boolean one.
 * With a string or an enum selector (`kind`) the values are in quotes
 * (`"abc"`, `"a".."c"`, `"Init", Default`).
 */
export function etiquetaMarco(m, kind) {
  const partes = (m.valores ?? []).map((v) => labelOfValue(v, kind));
  if (m.default) partes.push("Default");
  return partes.join(", ");
}

// ——— Flat y Stacked Sequence (M4, DT-041) ———
//
// Como el Case, guardan sus marcos en `config.marcos` y lo de cada marco lleva
// `marco: k`. La Flat enseña todos a la vez, uno al lado del otro y cada uno
// con su ancho (`marcos[k].ancho`, borde incluido); la Stacked, sólo el que dice
// `config.activo`, con su selector. Medidas de labview-captures/structures/secuencia-*.png.
export const MEDIDAS_SECUENCIA = G.MEDIDAS_SECUENCIA;
export const esFlat = (n) => n.tipo === "flat-sequence";
export const esApilada = (n) => n.tipo === "stacked-sequence";
export const esSecuencia = (n) => esFlat(n) || esApilada(n);
/** ¿Enseña un solo marco, con su selector de marcos? */
export const conSelector = (n) => esCase(n) || esApilada(n) || EV.isEventStructure(n) || isDisableStructure(n);

/**
 * El ancho de cada marco. En la Stacked, todos el de la estructura menos el
 * borde; en la Flat, el que guardan, o, si no lo guardan (una secuencia recién
 * creada o leída de un fichero antiguo), el espacio repartido por igual.
 */
export function anchosMarcos(n) {
  const S = G.MEDIDAS_SECUENCIA;
  const marcos = marcosDe(n);
  const dentro = n.tam.ancho - 2 * S.lado;
  if (esApilada(n)) return marcos.map(() => dentro);
  if (marcos.length && marcos.every((m) => m.ancho !== undefined)) return marcos.map((m) => m.ancho);
  const libre = dentro - S.separador * (marcos.length - 1);
  const base = Math.floor(libre / marcos.length);
  return marcos.map((_, k) => (k === marcos.length - 1 ? libre - base * (marcos.length - 1) : base));
}
/** La x de cada marco, desde la esquina de la estructura. */
export const izquierdasMarcos = (n) => G.izquierdasSecuencia(anchosMarcos(n));
/** El ancho que tiene una Flat con esos marcos: los bordes, los marcos y lo que los separa. */
export const anchoSecuencia = (anchos) => 2 * G.MEDIDAS_SECUENCIA.lado + anchos.reduce((a, b) => a + b, 0) + G.MEDIDAS_SECUENCIA.separador * (anchos.length - 1);
/** El marco de una Flat que hay en la x del lienzo `x`: el más cercano, repartiendo cada separador a medias. */
export function marcoEnX(n, x) {
  const [xs, as] = [izquierdasMarcos(n), anchosMarcos(n)];
  const r = x - n.x;
  const k = xs.findIndex((x0, i) => r < x0 + as[i] + G.MEDIDAS_SECUENCIA.separador / 2);
  return k < 0 ? xs.length - 1 : k;
}
/**
 * Los nombres de los marcos en su selector y en su lista: en un Case, lo que
 * valen; en una Stacked, su número y cuántos hay, «1 [0..2]» (secuencia-8.png).
 */
export function textosMarcos(n, kind) {
  const ms = marcosDe(n);
  if (isDisableStructure(n)) return DV.frameTexts(n);
  if (EV.isEventStructure(n)) return kind?.caseTexts ?? ms.map((_, k) => `[${k}]`);
  return esApilada(n) ? ms.map((_, k) => `${k} [0..${ms.length - 1}]`) : ms.map((m) => etiquetaMarco(m, kind));
}

/** ¿Está el nodo en un marco de un Case o una Stacked que no es el que se ve? Entonces no se pinta ni se pulsa. */
export function oculto(g, n) {
  // A free label of the panel is not on the diagram at all (DT-085).
  if (isPanelFreeLabel(n)) return true;
  for (let k = n; ; ) {
    const p = k.dentro && g.nodos.find((x) => x.id === k.dentro);
    if (!p) return false;
    if (k.marco !== undefined && conSelector(p) && activoDe(p) !== k.marco) return true;
    k = p;
  }
}

/** Un terminal del túnel de salida de un Case que no es el del marco que se ve no se pinta ni se pulsa. */
const terminalVisible = (n, t, g) => {
  // An element of a Cluster Constant has no terminal of its own.
  if (isElementNode(n)) return false;
  // The enable terminal of a Feedback Node is there only while Show Enable Terminal is on.
  if (FB.isFeedbackNode(n)) return t.puerto !== "enable" || FB.feedbackConfig(n).showEnable;
  if (n.tipo !== "case-tunnel-out" || t.dir !== "in") return true;
  const caso = g.nodos.find((k) => k.id === n.dentro);
  return !caso || Number(t.puerto.slice(2)) === activoDe(caso);
};

/**
 * The face of a border node (tunnel, shift register…) that a wire going `wireDirection` way can
 * end on. A tunnel is 9 px wide and its two faces are its two halves, so where exactly the wire is
 * dropped should not decide which one it takes: as in LabVIEW, the wire's direction does
 * (real-programs-0.3.md B2). `terminal` is what was hit; anything that is not a border node, or
 * that already faces the right way, is returned as it is.
 */
export function borderFaceFor(g, ctx, terminal, wireDirection) {
  const n = g.nodos.find((candidate) => candidate.id === terminal.nodo);
  if (!n || !esBorde(n) || terminal.dir !== wireDirection) return terminal;
  const all = terminales(n, ctx, undefined, g);
  const faces = all.filter((t) => t.dir !== wireDirection && terminalVisible(n, t, g));
  // A tunnel with the conditional terminal has two faces on its inside; the one on the band that was hit is taken.
  const hitBand = all.find((t) => t.puerto === terminal.puerto && t.dir === terminal.dir)?.zona.y;
  const face = faces.length === 1 ? faces[0] : faces.find((candidate) => candidate.zona.y === hitBand);
  return face ? { nodo: n.id, puerto: face.puerto, dir: face.dir } : terminal;
}

/**
 * The graph with only what shows: without the nodes of hidden frames, the wires that reach them,
 * and the wires that end on the input of an output tunnel for a hidden frame. A wire from one
 * tunnel straight to another joins two border nodes, which always show, yet it belongs to one frame.
 */
export function visibles(g) {
  const fuera = new Set(g.nodos.filter((n) => oculto(g, n)).map((n) => n.id));
  const nodoPorId = new Map(g.nodos.map((n) => [n.id, n]));
  const llegaAMarcoOculto = (c) => !terminalVisible(nodoPorId.get(c.a.nodo) ?? {}, { dir: "in", puerto: c.a.puerto }, g);
  const cables = g.cables.filter((c) => !fuera.has(c.de.nodo) && !fuera.has(c.a.nodo) && !llegaAMarcoOculto(c));
  if (!fuera.size && cables.length === g.cables.length) return g;
  return { ...g, nodos: g.nodos.filter((n) => !fuera.has(n.id)), cables };
}

/**
 * Las medidas del selector de marcos de un Case de ancho `ancho`: el del texto
 * más ancho de sus marcos (o el que se escribe) y centrado en el borde de arriba.
 * Devuelve lo que ocupa, dónde empieza (desde la esquina del Case) y el texto.
 */
export function medidasSelector(n, ctx, edicion, kind) {
  const M = G.SELECTOR_MARCOS;
  const escribiendo = edicion?.marco && edicion.nodo === n.id;
  const textos = textosMarcos(n, kind).map((t, k) => (escribiendo && k === activoDe(n) ? edicion.texto : t));
  const anchoTexto = (t) => ctx.medir(t);
  const texto = Math.ceil(Math.max(0, ...textos.map(anchoTexto))) + M.sobraTexto;
  const ancho = texto + 18;
  const actual = textos[activoDe(n)] ?? "";
  return { texto, ancho, x: Math.floor((n.tam.ancho - ancho) / 2), actual, anchoActual: anchoTexto(actual) };
}

/** La caja de una asa de estirar, en las coordenadas de la caja `k` de la estructura: ocho, por los puntos de la brújula. */
export function cajaAsa(lado, k) {
  const A = MEDIDAS_ESTRUCTURA.asa;
  const x = lado.includes("w") ? 0 : lado.includes("e") ? k.ancho - A : k.ancho / 2 - A / 2;
  const y = lado.includes("n") ? 0 : lado.includes("s") ? k.alto - A : k.alto / 2 - A / 2;
  return { x, y, ancho: A, alto: A };
}
export const ASAS = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** Cuántas estructuras hay por fuera de un nodo: el orden en que se pintan, de fuera a dentro. */
function profundidad(g, n) {
  let r = 0;
  for (let a = n.dentro; a; a = g.nodos.find((k) => k.id === a)?.dentro) r++;
  return r;
}

/**
 * La etiqueta de un terminal que nunca se ha movido: a la izquierda de un
 * control y a la derecha de un indicador, a media altura, como en
 * numeric-terminales-icono.png.
 */
function etiquetaPorDefecto(n, ctx) {
  // A Local Variable's label sits above it, 19 px in (measured, reports/2026-11-28-local-variable-look.md Q7).
  if (LV.isLocalVariable(n)) return () => [LV.LABEL_OFFSET.x, LV.LABEL_OFFSET.y];
  // A Global Variable's sits above its left edge (measured: ink from x + 1 to the node's top − 3, reports/2026-11-30-global-variable-look.md Q6).
  if (GV.isGlobalVariable(n)) return () => [GV.LABEL_OFFSET.x, GV.LABEL_OFFSET.y];
  if (ConstantLabels.isConstant(n)) return ConstantLabels.labelPlace;
  const salida = ctx.cat.puertos(n).out.length > 0;
  return (k, tam) => [salida ? -(tam.ancho + HUECO_ETIQUETA) : k.ancho + HUECO_ETIQUETA, (k.alto - tam.alto) / 2];
}

/** La caja de la etiqueta de un nodo en el diagrama, o nada si no tiene. `g` es el diagrama del nodo (el de un Local Variable cuelga de su objeto). */
export function cajaEtiqueta(n, ctx, edicion, g) {
  // A free label is its own text: it has no label apart from it (DT-085).
  if (!n.label || ConstantLabels.isLabelHidden(n) || isFreeLabel(n) || RV.isContextRegion(n)) return null;
  return Et.caja(n, "diagrama", caja(n, ctx, edicion, g), etiquetaPorDefecto(n, ctx), ctx.medir, edicion);
}

/** The type of a Map or Set Constant, or of a control or an indicator of one. */
export const collectionType = (n, ctx) => n.config?.type ?? ctx.cat.bloque(n.tipo).config.default.type;

/**
 * La caja de un nodo: su posición es la esquina de la tinta de su icono. `g`, el diagrama en que está, sólo lo necesita un Local
 * Variable, cuyo ancho es el de la etiqueta de su objeto (DT-111); sin él se mide como un local sin objeto.
 */
export function caja(n, ctx, edicion, g) {
  if (isFreeLabel(n)) return FL.box(n, "diagrama", ctx.medir, edicion);
  if (isClusterConstant(n)) return clusterBox(n);
  if (FV.isFormulaNode(n)) return { x: n.x, y: n.y, ...FV.formulaSize(n) };
  if (ER.isErrorRing(n)) return { x: n.x, y: n.y, ...ER.errorRingSize(n, ctx.medir ?? Et.medirAproximado) };
  if (MN.isGrowing(n)) return { x: n.x, y: n.y, ...MN.growingNodeSize(n, ctx.cat) };
  // A Context Region is a frame as a structure is, but it is a decoration, not a scope (DT-131 §2).
  if (RV.isContextRegion(n) || esEstructura(n, ctx)) return { x: n.x, y: n.y, ancho: n.tam.ancho, alto: n.tam.alto };
  if (esBorde(n)) return { x: n.x, y: n.y, ancho: tamBorde(n)[0], alto: tamBorde(n)[1] };
  if (esDelPanel(n, ctx)) {
    const M = medidasPanel(n);
    return { x: n.x, y: n.y, ancho: M.ancho, alto: M.alto };
  }
  if (isSubOVI(n)) return { x: n.x, y: n.y, ancho: PANE_SIZE, alto: PANE_SIZE };
  if (OviReferences.isOviReferenceNode(n)) return { x: n.x, y: n.y, ...OviReferences.oviReferenceSize(n) };
  if (FN.isFormatNode(n, ctx.cat)) return { x: n.x, y: n.y, ...FN.formatNodeSize(n, ctx.cat) };
  if (ExpressNodes.isExpressNode(n, ctx.cat)) return ExpressNodes.expressBox(n, ctx.cat);
  if (UN.isByName(n)) return { x: n.x, y: n.y, ...UN.unbundleSize(n, ctx.cat, ctx.medir) };
  if (BN.isBundleNode(n)) return { x: n.x, y: n.y, ...BN.size(n) };
  if (PN.isPropertyNode(n)) return { x: n.x, y: n.y, ...PN.propertyNodeSize(n, ctx.cat, ctx.medir) };
  if (Invoke.isInvokeNode(n)) return { x: n.x, y: n.y, ...Invoke.invokeNodeSize(n, ctx.medir) };
  if (CL.isCallLibraryNode(n)) return { x: n.x, y: n.y, ...CL.callLibrarySize(n) };
  if (FB.isFeedbackNode(n)) return { x: n.x, y: n.y, ...FB.feedbackSize(n) };
  if (LV.isLocalVariable(n)) return { x: n.x, y: n.y, ...LV.localVariableSize(n, g) };
  if (EV.isEventDataNode(n)) return { x: n.x, y: n.y, ...EV.dataNodeSize(n, ctx.medir) };
  if (EV.isEventFilterNode(n)) return EV.filterNodeBox(n, ctx.medir);
  if (GV.isGlobalVariable(n)) return { x: n.x, y: n.y, ...GV.globalVariableSize(n) };
  if (CR.isControlReference(n)) return { x: n.x, y: n.y, ...CR.referenceSize(n, ctx.medir) };
  if (VSR.isOviServerReference(n)) return { x: n.x, y: n.y, ...VSR.size(n, ctx.medir) };
  if (FileNodes.isFileNode(n)) return { x: n.x, y: n.y, ...FileNodes.fileNodeSize() };
  if (SynchronizationNodes.isSynchronizationNode(n)) return { x: n.x, y: n.y, ...SynchronizationNodes.synchronizationSize(n.tipo) };
  if (VariantNodes.isVariantNode(n)) return { x: n.x, y: n.y, ...VariantNodes.variantNodeSize(n) };
  if (SpreadsheetNodes.isSpreadsheetNode(n)) return { x: n.x, y: n.y, ...SpreadsheetNodes.spreadsheetNodeSize() };
  if (esExpresion(n)) {
    const M = MEDIDAS_EXPRESION;
    return { x: n.x, y: n.y, ancho: 2 * M.lado + Math.max(M.minimoTexto, anchoTexto(textoExpresion(n, edicion)) + M.relleno), alto: M.alto };
  }
  if (esCompuesto(n, ctx)) {
    const M = medidasCompuesto(n, ctx);
    const entradas = ctx.cat.puertos(n).in.length;
    return { x: n.x, y: n.y, ancho: M.izquierda + M.derecha, alto: entradas * M.celda };
  }
  const c = CONSTANTES[n.tipo];
  if (c?.array && !isUndefinedArray(n.config?.type) && dimensionsOfNode(n.config) === 2) {
    const box = box2D(n, ctx, edicion);
    return { x: n.x, y: n.y, ancho: MEDIDAS_ARRAY_2D.indice + box.ancho, alto: Math.max(MEDIDAS_ARRAY_2D.altoIndice, box.alto) };
  }
  if (c?.array && isUndefinedArray(n.config?.type)) {
    return { x: n.x, y: n.y, ancho: MEDIDAS_ARRAY_INDEFINIDA.indice + MEDIDAS_ARRAY_INDEFINIDA.caja, alto: MEDIDAS_ARRAY_INDEFINIDA.caja };
  }
  if (c?.array) {
    const A = MEDIDAS_ARRAY;
    return { x: n.x, y: n.y, ancho: A.indice + visiblesArray(n) * anchoElementoArray(n, ctx, edicion) + 2 * A.margenCaja, alto: A.alto };
  }
  if (c?.error) return { x: n.x, y: n.y, ancho: MEDIDAS_CONSTANTE_ERROR.ancho, alto: MEDIDAS_CONSTANTE_ERROR.alto };
  // Size To Text: it grows to the right with its text, also while it is typed (unverified), so its left edge stays.
  if (c?.visa) return { x: n.x, y: n.y, ...visaConstantSize(textoConstante(n, ctx, edicion)) };
  // The same for a path: Size To Text, growing to the right.
  if (c?.path) return { x: n.x, y: n.y, ...pathConstantSize(c.fixed, textoConstante(n, ctx, edicion), ctx) };
  if (c?.refnum) {
    const { width, height } = RefnumGlyphs.refnumPageSize(n.config.type);
    return { x: n.x, y: n.y, ancho: width, alto: height };
  }
  if (c?.variant) return { x: n.x, y: n.y, ...VariantNodes.VARIANT_CONSTANT_SIZE };
  if (c?.collection) return { x: n.x, y: n.y, ...CollectionView.constantSize(collectionType(n, ctx)) };
  if (c?.timeStamp) return { x: n.x, y: n.y, ancho: Math.max(TIME_STAMP_CONSTANT.width, ...textoConstante(n, ctx, edicion).split("\n").map((line) => anchoTexto(line) + MEDIDAS_CADENA.horizontal)), alto: TIME_STAMP_CONSTANT.height };
  if (c?.cadena) {
    const M = MEDIDAS_CADENA;
    const size = (text) => {
      const lineas = text.split("\n");
      return { ancho: Math.max(M.minimo, Math.max(...lineas.map(anchoTexto)) + M.horizontal), alto: lineas.length * M.linea + M.vertical };
    };
    return constantBox(n, ctx, edicion, size);
  }
  if (c) {
    const M = MEDIDAS_CONSTANTE;
    return constantBox(n, ctx, edicion, (text) => ({ ancho: Math.max(M.minimo, anchoTexto(text) + M.relleno) + (c.selector ? 9 : 0), alto: M.alto }));
  }
  const [x0, y0, x1, y1] = G.CAJAS[glifoDe(n, ctx)] ?? [8, 8, 41, 41];
  return { x: n.x, y: n.y, ancho: (x1 - x0) / 1.5, alto: (y1 - y0) / 1.5, dx: x0 / 1.5, dy: y0 / 1.5 };
}

/**
 * The box of a constant that shows one text, `size(text)` wide and tall. While it is being typed into it grows to the
 * right, and one that Create made to the left: its right edge, where its wire leaves, stays where the stored text puts it
 * (measured, wired or not: labview-captures/reports/2026-12-26-arrow-undo-and-constants.md §B).
 */
function constantBox(n, ctx, edicion, size) {
  const shown = size(textoConstante(n, ctx, edicion));
  const growth = n.vista?.widensLeft && edicion?.nodo === n.id ? shown.ancho - size(textoConstante(n, ctx)).ancho : 0;
  return { x: n.x - growth, y: n.y, ...shown };
}

/** The least width of a terminal's hot zone, so that a small node's terminals can still be hit. */
const MIN_TERMINAL_ZONE = 6;
/**
 * How wide the hot zone of each terminal of `n` is. Each side takes somewhat more than a third of
 * the node and the middle is the body, which is what is grabbed to move it; a border object is
 * split between its two faces.
 */
function terminalZoneWidth(n, k, ctx, ins, outs) {
  if (esBorde(n)) return k.ancho / (ins.length && outs.length ? 2 : 1);
  if (esCompuesto(n, ctx)) return medidasCompuesto(n, ctx).izquierda * 0.7;
  return Math.max(MIN_TERMINAL_ZONE, k.ancho * (ins.length ? 0.36 : 0.5));
}

/** Whether a wire ends on `port` of `n`: a wired side of a tunnel or a shift register has no wiring zone of its own. */
const isWired = (g, n, port) => !!g?.cables.some((wire) => (wire.de.nodo === n.id && wire.de.puerto === port) || (wire.a.nodo === n.id && wire.a.puerto === port));

/**
 * Nodes whose terminals are not spread evenly over their edges, measured in LabVIEW 2026 Q3 (path-diagram-compare.md): Path Type's
 * input is at row 9-10 of its left edge and its output at row 10 of the tip; a
 * Path Constant's output leaves at row 8-9. `y` is the wire's centre, from the node's top.
 */
const FIXED_TERMINAL_ROWS = {
  "path-type": { in: { y: 10 }, out: { y: 10.5 } },
  "path-constant": { out: { y: MEDIDAS_PATH_CONSTANT.salida } },
};
const fixedTerminalRows = (n) => FIXED_TERMINAL_ROWS[n.tipo];

/**
 * The box of a Feedback Node's initializer terminal on its loop's left border (DT-109), or undefined while the initializer is on
 * the node, when the node's graph is not known, or when the loop it was moved out of is gone.
 */
function feedbackLoopBox(n, g, ctx) {
  const loop = g && g.nodos.find((candidate) => candidate.id === FB.initializerLoopId(g, n));
  return loop && FB.loopTerminalBox(caja(loop, ctx), MEDIDAS_ESTRUCTURA.sobreElPie);
}

/** What the picture of a Feedback Node needs from its graph: which terminals are wired and where its loop's terminal is. */
function feedbackBodyState(n, g, ctx) {
  const wired = (port) => g.cables.some((wire) => wire.a.nodo === n.id && wire.a.puerto === port);
  return { wired: { initializer: wired("initializer"), enable: wired("enable") }, loopTerminalBox: feedbackLoopBox(n, g, ctx) };
}

/**
 * Los terminales de un nodo: las entradas repartidas por el borde izquierdo y
 * las salidas por el derecho, en el orden del catálogo, como el connector
 * pane de las primitivas de LabVIEW (Add: x arriba, y abajo, x+y en la punta).
 * `x`, `y` es donde entra el cable; `zona`, lo que se pulsa, y `centro`, de
 * donde sale el cable mientras se tira de él, como en LabVIEW.
 */
export function terminales(n, ctx, edicion, g) {
  const k = caja(n, ctx, edicion, g);
  if (isClusterConstant(n)) return [outputTerminal(n, "")];
  if (FV.isFormulaNode(n)) return FV.formulaTerminals(n, k, ctx.medir);
  if (isSubOVI(n)) return terminalesSubOVI(n, k, ctx);
  if (OviReferences.isOviReferenceNode(n)) return OviReferences.oviReferenceTerminals(n, k, ctx.cat);
  if (MN.hasMeasuredTerminals(n)) return MN.measuredTerminals(n, k, ctx.cat);
  if (SF.isSpecialFunction(n)) return SF.specialFunctionTerminals(n, k, ctx.cat);
  if (FN.isFormatNode(n, ctx.cat)) return FN.formatNodeTerminals(n, k, ctx.cat);
  if (ExpressNodes.isExpressNode(n, ctx.cat)) return ExpressNodes.expressTerminals(n, k, ctx.cat);
  if (UN.isByName(n)) return UN.unbundleTerminals(n, k, ctx.cat);
  if (BN.isBundleNode(n)) return BN.terminals(n, k, ctx.cat);
  if (VN.isVisaNode(n)) return VN.visaTerminals(n, k, ctx.cat);
  if (PN.isPropertyNode(n)) return PN.propertyNodeTerminals(n, k, ctx.cat);
  if (Invoke.isInvokeNode(n)) return Invoke.invokeNodeTerminals(n, k, ctx.cat);
  if (CL.isCallLibraryNode(n)) return CL.callLibraryTerminals(n, k);
  if (FB.isFeedbackNode(n)) return FB.feedbackTerminals(n, k, feedbackLoopBox(n, g, ctx));
  if (LV.isLocalVariable(n)) return LV.localVariableTerminals(n, k);
  if (EV.isEventDataNode(n)) return EV.dataNodeTerminals(n, k);
  if (EV.isEventFilterNode(n)) return EV.filterNodeTerminals(n, k);
  if (GV.isGlobalVariable(n)) return GV.globalVariableTerminals(n, k);
  if (CR.isControlReference(n)) return CR.referenceTerminals(n, k);
  if (VSR.isOviServerReference(n)) return VSR.terminals(n, k);
  if (FileNodes.isFileNode(n)) return FileNodes.fileNodeTerminals(n, k, ctx.cat);
  if (SynchronizationNodes.isSynchronizationNode(n)) return SynchronizationNodes.synchronizationTerminals(n, k, ctx.cat);
  if (VariantNodes.isVariantNode(n)) return VariantNodes.variantNodeTerminals(n, k, ctx.cat, g);
  if (SpreadsheetNodes.isSpreadsheetNode(n)) return SpreadsheetNodes.spreadsheetNodeTerminals(n, k, ctx.cat);
  const { in: ins, out: outs } = ctx.cat.puertos(n);
  const anchoZona = terminalZoneWidth(n, k, ctx, ins, outs);
  // Un terminal del panel recibe o da el dato por su flecha.
  const flecha = esDelPanel(n, ctx) ? medidasPanel(n).flecha : null;
  const rows = fixedTerminalRows(n);
  const reparte = (lista, dir) =>
    lista.map((p, i0) => {
      // El túnel de salida de un Case tiene una entrada por marco, pero todas en el mismo sitio.
      // A tunnel with the conditional terminal has two bands of its own: the data on top, the condition below (DT-119).
      const [i, cuantos] = n.tipo === "case-tunnel-out" && dir === "in" ? [0, 1] : isConditionalTunnel(n) ? [i0, TM.TERMINAL_BANDS] : [i0, lista.length];
      const fija = dir === "in" && tieneDosDimensiones(n);
      const alto = fija ? PASO_ENTRADAS_DOS_DIMENSIONES : k.alto / cuantos;
      const arriba = fija ? k.y + ENTRADAS_DOS_DIMENSIONES[i] - alto / 2 : k.y + alto * i;
      const faceZone = flecha !== null ? panelTerminalZone(k, dir, flecha) : CONSTANTES[n.tipo] && dir === "out" ? constantTerminalZone(k) : { x: dir === "in" ? k.x : k.x + k.ancho - anchoZona, y: arriba, ancho: anchoZona, alto };
      // A border node's press zones are its own (border-node-zone.mjs); the one not measured keeps the whole face.
      const borderZones = esBorde(n) ? borderTerminalZones(n, k, faceZone, dir, isWired(g, n, p.name)) : undefined;
      const zonas = borderZones ?? [faceZone];
      return {
        puerto: p.name,
        // Una constante no tiene nombre en su terminal: LabVIEW no enseña tip.
        etiqueta: p.label ?? p.name,
        dir,
        x: dir === "in" ? k.x : k.x + k.ancho,
        y: rows?.[dir] ? k.y + rows[dir].y : flecha !== null ? k.y + flecha : fija ? k.y + ENTRADAS_DOS_DIMENSIONES[i] : k.y + alto * (i + 0.5),
        zona: borderZones?.[0] ?? faceZone,
        zonas,
        centro: { x: faceZone.x + faceZone.ancho / 2, y: faceZone.y + faceZone.alto / 2 },
      };
    });
  return [...reparte(ins, "in"), ...reparte(outs, "out")];
}

/**
 * The size of the area of a subOVI terminal that is clicked to wire it, centred on the edge of the icon
 * (the wire touches the border of the icon: labview-captures/subvi/caller-x-unwired-diagram.png).
 */
const SUBVI_TERMINAL_ZONE = 6;

/** The terminals of a subOVI node: each one on the edge of the icon next to its connector cell (core/model/connector.ts). */
function terminalesSubOVI(n, k, ctx) {
  const half = SUBVI_TERMINAL_ZONE / 2;
  return portsWithAnchors(n, ctx.cat).map((port) => {
    const [x, y] = [k.x + port.anchor.x, k.y + port.anchor.y];
    return {
      puerto: port.name,
      etiqueta: port.label ?? port.name,
      dir: port.dir,
      lado: port.anchor.side,
      x,
      y,
      zona: { x: x - half, y: y - half, ancho: SUBVI_TERMINAL_ZONE, alto: SUBVI_TERMINAL_ZONE },
      centro: { x, y },
    };
  });
}

/** Todos los terminales del diagrama, por `nodo.puerto`. */
export function extremos(g, ctx, edicion) {
  const m = new Map();
  for (const n of g.nodos) for (const t of terminales(n, ctx, edicion, g)) m.set(`${n.id}.${t.puerto}`, t);
  return m;
}

export { SOURCE_STUB };

/**
 * The bends LabVIEW gives a new wire: one vertical just after the source. If the input lies behind the output,
 * the wire goes around.
 */
export function codosPorDefecto(a, b) {
  if (b.x - a.x >= 2 * SOURCE_STUB) return [a.x + SOURCE_STUB];
  return [a.x + 8, f2((a.y + b.y) / 2), b.x - 8];
}

/** The box of the node a wire enters, or undefined for a loose end; the boxes are measured once per call. */
export function sinkBoxOf(g, ctx, edicion) {
  const nodes = new Map(g.nodos.map((n) => [n.id, n]));
  const boxes = new Map();
  return (wire) => {
    const node = nodes.get(wire.a.nodo);
    if (!node) return undefined;
    if (!boxes.has(node.id)) boxes.set(node.id, caja(node, ctx, edicion, g));
    return boxes.get(node.id);
  };
}

/**
 * The bends a wire is drawn with: its own, or the automatic ones when it has none (wire-reroute.mjs). A move replaces
 * its stored bends when they stop holding (keepEffectiveBends in diagram-editing.mjs), so the drawing needs no check
 * of them: a bend the user dragged behind the source stays where it was put (wire-move.md, "User-made bends").
 * `from` and `to` are the points of its ends.
 */
export function wireBends(wire, from, to, sinkBoxFor) {
  return wire.codos ?? effectiveBends(undefined, from, to, sinkBoxFor(wire));
}

/**
 * Los puntos de un cable, de la salida `a` a la entrada `b`: sale en
 * horizontal, gira en cada x de `codos` hacia la y siguiente y entra en
 * horizontal.
 */
export function ruta(a, b, codos = codosPorDefecto(a, b)) {
  const pts = [[a.x, a.y]];
  let [x, y] = [a.x, a.y];
  codos.forEach((v, i) => {
    if (i % 2 === 0) x = v;
    else y = v;
    pts.push([x, y]);
  });
  pts.push([x, b.y], [b.x, b.y]);
  return pts;
}

/**
 * How close to the input a branch may come down when it is finished on a horizontal: 3 px before where the wire meets
 * the input, or 5 px when the input is above the wire and the click left of it (measured in LabVIEW 2026 Q3,
 * labview-captures/reports/2026-10-28-wire-junctions-a.md Q1).
 */
const BRANCH_CLEARANCE = 3;
const BRANCH_CLEARANCE_FROM_BELOW = 5;

/**
 * A branch out of segment `k` of a wire (from `a` to `b`, with its `bends`) to the input `destino`, finished by a
 * click at `click`. It follows the wire up to that segment and turns to the input. Measured in LabVIEW 2026 Q3
 * (labview-captures/reports/2026-10-28-wire-junctions-a.md Q1, Q2): on a horizontal, with the input below, the branch
 * comes down at the click, no closer to the input than BRANCH_CLEARANCE; with the input above, it goes up next to the
 * input whatever the click. On a vertical, it leaves from the point of the segment nearest the input, never at the
 * click. Returns the branch's bends; its junction is where it parts from the wire (wire-tree.mjs).
 */
export function rama(bends, a, b, k, destino, click) {
  const points = ruta(a, b, bends);
  const [[x1, y1], [x2, y2]] = [points[k], points[k + 1]];
  const within = (value, from, to) => Math.min(Math.max(value, Math.min(from, to)), Math.max(from, to));
  if (y1 === y2) {
    const inputAbove = destino.y < y1;
    const clickLeftOfInput = click.x < destino.x;
    const closest = destino.x - (inputAbove && clickLeftOfInput ? BRANCH_CLEARANCE_FROM_BELOW : BRANCH_CLEARANCE);
    const junctionX = f2(within(inputAbove ? closest : Math.min(click.x, closest), x1, x2));
    const before = bends.slice(0, k);
    // On the last segment, the one that enters `b`, the y it reaches is not among the bends yet.
    if (k > bends.length) before.push(b.y);
    return { codos: [...before, junctionX] };
  }
  // The vertical's x is the last bend kept: from it the branch runs on to the input's y and enters horizontally.
  return { codos: bends.slice(0, k) };
}

/**
 * Mover el tramo `k` de un cable: los verticales se mueven de lado y los
 * horizontales de arriba abajo. El primero y el último están pegados a un
 * terminal: moverlos añade un codo. Devuelve los codos nuevos y el índice que
 * tiene ahora el tramo que se arrastra.
 */
export function moverTramo(codos, a, b, k, delta) {
  const n = codos.length + 2; // tramos
  if (k % 2 === 1) {
    const c = [...codos];
    c[k - 1] = f2(c[k - 1] + delta);
    return { codos: c, k };
  }
  if (k > 0 && k < n - 1) {
    const c = [...codos];
    c[k - 1] = f2(c[k - 1] + delta);
    return { codos: c, k };
  }
  if (k === 0) return { codos: [a.x + 8, f2(a.y + delta), ...codos], k: 2 };
  return { codos: [...codos, f2(b.y + delta), b.x - 8], k };
}

const puntos = (r) => r.map(([x, y]) => `${f2(x)},${f2(y)}`).join(" ");

/**
 * The two pixel rows of an undefined array's wire: how far each is shifted from the wire's centre, and its dash
 * offset. The second row is shifted half a pixel right and down, so an offset of 2 puts its dashes one pixel ahead.
 */
const UNDEFINED_ARRAY_ROWS = [[-0.5, 0], [0.5, 2]];

/**
 * The squiggle of a VISA resource name's wire, the same two pixel rows as the undefined array's but in the type's
 * colour: each row is 3 px on and 1 px off, the lower one two pixels ahead of the upper one (measured at 1:1 in
 * labview-captures/visa/resource-name-c0.png, reports/2026-10-26-visa-resource-name-look.md Q2, on 8 px only).
 */
export const SQUIGGLE_DASHES = "3 1";
export const squiggleRows = (points, color) => UNDEFINED_ARRAY_ROWS.map(([shift, dashOffset]) => `<polyline points="${puntos(points)}" transform="translate(${shift} ${shift})" stroke="${color}" stroke-width="1" stroke-dasharray="${SQUIGGLE_DASHES}" stroke-dashoffset="${dashOffset}" shape-rendering="crispEdges"/>`).join("");

/**
 * The wire of a path, measured at 1:1 in LabVIEW 2026 Q3 (reports/2026-10-26-path-diagram-compare.md Q4): every pixel row is
 * "###." (3 on, 1 off) in the type's colour. A scalar is 2 px whose rows are out of phase by 2 px, half the period
 * ("##.###." over ".###."); an array is 3 px whose outer rows read ".###.###" and whose middle row is shifted 2 px against them
 * ("##.###.###"). Where the pattern starts depends on the wire (unverified how). Each row is `[how far it sits from the
 * wire's centre, its dash offset]`. Two dimensions or more are not measured and are drawn as any array's.
 */
export const PATH_WIRE_DASHES = "3 1";
const PATH_WIRE_ROWS = {
  0: [[-0.5, 1], [0.5, 3]],
  1: [[-1, 3], [0, 1], [1, 3]],
};
const dashedRows = (points, color, rows) => rows.map(([shift, dashOffset]) => `<polyline points="${puntos(points)}" transform="translate(${shift} ${shift})" stroke="${color}" stroke-width="1" stroke-dasharray="${PATH_WIRE_DASHES}" stroke-dashoffset="${dashOffset}" shape-rendering="crispEdges"/>`).join("");

/**
 * The wire of an array of variants: 4 px, its outer rows in the type's colour and the two inner ones a checkerboard of it and white
 * (measured, reports/2026-12-24-variant-look-diagram.md Q4). More than one dimension is not measured and is drawn the same.
 */
const checkeredArrayRows = (points, color) =>
  `<polyline points="${puntos(points)}" stroke="${color}" stroke-width="4" shape-rendering="crispEdges"/>` +
  [[-0.5, 0], [0.5, 1]].map(([shift, dashOffset]) => `<polyline points="${puntos(points)}" transform="translate(${shift} ${shift})" stroke="#fff" stroke-width="1" stroke-dasharray="1 1" stroke-dashoffset="${dashOffset}" shape-rendering="crispEdges"/>`).join("");

/**
 * How many pixel rows or columns a wire of this look covers, which decides where its stroke is centred on the grid
 * (wire-pixels.mjs): a scalar 1; a 1D array, an undefined array, a squiggle and a scalar path 2; a cluster, an error
 * wire, a 2D array, an array of paths and a variant 3; an array of variants 4 (each measured where its drawing below cites it).
 */
export function wireWidth(type) {
  if (isUndefinedArray(type)) return 2;
  const { dimension, error, squiggle, dashed, cluster, checkered, speckled, collection, carried, striped } = aspecto(type);
  if (carried !== undefined) return CarriedWire.width(carried);
  if (checkered || speckled || collection) return dimension === 0 ? 3 : 4;
  if (squiggle) return 2;
  if (dashed) return PATH_WIRE_ROWS[dimension] ? dimension + 2 : 3;
  if (cluster || error || striped) return 3;
  return Math.min(dimension + 1, 3);
}

/**
 * Pinta un cable: su color es el de su tipo y su grosor, el de su dimensión. Uno roto se pinta aparte (broken-wire.mjs).
 * Every stroke is drawn on whole pixels (wire-pixels.mjs) and with crisp edges, so each stretch looks the same.
 */
function trazo(route, tipo) {
  const r = pixelAlignedRoute(route, wireWidth(tipo));
  const points = puntos(r);
  const crisp = 'shape-rendering="crispEdges"';
  // An array with no element yet: 2 px like any 1D wire, each pixel row dashed 2 on and 2 off in black, the second
  // row one pixel ahead of the first (measured at 1:1 on labview-captures/array-typing/const-wire.png).
  if (isUndefinedArray(tipo)) return UNDEFINED_ARRAY_ROWS.map(([shift, dashOffset]) => `<polyline points="${points}" transform="translate(${shift} ${shift})" stroke="#000" stroke-width="1" stroke-dasharray="2 2" stroke-dashoffset="${dashOffset}" ${crisp}/>`).join("");
  const { color, dimension, error, squiggle, dashed, cluster, checkered, speckled, collection, carried, striped } = aspecto(tipo);
  if (carried !== undefined) return CarriedWire.strokes(r, puntos(r), carried, squiggleRows);
  if (collection) return CollectionView.wireStrokes(points, color, dimension > 0);
  if (squiggle) return squiggleRows(r, color);
  if (dashed && PATH_WIRE_ROWS[dimension]) return dashedRows(r, color, PATH_WIRE_ROWS[dimension]);
  // How an array of time stamps is drawn is not measured: as one of variants.
  if ((checkered || speckled) && dimension > 0) return checkeredArrayRows(r, color);
  // A user's cluster and a variant: 3 px, the outer rows in its colour and the middle row alternating colour and white every pixel (measured, DT-095, DT-147); a time stamp's is white with one pixel of its colour every four (measured, DT-158) and a registration's alternates every two (measured, DT-185).
  if (cluster || checkered || speckled || striped) return `<polyline points="${points}" stroke="${color}" stroke-width="3" ${crisp}/><polyline points="${points}" stroke="#fff" stroke-width="1" stroke-dasharray="${speckled ? "3 1" : striped ? "2 2" : "1 1"}" ${crisp}/>`;
  // Un cable de error mide 3 px: borde oliva y, en el centro, trazos de 2 px amarillos y negros (YYKK).
  if (error) return `<polyline points="${points}" stroke="${color}" stroke-width="3" ${crisp}/><polyline points="${points}" stroke="#ffff00" stroke-width="1" stroke-dasharray="2 2" ${crisp}/><polyline points="${points}" stroke="#000" stroke-width="1" stroke-dasharray="2 2" stroke-dashoffset="-2" ${crisp}/>`;
  // A scalar: exactly 1 px, and a 1D array 2 px solid in the type's colour (measured at 1:1, reports/2026-12-10-wire-look.md;
  // labview-captures/array/array-indicador-terminal.png).
  if (dimension === 0) return `<polyline points="${points}" stroke="${color}" stroke-width="1" ${crisp}/>`;
  if (dimension === 1) return `<polyline points="${points}" stroke="${color}" stroke-width="2" ${crisp}/>`;
  // Two dimensions or more: 3 px, the type color, white and the type color, solid (labview-captures/array-2d/wire-2d-dbl.png
  // and wire-2d-vs-1d-diagram.png). Three dimensions are drawn the same until they are measured.
  return `<polyline points="${points}" stroke="${color}" stroke-width="3" ${crisp}/><polyline points="${points}" stroke="#fff" stroke-width="1" ${crisp}/>`;
}

/** How far from a loose end a click still takes it (px): the end itself is not drawn, so this is the whole target. */
const LOOSE_END_HIT_RADIUS = 4;

/** The invisible targets of the loose ends of a wire: clicking one starts wiring it (diagram-editing.mjs `recablear`). */
function looseEndZones(wire, source, sink, reason) {
  return [["de", wire.de, source], ["a", wire.a, sink]]
    .filter(([, end]) => Gr.esSuelto(end))
    .map(([side, , point]) => `<circle class="extremo-suelto" data-cable="${esc(wire.id)}" data-extremo="${side}" data-tip="${esc(reason)}" cx="${f2(point.x)}" cy="${f2(point.y)}" r="${LOOSE_END_HIT_RADIUS}"/>`)
    .join("");
}

/** The colour of the type at one end of a wire, or null when that end is loose (nothing is wired there). */
const endColor = (end, typesByTerminal) => {
  if (Gr.esSuelto(end)) return null;
  return aspecto(typesByTerminal.get(`${end.nodo}.${end.puerto}`) ?? "number").color;
};

/** El tipo que lleva el cable que llega a una entrada, o el de la entrada si no llega ninguno. */
function tipoEntrada(n, t, g, resueltos) {
  const c = g.cables.find((k) => k.a.nodo === n.id && k.a.puerto === t.puerto);
  return c ? resueltos.cables.get(c.id)?.tipo : resueltos.entradas.get(`${n.id}.${t.puerto}`);
}

/** Gathers the routes that leave each source terminal, which together are one wire's tree (DT-068). */
function addRouteOfSource(routesBySource, wire, route, type) {
  const key = `${wire.de.nodo}.${wire.de.puerto}`;
  if (!routesBySource.has(key)) routesBySource.set(key, { type, routes: [] });
  routesBySource.get(key).routes.push(route);
}

/** A dot of the wire's colour wherever two branches of the same wire part (DT-068). */
function junctionDots(routesBySource) {
  let dots = "";
  for (const { type, routes } of routesBySource.values()) {
    // Centred on the wire as it is drawn on the pixel grid, not on the raw point.
    for (const point of junctionPoints(routes)) {
      const [x, y] = pixelAlignedPoint(point, wireWidth(type));
      dots += `<circle class="union" cx="${f2(x)}" cy="${f2(y)}" r="2.2" fill="${CarriedWire.dotColor(type)}"/>`;
    }
  }
  return dots;
}

/**
 * Everything the diagram paints inside the canvas. `d` is the state from
 * diagram-editing.mjs.
 */
export function contenido(d0, ctx, resueltos) {
  // Lo de los marcos escondidos de un Case no se ve; `d` es lo que se pinta y `d0`, lo que hay.
  const g = visibles(d0.g);
  // What is in a frame of a Disable structure that does not run is dimmed (DT-150).
  const dimmed = DV.dimmedNodes(d0.g, ctx.cat.symbols);
  const d = { ...d0, g, dimmed, ...(g !== d0.g && { completo: d0.g }) };
  const { seleccion = [], accion, edicion, sobre } = d;
  const elegidos = new Set(seleccion);
  const ext = extremos(g, ctx, edicion);

  let cables = "";
  let cunas = "";
  let tuneles = "";
  const clips = new Map();
  const routesBySource = new Map();
  const sinkBoxFor = sinkBoxOf(g, ctx, edicion);
  for (const c of g.cables) {
    const a = endPoint(c.de, ext);
    const b = endPoint(c.a, ext);
    const info = resueltos.cables.get(c.id);
    const r = ruta(a, b, wireBends(c, a, b, sinkBoxFor));
    const entero = elegidos.has(c.id);
    const tip = info.roto ? ` data-tip="${esc(info.roto)}"` : "";
    cables += `<g class="cable${entero ? " seleccionado" : ""}${info.roto ? " roto" : ""}${d.debug?.litWires.has(c.id) ? " dep-encendido" : ""}${DV.isWireDimmed(c, dimmed) ? " disabled-code" : ""}" data-cable="${esc(c.id)}"${tip}${wireClip(g, c, ctx, clips)}>`;
    const broken = info.roto && brokenWireMarks(r, { sourceColor: endColor(c.de, resueltos.salidas), sinkColor: endColor(c.a, resueltos.entradas) });
    cables += broken ? broken.dashes : trazo(r, info.tipo);
    // The selection sits on the wire as it is drawn on the pixel grid; the hit zone stays on the raw route.
    const drawn = pixelAlignedRoute(r, wireWidth(info.tipo));
    for (let k = 0; k < r.length - 1; k++) {
      const [[x1, y1], [x2, y2]] = [r[k], r[k + 1]];
      if (x1 === x2 && y1 === y2) continue;
      const sel = entero || elegidos.has(`${c.id}#${k}`);
      if (sel) cables += `<line class="tramo-elegido" x1="${f2(drawn[k][0])}" y1="${f2(drawn[k][1])}" x2="${f2(drawn[k + 1][0])}" y2="${f2(drawn[k + 1][1])}"/>`;
      cables += `<line class="tramo-zona" data-cable="${esc(c.id)}" data-tramo="${k}" x1="${f2(x1)}" y1="${f2(y1)}" x2="${f2(x2)}" y2="${f2(y2)}"/>`;
    }
    if (broken) {
      cables += broken.marks;
      cunas += looseEndZones(c, a, b, info.roto);
    }
    cables += `</g>`;
    // En una Flat Sequence, un cable que va de un marco a uno posterior cruza cada separador por un túnel (secuencia-15.png).
    if (Gr.conectado(c)) tuneles += tunelesDeSecuencia(g, c, r, info.tipo);
    if (!info.roto && Gr.conectado(c)) addRouteOfSource(routesBySource, c, r, info.tipo);
    // El punto de coerción: una cuña roja en el borde de la entrada que convierte.
    const aSelector = g.nodos.find((k) => k.id === c.a.nodo)?.tipo === "case-selector";
    if (!info.roto && (info.coercion || (aSelector && esNumericoNoEntero(info.tipo)))) cunas += `<polygon class="coercion" points="${f2(b.x)},${f2(b.y - 2.7)} ${f2(b.x + 3.3)},${f2(b.y)} ${f2(b.x)},${f2(b.y + 2.7)}"/>`;
  }

  cunas += junctionDots(routesBySource);

  // El cable que se está tirando: punteado, en horizontal hasta la x del ratón
  // y en vertical hasta él.
  let nuevo = "";
  if (accion?.tipo === "cablear") {
    const t = ext.get(`${accion.desde.nodo}.${accion.desde.puerto}`);
    if (t) nuevo = `<polyline class="cable-tirando" points="${puntos([[t.centro.x, t.centro.y], [accion.x, t.centro.y], [accion.x, accion.y]])}"/>`;
  }
  // Wiring a loose end: the same dotted wire, from the point where the end is.
  if (accion?.tipo === "recablear") {
    const wire = g.cables.find((candidate) => candidate.id === accion.cable);
    const start = wire && endPoint(wire[accion.extremo], ext);
    if (start) nuevo = `<polyline class="cable-tirando" points="${puntos([[start.x, start.y], [accion.x, start.y], [accion.x, accion.y]])}"/>`;
  }

  // En una Stacked Sequence, un cable de un marco a uno posterior se ve como su variable local (secuencia-9.png a secuencia-14.png).
  const locales = localesDeApiladas(d0, ctx, resueltos);
  cables += locales.cables;

  // Las estructuras, debajo de todo, de fuera a dentro: son su marco y nada más. The Context Regions go in the same layer: in
  // one scope a region is under the structures it holds, and an inner region is over its parent (DT-131).
  const estructuras = g.nodos
    .filter((n) => esEstructura(n, ctx) || RV.isContextRegion(n))
    .sort((a, b) => profundidad(g, a) - profundidad(g, b) || RV.isContextRegion(b) - RV.isContextRegion(a) || RV.regionDepth(g, a) - RV.regionDepth(g, b))
    .map((n, index, frames) => (RV.isContextRegion(n) ? contextRegion(n, d, elegidos.has(n.id)) : estructura(n, ctx, elegidos.has(n.id), d, resueltos)) + shadowsOnFrame(n, frames.slice(index + 1), d, ctx, resueltos))
    .join("");
  const nodos = g.nodos.filter((n) => !esEstructura(n, ctx) && !RV.isContextRegion(n)).map((n) => clipped(n, caja(n, ctx, edicion, g), nodo(n, d, ctx, resueltos, elegidos.has(n.id)), g, ctx)).join("");
  const etiquetas = g.nodos
    .filter((n) => n.label && !isFreeLabel(n) && !RV.isContextRegion(n) && labelShown(n))
    .map((n) => clipped(n, cajaEtiqueta(n, ctx, edicion, g), Et.pintar(n, cajaEtiqueta(n, ctx, edicion, g), { edicion, elegida: elegidos.has(`${n.id}#etiqueta`) }), g, ctx))
    .join("");
  let rect = "";
  if (accion?.tipo === "rectangulo") {
    const [x, y] = [Math.min(accion.x0, accion.x1), Math.min(accion.y0, accion.y1)];
    rect = `<div class="rectangulo" style="left:${px(x)};top:${px(y)};width:${px(Math.abs(accion.x1 - accion.x0))};height:${px(Math.abs(accion.y1 - accion.y0))}"></div>`;
  }
  let fantasma = "";
  if (accion?.tipo === "colocar" && accion.x !== undefined && RV.isPlacedByRectangle(ctx.cat, accion.bloque)) {
    // Una estructura se coloca con un rectángulo: sale de la esquina del primer clic hasta el cursor.
    if (accion.esquina) {
      const [x, y] = [Math.min(accion.esquina.x, accion.x), Math.min(accion.esquina.y, accion.y)];
      fantasma = `<div class="rectangulo-estructura" style="left:${px(x)};top:${px(y)};width:${px(Math.abs(accion.x - accion.esquina.x))};height:${px(Math.abs(accion.y - accion.esquina.y))}"></div>`;
    }
  } else if (accion?.tipo === "colocar" && accion.x !== undefined) {
    const n = { id: "fantasma", tipo: accion.bloque, x: accion.x, y: accion.y, ...(isSubOVI({ tipo: accion.bloque }) || PN.isPropertyNode({ tipo: accion.bloque }) || Invoke.isInvokeNode({ tipo: accion.bloque }) || CR.isControlReference({ tipo: accion.bloque }) || VSR.isOviServerReference({ tipo: accion.bloque }) || LV.isLocalVariable({ tipo: accion.bloque }) || GV.isGlobalVariable({ tipo: accion.bloque }) ? { config: accion.config } : {}) };
    fantasma = `<div class="fantasma">${nodo(n, { g, seleccion: [] }, ctx, null, false)}</div>`;
  }
  const lista = d.lista ? listaAbierta(d, ctx, resueltos) : "";
  const aviso = d.aviso ? `<div class="aviso" style="left:${px(d.aviso.x + 8)};top:${px(d.aviso.y + 8)}">${esc(d.aviso.texto)}</div>` : "";
  const pistas = sobre ? pistasTerminales(g.nodos.find((n) => n.id === sobre.nodo), d, ctx, resueltos) : "";
  // Reorder Controls In Cluster... darkens all of this and draws the cluster over it (cluster-constant-reorder-view.mjs).
  const reordenando = d.reorder ? reorderLayerHtml(g, d.reorder, { cat: ctx.cat, drawNode: (n) => nodo(n, { ...d, seleccion: [], sobre: null, accion: null }, ctx, resueltos, false), boxOf: (n) => caja(n, ctx, undefined, g) }) : "";
  // Las cuñas de coerción y las pistas de los terminales, encima de los nodos.
  return `${estructuras}<svg class="cables">${[...clips.values()].join("")}${cables}</svg>${tuneles}${locales.cajas}${nodos}${etiquetas}<svg class="cables encima">${cunas}${pistas}${nuevo}</svg>${reordenando}${rect}${fantasma}${lista}${aviso}`;
}

/** The attribute that cuts the wire `wire` at the edge of a structure that does not grow by itself, when one of its ends is on an object that sticks out of it; `clips` gathers the shapes that cut, by the id of their structure. */
function wireClip(g, wire, ctx, clips) {
  const isCut = (end) => {
    const node = g.nodos.find((candidate) => candidate.id === end.nodo);
    return node && clippedTo(g, node, caja(node, ctx, undefined, g), ctx) ? node.dentro : undefined;
  };
  const structureId = isCut(wire.de) ?? isCut(wire.a);
  if (!structureId) return "";
  const { x, y, tam } = g.nodos.find((node) => node.id === structureId);
  clips.set(structureId, `<clipPath id="wires-of-${esc(structureId)}"><rect x="${x}" y="${y}" width="${tam.ancho}" height="${tam.alto}"/></clipPath>`);
  return ` clip-path="url(#wires-of-${esc(structureId)})"`;
}

/** `html`, the drawing of `box` of the node `n`, cut by the border of its structure when that does not grow by itself and it sticks out (auto-grow.mjs). */
function clipped(n, box, html, g, ctx) {
  const inside = clippedTo(g, n, box, ctx);
  if (!inside) return html;
  return `<div class="clipped" style="left:${px(inside.x)};top:${px(inside.y)};width:${px(inside.ancho)};height:${px(inside.alto)}"><div class="clipped-content" style="left:${px(-inside.x)};top:${px(-inside.y)}">${html}</div></div>`;
}

/** The shadows on the frame `frame` of what is over it and not of it: every node, and the frames `framesOver` drawn after it (DT-164). */
function shadowsOnFrame(frame, framesOver, d, ctx, resolved) {
  const isFrame = (node) => esEstructura(node, ctx) || RV.isContextRegion(node);
  const objects = [...framesOver, ...d.g.nodos.filter((node) => !isFrame(node) && !isHeldByStructure(node))].map((node) => ({
    node,
    box: caja(node, ctx, d.edicion, d.g),
    labelBox: labelShown(node) ? cajaEtiqueta(node, ctx, d.edicion, d.g) : null,
    isBox: isFrame(node) || isFreeLabel(node),
    html: () => nodo(node, { ...d, seleccion: [], sobre: null }, ctx, resolved, false),
  }));
  const inside = RV.isContextRegion(frame) ? RV.insideOfRegion(frame) : insideOfStructure(frame);
  return shadowsOn(d.g, frame, inside, objects);
}

/** El marco de la Flat `s` en que está el nodo `n` —el suyo, o el de la estructura de `s` que lo contiene—, o nada si no está en `s`. */
function marcoEnSecuencia(g, n, s) {
  for (let k = n; k; k = g.nodos.find((x) => x.id === k.dentro)) if (k.dentro === s.id) return k.marco;
  return undefined;
}

/**
 * Las variables locales de las Stacked Sequence visibles. Cada cable que va de
 * un marco a uno posterior es una: una caja de 13 × 13 pegada al borde de
 * abajo, que en el marco donde se escribe lleva la flecha hacia el borde, en
 * los posteriores la lleva hacia dentro y en los anteriores sale en tablero. El
 * cable llega a ella desde su origen, y de ella sale hacia su destino, en el
 * marco de cada uno. Se reparten de izquierda a derecha, a 16 px.
 */
function localesDeApiladas(d0, ctx, resueltos) {
  const g = d0.g;
  const ext = extremos(g, ctx, d0.edicion);
  let cajas = "";
  let cables = "";
  for (const s of g.nodos.filter(esApilada)) {
    if (oculto(g, s)) continue;
    const f = activoDe(s);
    const [x0, y0] = [s.x + G.MEDIDAS_SECUENCIA.lado, s.y + s.tam.alto - G.MEDIDAS_SECUENCIA.banda - 13];
    const cruzan = g.cables.filter(Gr.conectado).filter((c) => {
      const [m1, m2] = [g.nodos.find((n) => n.id === c.de.nodo), g.nodos.find((n) => n.id === c.a.nodo)].map((n) => marcoEnSecuencia(g, n, s));
      return m1 !== undefined && m2 !== undefined && m1 < m2;
    });
    cruzan.forEach((c, i) => {
      const [m1, m2] = [c.de.nodo, c.a.nodo].map((id) => marcoEnSecuencia(g, g.nodos.find((n) => n.id === id), s));
      const tipo = resueltos?.cables.get(c.id)?.tipo;
      const color = aspecto(tipo ?? "number").color;
      const x = x0 + 40 + i * 16;
      const estado = f === m1 ? "escribe" : f > m1 ? "lee" : "no";
      cajas += `<div class="variable-local-secuencia" style="left:${px(x)};top:${px(y0)}">${G.variableLocal(estado, color, "abajo")}</div>`;
      // El cable, en el marco donde empieza y en el donde acaba: de su terminal a la caja y de la caja a su terminal.
      const [de, a] = [ext.get(`${c.de.nodo}.${c.de.puerto}`), ext.get(`${c.a.nodo}.${c.a.puerto}`)];
      if (f === m1) cables += `<g class="cable">${trazo([[de.x, de.y], [x + 6, de.y], [x + 6, y0]], tipo)}</g>`;
      if (f === m2) cables += `<g class="cable">${trazo([[x + 6, y0], [x + 6, a.y], [a.x, a.y]], tipo)}</g>`;
    });
  }
  return { cajas, cables };
}

/**
 * Los túneles de un cable que cruza los separadores de una Flat Sequence: uno
 * de 9 × 9, del color del tipo, centrado en cada separador a la altura en que
 * el cable lo cruza (structures/secuencia-15.png).
 */
function tunelesDeSecuencia(g, c, ruta, tipo) {
  const [de, a] = [g.nodos.find((n) => n.id === c.de.nodo), g.nodos.find((n) => n.id === c.a.nodo)];
  let h = "";
  for (const s of g.nodos.filter(esFlat)) {
    const [m1, m2] = [marcoEnSecuencia(g, de, s), marcoEnSecuencia(g, a, s)];
    if (m1 === undefined || m2 === undefined || m1 >= m2) continue;
    const [xs, as] = [izquierdasMarcos(s), anchosMarcos(s)];
    for (let m = m1; m < m2; m++) {
      const centro = s.x + xs[m] + as[m] + Math.floor(G.MEDIDAS_SECUENCIA.separador / 2);
      const tramo = ruta.findIndex(([x1, y1], i) => i < ruta.length - 1 && y1 === ruta[i + 1][1] && Math.min(x1, ruta[i + 1][0]) <= centro && centro <= Math.max(x1, ruta[i + 1][0]));
      const y = tramo < 0 ? ruta[0][1] : ruta[tramo][1];
      h += `<div class="tunel-secuencia" style="left:${px(centro - 4)};top:${px(Math.floor(y) - 4)}">${G.tunel(aspecto(tipo ?? "number").color)}</div>`;
    }
  }
  return h;
}

/**
 * Al pasar el ratón por un nodo, o al llegarle un cable, LabVIEW enseña sus
 * terminales sin cablear, y el que está bajo el ratón aunque lo esté: un punto
 * del color de su tipo con un tramito de cable hacia fuera.
 */
function pistasTerminales(n, d, ctx, resueltos) {
  if (!n) return "";
  const cableadas = new Set(d.g.cables.flatMap((c) => [`${c.a.nodo}.${c.a.puerto}`, `${c.de.nodo}.${c.de.puerto}`]));
  let h = "";
  for (const t of terminales(n, ctx, d.edicion, d.completo ?? d.g)) {
    const clave = `${n.id}.${t.puerto}`;
    // A Formula Node's terminals look the same with a wire and without one (measured): only the one under the mouse shows its tip.
    if ((cableadas.has(clave) || FV.isFormulaNode(n)) && d.sobre?.puerto !== t.puerto) continue;
    const tipo = (t.dir === "in" ? resueltos.entradas : resueltos.salidas).get(clave);
    const { color } = aspecto(tipo ?? "number");
    // A tip sticks out of the edge it is on: a subOVI also has terminals on its top and bottom edges.
    const fuera = t.dir === "in" ? -4.5 : 4.5;
    const vertical = t.lado === "top" || t.lado === "bottom";
    const [dx, dy] = vertical ? [0, t.lado === "top" ? -4.5 : 4.5] : [fuera, 0];
    h += `<g class="pista"><line x1="${f2(t.x)}" y1="${f2(t.y)}" x2="${f2(t.x + dx)}" y2="${f2(t.y + dy)}" stroke="${color}" stroke-width="1.33"/><circle cx="${f2(t.x)}" cy="${f2(t.y)}" r="1.9" fill="${color}"/></g>`;
  }
  return h;
}

/**
 * La constante de error: su valor es `{ status, code, source }` en `config.value`. Cada celda lleva
 * `data-campo` para que un clic en el status lo alterne y un doble clic en code o source escriba en
 * ella; mientras se escribe, la celda enseña lo escrito.
 */
function constanteError(n, edicion) {
  const v = { status: false, code: 0, source: "", ...(n.config?.value ?? {}) };
  const ed = edicion?.nodo === n.id ? edicion : null;
  const texto = (campo, x) => {
    if (ed?.campo !== campo) return esc(x);
    return ed.todo ? `<span class="texto-elegido">${esc(ed.texto)}</span>` : `${esc(ed.texto)}<span class="caret"></span>`;
  };
  const [a, b, c] = MEDIDAS_CONSTANTE_ERROR.celdas;
  return `<div class="constante-error${ed ? " editando" : ""}"><div class="celda-error celda-status" data-campo="status" style="height:${a}px">${v.status ? "T" : "F"}</div><div class="celda-error celda-code" data-campo="code" style="height:${b}px">${texto("code", String(v.code))}</div><div class="celda-error celda-source" data-campo="source" style="height:${c}px"><span>${texto("source", v.source)}</span></div></div>`;
}

/** What a cell shows: its text, or the text being typed into it with its caret or selection. */
function cellContent(text, editing) {
  const escaped = esc(text);
  if (!editing) return `<span>${escaped}</span>`;
  return editing.todo ? `<span class="texto-elegido">${escaped}</span>` : `<span>${escaped}</span><span class="caret"></span>`;
}

/** One row of the index block of a 2D constant: the spinner and the field with the first position shown. */
const indexRow2D = (position) => `<div class="fila-indice"><span class="paso-indice">▴▾</span><span class="campo-indice">${position}</span></div>`;

/**
 * The constant with two dimensions (see MEDIDAS_ARRAY_2D): the index block with its two positions and, flush
 * against it, the grid of tiles. Each tile carries the address "row,column" of the element it shows.
 */
function constanteArray2D(n, k, ctx, edicion) {
  const M = MEDIDAS_ARRAY_2D;
  const [type, value] = [tipoElementoArray(n), valoresArray(n)];
  const first = firstShown(n.config);
  const { rows, columns } = visibleGrid(n.config);
  const pitch = anchoElementoArray(n, ctx, edicion);
  const box = box2D(n, ctx, edicion);
  const tiles = Array.from({ length: rows * columns }, (_, i) => {
    const [row, column] = [Math.floor(i / columns), i % columns];
    const address = addressShown(n, row, column);
    const editing = edicion?.nodo === n.id && edicion.elem === address ? edicion : null;
    const defined = isDefined(value, 2, address);
    return `<div class="celda-grid${defined ? " definida" : ""}${editing ? " editando" : ""}" data-campo="${address}" style="left:${px(column * pitch)};top:${px(row * M.altoCelda)};width:${px(pitch)};height:${px(M.altoCelda)}"><div class="contenido-celda">${cellContent(cellText(n, address, ctx, edicion), editing)}</div></div>`;
  }).join("");
  return `<div class="constante-array dos-dimensiones" style="width:${px(k.ancho)};height:${px(k.alto)};--tipo:${aspecto(type).color}">` +
    `<div class="indice-array-2d" style="width:${px(M.indice)};height:${px(M.altoIndice)}"><div class="interior-indice">${indexRow2D(first.row)}${indexRow2D(first.column)}</div></div>` +
    `<div class="caja-array-2d" style="left:${px(M.indice)};width:${px(box.ancho)};height:${px(box.alto)}"><div class="interior-caja">${tiles}</div></div></div>`;
}

/**
 * The arrows of an array constant's index, 5 × 15 px in the type's color (array-typing/const-num.png): an up arrow,
 * a bar, a double bar, a bar and a down arrow.
 */
const INDEX_ARROWS =
  `<svg width="5" height="15" viewBox="0 0 5 15" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">` +
  `<rect x="2" y="1" width="1" height="1"/><rect x="1" y="2" width="3" height="2"/><rect x="0" y="4" width="5" height="1"/>` +
  `<rect x="0" y="6" width="5" height="2"/><rect x="0" y="9" width="5" height="1"/><rect x="1" y="10" width="3" height="2"/>` +
  `<rect x="2" y="12" width="1" height="1"/></svg>`;

/** The index of a one-dimensional array constant: a double line in `color` round its arrows and its position. */
const arrayIndexBox = (width, height, color, position) =>
  `<div class="indice-array" style="width:${px(width)};height:${px(height)};--tipo:${color}"><span class="paso-indice">${INDEX_ARROWS}</span><span class="campo-indice">${position}</span></div>`;

/**
 * An array constant with no element yet (DT-060), measured in labview-captures/array-typing/const-empty-crop.png: the
 * shell is 50 × 50 with a black double line (black, 1 px white, black) and a white interior, and the index box,
 * about 32 × 21, is attached on its left, so the whole object is 82 × 50. The typed empty constant stays 52 × 25.
 */
export const MEDIDAS_ARRAY_INDEFINIDA = { indice: 32, altoIndice: 21, caja: 50 };

function constanteArrayIndefinida(n, k) {
  const A = MEDIDAS_ARRAY_INDEFINIDA;
  const index = n.config?.indice ?? 0;
  return `<div class="constante-array indefinida" style="width:${px(k.ancho)};height:${px(k.alto)}">` +
    arrayIndexBox(A.indice, A.altoIndice, "#000", index) +
    `<div class="caja-array-indefinida" style="left:${px(A.indice)};width:${px(A.caja)};height:${px(A.caja)}"></div></div>`;
}

/** The array constant: the index on the left and, to its right, the box with the elements that show. */
function constanteArray(n, k, ctx, edicion) {
  if (isUndefinedArray(n.config?.type)) return constanteArrayIndefinida(n, k);
  if (dimensionsOfNode(n.config) === 2) return constanteArray2D(n, k, ctx, edicion);
  const A = MEDIDAS_ARRAY;
  const [t, valores, k0] = [tipoElementoArray(n), valoresArray(n), n.config?.indice ?? 0];
  const color = aspecto(t).color;
  const ancho = anchoElementoArray(n, ctx, edicion);
  const celdas = Array.from({ length: visiblesArray(n) }, (_, j) => {
    const i = k0 + j;
    const ed = edicion?.nodo === n.id && edicion.elem === i ? edicion : null;
    const txt = esc(ed ? ed.texto : textoElemento(valores[i], t, ctx.separador));
    const valor = ed ? (ed.todo ? `<span class="texto-elegido">${txt}</span>` : `<span>${txt}</span><span class="caret"></span>`) : `<span>${txt}</span>`;
    return `<div class="celda-array${i >= valores.length ? " vacia" : ""}${ed ? " editando" : ""}" data-campo="${i}" style="width:${px(ancho)}">${valor}</div>`;
  }).join("");
  return `<div class="constante-array" style="width:${px(k.ancho)};height:${px(A.alto)};--tipo:${color}">` +
    arrayIndexBox(A.indice, A.altoIndice, color, k0) +
    `<div class="caja-array" style="left:${px(A.indice)};width:${px(k.ancho - A.indice)};height:${px(A.alto)}">${celdas}</div></div>`;
}

/**
 * The handles to stretch an array constant: one on the right edge of the box of elements and, with two
 * dimensions, one on the bottom edge and one in the corner (each shows more columns, rows, or both).
 */
function asasArray(n, k, ctx, edicion, handleClass) {
  const handle = (side, left, top) => `<div class="${handleClass}" data-nodo="${esc(n.id)}" data-asa="${side}" style="left:${px(left - 3)};top:${px(top - 3)}"></div>`;
  if (dimensionsOfNode(n.config) < MAX_EDITOR_DIMENSIONS) return handle("derecha", k.ancho, k.alto / 2);
  const box = box2D(n, ctx, edicion);
  const boxLeft = MEDIDAS_ARRAY_2D.indice;
  return handle("derecha", k.ancho, box.alto / 2) + handle("abajo", boxLeft + box.ancho / 2, box.alto) + handle("esquina", k.ancho, box.alto);
}

/** Whether a wire reaches that input of the node. */
const indexCableado = (g, n, puerto) => g.cables.some((cable) => cable.a.nodo === n.id && cable.a.puerto === puerto);

/**
 * Whether a node that can be stretched shows its handles (reports/2026-10-15-editor-wide.md Q1): a selected
 * node while the mouse is over it, any node while the mouse is on one of its handles (they are there, unseen,
 * until then), and the node whose handle is being dragged. A selected node with the mouse elsewhere shows only
 * its selection.
 */
function showsStretchHandles(n, d, elegido) {
  if (d.accion?.tipo === "estirar") return d.accion.nodo === n.id;
  return d.sobre?.nodo === n.id && (elegido || !!d.sobre.asa);
}

/**
 * Whether a structure shows its eight stretch handles: selected, or while the mouse is on its border
 * (measured, reports/2026-10-15-editor-gestures.md §2). Only the border can be hovered, as the interior
 * does not take the mouse, so hovering the structure is hovering its border. They stay while one is dragged.
 */
function structureShowsStretchHandles(structure, d, selected) {
  if (d.accion?.tipo === "estirar") return d.accion.nodo === structure.id;
  return selected || d.sobre?.nodo === structure.id;
}

/**
 * A Path Constant: the path glyph and its text (being typed, when it is). The Empty Path and Not A Path constants are
 * a glyph of their own on a pale yellow fill.
 */
function pathConstant(n, ctx, edicion) {
  const { color } = aspecto(PATH);
  const fixed = CONSTANTES[n.tipo].fixed;
  if (fixed) {
    const glyph = fixed === "empty" ? G.emptyPathGlyph(color) : G.notAPathGlyph(color);
    return `<div class="constante path-fija path-${fixed}" style="border-color:${color};background:${G.PATH_FIXED_CONSTANT_FILL}">${glyph}</div>`;
  }
  const ed = edicion?.nodo === n.id ? edicion : null;
  const text = textoConstante(n, ctx, edicion);
  const shown = esc(text);
  const value = ed ? (ed.todo ? `<span class="texto-elegido">${shown}</span>` : `<span>${shown}</span><span class="caret"></span>`) : `<span>${shown}</span>`;
  return `<div class="constante path${ed ? " editando" : ""}" style="border-color:${color};--tipo:${color}">` +
    `<span class="path-glifo">${G.pathCellGlyph()}</span>${text || ed ? `<span class="path-texto">${value}</span>` : ""}</div>`;
}

/** Is this the terminal of a variant control or indicator? */
const isTimeStampTerminal = (n) => n.tipo === "time-stamp-control" || n.tipo === "time-stamp-indicator";
/** What the band of its terminal says is not legible in the captures. */
const TIME_STAMP_TAG = "time";
const isVariantTerminal = (n) => n.tipo === "variant-control" || n.tipo === "variant-indicator";

/** Is this the terminal of a VISA resource name control or indicator? */
const isVisaTerminal = (n) => n.tipo === "visa-control" || n.tipo === "visa-indicator";

/** Is this the terminal of a DAQ name control or indicator? It is drawn as a VISA resource name's, in the same purple. */
const isDaqNameTerminal = (n) => n.tipo === "daq-name-control" || n.tipo === "daq-name-indicator";

/**
 * The constant of a VISA resource name: the I/O glyph, the text (being typed, when it is), the divider and the
 * dropdown arrow, which opens the menu of the VISA resources (`data-visa-dropdown`, handled by the window).
 */
function visaConstant(n, ctx, edicion) {
  const ed = edicion?.nodo === n.id ? edicion : null;
  const text = esc(textoConstante(n, ctx, edicion));
  const value = ed ? (ed.todo ? `<span class="texto-elegido">${text}</span>` : `<span>${text}</span><span class="caret"></span>`) : `<span>${text}</span>`;
  const { color } = aspecto(VISA_RESOURCE);
  return `<div class="constante visa${ed ? " editando" : ""}" style="border-color:${color};--tipo:${color}">` +
    `<span class="visa-glifo">${G.visaIoGlyph()}</span><span class="visa-texto">${value}</span>` +
    `<span class="visa-division"></span><span class="visa-flecha" data-visa-dropdown>${G.visaDropdownArrow()}</span></div>`;
}

function nodo(n, d, ctx, resueltos, elegido) {
  const k = caja(n, ctx, d.edicion, d.completo ?? d.g);
  const c = CONSTANTES[n.tipo];
  let cuerpo;
  if (isFreeLabel(n)) {
    cuerpo = `<div class="${FL.textClass(n, d.edicion)}">${FL.contentHtml(n, d.edicion)}</div>`;
  } else if (isClusterConstant(n)) {
    cuerpo = clusterConstantBody(n, k, { mixed: aspecto(n.config?.type).color === COLORES.clusterMixed, hovered: d.sobre?.nodo === n.id && !d.accion, drawElement: (element) => nodo(element, d, ctx, resueltos, (d.seleccion ?? []).includes(element.id)) });
  } else if (FV.isFormulaNode(n)) {
    cuerpo = FV.formulaNodeBody(n, { measure: ctx.medir, colorOf: (port) => aspecto((port.startsWith("input") ? resueltos?.entradas : resueltos?.salidas)?.get(`${n.id}.${port}`) ?? "number").color, typing: d.edicion?.nodo === n.id ? d.edicion : null });
  } else if (esBorde(n)) {
    cuerpo = `<div class="glifo-borde">${glifoBorde(n, resueltos, d.completo ?? d.g)}</div>`;
  } else if (c?.error) {
    cuerpo = constanteError(n, d.edicion);
  } else if (c?.array) {
    cuerpo = constanteArray(n, k, ctx, d.edicion);
  } else if (c?.visa) {
    cuerpo = visaConstant(n, ctx, d.edicion);
  } else if (c?.path) {
    cuerpo = pathConstant(n, ctx, d.edicion);
  } else if (c?.refnum) {
    cuerpo = RefnumGlyphs.refnumConstantPage(n.config.type);
  } else if (c?.collection) {
    cuerpo = CollectionView.constantBody(collectionType(n, ctx), ctx.separador);
  } else if (c?.variant) {
    cuerpo = `<div class="constante" style="box-sizing:border-box;border:1px solid ${COLORES.variant}"></div>`;
  } else if (c) {
    const b = ctx.cat.bloque(n.tipo);
    const tipo = resueltos?.salidas.get(`${n.id}.result`) ?? n.config?.type ?? b.config?.default?.type ?? b.out[0].type;
    const color = aspecto(tipo ?? "number").color;
    const selector = c.selector ? `<span class="selector-constante">◂▸</span>` : "";
    const ed = d.edicion?.nodo === n.id ? d.edicion : null;
    const texto = esc(textoConstante(n, ctx, d.edicion));
    const valor = ed ? (ed.todo ? `<span class="texto-elegido">${texto}</span>` : `<span>${texto}</span><span class="caret"></span>`) : `<span>${texto}</span>`;
    cuerpo = `<div class="constante${c.cadena ? " cadena" : ""}${ed ? " editando" : ""}" style="border-color:${color}">${selector}${valor}</div>`;
  } else if (esDelPanel(n, ctx)) {
    const tipo = resueltos?.salidas.get(`${n.id}.result`) ?? resueltos?.entradas.get(`${n.id}.value`) ?? n.config?.type ?? "number";
    const control = ctx.cat.puertos(n).out.length > 0;
    let hoja = tipo;
    while (esArray(hoja)) hoja = hoja.array;
    const glifo = isRefnumTerminal(n)
      ? G.terminalRefnum(control, RefnumGlyphs.refnumTerminalMark(tipo))
      : isPathTerminal(n)
      ? G.terminalPath(control, !!n.vista?.compacto)
      : isCollection(tipo)
      ? CollectionView.terminal(tipo, control, !!n.vista?.compacto)
      : isVariantTerminal(n)
      ? G.terminalVariant(control, !!n.vista?.compacto)
      : isTimeStampTerminal(n)
      ? (n.vista?.compacto ? G.terminalPanelCompacto(control, aspecto(tipo).color, TIME_STAMP_TAG) : G.terminalPanelIcono(control, aspecto(tipo).color, TIME_STAMP_TAG, G.timeStampDrawing(control)))
      : isVisaTerminal(n)
      ? G.terminalVisa(control, !!n.vista?.compacto)
      : isDaqNameTerminal(n)
      ? G.terminalVisa(control, !!n.vista?.compacto, "DAQ")
      : GRAPH_KINDS.includes(n.tipo)
      ? G.graphTerminal(n.tipo, n.tipo === "xy-graph" || esCluster(tipo), !!n.vista?.compacto)
      // A list's icon says I32 even when its value is an array; only the small one tells them apart (measured).
      : isListPanelObject(n) && !n.vista?.compacto
      ? G.terminalPanelIcono(control, aspecto(tipo).color, hoja === "string" ? "abc" : nombre(hoja), listTerminalDrawing(n.tipo))
      // A Tab Control's has no word under its picture (measured).
      : isTab(n) && !n.vista?.compacto
      ? G.terminalPanelIcono(control, aspecto(tipo).color, "", tabTerminalDrawing())
      : isUndefinedArray(tipo)
      ? (n.vista?.compacto ? G.terminalArrayCompacto(control, COLOR_UNDEFINED_ARRAY, "") : G.terminalArrayIndefinido(control))
      : esArray(tipo)
      ? (n.vista?.compacto ? G.terminalArrayCompacto(control, aspecto(tipo).color, COMPACT_ARRAY_TAGS[hoja] ?? nombre(hoja)) : G.terminalPanelIcono(control, aspecto(tipo).color, ICON_ARRAY_TAGS[hoja] ?? nombre(hoja), G.dibujoArray(control)))
      : esError(tipo)
      ? (n.vista?.compacto ? G.terminalPanelCompacto(control, COLORES.error, "") : G.terminalPanelIcono(control, COLORES.error, "", G.dibujoError(control), "cluster"))
      : esCluster(tipo)
      ? (n.vista?.compacto ? G.terminalPanelCompacto(control, aspecto(tipo).color, "") : G.terminalPanelIcono(control, aspecto(tipo).color, "cluster", G.dibujoCluster()))
      : isPanelRing(n)
      ? (n.vista?.compacto ? G.terminalPanelCompacto(control, aspecto(tipo).color, nombre(tipo)) : G.terminalPanelIcono(control, aspecto(tipo).color, nombre(tipo), G.dibujoRing(control)))
      : tipo === "boolean"
      ? G.terminalBooleano(n.config?.style, control, aspecto(tipo).color, !!n.vista?.compacto, !!CV.currentValue(n))
      : tipo === "string"
        ? (n.vista?.compacto ? G.terminalPanelCompacto(control, aspecto(tipo).color, "abc") : G.terminalPanelIcono(control, aspecto(tipo).color, "abc", G.dibujoCadena(control)))
        : (n.vista?.compacto ? G.terminalPanelCompacto : G.terminalPanelIcono)(control, aspecto(tipo).color, nombre(tipo));
    cuerpo = `<div class="glifo-terminal-panel">${glifo}</div>`;
  } else if (isSubOVI(n)) {
    cuerpo = `<div class="glifo-subvi">${subOVIIcon(n, ctx.cat)}</div>`;
  } else if (OviReferences.isOviReferenceNode(n)) {
    cuerpo = `<div class="glifo-formato">${oviReferenceBody(n, ctx.cat)}</div>`;
  } else if (FN.isFormatNode(n, ctx.cat)) {
    cuerpo = `<div class="glifo-formato">${FN.formatNodeBody(n, k, ctx.cat, resueltos)}</div>`;
  } else if (ER.isErrorRing(n)) {
    cuerpo = ER.errorRingBody(n, ctx.medir ?? Et.medirAproximado);
  } else if (ExpressNodes.isExpressNode(n, ctx.cat)) {
    cuerpo = ExpressNodes.expressBody(n, k, ctx.cat, resueltos, ctx.medir);
  } else if (UN.isByName(n)) {
    cuerpo = `<div class="glifo-formato">${UN.unbundleBody(n, k, ctx.cat, resueltos)}</div>${UN.nameRowZones(n, k, ctx.cat)}`;
  } else if (BN.isBundleNode(n)) {
    cuerpo = `<div class="glifo-formato">${BN.body(n, k, resueltos)}</div>`;
  } else if (PN.isPropertyNode(n)) {
    const graph = d.completo ?? d.g;
    cuerpo = `<div class="glifo-formato">${PN.propertyNodeBody(graph, ctx.cat, n, k)}</div>${PN.linkedLabel(graph, n)}${PN.rowZones(n, k)}`;
  } else if (Invoke.isInvokeNode(n)) {
    const graph = d.completo ?? d.g;
    cuerpo = `<div class="glifo-formato">${Invoke.invokeNodeBody(graph, ctx.cat, n, k)}</div>${PN.labelAbove(graph, n.config?.link)}${Invoke.invokeRowStrips(n, k)}`;
  } else if (CL.isCallLibraryNode(n)) {
    cuerpo = `<div class="glifo-formato">${CL.callLibraryBody(n, k)}</div>`;
  } else if (FB.isFeedbackNode(n)) {
    cuerpo = `<div class="glifo-formato">${feedbackBody(n, k, resueltos, feedbackBodyState(n, d.completo ?? d.g, ctx))}</div>`;
  } else if (LV.isLocalVariable(n)) {
    cuerpo = `<div class="glifo-formato">${localVariableBody(n, k, d.completo ?? d.g, ctx.cat)}</div>`;
  } else if (EV.isEventDataNode(n)) {
    cuerpo = `<div class="glifo-formato">${EV.dataNodeBody(n, k, resueltos, d.completo ?? d.g)}</div>`;
  } else if (EV.isEventFilterNode(n)) {
    cuerpo = `<div class="glifo-formato">${EV.filterNodeBody(n, k, d.completo ?? d.g)}</div>`;
  } else if (GV.isGlobalVariable(n)) {
    cuerpo = `<div class="glifo-formato">${globalVariableBody(n, k, ctx.cat)}</div>`;
  } else if (CR.isControlReference(n)) {
    const graph = d.completo ?? d.g;
    cuerpo = `<div class="glifo-formato">${CR.referenceBody(graph, ctx.cat, n, k)}</div>${PN.labelAbove(graph, n.config?.link)}`;
  } else if (VSR.isOviServerReference(n)) {
    cuerpo = `<div class="glifo-formato">${VSR.body(n, k)}</div>${VSR.label(n)}`;
  } else if (esExpresion(n)) {
    cuerpo = expresion(n, k, ctx, resueltos, d.edicion);
  } else if (n.tipo === REGISTER_FOR_EVENTS) {
    cuerpo = `<div class="glifo-nodo" style="left:0;top:0;width:${px(k.ancho)};height:${px(k.alto)}">${G.registerForEventsGlyph(RegisterRows.rowsOf(n, ctx.cat, resueltos))}</div>`;
  } else if (MN.isGrowing(n)) {
    cuerpo = `<div class="glifo-nodo" style="left:0;top:0;width:${px(k.ancho)};height:${px(k.alto)}">${G.growingNodeGlyph(n.tipo, k.alto, MN.rowsOf(n, ctx.cat))}</div>`;
  } else if (esCompuesto(n, ctx)) {
    cuerpo = compuesto(n, k, ctx);
  } else if (n.vista?.terminales && resueltos) {
    cuerpo = vistaTerminales(n, k, d.g, ctx, resueltos);
  } else {
    const clave = glifoDe(n, ctx);
    const glifo = clave === "index-array-2d" ? G.indexArray2DGlyph(indexCableado(d.g, n, "index"), indexCableado(d.g, n, "index-1")) : G.FUNCIONES[clave] ?? "";
    // Un glifo de cadena trae su tamaño (más ancho que los 32 px de la rejilla).
    const [gw, gh] = G.TAMANOS[clave] ?? [];
    cuerpo = `<div class="glifo-nodo" style="left:${px(-(k.dx ?? 0))};top:${px(-(k.dy ?? 0))}${gw ? `;width:${px(gw)};height:${px(gh)}` : ""}">${glifo}</div>`;
  }
  let zonas = terminales(n, ctx, d.edicion, d.completo ?? d.g)
    .filter((t) => terminalVisible(n, t, d.g) && !(elegido && (esDelPanel(n, ctx) || CONSTANTES[n.tipo] || isClusterConstant(n))))
    .flatMap((t) => (t.zonas ?? [t.zona]).map((zone) => `<div class="terminal" data-nodo="${esc(n.id)}" data-puerto="${esc(t.puerto)}" data-dir="${t.dir}"${t.etiqueta ? ` data-tip="${esc(t.etiqueta)}"` : ""} style="left:${px(zone.x - k.x)};top:${px(zone.y - k.y)};width:${px(zone.ancho)};height:${px(zone.alto)}"></div>`))
    .join("");
  const editable = c?.editable ? " editable" : "";
  // Hidden handles are still drawn to catch the mouse: hovering one is what shows them on a node that is not selected.
  const handleClass = showsStretchHandles(n, d, elegido) ? "asa" : "asa oculta";
  let asas = "";
  if (c?.array && !isUndefinedArray(n.config?.type)) asas = asasArray(n, k, ctx, d.edicion, handleClass);
  // A free label's 1 px border shifts what it holds: its handles are put back on the box's corners.
  if (isFreeLabel(n)) asas = FL.handlesHtml(n, k, { shown: structureShowsStretchHandles(n, d, elegido), inset: 1 });
  if (FV.isFormulaNode(n)) asas = FV.formulaHandles(n, structureShowsStretchHandles(n, d, elegido) ? "asa" : "asa oculta");
  // A Cluster Constant shows its eight handles only while it is selected (cluster-constant-view.mjs).
  if (isClusterConstant(n) && elegido) asas = clusterConstantHandles(n, k);
  // A shift register's left terminal is stretched by both edges to add or remove elements (DT-149).
  if (SR.isLeftRegister(n)) asas = SR.registerHandles(n).map(({ side, x, y }) => `<div class="${handleClass} register-handle" data-nodo="${esc(n.id)}" data-asa="${side}" style="left:${px(x)};top:${px(y)}"></div>`).join("");
  if (MN.isGrowing(n)) asas = MN.growthHandles(n, k).map(({ side, x, y }) => `<div class="${handleClass}" data-nodo="${esc(n.id)}" data-asa="${side}" style="left:${px(x)};top:${px(y)}"></div>`).join("");
  // Initialize Array is stretched downwards to add a dimension size (array-2d/initializearray-contexthelp.png).
  if (n.tipo === "initialize-array") asas = `<div class="${handleClass}" data-nodo="${esc(n.id)}" data-asa="abajo" style="left:${px(k.ancho / 2 - 3)};top:${px(k.alto - 3)}"></div>`;
  // Format Into String and Scan From String are stretched downwards to add rows (format-scan/16-node-stretched.png).
  // An Express OVI is stretched downwards by its bottom edge to show more of its terminals as rows (DT-069); not in the icon view.
  if (ExpressNodes.isExpressNode(n, ctx.cat) && !ExpressNodes.isIconView(n)) {
    const edge = ExpressNodes.stretchHandle(k);
    asas = `<div class="asa oculta express-edge" data-nodo="${esc(n.id)}" data-asa="abajo" style="left:${px(edge.x)};top:${px(edge.y)};width:${px(edge.ancho)};height:${px(edge.alto)}"></div>`;
  }
  if (FN.isFormatNode(n, ctx.cat)) {
    const handle = FN.formatNodeHandle(k);
    asas = `<div class="${handleClass}" data-nodo="${esc(n.id)}" data-asa="abajo" style="left:${px(handle.x)};top:${px(handle.y)}"></div>`;
  }
  // Unbundle By Name is stretched downwards by a handle of 6 x 6 px to add rows (cluster palette, stage 2, Q2).
  if (UN.isByName(n)) {
    const handle = UN.unbundleHandle(k);
    asas = `<div class="${handleClass}" data-nodo="${esc(n.id)}" data-asa="abajo" style="left:${px(handle.x)};top:${px(handle.y)};width:${px(UN.HANDLE_SIZE)};height:${px(UN.HANDLE_SIZE)}"></div>`;
  }
  // The event data node is stretched by its bottom edge to show more rows (measured).
  if (EV.isEventDataNode(n)) {
    const handle = EV.dataNodeHandle(k);
    asas = `<div class="${handleClass}" data-nodo="${esc(n.id)}" data-asa="abajo" style="left:${px(handle.x)};top:${px(handle.y)};width:${px(EV.HANDLE_SIZE)};height:${px(EV.HANDLE_SIZE)}"></div>`;
  }
  // Bundle is stretched downwards by a handle at the middle of its bottom edge; Unbundle has none (reports/2026-11-17-bundle-unbundle.md Q1).
  if (BN.isBundle(n)) {
    const handle = BN.handle(k);
    asas = `<div class="${handleClass}" data-nodo="${esc(n.id)}" data-asa="abajo" style="left:${px(handle.x)};top:${px(handle.y)};width:${px(BN.HANDLE_SIZE)};height:${px(BN.HANDLE_SIZE)}"></div>`;
  }
  if (esCompuesto(n, ctx)) {
    const M = medidasCompuesto(n, ctx);
    const x = M.izquierda - M.asa / 2;
    asas = `<div class="${handleClass}" data-nodo="${esc(n.id)}" data-asa="arriba" style="left:${px(x)};top:${px(0.7)}"></div><div class="${handleClass}" data-nodo="${esc(n.id)}" data-asa="abajo" style="left:${px(x)};top:${px(k.alto - M.asa - 0.7)}"></div>`;
  }
  // Invert: un circulito en el terminal invertido.
  const invertidas = new Set(n.config?.inverted ?? []);
  const circulos = terminales(n, ctx, d.edicion, d.completo ?? d.g)
    .filter((t) => invertidas.has(t.puerto))
    .map((t) => `<div class="invertida" style="left:${px(t.x - k.x + (t.dir === "in" ? -1.8 : 1.8) - 1.8)};top:${px(t.y - k.y - 1.8)}"></div>`)
    .join("");
  const escribiendo = d.edicion?.nodo === n.id && !d.edicion.etiqueta;
  if (n.tipo === SpreadsheetNodes.READ_DELIMITED) zonas += instanceRing(n);
  if (PolymorphicNodes.selectorShown(n, ctx.cat)) zonas += polymorphicSelector(n, ctx);
  const freeLabelClass = isFreeLabel(n) ? " etiqueta-libre" : isClusterConstant(n) ? " cluster-constant" : "";
  return `<div class="nodo${freeLabelClass}${elegido || escribiendo ? " seleccionado" : ""}${editable}${litByDebugger(d, n.id)}" data-nodo="${esc(n.id)}" style="left:${px(k.x)};top:${px(k.y)};width:${px(k.ancho)};height:${px(k.alto)}">${cuerpo}${circulos}${typeDefinitionMarkHtml(n)}${zonas}${asas}</div>`;
}

/** While Highlight Execution dims the diagram, the nodes that already ran in this iteration keep their colors (debugging/debug-view.mjs). */
const litByDebugger = (d, id) => (d.debug?.litNodes.has(id) ? " dep-encendido" : "") + (d.dimmed?.has(id) ? " disabled-code" : "");

/** A Context Region: its look is context-region-view.mjs; here, what only the diagram knows: its hover, its selection and its typing. */
function contextRegion(region, d, selected) {
  const typing = d.edicion?.region && d.edicion.nodo === region.id ? d.edicion : null;
  return RV.regionHtml(region, { selected, handlesShown: structureShowsStretchHandles(region, d, selected), typing });
}

/**
 * Una estructura: su marco, las bandas del marco que se agarran (el interior
 * no: un clic dentro es un clic en el fondo) y, seleccionada, el tinte azulado
 * y las ocho asas de estirar (structures/seleccion.png).
 */
function estructura(n, ctx, elegido, d, resueltos) {
  const k = caja(n, ctx);
  const M = MEDIDAS_ESTRUCTURA;
  const evento = EV.isEventStructure(n);
  const disable = isDisableStructure(n);
  const caso = esCase(n) || evento || disable;
  const borde = grosorBorde(n);
  const sec = esSecuencia(n);
  const esFor = n.tipo === "for-loop";
  const banda = (cls, x, y, ancho, alto) => `<div class="banda-estructura ${cls}" style="left:${px(x)};top:${px(y)};width:${px(ancho)};height:${px(alto)}"></div>`;
  let marco;
  let bandas;
  let tinte = "";
  if (sec) {
    // El borde de película: arriba y abajo 9 px, a los lados 5 y, entre marco y marco, el separador (secuencia-2.png, secuencia-3.png).
    const S = G.MEDIDAS_SECUENCIA;
    // Una Stacked es un solo marco, el ancho de la estructura menos los bordes; una Flat, todos los suyos.
    const as = esApilada(n) ? [k.ancho - 2 * S.lado] : anchosMarcos(n);
    const xs = G.izquierdasSecuencia(as);
    marco = G.marcoSecuencia(k.ancho, k.alto, as);
    bandas =
      banda("b-n", 0, 0, k.ancho, S.banda) + banda("b-s", 0, k.alto - S.banda, k.ancho, S.banda) + banda("b-w", 0, 0, S.lado, k.alto) + banda("b-e", k.ancho - S.lado, 0, S.lado, k.alto) +
      xs.slice(0, -1).map((x, i) => banda("b-m", x + as[i], 0, S.separador, k.alto)).join("");
    // Seleccionada, el interior de cada marco se tiñe (secuencia-seleccion.png).
    if (elegido) tinte = xs.map((x, i) => `<div class="tinte-estructura" style="left:${px(x + 1)};top:${px(S.banda + 1)};width:${px(as[i] - 2)};height:${px(k.alto - 2 * S.banda - 2)}"></div>`).join("");
  } else {
    marco = evento ? EV.eventFrame(k.ancho, k.alto) : disable ? DV.disableFrame(k.ancho, k.alto, n, ctx.cat.symbols) : caso ? G.marcoCase(k.ancho, k.alto, errorFrameInView(n, d, resueltos)) : esFor ? G.marcoFor(k.ancho, k.alto) : G.marcoWhile(k.ancho, k.alto);
    bandas = banda("b-n", 0, 0, k.ancho, borde) + banda("b-s", 0, k.alto - borde, k.ancho, borde) + banda("b-w", 0, 0, borde, k.alto) + banda("b-e", k.ancho - borde, 0, borde, k.alto);
    const [ancho, alto] = esFor ? [k.ancho - 4, k.alto - 4] : [k.ancho, k.alto];
    const dentro = esFor ? 1 : M.borde;
    // Un Case seleccionado sólo enseña sus asas: ni tinte ni contorno (structures/case-seleccion.png).
    if (elegido && !caso) tinte = `<div class="tinte-estructura" style="left:${px(dentro)};top:${px(dentro)};width:${px(ancho - 2 * dentro)};height:${px(alto - 2 * dentro)}"></div>`;
  }
  // Hidden handles are still drawn to catch the mouse: dragging one resizes a structure that is not selected.
  const handleClass = structureShowsStretchHandles(n, d, elegido) ? "asa asa-estructura" : "asa asa-estructura oculta";
  const asas = ASAS.map((l) => {
    const a = cajaAsa(l, k);
    return `<div class="${handleClass}" data-nodo="${esc(n.id)}" data-asa="${l}" style="left:${px(a.x)};top:${px(a.y)}"></div>`;
  }).join("");
  const clase = `${caso ? "estructura-case" : esFlat(n) ? "estructura-flat" : esApilada(n) ? "estructura-stacked" : esFor ? "estructura-for" : "estructura-while"}${elegido ? " seleccionado" : ""}${litByDebugger(d, n.id)}`;
  return `<div class="nodo estructura ${clase}" data-nodo="${esc(n.id)}" style="left:${px(k.x)};top:${px(k.y)};width:${px(k.ancho)};height:${px(k.alto)}">${tinte}${marco}${bandas}${evento ? EV.rightDynamicTerminal(d.g, n) : ""}${conSelector(n) ? selectorDeMarcos(n, ctx, d, resueltos) : ""}${caso && n.config?.caseInsensitive ? marcaCaseInsensitive() : ""}${asas}</div>`;
}

/**
 * The marker of a string Case that ignores upper and lower case: a small «A=a»
 * in the pink of strings at the bottom-left corner of the frame. Drawn anew; the
 * look is only described in labview-captures/reports/2026-10-10-string-case.md (Q2).
 */
function marcaCaseInsensitive() {
  const pink = aspecto("string").color;
  return `<svg class="marca-case-insensitive" width="19" height="11" style="position:absolute;left:1px;bottom:1px" xmlns="http://www.w3.org/2000/svg"><rect x="0.5" y="0.5" width="18" height="10" fill="var(--paper)" stroke="${pink}"/><text x="2" y="8.5" font-size="8" font-family="Arial, sans-serif" fill="${pink}">A=a</text></svg>`;
}

/**
 * El selector de marcos de un Case (structures/case-1.png): el cuerpo, el texto
 * del marco que se ve —con su selección o su cursor si se escribe en él— y las
 * zonas que se pulsan: la flecha anterior, la siguiente, el triángulo que abre la
 * lista y el texto, que con doble clic se edita.
 */
function selectorDeMarcos(n, ctx, d, resueltos) {
  const M = G.SELECTOR_MARCOS;
  const kind = selectorKind(d.completo ?? d.g, n, resueltos);
  const m = medidasSelector(n, ctx, d.edicion, kind);
  const xd = m.ancho - 9;
  const ed = d.edicion?.marco && d.edicion.nodo === n.id ? d.edicion : null;
  // The number of an Event Structure's case is grey (measured).
  const t = EV.isEventStructure(n) ? esc(m.actual).replace(/^\[\d+\]/, (number) => `<tspan class="numero-caso">${number}</tspan>`) : esc(m.actual);
  // A frame whose values no longer name items (a stale name after Edit Items) is red (DT-049).
  const invalido = !ed && esEnum(kind) && !frameMatchesItems(marcosDe(n)[activoDe(n)] ?? {}, kind) ? " texto-invalido" : "";
  const texto = ed
    ? ed.todo
      ? `<rect x="${M.textoX - 1}" y="3" width="${f2(m.anchoActual + 2)}" height="11" fill="var(--text-selected-background)"/><text x="${M.textoX}" y="${M.baseline}" class="texto-selector texto-blanco">${t}</text>`
      : `<text x="${M.textoX}" y="${M.baseline}" class="texto-selector">${t}</text><rect class="caret-selector" x="${f2(M.textoX + m.anchoActual)}" y="3" width="1" height="11" fill="var(--caret)"/>`
    : `<text x="${M.textoX}" y="${M.baseline}" class="texto-selector${invalido}">${t}</text>`;
  const zona = (z, x, ancho) => `<div class="marco-zona" data-nodo="${esc(n.id)}" data-zona="${z}" style="left:${px(x)};top:1px;width:${px(ancho)};height:15px"></div>`;
  const zonas = zona("anterior", 1, M.boton) + zona("texto", M.divisor + 1, xd - M.divisor - 11) + zona("lista", xd - 10, 10) + zona("siguiente", xd + 1, M.boton);
  const cuerpo = G.selectorMarcos(m.texto).replace("</svg>", `${texto}</svg>`);
  return `<div class="selector-de-marcos" style="left:${px(m.x)};top:0">${cuerpo}${zonas}</div>`;
}

/** Read Delimited Spreadsheet's instance ring under its icon: the instance's name and the ring's arrow. */
function instanceRing(n) {
  const R = SpreadsheetNodes.INSTANCE_RING;
  return `<div class="anillo-instancia" data-nodo="${esc(n.id)}" style="left:${px(R.x)};top:${px(R.y)};width:${px(R.ancho)};height:${px(R.alto)}"><span class="texto-anillo">${esc(SpreadsheetNodes.instanceLabel(n))}</span><span class="flecha-anillo"></span></div>`;
}

/** The icon of a subOVI node: the polymorphic OVI's, the callee's, or the broken one when the file cannot be found. */
function subOVIIcon(node, cat) {
  const polymorphic = cat.polymorphicOf?.(node);
  if (polymorphic) return PolymorphicNodes.iconHtml(polymorphic.polymorphic);
  return cat.findSubOVI?.(node.config?.vi) ? G.iconoOVI() : G.ICONO_OVI_FALTA;
}

/** The picture of a Static OVI Reference, with the icon of the OVI it is linked to, or of a node with the terminals of its reference. */
function oviReferenceBody(node, cat) {
  if (!OviReferences.isStaticReference(node)) return G.connectorCallGlyph(node.tipo, node.config?.type);
  return G.staticReferenceGlyph(OviReferences.isLinkedStaticReference(node) ? subOVIIcon(node, cat) : null, !!node.config?.strict);
}

/**
 * A polymorphic OVI node's selector ring (Visible Items ▸ Polymorphic OVI Selector): under the icon, centred on it,
 * as wide as the widest line of the selector name it shows and as tall as its lines, with the dropdown triangle. A click
 * on it opens a menu over it (polymorphic-nodes.mjs `RING_MENU_ROOT`).
 */
function polymorphicSelector(node, ctx) {
  const callee = ctx.cat.polymorphicOf(node);
  const text = PolymorphicNodes.selectorText(node, callee.polymorphic);
  const ring = PolymorphicNodes.selectorRing(text, ctx.medir);
  return `<div class="anillo-instancia selector-polimorfico" data-nodo="${esc(node.id)}" style="left:${px(ring.x)};top:${px(ring.y)};width:${px(ring.ancho)};height:${px(ring.alto)}">${selectorTextHtml(text, ring, ctx)}<span class="flecha-anillo"${selectorArrowStyle(text, ring)}></span></div>`;
}

/**
 * The text of a ring: one line is as an instance ring draws it; several are centred on each other, 15 px apart, in a
 * block as wide as the widest (measured: DAQmx Read's two lines, centres 110.5 and 111).
 */
function selectorTextHtml(text, ring, ctx) {
  const lines = selectorLines(text);
  if (lines.length === 1) return `<span class="texto-anillo">${esc(text)}</span>`;
  const blockWidth = Math.ceil(Math.max(...lines.map(ctx.medir)));
  return `<span class="texto-anillo lineas-anillo" style="width:${px(blockWidth)}">${lines.map(esc).join("<br>")}</span>`;
}

/** The triangle of a ring of several lines is vertically centred on it (measured: 14 px from the top of the ring's inside for 34 px); the one-line ring's is in the style sheet. */
function selectorArrowStyle(text, ring) {
  if (selectorLines(text).length === 1) return "";
  const BORDER_AND_TRIANGLE = 2 + 4;
  return ` style="top:${px(Math.round((ring.alto - BORDER_AND_TRIANGLE) / 2))}"`;
}

/** The list a click on Read Delimited Spreadsheet's ring opens, with the check mark on its instance (read-ring-menu.png). */
function listaInstancias(d, ctx) {
  const n = d.g.nodos.find((k) => k.id === d.lista.nodo);
  const M = MEDIDAS_MENU;
  const instances = SpreadsheetNodes.READ_INSTANCES;
  const current = n.config?.instance ?? "double";
  const filas = instances
    .map(({ value, label }, k) => `<div class="item-menu item-instancia${value === current ? " marcado" : ""}" data-nodo="${esc(n.id)}" data-instancia="${esc(value)}" style="top:${px(M.arriba + k * M.fila)};height:${px(M.fila)}"><span class="texto-menu" style="left:${px(M.texto)}">${esc(label)}</span></div>`)
    .join("");
  const ancho = listWidth(instances.map(({ label }) => label), ctx);
  return `<div class="menu-contextual lista-marcos" style="left:${px(d.lista.x)};top:${px(d.lista.y)};width:${px(ancho)};height:${px(M.arriba * 2 + instances.length * M.fila)}">${filas}</div>`;
}

/**
 * The drop-down list of the items of an enum or ring constant, with the check mark on the
 * one it shows: what a click on the constant opens (measured, enum report 2026-10-14,
 * question 6; drawn like the Case's list of frames).
 */
function listaValores(d, ctx) {
  const n = d.g.nodos.find((k) => k.id === d.lista.nodo);
  if (!n) return "";
  const rows = isRingConstant(n) ? ringConstantRows(n) : (n.config?.type?.enum ?? []).map((text, k) => ({ text, checked: k === (n.config?.value ?? 0), attributes: `data-nodo="${esc(n.id)}" data-valor="${k}"` }));
  return dropDownListHtml({ x: d.lista.x, y: d.lista.y, rows: rows.map((row) => ({ className: "item-valor", ...row })) }, ctx);
}

/** The rows of a Ring Constant's list: the texts of its items, the check mark on the one that has its value (DT-091). */
const ringConstantRows = (n) =>
  ringItems(n.config).map((item, k) => ({ text: item.text, checked: holdsValue(item, n.config?.value ?? 0), attributes: `data-nodo="${esc(n.id)}" data-valor="${k}"` }));

/** The drop-down list that is open: the names of an Unbundle or Bundle By Name, the items of an enum or ring constant, or the frames of a Case. */
function listaAbierta(d, ctx, resueltos) {
  const tipo = d.g.nodos.find((n) => n.id === d.lista.nodo)?.tipo;
  if (tipo === UN.BLOCK || tipo === UN.BUNDLE_BLOCK) return listaElementos(d, ctx);
  if (tipo === SpreadsheetNodes.READ_DELIMITED) return listaInstancias(d, ctx);
  return CONSTANTES[tipo]?.selector ? listaValores(d, ctx) : listaMarcos(d, ctx, resueltos);
}

/**
 * The drop-down list of the names of the elements of the cluster wired into an Unbundle By Name, in
 * the order of the cluster, with the check mark on the one the row shows (cluster palette, stage 2,
 * Q3: 83 x 61 px for three names, background #f0f0f0, border #a0a0a0 like the other lists).
 */
function listaElementos(d, ctx) {
  const n = d.g.nodos.find((k) => k.id === d.lista.nodo);
  if (!n) return "";
  const M = MEDIDAS_MENU;
  const nombres = UN.clusterElementNames(d.g, ctx.cat, n.id);
  const actual = n.config?.items?.[d.lista.fila];
  const ancho = listWidth(nombres, ctx);
  const filas = nombres
    .map((t, k) => `<div class="item-menu item-elemento${t === actual ? " marcado" : ""}" data-nodo="${esc(n.id)}" data-elemento="${k}" style="top:${px(M.arriba + k * M.fila)};height:${px(M.fila)}"><span class="texto-menu" style="left:${px(M.texto)}">${esc(t)}</span></div>`)
    .join("");
  return `<div class="menu-contextual lista-marcos" style="left:${px(d.lista.x)};top:${px(d.lista.y)};width:${px(ancho)};height:${px(M.arriba * 2 + nombres.length * M.fila)}">${filas}</div>`;
}

/** La lista desplegable de marcos (structures/case-lista.png): un menú de filas con la marca en el que se ve. */
function listaMarcos(d, ctx, resueltos) {
  const n = d.g.nodos.find((k) => k.id === d.lista.nodo);
  if (!n) return "";
  const M = MEDIDAS_MENU;
  const textos = isDisableStructure(n) ? DV.listedFrameTexts(n, ctx.cat.symbols) : textosMarcos(n, selectorKind(d.completo ?? d.g, n, resueltos));
  const ancho = listWidth(textos, ctx);
  const filas = textos
    .map((t, k) => `<div class="item-menu item-marco${k === activoDe(n) ? " marcado" : ""}" data-nodo="${esc(n.id)}" data-marco="${k}" style="top:${px(M.arriba + k * M.fila)};height:${px(M.fila)}"><span class="texto-menu" style="left:${px(M.texto)}">${esc(t)}</span></div>`)
    .join("");
  return `<div class="menu-contextual lista-marcos" style="left:${px(d.lista.x)};top:${px(d.lista.y)};width:${px(ancho)};height:${px(M.arriba * 2 + textos.length * M.fila)}">${filas}</div>`;
}

/** El glifo de un nodo del borde de una estructura: los terminales del bucle, un túnel o un shift register, del color de su tipo. */
function glifoBorde(n, resueltos, g) {
  const color = (tipo) => aspecto(tipo ?? "number").color;
  switch (n.tipo) {
    case "loop-iteration": return G.TERMINAL_ITERACION;
    case "loop-count": return g && Gr.conditionalTerminalOf(g, n.dentro) ? G.TERMINAL_CUENTA_CONDICIONAL : G.TERMINAL_CUENTA;
    case "loop-condition": return G.terminalCondicion(n.config?.mode ?? "stop-if-true");
    case "case-selector": {
      // Verde sin cablear; con un cable, el color de lo que lleva (un decimal pasa a entero: azul).
      const c = g?.cables.find((k) => k.a.nodo === n.id);
      const t = c && resueltos?.cables.get(c.id)?.tipo;
      return G.terminalSelector(color(t === undefined ? "boolean" : esNumerico(t) ? "i32" : t));
    }
    case "event-timeout": return EV.timeoutTerminal();
    case "event-registration": return EV.dynamicTerminal();
    case "case-tunnel-out": {
      // Hueco si algún marco no lo cablea; con Use Default If Unwired, relleno y con un punto.
      const cableados = new Set(g?.cables.filter((k) => k.a.nodo === n.id).map((k) => k.a.puerto));
      const todos = (n.config?.marcos ?? 0) > 0 && Array.from({ length: n.config.marcos }, (_, i) => cableados.has(`x-${i}`)).every(Boolean);
      return G.tunel(color(resueltos?.salidas.get(`${n.id}.y`)), n.config?.["use-default"] ? "defecto" : todos ? "lleno" : "hueco");
    }
    case "shift-register-left": {
      const t = resueltos?.salidas.get(`${n.id}.value`);
      return G.registro("left", t ? color(t) : "#000", registerElements(n));
    }
    case "shift-register-right": {
      const t = resueltos?.salidas.get(`${n.id}.result`);
      return G.registro("right", t ? color(t) : "#000");
    }
    case "tunnel-out": return G.tunelDeSalida(color(resueltos?.salidas.get(`${n.id}.y`)), tunnelModeOf(n), isConditionalTunnel(n));
    default: {
      // Un túnel de bucle indexado: un corchete del color del tipo (array/tunel-for-indexado.png).
      const t = resueltos?.salidas.get(`${n.id}.y`);
      return G.tunel(color(t), "lleno", !!n.config?.indexado);
    }
  }
}

/** Expression Node: las celdas de los terminales, del color de su tipo, y la expresión en medio. */
function expresion(n, k, ctx, resueltos, edicion) {
  const M = MEDIDAS_EXPRESION;
  const tipo = resueltos?.salidas.get(`${n.id}.result`) ?? "number";
  const color = aspecto(tipo).color;
  const ed = edicion?.nodo === n.id ? edicion : null;
  const texto = esc(textoExpresion(n, edicion));
  const valor = ed ? (ed.todo ? `<span class="texto-elegido">${texto}</span>` : `<span>${texto}</span><span class="caret"></span>`) : `<span>${texto}</span>`;
  const flecha = (x0, x1) => `<polygon points="${f2(x0)},${f2(M.alto / 2 - 4)} ${f2(x1)},${f2(M.alto / 2)} ${f2(x0)},${f2(M.alto / 2 + 4)}" fill="${color}"/>`;
  const lados = `<svg class="expresion-lados" viewBox="0 0 ${f2(k.ancho)} ${f2(k.alto)}"><rect x="0" y="0" width="${M.lado}" height="${f2(k.alto)}" class="celda"/><rect x="${f2(k.ancho - M.lado)}" y="0" width="${M.lado}" height="${f2(k.alto)}" class="celda"/>${flecha(1.5, M.lado - 1.5)}${flecha(k.ancho - M.lado + 1.5, k.ancho - 1.5)}</svg>`;
  return `<div class="expresion${ed ? " editando" : ""}" style="padding:0 ${M.lado}px">${lados}<div class="texto-expresion">${valor}</div></div>`;
}

function compuesto(n, k, ctx) {
  const M = medidasCompuesto(n, ctx);
  const b = ctx.cat.bloque(n.tipo);
  const simbolo = b.modos ? b.modos[n.config?.mode ?? b.config.mode.value] : b.simbolo;
  const entradas = ctx.cat.puertos(n).in.length;
  const symbol = simbolo === undefined ? builtArrayBoxes(M, entradas) : `<text x="${f2(M.izquierda + M.derecha / 2)}" y="${f2(k.alto / 2)}">${esc(simbolo)}</text>`;
  let lineas = "";
  for (let i = 1; i < entradas; i++) lineas += `<line x1="0" y1="${f2(i * M.celda)}" x2="${f2(M.izquierda)}" y2="${f2(i * M.celda)}"/>`;
  return `<svg class="compuesto" viewBox="0 0 ${f2(k.ancho)} ${f2(k.alto)}"><rect x="0.5" y="0.5" width="${f2(k.ancho - 1)}" height="${f2(k.alto - 1)}"/><g class="celdas">${lineas}</g><line class="division" x1="${f2(M.izquierda)}" y1="0" x2="${f2(M.izquierda)}" y2="${f2(k.alto)}"/>${symbol}</svg>`;
}

/** Build Array has no symbol: a box for each input at the left and, at the right, the array they make (labview-captures/array-2d/buildarray-concat-icon-2d-2d.png). */
function builtArrayBoxes(M, rows) {
  const box = (x, y) => `<rect class="array-box" x="${f2(x)}" y="${f2(y)}" width="5" height="${f2(M.celda / 2)}"/>`;
  return Array.from({ length: rows }, (_, row) => (row + 0.25) * M.celda).map((y) => box(M.izquierda / 2 - 2.5, y) + box(M.izquierda + M.derecha / 2 - 5, y) + box(M.izquierda + M.derecha / 2, y)).join("");
}

/**
 * Visible Items ▸ Terminals: el nodo deja de enseñar su icono y enseña su
 * connector pane, cada terminal del color de su tipo —el de lo que le llega,
 * si está cableado— y con bordes negros. En Add, las entradas ocupan la mitad
 * izquierda del triángulo, una encima de otra, y la salida, la punta.
 */
function vistaTerminales(n, k, g, ctx, resueltos) {
  const [w, h] = [k.ancho, k.alto];
  const { in: ins, out: outs } = ctx.cat.puertos(n);
  const triangulo = TRIANGULOS.has(ctx.glifos.get(n.tipo));
  const corte = ins.length && outs.length ? w * 0.52 : ins.length ? w : 0;
  const forma = triangulo ? `0,0 ${f2(w)},${f2(h / 2)} 0,${f2(h)}` : `0,0 ${f2(w)},0 ${f2(w)},${f2(h)} 0,${f2(h)}`;
  const id = `recorte-${esc(n.id)}`;
  let regiones = "";
  let lineas = "";
  const ts = terminales(n, ctx);
  ins.forEach((p, i) => {
    const alto = h / ins.length;
    const tipo = tipoEntrada(n, ts.find((t) => t.puerto === p.name), g, resueltos);
    regiones += `<rect x="0" y="${f2(alto * i)}" width="${f2(corte)}" height="${f2(alto)}" fill="${aspecto(tipo ?? "number").color}"/>`;
    if (i) lineas += `<line x1="0" y1="${f2(alto * i)}" x2="${f2(corte)}" y2="${f2(alto * i)}"/>`;
  });
  outs.forEach((p, i) => {
    const alto = h / outs.length;
    const tipo = resueltos.salidas.get(`${n.id}.${p.name}`);
    regiones += `<rect x="${f2(corte)}" y="${f2(alto * i)}" width="${f2(w - corte)}" height="${f2(alto)}" fill="${aspecto(tipo ?? "number").color}"/>`;
    if (i) lineas += `<line x1="${f2(corte)}" y1="${f2(alto * i)}" x2="${f2(w)}" y2="${f2(alto * i)}"/>`;
  });
  if (ins.length && outs.length) lineas += `<line x1="${f2(corte)}" y1="0" x2="${f2(corte)}" y2="${f2(h)}"/>`;
  return `<svg class="vista-terminales" viewBox="0 0 ${f2(w)} ${f2(h)}"><defs><clipPath id="${id}"><polygon points="${forma}"/></clipPath></defs><g clip-path="url(#${id})">${regiones}<g class="divisiones">${lineas}</g></g><polygon class="contorno" points="${forma}"/></svg>`;
}

/** What a rectangle must touch to select a node: its box, and for a polymorphic node showing its selector, the ring too. */
function selectableBox(n, ctx, g) {
  const box = caja(n, ctx, undefined, g);
  if (!PolymorphicNodes.selectorShown(n, ctx.cat)) return box;
  const bounds = PolymorphicNodes.nodeBounds(n, ctx.cat, ctx.medir);
  return { x: box.x + bounds.x, y: box.y + bounds.y, ancho: bounds.ancho, alto: bounds.alto };
}

/** What of `box` is seen inside `inside`, when that cuts it. */
function seenPart(box, inside) {
  if (!inside) return box;
  const [x, y] = [Math.max(box.x, inside.x), Math.max(box.y, inside.y)];
  return { x, y, ancho: Math.min(box.x + box.ancho, inside.x + inside.ancho) - x, alto: Math.min(box.y + box.alto, inside.y + inside.alto) - y };
}

/** Los nodos que toca un rectángulo, para seleccionar arrastrando por el fondo. */
export function dentroDe(g0, ctx, r) {
  const g = visibles(g0);
  const [x0, x1] = [Math.min(r.x0, r.x1), Math.max(r.x0, r.x1)];
  const [y0, y1] = [Math.min(r.y0, r.y1), Math.max(r.y0, r.y1)];
  return g.nodos
    .filter((n) => {
      const whole = selectableBox(n, ctx, g0);
      const k = seenPart(whole, clippedTo(g, n, whole, ctx));
      // Una estructura se elige rodeándola entera: tocar su interior es seleccionar lo que hay dentro.
      if (esEstructura(n, ctx) || RV.isContextRegion(n)) return k.x >= x0 && k.x + k.ancho <= x1 && k.y >= y0 && k.y + k.alto <= y1;
      return k.x < x1 && k.x + k.ancho > x0 && k.y < y1 && k.y + k.alto > y0;
    })
    .map((n) => n.id);
}

/** El menú de clic derecho de cada clase de nodo, en el inventario. */
export function menuDe(n, puerto, g, onElement = false, cat = undefined) {
  // A Cluster Constant's frame and each of its elements have a menu of their own (cluster-constant-menus.mjs).
  if (isElementNode(n)) return ELEMENT_MENU;
  if (isClusterConstant(n)) return FRAME_MENU;
  // Un túnel de entrada de un Case tiene otro menú que el de un bucle (case-menu-tunel-entrada.png).
  if (n.tipo === "tunnel-in" && Gr.hasExclusiveFrames(g?.nodos.find((k) => k.id === n.dentro))) return "context.case-tunnel-input";
  if (isFreeLabel(n)) return FL.DIAGRAM_MENU_ROOT;
  if (RV.isContextRegion(n)) return RV.MENU_ROOT;
  if (FV.isFormulaNode(n)) return FE.menuRoot({ port: puerto });
  if (ER.isErrorRing(n) && !puerto) return ER.ERROR_RING_MENU;
  const arrayMenu = cat && MN.menuRoot(n, puerto, cat);
  if (arrayMenu) return arrayMenu;
  if (n.tipo in MENU_ESTRUCTURA) return MENU_ESTRUCTURA[n.tipo];
  if (PolymorphicNodes.isPolymorphicNode(n)) return PolymorphicNodes.MENU_ROOT;
  if (isSubOVI(n)) return "context.subvi";
  if (OviReferenceMenus.MENU_ROOTS[n.tipo]) return OviReferenceMenus.MENU_ROOTS[n.tipo];
  // An Express OVI has one menu for every one (DT-069 §6); its terminals keep the function's.
  if (!puerto && cat && ExpressNodes.isExpressNode(n, cat)) return ExpressNodes.isIconView(n) ? ExpressNodes.EXPRESS_ICON_MENU : ExpressNodes.EXPRESS_MENU;
  // An enum has its own menus, measured with the panel control, the indicator and the
  // constant (DT-049); the diagram terminal of a panel enum uses the same rows.
  if (esEnum(n.config?.type) && (n.tipo === "control" || n.tipo === "indicator")) return n.tipo === "control" ? "context.enum-control" : "context.enum-indicator";
  if (n.tipo === "enum-const") return "context.enum-constant";
  // A Ring Constant's, measured (reports/2026-11-15-rings.md §3).
  if (isRingConstant(n)) return ringMenuRoot(n);
  // The menus of a VISA resource name, measured (reports/2026-10-26-visa-resource-name-look.md Q5).
  if (n.tipo === "visa-resource-constant") return "context.visa-constant";
  if (n.tipo === "visa-control") return "context.visa-control-terminal";
  if (n.tipo === "visa-indicator") return "context.visa-indicator-terminal";
  // The menus of a DAQ name: the constant's was measured (reports/2026-11-06-daqmx-types.md, "Dropdowns, menus"); the terminals' follow the VISA ones (unverified).
  if (n.tipo === "daq-name-constant") return "context.daq-name-constant";
  if (n.tipo === "daq-name-control") return "context.daq-name-control-terminal";
  if (n.tipo === "daq-name-indicator") return "context.daq-name-indicator-terminal";
  // The menus of a path, measured (reports/2026-10-26-path-type.md §2). The Not A Path Constant's was not read: it has the Empty one's rows.
  if (isPathTerminal(n)) return "context.path-control-terminal";
  if (CONSTANTES[n.tipo]?.path) return `context.${n.tipo}`;
  // The menu of a variant's terminals was not read; the constant's was (reports/2026-12-24-variant-look-diagram.md Q7).
  if (isVariantTerminal(n)) return null;
  if (CONSTANTES[n.tipo]?.variant) return "context.variant-constant";
  if (CONSTANTES[n.tipo]?.collection) return `context.${n.tipo}`;
  if (isCollectionObject(n)) return COLLECTION_TERMINAL_MENU;
  if (isListPanelObject(n)) return LIST_TERMINAL_MENU;
  if (isTab(n)) return TAB_TERMINAL_MENU;
  if (n.tipo === "control") return "context.numeric-control";
  if (n.tipo === "bool-control") return "context.boolean-control-terminal";
  if (n.tipo === "bool-const") return "context.boolean-constant";
  // The String Constant and the terminals of a string control and indicator (reports/2026-11-27-string-menus.md); the
  // fixed string constants' menus were not captured.
  if (SM.diagramMenuRoot(n)) return SM.diagramMenuRoot(n);
  if (CONSTANTES[n.tipo]?.cadena) return null;
  if (n.tipo === "indicator") return "context.numeric-indicator";
  // The menu of the array constant (labview-captures/array-2d/constant-2d-menu-index.png and constant-2d-menu-shell.png).
  // The element of a typed array constant has its own menu; the index and the margin of the shell keep the array's.
  if (n.tipo === "arr-const") return (onElement && elementMenuRoot(n)) || "context.array-constant";
  // The terminal of a panel array has one menu whose rows follow its element (reports/2026-10-23-array-terminal-menu.md).
  if (n.tipo === "arr-control" || n.tipo === "arr-indicator") return PANEL_ARRAY_TERMINAL_MENU;
  // The right-click menu of the terminal of a graph was not captured.
  if (GRAPH_KINDS.includes(n.tipo)) return null;
  if (UN.isByName(n)) return UN.rowHasName(n, UN.rowOfPort(puerto)) ? UN.ROW_MENU : UN.BODY_MENU;
  if (BN.isBundleNode(n)) return BM.menuRoot(n, puerto);
  // The VISA functions: the menu of the resource name terminal and the one of the rest of the node (reports/2026-10-26-visa-nodes.md Q4, visa-resource-name-look.md Q5).
  if (VN.isVisaNode(n)) return puerto === VN.RESOURCE_PORT ? VN.RESOURCE_TERMINAL_MENU : VN.BODY_MENU;
  // The Property Node: one menu for its header and its rows, the rows of a row shown only on a row (DT-072 §7).
  if (PN.isPropertyNode(n)) return PN.menuRoot(n);
  if (Invoke.isInvokeNode(n)) return "context.invoke-node";
  // The Call Library Function Node has one menu for the whole node (reports/2026-11-06-clfn.md "Right-click"), and a parameter's
  // terminal has its own (reports/2026-11-15-daqname-menus.md Q4).
  if (CL.isCallLibraryNode(n)) return CLT.isParameterPort(puerto) ? CLT.TERMINAL_MENU_ROOT : CL.MENU_ROOT;
  // The Feedback Node has one menu for the whole node and its terminals (reports/2026-11-26-feedback-node-behavior.md Q10).
  if (FB.isFeedbackNode(n)) return FB.MENU_ROOT;
  if (LV.isLocalVariable(n)) return LV.MENU_ROOT;
  if (GV.isGlobalVariable(n)) return GV.MENU_ROOT;
  // The control reference constant (reports/2026-11-03-control-references.md Q3).
  if (CR.isControlReference(n)) return "context.control-reference";
  // The OVI Server Reference constant (reports/2026-11-14-vi-server-reference.md "Menu").
  if (VSR.isOviServerReference(n)) return VSR.MENU_ROOT;
  // Write to and Read from Text File have a menu of their own, with Convert EOL and Read Lines (file-io-behavior.md §2, §3); the other file functions' menus were not read.
  if (FileNodes.MENU_ROOTS[n.tipo]) return FileNodes.MENU_ROOTS[n.tipo];
  if (n.tipo === "format-into-string") return "context.format-into-string";
  if (n.tipo === "scan-from-string") return puerto && /^(default|output)-\d+$/.test(puerto) ? "context.scan-from-string-parameter" : "context.scan-from-string";
  if (n.tipo === "compound-arithmetic") return puerto?.startsWith("value-") ? "context.compound-arithmetic-input" : "context.compound-arithmetic";
  if (n.tipo in MENU_COMPARISON) return MENU_COMPARISON[n.tipo];
  return CONSTANTES[n.tipo]?.editable ? "context.numeric-constant" : CONSTANTES[n.tipo] ? null : "context.function";
}

/** Of a map and of a set, as a map indicator's was read (reports/2026-12-31-collections-look.md §6). */
export const COLLECTION_TERMINAL_MENU = "context.collection-terminal";
export const PANEL_ARRAY_TERMINAL_MENU = "context.panel-array-terminal";

/** The type tag of a compact array terminal whose element is not numeric: the scalar terminals' tags, unverified for arrays. */
const COMPACT_ARRAY_TAGS = { string: "abc", boolean: "TF", [VARIANT]: "var" };
/** What the icon view of an array's terminal says when the type's name does not fit its tab: ours, LabVIEW's is not measured. */
const ICON_ARRAY_TAGS = { [VARIANT]: "var" };

/** The frame of an empty array's terminal is black (terminalArrayIndefinido); its compact view keeps it: unverified. */
const COLOR_UNDEFINED_ARRAY = "#000000";

/** El menú de clic derecho del borde de cada estructura y de cada nodo de su borde (labview-captures/structures/menu-*.png). */
const MENU_ESTRUCTURA = {
  "while-loop": "context.while-loop",
  "for-loop": "context.for-loop",
  "loop-iteration": "context.loop-iteration",
  "loop-condition": "context.loop-condition",
  "loop-count": "context.loop-count",
  "tunnel-in": "context.loop-tunnel-input",
  "tunnel-out": "context.loop-tunnel-output",
  "shift-register-left": "context.shift-register",
  "shift-register-right": "context.shift-register",
  "case-structure": "context.case-structure",
  "flat-sequence": "context.flat-sequence",
  "stacked-sequence": "context.stacked-sequence",
  "case-selector": "context.case-selector",
  "event-structure": "context.event-structure",
  "event-timeout": "context.event-timeout",
  "event-registration": "context.dynamic-event-terminal",
  "event-data-node": "context.event-data-node",
  "case-tunnel-out": "context.case-tunnel-output",
  ...DM.MENU_ROOTS,
};

/** El menú de las funciones de Comparison: la familia de Equal? tiene Comparison Mode; las de comparar con 0, no. */
const MENU_COMPARISON = {
  ...Object.fromEntries(["equal", "not-equal", "greater", "less", "greater-or-equal", "less-or-equal"].map((b) => [b, "context.comparison-function"])),
  ...Object.fromEntries(["equal-to-0", "not-equal-to-0", "greater-than-0", "less-than-0", "greater-or-equal-to-0", "less-or-equal-to-0", "not-a-number-path-refnum"].map((b) => [b, "context.comparison-with-zero"])),
  select: "context.select",
  "max-and-min": "context.max-and-min",
  "in-range-and-coerce": "context.in-range-and-coerce",
};

/** Filas que en LabVIEW abren un submenú aunque su contenido no esté declarado. Es disposición. */
const CON_SUBMENU = ["visible-items", "find", "palette", "numeric-palette", "boolean-palette", "array-palette", "comparison-palette", "replace-comparison", "create", "replace", "change-to-shared-variable-node", "change-mode", "data-operations", "advanced", "representation", "mechanical-action", "structures-palette", "patterns", "linked-input-tunnel", "string-palette", "dialog-and-user-interface-palette", "select-item", "visa-palette", "libraries-executables-palette", "property-for-class", "method-for-class", "application-control-palette", "file-i-o-palette", "synchronous-io-mode", "property-for-instr-class", "method-for-instr-class", "type-palette", "cluster-type-palette", "cluster-class-and-variant-palette", "swap-diagram-with-case", "shift-diagram-to-case", "radix",
  // The graphs (labview-captures/graphs/): rows whose submenus are not declared yet.
  "marker-spacing", "style", "property-node", "invoke-node", "run-time-shortcut-menu", "enabled-state", "update-mode", "export", "x-scale", "y-scale", "common-plots", "color", "line-style", "line-width", "bar-plots", "fill-base-line", "interpolation", "point-style",
  // The Getting Started window's menus (labview-captures/getting-started/).
  "instrumentation", "real-time-module", "merge", "security", "source-control", "vi-analyzer", "import", "shared-variable", "control-and-simulation", "hobbyist", "recent-projects", "recent-files"];

/**
 * El submenú Representation no es una lista: es una rejilla de iconos de 4
 * columnas, a 48 px de paso, con cajas de 32 px (numeric-menu-constante-
 * representacion.png, a escala 1:1). `izquierda` y `arriba` cuentan desde el
 * borde del submenú.
 */
export const MEDIDAS_REJILLA = { columnas: 4, paso: 48, caja: 32, izquierda: 10, arriba: 25, ancho: 206, alto: 220 };

/**
 * Mechanical Action, de front-panel/boolean-menu-mechanical-action.png: otra
 * rejilla de iconos, de 3 columnas y 2 filas, con el nombre de la acción en la
 * franja de arriba al pasar el ratón.
 */
export const MEDIDAS_REJILLA_MECANICA = { columnas: 3, paso: 48, caja: 32, izquierda: 9, arriba: 24, ancho: 156, alto: 123 };

/**
 * Patterns of the connector pane, from connector-menu-patterns.png at 1:1: 6
 * columns of 32 px boxes every 48 px, 9 px from the border on the left and the
 * top, background #f8f8f8, 302 × 301 px with the border. The thumbnails have no
 * name: what a greyed one says is its explanation, on hover (editor-window.mjs).
 */
export const MEDIDAS_REJILLA_PATRONES = { columnas: 6, paso: 48, caja: 32, izquierda: 9, arriba: 9, ancho: 302, alto: 301, sinNombre: true };

/** Los submenús que son una rejilla de iconos: sus medidas y sus iconos, por el último segmento de su id. */
const REJILLAS_MENU = {
  representation: { medidas: MEDIDAS_REJILLA, iconos: G.REPRESENTACIONES },
  "mechanical-action": { medidas: MEDIDAS_REJILLA_MECANICA, iconos: G.ACCIONES_MECANICAS },
  patterns: { medidas: MEDIDAS_REJILLA_PATRONES, iconos: G.PATRONES_CONECTOR },
};

/** Without the size of the window, a menu opens where it was asked for. */
const NO_LIMITS = { width: Infinity, height: Infinity };

/**
 * How a menu of `height` px fits a window `limit` px tall: one that fits shows whole; a taller one shows the window's
 * height (`visible`) from `offset`, which goes from 0 to `max`.
 */
export function menuScroll(height, limit, wanted = 0) {
  if (!(height > limit)) return { offset: 0 };
  const max = Math.ceil(height - limit);
  return { offset: Math.min(max, Math.max(0, wanted)), max, visible: limit };
}

/** The arrows over the edges of a menu that goes on beyond them, as the system's menus have: with none, its last rows looked lost. */
function scrollArrows({ offset, max }) {
  if (max === undefined) return "";
  const arrow = (side, points) => `<div class="menu-scroll-arrow ${side}"><svg viewBox="0 0 8 5" width="8" height="5" aria-hidden="true"><polygon points="${points}" fill="currentColor"/></svg></div>`;
  return (offset > 0 ? arrow("up", "0,5 8,5 4,0") : "") + (offset < max ? arrow("down", "0,0 8,0 4,5") : "");
}

/**
 * Room LabVIEW leaves between a menu that was moved and the edge it would have crossed
 * (reports/2026-10-15-editor-wide.md Q2): 2 px at the bottom of the screen and between a menu flipped
 * to the left and the click; a grid of icons, as Numeric Palette ▸, keeps 6 px at the bottom.
 */
const MENU_EDGE_GAP = 2;
const GRID_EDGE_GAP = 6;

/**
 * The top of a box of `height` that starts at `top`, moved up to end `gap` px above `limit` when it does not fit, never
 * above `floor`. A window with a bar of its own across the top of the page (the Project Explorer's menu bar) passes the
 * bar's height as `limits.top`; the OVI windows pass none and the floor is 0.
 */
const shiftedUp = (top, height, limit, gap, floor = 0) => (top + height > limit ? Math.max(floor, limit - height - gap) : top);

/**
 * Where a right-click menu of `size` opens for a click at `click`, inside a window of `limits`, as LabVIEW
 * does at the edges of the screen (reports/2026-10-15-editor-wide.md Q2): one that does not fit below is
 * moved up until its bottom is 2 px above the edge (it does not open upward from the click), and one that
 * does not fit on the right opens to the left of the click, its right edge 2 px before it. LabVIEW's menus
 * can leave the OVI window and only stop at the screen; Solder's are drawn in the window, which stands for
 * the screen.
 */
export function placeMenu(click, size, limits) {
  const x = click.x + size.width > limits.width ? Math.max(0, click.x - size.width - MENU_EDGE_GAP) : click.x;
  return { x, y: shiftedUp(click.y, size.height, limits.height, MENU_EDGE_GAP, limits.top) };
}

/**
 * Where a submenu of `size` opens beside the menu `parent` (its `x`, `width`, and the `y` of the row that
 * opens it): on the right, overlapping the menu by `solape`, or on the left with the same overlap when it does
 * not fit; moved up like a menu when it does not fit below (reports/2026-10-15-editor-wide.md Q2).
 */
export function placeSubmenu(parent, size, limits, grid = false) {
  const right = parent.x + parent.width - MEDIDAS_MENU.solape;
  const x = right + size.width > limits.width ? Math.max(0, parent.x - size.width + MEDIDAS_MENU.solape) : right;
  return { x, y: shiftedUp(parent.y, size.height, limits.height, grid ? GRID_EDGE_GAP : MENU_EDGE_GAP, limits.top) };
}

/** El ancho de un texto de menú, a falta de medirlo en pantalla (la ventana pasa el suyo). */
const anchoMenuAproximado = (t) => [...t].reduce((s, c) => s + (/[A-Z]/.test(c) ? 7.3 : /[il.,' ]/.test(c) ? 3.1 : 6.1), 0);

/**
 * Un menú de clic derecho y, si hay uno abierto, su submenú. `menu`:
 * `{ raiz, x, y, abierto }`, en coordenadas de la ventana; `marcados`, los
 * ids que llevan la marca de activado. `limites`, the size of the window: a menu that does not fit
 * is moved to stay inside it (`placeMenu`, `placeSubmenu`); `limites.top`, when given, is the height of a bar across the
 * top of the window that no menu may start above: a menu that does not fit below it keeps its top there and scrolls.
 */
export function menuContextual(inv, menu, marcados = new Set(), medir = anchoMenuAproximado, variante = {}, limites = NO_LIMITS) {
  const M = MEDIDAS_MENU;
  // Los menús de la barra llevan sus atajos en una segunda columna, como en
  // front-panel/menu-file.png: tras el texto más largo, y a 18 px del borde.
  // Algunos menús cambian de filas y de nombres según el estado (el Case: booleano o numérico, qué marco se ve).
  // Rows can also be greyed by context (`desactivados`, as Remove Dimension on a 1D array) or stand for a hole
  // that explains a limit of Solder (`redirigidos`: the row id to the inventory entry it explains).
  // `submenus`: the rows of a submenu that the diagram decides, as the names of the cluster in Unbundle By Name's Select Item.
  // `conFlecha`: rows that show the submenu arrow though their contents are not declared (the Project Explorer's menus, whose
  // submenus LabVIEW has and Solder has not measured yet).
  const { ocultos = new Set(), rotulos = new Map(), desactivados = new Set(), redirigidos = new Map(), mostrados = new Set(), submenus = new Map(), conFlecha = new Set() } = variante;
  // Disable Breakpoint only exists in the menu of something that has a breakpoint (debugging/debug-view.mjs `menuVariants`).
  const { separadores = new Map() } = variante;
  const separadoEn = (e) => separadores.get(e.id) ?? !!e.separado;
  const hijos = (padre) => (submenus.get(padre) ?? inv.hijos(padre)).filter((e) => !ocultos.has(e.id) && (ultimo(e.id) !== "disable-breakpoint" || mostrados.has(e.id)));
  const rotuloDe = (e) => rotulos.get(e.id) ?? e.etiqueta;
  const anchoAtajos = (padre) => Math.max(0, ...hijos(padre).map((e) => (e.atajo ? medir(e.atajo) : 0)));
  const anchoTextos = (padre) => Math.max(0, ...hijos(padre).map((e) => medir(rotuloDe(e))));
  const anchoDe = (padre) => {
    const atajos = anchoAtajos(padre);
    return M.texto + anchoTextos(padre) + (atajos ? M.antesAtajo + atajos + M.trasAtajo : M.derecha);
  };
  const rejilla = (padre, x, y) => {
    const { medidas: R, iconos } = REJILLAS_MENU[ultimo(padre)];
    const celdas = inv
      .hijos(padre)
      .map((e, i) => {
        const [fila, col] = [Math.floor(i / R.columnas), i % R.columnas];
        const clases = `item-menu celda-rep${R.sinNombre ? " celda-patron" : ""}${esHueco(e) ? " hueco" : ""}${marcados.has(e.id) ? " marcado" : ""}`;
        // Al pasar el ratón, el nombre sale en la franja de arriba, centrado en el submenú (CSS, con estas variables).
        const nombre = R.sinNombre ? "" : `<span class="nombre-celda" style="left:${px(-(R.izquierda + col * R.paso))};top:${px(-(R.arriba + fila * R.paso) + 3)};width:${px(R.ancho)}">${esc(e.etiqueta)}</span>`;
        return `<div class="${clases}" data-id="${esc(e.id)}" style="left:${px(R.izquierda + col * R.paso)};top:${px(R.arriba + fila * R.paso)}">${iconos[ultimo(e.id)] ?? ""}${nombre}</div>`;
      })
      .join("");
    return `<div class="menu-contextual rejilla" data-menu="${esc(padre)}" style="left:${px(x)};top:${px(y)};width:${px(R.ancho)};height:${px(R.alto)}">${celdas}</div>`;
  };
  // The size of a menu, known before it is drawn so that it can be placed inside the window.
  const altoDe = (padre) => hijos(padre).reduce((alto, e) => alto + (separadoEn(e) ? M.separador : 0) + M.fila, 2 * M.arriba);
  const tamanoDe = (padre) => (ultimo(padre) in REJILLAS_MENU ? { width: REJILLAS_MENU[ultimo(padre)].medidas.ancho, height: REJILLAS_MENU[ultimo(padre)].medidas.alto } : { width: anchoDe(padre), height: altoDe(padre) });
  const lista = (padre, x, y) => {
    if (ultimo(padre) in REJILLAS_MENU) return rejilla(padre, x, y);
    const ancho = anchoDe(padre);
    // A menu taller than the window shows what fits and scrolls (Create ▸ Property Node ▸ is ~1000 px in LabVIEW,
    // which scrolls it, reports/2026-10-30-panel-property-node.md Q1); `menu.desplazados` keeps each menu's offset.
    const scroll = menuScroll(altoDe(padre), limites.height - (limites.top ?? 0), menu.desplazados?.[padre]);
    let top = M.arriba - scroll.offset;
    let filas = "";
    let sub = "";
    for (const e of hijos(padre)) {
      if (separadoEn(e)) {
        filas += `<div class="separador-menu" style="top:${px(top + M.separador / 2 - 0.5)}"></div>`;
        top += M.separador;
      }
      // A row that opens a window ends in "..." and has no arrow, though it shares its name with a submenu (the enum's Select Item... and Unbundle By Name's Select Item ▸).
      const conSub = inv.tieneContenido(e.id) || submenus.has(e.id) || conFlecha.has(e.id) || (CON_SUBMENU.includes(ultimo(e.id)) && !e.etiqueta.endsWith("..."));
      // An open submenu stays open while one of its own submenus is (menu.abierto is the deepest one).
      const abierto = menu.abierto === e.id || !!menu.abierto?.startsWith(`${e.id}.`);
      const hueco = esHueco(e) || redirigidos.has(e.id);
      const clases = `item-menu${hueco ? " hueco" : ""}${desactivados.has(e.id) ? " desactivado" : ""}${abierto ? " activo" : ""}${marcados.has(e.id) ? " marcado" : ""}`;
      const flecha = conSub ? `<span class="flecha-menu" style="right:${px(M.flecha)}">${G.FLECHA_CATEGORIA}</span>` : "";
      const atajo = e.atajo ? `<span class="atajo-menu" style="left:${px(M.texto + anchoTextos(padre) + M.antesAtajo)}">${esc(e.atajo)}</span>` : "";
      // A row that explains itself with another entry keeps its own id for hovering (`data-row`).
      const rowId = redirigidos.has(e.id) ? ` data-row="${esc(e.id)}"` : "";
      filas += `<div class="${clases}" data-id="${esc(redirigidos.get(e.id) ?? e.id)}"${rowId} style="top:${px(top)};height:${px(M.fila)}"><span class="texto-menu" style="left:${px(M.texto)}">${esc(rotuloDe(e))}</span>${atajo}${flecha}</div>`;
      if (abierto && (inv.tieneContenido(e.id) || submenus.has(e.id))) {
        const place = placeSubmenu({ x, y: y + top - M.arriba, width: ancho }, tamanoDe(e.id), limites, ultimo(e.id) in REJILLAS_MENU);
        sub = lista(e.id, place.x, place.y);
      }
      top += M.fila;
    }
    const height = scroll.visible ?? top + M.arriba;
    const scrolling = scroll.visible === undefined ? "" : ` data-scroll-max="${scroll.max}" data-scroll="${scroll.offset}"`;
    return `<div class="menu-contextual${scrolling ? " desplazable" : ""}" data-menu="${esc(padre)}"${scrolling} style="left:${px(x)};top:${px(y)};width:${px(ancho)};height:${px(height)}">${filas}${scrollArrows(scroll)}</div>${sub}`;
  };
  const place = placeMenu({ x: menu.x, y: menu.y }, tamanoDe(menu.raiz), limites);
  return lista(menu.raiz, place.x, place.y);
}
