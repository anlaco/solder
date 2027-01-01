// The Front Panel: the OVI's controls and indicators, how they are drawn and what
// each click, move and key does.
//
// Pure functions, like diagram-editing.mjs, over the same graph: a control is a
// node with a position on the panel (`panel`) and on the diagram (`x`, `y`), so
// placing it here places its terminal there (spec/05 rule 38) and deleting it
// here deletes it there, with its wires (rule 39). What is cloned comes from the
// video labview-captures/front-panel/numeric-colocar-etiquetas.mp4 and from
// front-panel/numeric-panel.png; measurements are in video pixels, which are
// screen pixels at 150 %, divided by 1.5.
//
// The state:
//   g          the graph (core/model/graph.ts), the same one the diagram edits
//   seleccion  ids of nodes and of labels ("n3#etiqueta")
//   accion     what is half done:
//     { tipo: "colocar", bloque, x, y, arrastrado }   a control picked from the palette
//     { tipo: "mover", x, y, nodo, movido }            dragging the selection; `nodo`, the object pressed
//     { tipo: "etiqueta", nodo, x, y }                 dragging a label on its own
//     { tipo: "rectangulo", x0, y0, x1, y1, base }     selecting by dragging over the background
//   edicion    { nodo, etiqueta: true, texto, todo } while typing into a label,
//              or { nodo, valor: true, texto, todo } into a control's box
//   lista      { nodo, x, y } the list of items of a ring, open in operate mode (panel-rings.mjs)
//   menu       { raiz, nodo, x, y, abierto } the right-click menu of a boolean control
//              (handled with the same functions as the diagram's: diagram-editing.mjs)

import { elementValueIn } from "../../../core/model/cluster-values.ts";
import * as CV from "../../../core/model/control-values.ts";
import * as Et from "../common/labels.mjs";
import * as FL from "../common/free-labels.mjs";
import { FREE_LABEL, isFreeLabel } from "../../../core/model/free-label.ts";
import { BOOLEANOS } from "../common/glyphs.mjs";
import { isUndefinedArray } from "../../../core/model/types.ts";
import { hasPageOfItsOwn, refnumPageSize, refnumPanelPage } from "../common/refnum-glyphs.ts";
import { ringItems } from "../../../core/model/ring.ts";
import { arrowRingValue, isPanelRing, ringMenuRoot, shownRingText, withPickedRingItem } from "../common/ring-editing.mjs";
import { ringLabel, ringListHtml, ringMeasures } from "./panel-rings.mjs";
import { daqNameText, isDaqName } from "../../../core/model/daq-name.ts";
import { daqNamePanelMenuRoot, isDaqNamePanelObject } from "../common/daq-name-menus.mjs";
import { controlForElement, elementMenuRoot, emptyArrayAgain, isEmptyArrayShell, panelArrayFromElement, typeEmptyArray } from "../common/array-typing.mjs";
import * as Gr from "../../../core/model/graph.ts";
import { withLabelText } from "../block-diagram/local-variable-geometry.mjs";
import { setClusterElements } from "../../../core/model/user-cluster.ts";
import { REPEATED_PASTE_STEP } from "../common/paste-memory.mjs";
import { duplicated } from "./cluster-element-clipboard.mjs";
import * as TSD from "./time-stamp-dialog.mjs";
import { timeStampFromText, timeStampText } from "../common/time-stamp-text.mjs";
import { EMPTY_PATH, hostPathRules, isNotAPath, pathFromText, pathToText } from "../../../core/model/paths.ts";
import { abbreviatePath } from "../common/path-text.mjs";
import { PATH, TIME_STAMP, VARIANT, convertirValor, elementoPorDefecto, esEnum, formatear, isCollection, isMap, leerElemento, leerNumero, representacion, steppedValue } from "../../../core/model/types.ts";
import { isWideInteger } from "../../../core/model/wide-integers.ts";
import { GRAPH_MEASURES, LABEL_PLACEMENT, graphSvg } from "./graph-view.mjs";
import { CLUSTER_MEASURES, interiorBox, isUserCluster, selectsLockedElement, shellBox, withShellBox } from "./cluster-panel.mjs";
import { clusterTaking, createdInCluster, graftedOnto, movedWithTheirElements, settleDrop, topLevelOf, withDescendants, withShellAndElements } from "./cluster-elements.mjs";
import { clipPathOf, handlesHost } from "./cluster-element-view.mjs";
import { clusterObject } from "./cluster-view.mjs";
import { CLUSTER_MENU_ROOT } from "./cluster-menus.mjs";
import * as HC from "./html-controls.mjs";
import * as SM from "../block-diagram/string-menus.mjs";
import * as VM from "./variant-menus.mjs";
import * as COL from "./collection-panel.ts";
import * as COM from "./collection-menus.ts";
import * as LP from "./list-panel.ts";
import * as LE from "./list-editing.ts";
import * as LM from "./list-menus.ts";
import * as LO from "./list-operation.ts";
import * as TP from "./tab-panel.ts";
import { withPageNamed } from "../../../core/model/tab-control.ts";
import * as TM from "./tab-menus.ts";
import { isCollectionObject, typeGivenBy, typeOf as collectionTypeOf, typedCollection } from "../common/collection-typing.ts";
import { valueText } from "../common/value-text.ts";
import { variantLines } from "./variant-text.mjs";
import { shownText, typedValue } from "../../../core/model/backslash-codes.ts";
import { controlHandlesHtml, isTall, resizeRule, sizedBox, stretchedControl } from "./control-resize.mjs";
import { DISABLED, disabledOf, isVisible } from "./panel-properties.mjs";
import { isGraph, labelShown, wireTypeOf } from "./graph-state.mjs";
import { cellAddress, dimensionsOfNode, firstShown, indexSetting, isDefined, parseCellAddress, readCell, valueFitsDimensions, visibleGrid, visibleSetting, writeCell } from "../common/array-grid.mjs";

export const inicial = (g = Gr.nuevo()) => ({ g, seleccion: [], accion: null, edicion: null, menu: null });

/**
 * Los controles del panel que hay hechos, por bloque: la etiqueta con que
 * nacen y si llevan incrementador. LabVIEW llama «Numeric» a los dos.
 */
export const CONTROLES = {
  control: { etiqueta: "Numeric", incrementador: true },
  indicator: { etiqueta: "Numeric", incrementador: false },
  "bool-control": { etiqueta: "Boolean", incrementador: false, booleano: true },
  "bool-indicator": { etiqueta: "Boolean", incrementador: false, booleano: true },
  // Un control o indicador de cadena: LabVIEW llama «String» a los dos (labview-captures/string/).
  "str-control": { etiqueta: "String", incrementador: false, cadena: true },
  "str-indicator": { etiqueta: "String", incrementador: false, cadena: true },
  // A VISA resource name: a one-line text with its resource string, labelled as LabVIEW does (labview-captures/visa/resource-name-p0.png).
  "visa-control": { etiqueta: "VISA resource name", incrementador: false, cadena: true, visa: true },
  "visa-indicator": { etiqueta: "VISA resource name", incrementador: false, cadena: true, visa: true },
  // A DAQ name of any kind (DT-076 §5): a VISA resource name's picture and text, wider, with the label of its kind (`etiquetaNueva`).
  "daq-name-control": { etiqueta: "DAQ Task Name", incrementador: false, cadena: true, visa: true, daq: true },
  "daq-name-indicator": { etiqueta: "DAQ Task Name", incrementador: false, cadena: true, visa: true, daq: true },
  // A path: File Path Control and Indicator. LabVIEW's default label is unverified ("Path" is the word on its terminal).
  "path-control": { etiqueta: "Path", incrementador: false, path: true },
  "path-indicator": { etiqueta: "Path", incrementador: false, path: true },
  // A control refnum: a page that shows no value (reports/2026-11-03-control-references.md Q2). Made from a terminal it
  // takes the terminal's label; the palette's own label is unverified.
  "refnum-control": { etiqueta: "Control Refnum", incrementador: false, refnum: true },
  "refnum-indicator": { etiqueta: "Control Refnum", incrementador: false, refnum: true },
  // A variant (reports/2026-12-24-variant-look-panel.md Q2): LabVIEW calls both "Variant".
  // A time stamp (reports/2026-12-25-time-and-compare.md §2): two lines, with arrows and the calendar button on a control.
  "time-stamp-control": { etiqueta: "Time Stamp", incrementador: true, timeStamp: true },
  "time-stamp-indicator": { etiqueta: "Time Stamp", incrementador: false, timeStamp: true },
  "variant-control": { etiqueta: "Variant", incrementador: false, isVariant: true },
  "variant-indicator": { etiqueta: "Variant", incrementador: false, isVariant: true },
  // A map and a set (reports/2026-12-31-collections-panel.md §1): what they hold is shown and never typed.
  "map-control": { etiqueta: "Map", incrementador: false, collection: true },
  "map-indicator": { etiqueta: "Map", incrementador: false, collection: true },
  "set-control": { etiqueta: "Set", incrementador: false, collection: true },
  "set-indicator": { etiqueta: "Set", incrementador: false, collection: true },
  // The lists and the table (reports/2026-12-31-panel-lists.md, part 1): LabVIEW calls a new Table "Table Control".
  "listbox-control": { etiqueta: "Listbox", incrementador: false, list: "listbox" },
  "listbox-indicator": { etiqueta: "Listbox", incrementador: false, list: "listbox" },
  "multicolumn-listbox-control": { etiqueta: "Multicolumn Listbox", incrementador: false, list: "multicolumn-listbox" },
  "multicolumn-listbox-indicator": { etiqueta: "Multicolumn Listbox", incrementador: false, list: "multicolumn-listbox" },
  "tree-control": { etiqueta: "Tree", incrementador: false, list: "tree" },
  "tree-indicator": { etiqueta: "Tree", incrementador: false, list: "tree" },
  "table-control": { etiqueta: "Table Control", incrementador: false, list: "table" },
  "table-indicator": { etiqueta: "Table Control", incrementador: false, list: "table" },
  // A Tab Control (DT-188), whose pages hold other objects.
  "tab-control": { etiqueta: "Tab Control", incrementador: false, tab: true },
  "tab-indicator": { etiqueta: "Tab Control", incrementador: false, tab: true },
  // A cluster: the error ones (Error In and Error Out, told apart by `config.style`) and a user's (DT-095), which has `config.elements`.
  "cluster-control": { etiqueta: "Cluster", incrementador: false, cluster: true },
  "cluster-indicator": { etiqueta: "Cluster", incrementador: false, cluster: true },
  // Un array de una dimensión: el índice y la caja de sus elementos (labview-captures/array/panel-array-1a1.png).
  "arr-control": { etiqueta: "Array", incrementador: false, array: true, control: true },
  "arr-indicator": { etiqueta: "Array", incrementador: false, array: true, control: false },
  // The graphs of Controls ▸ Modern ▸ Graph: indicators, labelled as LabVIEW does (labview-captures/graphs/03-three-fresh-panel.png).
  "waveform-chart": { etiqueta: "Waveform Chart", incrementador: false, grafico: true },
  "waveform-graph": { etiqueta: "Waveform Graph", incrementador: false, grafico: true },
  "xy-graph": { etiqueta: "XY Graph", incrementador: false, grafico: true },
};

/**
 * A panel array, measured at 1:1 in labview-captures/array/panel-array-1a1.png: the index column is 41 px wide and the
 * box of the elements starts 3 px below the top of the object. The sizes of each element are those of a 2D array's
 * cells (MEDIDAS_ARRAY_PANEL_2D); a one-dimensional array has its own (PANEL_ARRAY_1D).
 */
export const MEDIDAS_ARRAY_PANEL = { indice: 41, altoIndice: 26, bajaCaja: 3, numerico: [67, 25], cadena: [100, 24], booleano: [30, 25] };
/**
 * A one-dimensional panel array, measured at 1:1 in labview-captures/array-typing/panel-all-top.png: the shell is a
 * 4 px bevel round its elements. A numeric control's element is 65 × 26 (its incrementer and, 1 px down, a 54 × 25
 * field), so the shell is 73 × 34; a numeric indicator's 53 × 25 (a 61 × 33 shell); a string's is 100 × 25 (a
 * 108 × 33 shell). A Boolean's keeps the 30 × 25 of its old T/F field (unverified: LabVIEW draws the element itself, an
 * LED is 21 × 25). The index box is 25 px tall and level with the shell; its incrementer rises 3 px above them.
 */
export const PANEL_ARRAY_1D = { bevel: 4, indexHeight: 25, numericControl: [65, 26], numericIndicator: [53, 25], string: [100, 25], boolean: [30, 25] };
/** An element that is a variant takes a Variant's own box: an array of them is not measured. */
const VARIANT_ELEMENT = [150, 75];
/** What one element of a one-dimensional panel array measures, by its type and whether the array is a control. */
export function elementSize1D(elementType, isControl) {
  // An array of maps or of sets is not measured: each is told in a line, as wide as a string.
  if (elementType === "string" || isCollection(elementType)) return PANEL_ARRAY_1D.string;
  if (elementType === "boolean") return PANEL_ARRAY_1D.boolean;
  if (elementType === VARIANT) return VARIANT_ELEMENT;
  if (elementType === TIME_STAMP) return [TIME_STAMP_FIELD.width, TIME_STAMP_FIELD.height];
  return isControl ? PANEL_ARRAY_1D.numericControl : PANEL_ARRAY_1D.numericIndicator;
}
/**
 * A panel array with two dimensions, measured at 1:1 in labview-captures/array-2d/panel-array-2d-control-empty.png and
 * panel-array-2d-stretched.png: the index column is still 41 px wide but holds two fields, 28 px apart; the box of
 * elements sits at the top right as in 1D and its cells repeat every 65 px across and 26 px down for a numeric
 * element, so the box is 65 × columns + 7 wide and 26 × rows + 5 tall. How the 7 and the 5 split between the sides is
 * unverified, and so is the pitch of string and Boolean elements (taken as the element size less 2 across and plus 1 down).
 */
export const MEDIDAS_ARRAY_PANEL_2D = { pasoIndices: 28, margenIzquierdo: 3, margenDerecho: 4, margenArriba: 3, margenAbajo: 2, bordeCaja: 1, restaPasoAncho: 2, sumaPasoAlto: 1 };
export const tipoElemento = (n) => n.config?.type?.array ?? "number";
/**
 * A panel array with no element yet (DT-060). Measured in labview-captures/array-typing/panel-empty.png: the shell is
 * 80 × 80 px (a 4 px bevel round a 72 × 72 interior), level with the index box on its left and 3 px below the top of
 * the incrementer, and it holds no cells.
 */
export const MEDIDAS_ARRAY_PANEL_VACIO = { casilla: 80 };
export const esArrayPanelVacio = (n) => !!CONTROLES[n?.tipo]?.array && isUndefinedArray(n.config?.type);
/** How many columns an array shows (its elements, for a 1D one). */
export const visiblesPanel = (config) => visibleGrid(config).columns;
/** What each cell of a two-dimensional array measures, by its type. */
export const medidaElemento = (t) => (t === "string" || isCollection(t) ? MEDIDAS_ARRAY_PANEL.cadena : t === "boolean" ? MEDIDAS_ARRAY_PANEL.booleano : t === VARIANT ? VARIANT_ELEMENT : MEDIDAS_ARRAY_PANEL.numerico);
/** The distance between the cells of a 2D array: across and down. */
export function pasoCeldas2D(t) {
  const [ancho, alto] = medidaElemento(t);
  return [ancho - MEDIDAS_ARRAY_PANEL_2D.restaPasoAncho, alto + MEDIDAS_ARRAY_PANEL_2D.sumaPasoAlto];
}
// What a panel object holds now (DT-053); the last Run's value of an indicator is apart, in `valores`.
const valorActual = CV.currentValue;
const esArrayPanel = (n) => !!CONTROLES[n?.tipo]?.array;
/** Los valores de un array del panel: los que le dejó el último Run, si es un indicador (y encajan en sus dimensiones), o los suyos. */
export function valoresDeArray(n, valores) {
  const delRun = valores?.[n.id];
  return delRun && valueFitsDimensions(delRun, dimensionsOfNode(n.config)) ? delRun : valorActual(n) ?? [];
}

/**
 * Los controles de error de Controls ▸ Modern ▸ Data Containers (DT-043): un cluster
 * `{ status, code, source }` con su `style`. Medidas de labview-captures/errores/301-panel-error-out-1a1.png,
 * a 1:1: 155 × 121 px; el rótulo, «error in (no error)» en el control y «error out» en el indicador.
 */
export const ERRORES = {
  "error-in": { etiqueta: "error in (no error)", control: true },
  "error-out": { etiqueta: "error out", control: false },
};
export const MEDIDAS_ERROR = { ancho: 155, alto: 121 };
/** El valor de un cluster de error que no se ha tocado. */
export const ERROR_VACIO = CV.NO_ERROR;
/** La clase de error de un control del panel, o nada si no lo es. */
export const claseError = (tipo, config) => (tipo === "cluster-control" || tipo === "cluster-indicator" ? ERRORES[config?.style] : undefined);
/** El valor de un control de error: el que le dejó el último Run, si es un indicador, o el suyo. */
export const valorError = (n, valores) => ({ ...ERROR_VACIO, ...(valores?.[n.id] ?? valorActual(n)) });

/**
 * La casilla de un control de cadena, medida a 1:1 en labview-captures/string/panel-string-editando.png:
 * 100 × 24 px con un bisel de 4 (el interior, 92 × 17) y la etiqueta a 2 px por encima.
 */
export const MEDIDAS_CADENA_PANEL = { ancho: 100, alto: 24 };

/**
 * The box of a VISA resource name, measured at 1:1 in labview-captures/visa/resource-name-p0.png (control) and -i0.png
 * (indicator), reports/2026-10-26-visa-resource-name-look.md Q3: 104 × 26 px with a 4 px sunken bevel round an 18 px
 * tall inside that holds, left to right, the icon cell (9 wide) with the I/O glyph, a 1 px gap, the text field (69
 * wide on a control, 86 on an indicator, 17 tall: the first row of the inside is a gap) and, on a control only, a 17 px
 * dropdown button.
 */
/** The box of a control refnum, measured in LabVIEW 2026 Q3 (reports/2026-11-03-control-references.md Q2): 36 × 48. */
export const MEDIDAS_REFNUM_PANEL = { ancho: 36, alto: 48 };

/** The box of a Variant control and indicator, measured in LabVIEW 2026 Q3 (reports/2026-12-24-variant-look-panel.md Q2): 150 × 75. */
export const VARIANT_PANEL_BOX = { width: 150, height: 75 };
/** The smallest box with scroll bars: at 16 × 22 LabVIEW draws none and at 44 px tall it does (measured, Q5); where it stops is not measured. */
const SMALLEST_VARIANT_WITH_BARS = { width: 44, height: 40 };

/** The field of a Time Stamp control and indicator, measured in LabVIEW 2026 Q3 for Linux (time-and-compare/time-stamp-panel.png): 94 × 42; the calendar button is outside, to its right. */
export const TIME_STAMP_FIELD = { width: 94, height: 42 };

export const MEDIDAS_VISA_PANEL = { ancho: 104, alto: 26, bisel: 4, iconoAncho: 9, hueco: 1, campoAlto: 17, botonAncho: 17 };

/**
 * The box of a DAQ name, the same bevel, cells and button as a VISA resource name's but wider on a control: measured in
 * LabVIEW 2026 Q3 (reports/2026-11-06-daqmx-types.md, "Panel"), 168 × 26 for a task in and the physical channels, 104 × 26
 * for the task out indicator. A custom scale name measured 132 × 26: not drawn yet, every kind takes the 168.
 */
export const MEDIDAS_DAQ_NAME_PANEL = { anchoControl: 168, anchoIndicador: 104, alto: 26 };

/**
 * The box of a File Path Control and Indicator, measured in LabVIEW 2026 Q3 (reports/2026-10-26-path-type.md §1): 100 × 25
 * px of a 4 px bevel, the type cell (8 px), a 1 px divider and the text area, which starts 2 px in. The control's browse
 * button is 28 × 17 px, outside the box and 2 px to its right. The vertical bevel and the button's height above the box
 * are taken from the VISA resource name's: unverified. `textWidth` is the width of the text area less its 2 px of padding.
 */
export const MEDIDAS_PATH_PANEL = { ancho: 100, alto: 25, bisel: 4, celda: 8, divisor: 1, relleno: 2, botonAncho: 28, botonAlto: 17, botonHueco: 2 };
/** The gap between a path's label and its box: 3 px, one more than a numeric's (the label's baseline is 7 px above the box in LabVIEW, 6 in Solder's font). */
const PATH_LABEL_GAP = 3;
const pathTextWidth = (M = MEDIDAS_PATH_PANEL) => M.ancho - 2 * M.bisel - M.celda - M.divisor - M.relleno;

/**
 * The kind of a boolean control (Push Button, Stop Button…): its size, drawing
 * and default label come from glyphs.mjs (BOOLEANOS), by the `style` in its
 * configuration. A block that is not boolean has none.
 */
export const estiloDe = (tipo, config) => (CONTROLES[tipo]?.booleano ? BOOLEANOS[config?.style] ?? BOOLEANOS["push-button"] : null);

/** The labels LabVIEW gives the refnums of synchronization (measured, reports/2026-12-27-synchronization-look.md §7) of OVIs (reports/2026-12-31-ovi-references.md) and of events (reports/2027-01-01-dynamic-events-look.md §5). */
const REFNUM_LABELS = { Queue: "Queue", Notifier: "Notifier", Occurrence: "Occurrence Refnum", OVI: "OVI Refnum", "User Event": "user event", "Event Registration": "Event Registration Refnum" };

/** La etiqueta con que nace un control: la de su clase si es booleano o un enum, o la del bloque. */
const etiquetaNueva = (tipo, config) => claseError(tipo, config)?.etiqueta ?? (CONTROLES[tipo]?.tab ? CONTROLES[tipo].etiqueta : undefined) ?? ringLabel(tipo, config) ?? estiloDe(tipo, config)?.etiqueta ?? (isDaqName(config?.type) ? daqNameText(config.type) : hasPageOfItsOwn(config?.type) ? REFNUM_LABELS[config.type.refnum] : esEnum(config?.type) ? "Enum" : CONTROLES[tipo]?.etiqueta) ?? "";

/**
 * Medidas de un control numérico, de numeric-panel.png: la casilla mide
 * 82 × 37 px del vídeo, con un bisel de 6; el incrementador, 24 de ancho, pisa
 * el bisel izquierdo de la casilla. La etiqueta va encima, alineada con la
 * casilla, y su pie queda a 2 px de ella.
 */
export const MEDIDAS_PANEL = { casilla: 55, alto: 25, bisel: 4, incrementador: 16, solape: 4, separacion: 2 };
/**
 * The box of an enum, measured at 1:1 in labview-captures/enum-edit/21-enum-ctrl-zoom.png next to a
 * Numeric Control (DT-049): 49 px wide — 61 in total with the arrows — where the numeric one is 55.
 */
export const CASILLA_ENUM = 49;

/**
 * Entre el pie de la etiqueta y un control booleano van 4 px (siete filas de
 * píxeles vacías entre el texto y el dibujo, en boolean-todos-apagados.png:
 * ocho de los nueve controles recién puestos, medidos desde el borde del dibujo).
 */
const SEPARACION_BOOLEANO = 4;

const CLAVE_ETIQUETA = "#etiqueta";
export const idEtiqueta = (nodo) => `${nodo}${CLAVE_ETIQUETA}`;
const esEtiqueta = (id) => id.endsWith(CLAVE_ETIQUETA);
const nodoDeEtiqueta = (id) => id.slice(0, -CLAVE_ETIQUETA.length);

/** Dónde empieza la casilla dentro del objeto: tras el incrementador, si lo lleva. */
const inicioCasilla = (tipo) => (CONTROLES[tipo]?.incrementador ? MEDIDAS_PANEL.incrementador - MEDIDAS_PANEL.solape : 0);

/** La caja de un objeto del panel, sin su etiqueta. */
export function cajaObjeto(tipo, x, y, config) {
  const M = MEDIDAS_PANEL;
  if (isUserCluster({ config })) return { x, y, ancho: CLUSTER_MEASURES.width, alto: CLUSTER_MEASURES.height, casilla: 0 };
  if (claseError(tipo, config)) return { x, y, ancho: MEDIDAS_ERROR.ancho, alto: MEDIDAS_ERROR.alto, casilla: 0 };
  if (CONTROLES[tipo]?.array && isUndefinedArray(config?.type)) {
    const shell = MEDIDAS_ARRAY_PANEL_VACIO.casilla;
    return { x, y, ancho: MEDIDAS_ARRAY_PANEL.indice + shell, alto: MEDIDAS_ARRAY_PANEL.bajaCaja + shell, casilla: MEDIDAS_ARRAY_PANEL.indice };
  }
  if (CONTROLES[tipo]?.array && dimensionsOfNode(config) === 2) {
    const [A, B] = [MEDIDAS_ARRAY_PANEL, MEDIDAS_ARRAY_PANEL_2D];
    const [pasoAncho, pasoAlto] = pasoCeldas2D(config?.type?.array ?? "number");
    const { rows, columns } = visibleGrid(config);
    return { x, y, ancho: A.indice + columns * pasoAncho + B.margenIzquierdo + B.margenDerecho, alto: Math.max(B.pasoIndices + A.altoIndice, A.bajaCaja + rows * pasoAlto + B.margenArriba + B.margenAbajo), casilla: A.indice };
  }
  if (CONTROLES[tipo]?.array) {
    const A = MEDIDAS_ARRAY_PANEL;
    const [elementWidth, elementHeight] = elementSize1D(config?.type?.array ?? "number", CONTROLES[tipo].control);
    const bevel = PANEL_ARRAY_1D.bevel;
    return { x, y, ancho: A.indice + visiblesPanel(config) * elementWidth + 2 * bevel, alto: Math.max(A.altoIndice, A.bajaCaja + elementHeight + 2 * bevel), casilla: A.indice };
  }
  // A graph is its frame; the legend and the label go above it (graph-view.mjs).
  if (CONTROLES[tipo]?.grafico) return { x, y, ancho: GRAPH_MEASURES[tipo].width, alto: GRAPH_MEASURES[tipo].height, casilla: LABEL_PLACEMENT.indent, separacion: LABEL_PLACEMENT.gap };
  const b = estiloDe(tipo, config);
  if (b) return { x, y, ancho: b.ancho, alto: b.alto, casilla: 0, separacion: SEPARACION_BOOLEANO };
  if (CONTROLES[tipo]?.path) return { x, y, ancho: MEDIDAS_PATH_PANEL.ancho, alto: MEDIDAS_PATH_PANEL.alto, casilla: 0, separacion: PATH_LABEL_GAP };
  if (CONTROLES[tipo]?.timeStamp) return { x, y, ancho: inicioCasilla(tipo) + TIME_STAMP_FIELD.width, alto: TIME_STAMP_FIELD.height, casilla: inicioCasilla(tipo) };
  if (CONTROLES[tipo]?.collection) return { x, y, ...COL.collectionSize({ tipo, config }), casilla: 0 };
  if (CONTROLES[tipo]?.list) return { x, y, ...LP.listSize(tipo), casilla: 0 };
  if (CONTROLES[tipo]?.tab) return { x, y, ...TP.tabSize(), casilla: 0, labelBelow: TP.TAB_LABEL_GAP };
  if (CONTROLES[tipo]?.isVariant) return { x, y, ancho: VARIANT_PANEL_BOX.width, alto: VARIANT_PANEL_BOX.height, casilla: 0 };
  if (hasPageOfItsOwn(config?.type)) return { x, y, ancho: refnumPageSize(config.type).width, alto: refnumPageSize(config.type).height, casilla: 0 };
  if (CONTROLES[tipo]?.refnum) return { x, y, ancho: MEDIDAS_REFNUM_PANEL.ancho, alto: MEDIDAS_REFNUM_PANEL.alto, casilla: 0 };
  if (CONTROLES[tipo]?.daq) return { x, y, ancho: tipo === "daq-name-control" ? MEDIDAS_DAQ_NAME_PANEL.anchoControl : MEDIDAS_DAQ_NAME_PANEL.anchoIndicador, alto: MEDIDAS_DAQ_NAME_PANEL.alto, casilla: 0 };
  if (CONTROLES[tipo]?.visa) return { x, y, ancho: MEDIDAS_VISA_PANEL.ancho, alto: MEDIDAS_VISA_PANEL.alto, casilla: 0 };
  if (CONTROLES[tipo]?.cadena) return { x, y, ancho: MEDIDAS_CADENA_PANEL.ancho, alto: MEDIDAS_CADENA_PANEL.alto, casilla: 0 };
  const ring = ringMeasures(tipo, config);
  if (ring) {
    const start = ring.arrows ? inicioCasilla(tipo) : 0;
    return { x, y, ancho: start + ring.width, alto: ring.height, casilla: start };
  }
  const casilla = inicioCasilla(tipo);
  return { x, y, ancho: casilla + (esEnum(config?.type) ? CASILLA_ENUM : M.casilla), alto: M.alto, casilla };
}

/** An object's box on the panel. A free label's follows its text: `measure` and `edicion` say how wide it is drawn. */
export function caja(n, measure, edicion) {
  if (isFreeLabel(n)) return { ...FL.box(n, "panel", measure, edicion), casilla: 0 };
  // A user's cluster keeps the size it was resized to (a shell is never refitted: AutoSizing None).
  if (isUserCluster(n)) return { ...shellBox(n), casilla: 0 };
  const defaultBox = cajaObjeto(n.tipo, n.panel.x, n.panel.y, n.config);
  const rule = resizeRuleOf(n);
  return rule ? sizedBox(n, rule, defaultBox) : defaultBox;
}

/** How a node resizes by its handles (control-resize.mjs), or null. Enums, rings and error clusters are blocks drawn otherwise. */
function resizeRuleOf(n) {
  if (TP.isTab(n)) return resizeRule(n.tipo);
  if (esEnum(n?.config?.type)) return resizeRule("enum");
  if (isPanelRing(n)) return resizeRule(n.tipo === "indicator" && n.config.style === "text-ring" ? "text-ring-indicator" : n.config.style);
  if (claseError(n?.tipo, n?.config)) return resizeRule("error-cluster");
  return resizeRule(n?.tipo);
}

/** The handles of a selected resizable object, and the class of one made taller than its default (its text wraps). */
function resizeParts(n, selected, box) {
  if (isCollectionObject(n)) return { handles: selected ? COL.collectionHandles(n) : "", classes: [] };
  const rule = resizeRuleOf(n);
  if (!rule) return { handles: "", classes: [] };
  const tall = isTall(box, cajaObjeto(n.tipo, box.x, box.y, n.config));
  return { handles: selected ? controlHandlesHtml(n, rule, box) : "", classes: tall ? ["sd-tall"] : [] };
}

/** How deep inside a numeric or string control's edge a press moves it instead of typing (2026-10-17-panel-move-zones.md). */
const MOVE_BAND_PX = 4;

/** Whether the point lies within MOVE_BAND_PX of the inside of the box's edge. */
function isInMoveBand(box, point) {
  const fromLeft = point.x - box.x;
  const fromTop = point.y - box.y;
  const fromRight = box.x + box.ancho - 1 - point.x;
  const fromBottom = box.y + box.alto - 1 - point.y;
  const inside = Math.min(fromLeft, fromTop, fromRight, fromBottom) >= 0;
  return inside && Math.min(fromLeft, fromTop, fromRight, fromBottom) < MOVE_BAND_PX;
}

/** Whether a press in the node's value box types in it: numeric controls with an incrementer, and string controls. */
export const typesInValueBox = (n) => (CONTROLES[n?.tipo]?.incrementador || n?.tipo === "str-control" || n?.tipo === "visa-control" || n?.tipo === "daq-name-control" || n?.tipo === "path-control") && !esEnum(n?.config?.type) && !isPanelRing(n);

/**
 * The edit-mode pointer over a panel object, as LabVIEW's automatic tool shows it
 * (2026-10-17-numeric-cursor-map.md, 2026-10-18-numeric-hover-selected.md): "move" (the positioning
 * arrow) on the label, on the 4 px band of a value box and over all of a selected control; "text" (the
 * I-beam) inside the value box; "operate" (the finger) over the incrementer's arrows. `null` leaves the
 * panel style's own pointer, for what is not measured yet.
 */
export function hoverCursor(p, sobre, pt) {
  if (sobre?.tipo === "etiqueta") return "move";
  const n = sobre && p.g.nodos.find((m) => m.id === sobre.id);
  if (!typesInValueBox(n)) return null;
  if (p.seleccion.includes(n.id) && (sobre.tipo === "casilla" || sobre.tipo === "paso" || sobre.tipo === "objeto")) return "move";
  if (sobre.tipo === "paso") return "operate";
  if (sobre.tipo === "casilla") return isInMoveBand(caja(n), pt) ? "move" : "text";
  return null;
}

/** Whether a double click at the point types over the whole value: inside a value box, selected or not (its 4 px band opens the diagram in LabVIEW, not done). */
export function doubleClickTypes(p, sobre, pt) {
  const n = sobre?.tipo === "casilla" && p.g.nodos.find((m) => m.id === sobre.id);
  return !!n && typesInValueBox(n) && !isInMoveBand(caja(n), pt);
}

/** Una etiqueta que nunca se ha movido va encima de la casilla, alineada con ella. */
const etiquetaPorDefecto = (k, tam) => [k.casilla, k.labelBelow !== undefined ? k.alto + k.labelBelow : -(tam.alto + (k.separacion ?? MEDIDAS_PANEL.separacion))];

/**
 * The element of a typed panel array can be selected on its own, apart from the array
 * (reports/2026-10-23-array-remove-element.md): its selection id is the array's with this suffix, as a label's is.
 */
const ELEMENT_SUFFIX = "#elemento";
export const elementSelectionId = (arrayId) => `${arrayId}${ELEMENT_SUFFIX}`;

/** The array whose element is the whole selection, or undefined. */
export function selectedElementArray(p) {
  const [only, ...others] = p.seleccion;
  if (others.length || !only?.endsWith(ELEMENT_SUFFIX)) return undefined;
  return p.g.nodos.find((n) => n.id === only.slice(0, -ELEMENT_SUFFIX.length));
}

/** La caja de la etiqueta de un objeto del panel. */
export const cajaEtiqueta = (n, medir, edicion) => Et.caja(n, "panel", caja(n), etiquetaPorDefecto, medir, edicion);

/** Los nodos que se ven en el panel. */
export const objetos = (g) => g.nodos.filter((n) => n.panel);

// ——— Pintar ———

const px = (n) => `${Number(n.toFixed(2))}px`;
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * El valor de un control o indicador, como lo enseña su casilla: el que le dejó
 * el último Run, si lo hay, o el suyo por defecto.
 */
const esCadena = (n) => !!CONTROLES[n?.tipo]?.cadena;
const tipoDe = (n) => n.config?.type ?? "number";
/** The path a File Path Control or Indicator holds now, as the text of the host system's rules (the whole of it, never abbreviated). */
const pathValueOf = (n, valores) => valores?.[n.id] ?? valorActual(n) ?? EMPTY_PATH;
const pathValueText = (n, ctx, valores) => pathToText(pathValueOf(n, valores), ctx.pathRules);

/** The text a path shows: too long for its text area, it loses its leading components for "..." (measured: `...\f`). */
const shownPathText = (text, ctx) => abbreviatePath(text, (candidate) => (ctx.medir ?? Et.medirAproximado)(candidate) <= pathTextWidth(), ctx.pathRules ?? hostPathRules());

const textoValor = (n, ctx, valores) => {
  if (CONTROLES[n?.tipo]?.path) return pathValueText(n, ctx, valores);
  if (CONTROLES[n?.tipo]?.timeStamp) return timeStampText(valores?.[n.id] ?? valorActual(n), ctx.separador);
  // An enum shows the name of its current item (DT-049); while running, the value that
  // arrives is the item's number.
  if (esEnum(tipoDe(n))) return (n.config?.type?.enum ?? [])[valores?.[n.id] ?? valorActual(n) ?? 0] ?? "";
  // A ring shows the text of the item with its value, or <value> (DT-091), also while running.
  if (isPanelRing(n)) return shownRingText(n, valores);
  // A string shows its value in its display style, Normal or '\' Codes (DT-110).
  return esCadena(n) ? shownText(valores?.[n.id] ?? valorActual(n), n.config) : formatear(valores?.[n.id] ?? valorActual(n) ?? 0, tipoDe(n), ctx.separador);
};

/** El valor de un booleano: el que le dejó el último Run, si es un indicador, o el suyo por defecto. */
const encendido = (n, valores) => !!(valores?.[n.id] ?? valorActual(n));

/** The lines a variant shows, with what `config` says it shows of itself (Show Type, Show Data). */
const shownVariantLines = (variant, config, ctx) => variantLines(variant, { ...VM.shownParts(config), rules: ctx.pathRules ?? hostPathRules() });

/** A Variant control or indicator. With neither its type nor its data shown it has no scroll bars (measured, Q4). */
function variantObject(n, ctx, frame, valores) {
  const { showType, showData } = VM.shownParts(n.config);
  const fits = frame.box.ancho >= SMALLEST_VARIANT_WITH_BARS.width && frame.box.alto >= SMALLEST_VARIANT_WITH_BARS.height;
  return HC.variantHtml(frame, { lines: shownVariantLines(valores?.[n.id] ?? valorActual(n), n.config, ctx), scrolls: fits && (showType || showData) });
}

/** The text of an element of an array of the panel: what is being typed into it, or its value. */
function elementText(lista, address, dimensions, type, ctx, editing) {
  if (editing) return editing.todo ? `<span class="texto-elegido">${esc(editing.texto)}</span>` : `<span>${esc(editing.texto)}</span><span class="caret"></span>`;
  const value = readCell(lista, dimensions, address);
  // A path element is an object: it is shown as the path it is, by the host's rules, as a File Path Indicator shows it.
  if (type === VARIANT) return HC.variantTextHtml(shownVariantLines(value, undefined, ctx));
  if (type === TIME_STAMP) return `<span>${esc(timeStampText(value, ctx.separador))}</span>`;
  if (isCollection(type)) return `<span>${esc(valueText(type, value, ctx))}</span>`;
  if (type === PATH) return `<span>${esc(pathToText(value ?? EMPTY_PATH, ctx.pathRules ?? hostPathRules()))}</span>`;
  return `<span>${esc(type === "string" ? String(value ?? "") : type === "boolean" ? (value ? "T" : "F") : formatear(value ?? elementoPorDefecto(type), type, ctx.separador))}</span>`;
}

/** The handles that stretch a selected array: on the right and, with two dimensions, below and at the corner. */
function arrayHandles(k, dimensions, elementsHeight) {
  const A = MEDIDAS_ARRAY_PANEL;
  const handle = (side, left, top) => `<div class="asa-array" data-asa-array="1" data-lado="${side}" style="left:${px(left - 3)};top:${px(top - 3)}"></div>`;
  return dimensions === 2
    ? handle("derecha", k.ancho, A.bajaCaja + elementsHeight / 2) + handle("abajo", A.indice + (k.ancho - A.indice) / 2, A.bajaCaja + elementsHeight) + handle("esquina", k.ancho, A.bajaCaja + elementsHeight)
    : handle("derecha", k.ancho - 1, A.bajaCaja + elementsHeight / 2);
}

// Every object is drawn as the plain HTML of html-controls.mjs, which each panel style dresses with its sheet
// (DT-058), Old School included; what each one holds and what is being typed into it come from here.

const isControlNode = (n) => n.tipo === "control" || n.tipo.endsWith("-control");

/** The escaped text of a field: what is being typed into it, with the caret or the selection, or `text`. */
const typedOrText = (editing, text) => {
  if (!editing) return esc(text);
  return editing.todo ? `<span class="texto-elegido">${esc(editing.texto)}</span>` : `<span>${esc(editing.texto)}</span><span class="caret"></span>`;
};

/** An array whose element is not defined yet: the index at 0 and the empty shell, with no cells and no handles. */
function undefinedArrayObject(frame) {
  const A = MEDIDAS_ARRAY_PANEL;
  const indices = [{ axis: "columna", box: { x: 0, y: A.bajaCaja, width: A.indice, height: PANEL_ARRAY_1D.indexHeight }, position: 0 }];
  const elementsBox = { x: A.indice, y: A.bajaCaja, width: MEDIDAS_ARRAY_PANEL_VACIO.casilla, height: MEDIDAS_ARRAY_PANEL_VACIO.casilla };
  return HC.arrayHtml(frame, { indices, elementsBox, elementsHtml: "", handles: "", undefinedElement: true });
}

/** Where a typed panel array draws its elements, inside the object: their size, their pitch, the first one's corner and the first shown. */
function cellGeometry(n, isControl) {
  const [A, B] = [MEDIDAS_ARRAY_PANEL, MEDIDAS_ARRAY_PANEL_2D];
  const elementType = tipoElemento(n);
  const dimensions = dimensionsOfNode(n.config);
  const [elementWidth, elementHeight] = dimensions === 2 ? medidaElemento(elementType) : elementSize1D(elementType, isControl);
  const pitch = dimensions === 2 ? pasoCeldas2D(elementType) : [elementWidth, elementHeight];
  const bevel = PANEL_ARRAY_1D.bevel;
  const origin = dimensions === 2 ? { x: B.margenIzquierdo - B.bordeCaja, y: B.margenArriba - B.bordeCaja } : { x: bevel, y: bevel };
  return { dimensions, elementWidth, elementHeight, pitch, origin, first: firstShown(n.config), elementsLeft: A.indice, elementsTop: A.bajaCaja };
}

/** The box on the panel of the shown element at `address` of a typed array. */
export function elementBox(n, address) {
  const { dimensions, elementWidth, elementHeight, pitch, origin, first, elementsLeft, elementsTop } = cellGeometry(n, isControlNode(n));
  const { row, column } = dimensions === 2 ? parseCellAddress(address) : { row: first.row, column: address };
  const box = caja(n);
  return {
    x: box.x + elementsLeft + origin.x + (column - first.column) * pitch[0],
    y: box.y + elementsTop + origin.y + (row - first.row) * pitch[1],
    ancho: elementWidth,
    alto: elementHeight,
  };
}

/**
 * A panel array: its index (one per dimension) and the elements shown from it; those past the end are greyed, with
 * their default value. Each element carries `data-k` (its place, or "row,column" with two dimensions), so a click on
 * it types into it (only on a control).
 */
function arrayObject(n, ctx, frame, editing, valores, elementSelected) {
  if (isUndefinedArray(n.config?.type)) return undefinedArrayObject(frame);
  const [A, B] = [MEDIDAS_ARRAY_PANEL, MEDIDAS_ARRAY_PANEL_2D];
  const elementType = tipoElemento(n);
  const values = valoresDeArray(n, valores);
  const { dimensions, elementWidth, elementHeight, pitch, origin, first } = cellGeometry(n, frame.isControl);
  const { rows, columns } = visibleGrid(n.config);
  const elementsHeight = dimensions === 2 ? frame.box.alto - A.bajaCaja : elementHeight + 2 * PANEL_ARRAY_1D.bevel;
  const elementsHtml = Array.from({ length: rows * columns }, (_, i) => {
    const [row, column] = [Math.floor(i / columns), i % columns];
    const address = cellAddress(dimensions, first.row + row, first.column + column);
    const cellEditing = editing?.elem === address ? editing : null;
    return HC.arrayElementHtml({
      address,
      place: { x: origin.x + column * pitch[0], y: origin.y + row * pitch[1], width: elementWidth, height: elementHeight },
      defined: dimensions === 2 ? isDefined(values, 2, address) : address < values.length,
      editing: !!cellEditing,
      elementType,
      valueHtml: elementText(values, address, dimensions, elementType, ctx, cellEditing),
      on: elementType === "boolean" && !!readCell(values, dimensions, address),
      isControl: frame.isControl,
      selected: elementSelected,
    });
  }).join("");
  const indexBox = (top) => ({ x: 0, y: top, width: A.indice, height: A.altoIndice });
  const indices = dimensions === 2
    ? [{ axis: "fila", box: indexBox(0), position: first.row }, { axis: "columna", box: indexBox(B.pasoIndices), position: first.column }]
    : [{ axis: "columna", box: { x: 0, y: A.bajaCaja, width: A.indice, height: PANEL_ARRAY_1D.indexHeight }, position: first.column }];
  const elementsBox = { x: A.indice, y: A.bajaCaja, width: frame.box.ancho - A.indice, height: elementsHeight };
  return HC.arrayHtml(frame, { indices, elementsBox, elementsHtml, handles: frame.selected ? arrayHandles(frame.box, dimensions, elementsHeight) : "" });
}

/** One object of the panel; a graph's legend and plot swatch are parts of it (`data-parte`) with menus of their own. */
/** A free label on the panel (DT-085): a box with no border, white while it is typed and only its text after. */
function freeLabelObject(n, ctx, selected, p) {
  const box = caja(n, ctx.medir, p.edicion);
  const classes = `objeto-panel etiqueta-libre${selected ? " seleccionado" : ""}`;
  const clip = clipOf(p.g, n, box);
  const handles = FL.handlesHtml(n, box, { shown: selected, attribute: "data-asa-libre" });
  return `<div class="${classes}" data-nodo="${FL.esc(n.id)}" style="left:${FL.px(box.x)};top:${FL.px(box.y)};width:${FL.px(box.ancho)};height:${FL.px(box.alto)}${clip ? `;${clip}` : ""}"><div class="${FL.textClass(n, p.edicion)}">${FL.contentHtml(n, p.edicion)}</div>${handles}</div>`;
}

/**
 * Element `index` of a cluster as it holds its value now: while running, the value at its place in the list its cluster
 * received, since a cluster's value is its elements' values in cluster order (DT-095 §1); never by label, which
 * elements may share or lack.
 */
function elementHoldingValue(cluster, node, index, valores) {
  // A list in cluster order, or a record for a cluster of an error's names and types (cluster-values.ts).
  const running = elementValueIn(valores?.[cluster.id], index, node.label?.text ?? "");
  return running === undefined ? node : { ...node, config: { ...node.config, value: running } };
}

/**
 * The object `n` of the panel, or, with `asElement`, an element of a user's cluster drawn inside its shell (a folded one,
 * while a Run shows it): drawn the same, with no hooks of its own. An unfolded element (DT-106) is an object of its own,
 * clipped by the interior of its cluster, with its handles drawn outside the clip.
 */
function panelObject(n, ctx, selected, p, resolvedTypes, asElement = false) {
  const html = drawObject(n, ctx, selected, p, resolvedTypes, asElement);
  if ((n.inside === undefined && !n.panel?.page) || asElement) return html;
  return html + handlesHost(caja(n), selected ? resizeParts(n, true, caja(n)).handles : "");
}

/** The CSS clip of an unfolded element: what lies outside its cluster's interior is not drawn. */
function clipOf(g, n, box) {
  const holder = n.inside === undefined ? undefined : g.nodos.find((candidate) => candidate.id === n.inside);
  const interior = holder ? interiorBox(shellBox(holder)) : TP.clipOfPage(g, n);
  const clip = interior && clipPathOf(box, interior);
  return clip ? `clip-path:${clip}` : undefined;
}

function drawObject(n, ctx, selected, p, resolvedTypes, asElement) {
  if (isFreeLabel(n)) return freeLabelObject(n, ctx, selected, p);
  const editing = p.edicion?.valor && p.edicion.nodo === n.id ? p.edicion : null;
  const box = caja(n);
  const resize = asElement ? { handles: "", classes: [] } : resizeParts(n, selected, box);
  const frame = { id: asElement ? "" : n.id, box, label: n.label?.text ?? "", selected, editing: !!editing, isControl: isControlNode(n), classes: [...disabledClasses(p.runProps, n.id), ...resize.classes], handles: n.inside === undefined && !n.panel?.page ? resize.handles : "", style: clipOf(p.g, n, box), element: asElement };
  const control = CONTROLES[n.tipo];
  if (isUserCluster(n)) {
    const tools = { drawElement: (node) => panelObject(node, ctx, false, p, resolvedTypes, true), boxOf: (node) => caja(node), measure: ctx.medir, value: (cluster, node, index) => elementHoldingValue(cluster, node, index, p.valores), reorder: p.reorder };
    return clusterObject(n, frame, tools);
  }
  if (isGraph(n)) {
    const type = resolvedTypes ? wireTypeOf(p.g, resolvedTypes, n.id) : undefined;
    return HC.graphHtml(frame, { kind: n.tipo, svg: graphSvg(n, { type, value: p.valores?.[n.id], charts: p.charts, separator: ctx.separador }) });
  }
  if (esArrayPanel(n)) return arrayObject(n, ctx, frame, editing, p.valores, p.seleccion.includes(elementSelectionId(n.id)));
  if (claseError(n.tipo, n.config)) {
    const value = valorError(n, p.valores);
    return HC.errorClusterHtml(frame, { status: !!value.status, fieldHtml: (field) => typedOrText(editing?.campo === field ? editing : null, value[field]) });
  }
  if (control?.refnum) return HC.refnumHtml(frame, hasPageOfItsOwn(n.config?.type) ? refnumPanelPage(n.config.type) : undefined);
  if (control?.collection) return HC.collectionHtml(frame, { isMap: isMap(collectionTypeOf(n)), countBox: COL.COUNT_BOX, drawn: COL.drawnCollection(n, p.valores, ctx) });
  if (control?.list) return HC.listHtml(frame, { kind: control.list, drawn: LP.drawnList(n, box, p.valores, p.listCursor?.nodo === n.id ? LO.cursorRow(n, p.listCursor) : undefined), cellHtml: (cell) => typedOrText(LE.isTypedCell(editing, cell) ? editing : null, cell.text) });
  if (control?.tab) return HC.tabHtml(frame, { tabs: TP.drawnTabs(n, p.valores, ctx.medir), page: { x: 0, y: TP.TAB_MEASURES.tabHeight, width: box.ancho, height: box.alto - TP.TAB_MEASURES.tabHeight }, nameHtml: (tab) => typedOrText(editing?.tab === tab.index ? editing : null, tab.name) });
  if (control?.isVariant) return variantObject(n, ctx, frame, p.valores);
  if (control?.booleano) return HC.booleanHtml(frame, { style: n.config?.style ?? "push-button", on: encendido(n, p.valores) });
  const valueHtml = typedOrText(editing, textoValor(n, ctx, p.valores));
  if (control?.path) return HC.pathHtml(frame, { valueHtml: typedOrText(editing, shownPathText(pathValueText(n, ctx, p.valores), ctx)), notAPath: isNotAPath(pathValueOf(n, p.valores)) });
  if (control?.timeStamp) return HC.timeStampHtml(frame, { valueHtml });
  if (control?.visa) return HC.visaHtml(frame, { valueHtml, ...(control.daq && HC.DAQ_NAME_VARIANT) });
  if (control?.cadena) return HC.stringHtml(frame, { valueHtml });
  if (isPanelRing(n)) return HC.ringHtml(frame, { style: n.config.style, valueHtml, withArrows: ringMeasures(n.tipo, n.config).arrows });
  return HC.numericHtml(frame, { valueHtml, withIncrementer: !!control?.incrementador, isEnum: esEnum(tipoDe(n)) });
}

/** How a Property Node's Disabled shows (DT-072 §6, measured): 1 keeps the look, 2 greys the object and its label. */
function disabledClasses(runProps, nodeId) {
  const disabled = disabledOf(runProps, nodeId);
  if (disabled === DISABLED.grayed) return ["sd-disabled", "sd-grayed"];
  return disabled === DISABLED.disabled ? ["sd-disabled"] : [];
}

/**
 * One object of the panel as `contenido` draws it, for a paint of values only (DT-127 §6): its HTML, or null when the
 * panel does not draw it (not a top-level object, or hidden by Visible FALSE).
 */
export function objectHtml(p, ctx, nodeId, resueltos) {
  const node = objetos(p.g).find((candidate) => candidate.id === nodeId);
  if (!node || !isVisible(p.runProps, node.id) || !TP.isShown(p.g, node, p.valores)) return null;
  return panelObject(node, ctx, p.seleccion.includes(node.id), p, resueltos);
}

/**
 * Everything the panel draws inside the canvas, as the plain HTML every panel style dresses (DT-058). `resueltos`:
 * the diagram's types (`Gr.tipos`), which graphs need to know what they receive; if they are not given and there is
 * a graph, they are computed.
 */
export function contenido(p, ctx, resueltos) {
  const elegidos = new Set(p.seleccion);
  const tipos = resueltos ?? (objetos(p.g).some(isGraph) ? Gr.tipos(p.g, ctx.cat) : undefined);
  let html = "";
  // Of a Tab Control only the page it shows is drawn (DT-188), over it.
  for (const n of TP.shownObjects(p.g, p.valores)) {
    // A Property Node's Visible FALSE hides the object and its label (DT-072 §6, measured).
    if (!isVisible(p.runProps, n.id)) continue;
    const selected = elegidos.has(n.id);
    html += panelObject(n, ctx, selected, p, tipos);
    const labelClass = disabledOf(p.runProps, n.id) === DISABLED.grayed ? "sd-label sd-grayed" : "sd-label";
    if (labelShown(n)) html += labelOf(n, ctx, p, { selected: elegidos.has(idEtiqueta(n.id)), publicClass: labelClass });
  }
  const listed = p.lista && p.g.nodos.find((n) => n.id === p.lista.nodo);
  if (listed) html += ringListHtml(listed, p.lista, p.valores, ctx);
  const { accion } = p;
  if (accion?.tipo === "colocar" && accion.x !== undefined) {
    // Mientras se arrastra desde la paleta, LabVIEW enseña sólo el contorno
    // del objeto y de su etiqueta, punteado.
    const k = cajaObjeto(accion.bloque, accion.x, accion.y, accion.config);
    const t = Et.tamano(accion.label ?? etiquetaNueva(accion.bloque, accion.config), ctx.medir);
    html += `<div class="contorno-colocar" style="left:${px(k.x + k.casilla)};top:${px(k.y - t.alto - (k.separacion ?? MEDIDAS_PANEL.separacion))};width:${px(t.ancho)};height:${px(t.alto)}"></div>`;
    html += `<div class="contorno-colocar objeto" style="left:${px(k.x)};top:${px(k.y)};width:${px(k.ancho)};height:${px(k.alto)}"></div>`;
  }
  if (accion?.tipo === "sacar-elemento" && accion.movido) {
    const k = draggedElementBox(p, accion);
    html += `<div class="contorno-colocar objeto" style="left:${px(k.x)};top:${px(k.y)};width:${px(k.ancho)};height:${px(k.alto)}"></div>`;
  }
  if (accion?.tipo === "rectangulo") {
    const [x, y] = [Math.min(accion.x0, accion.x1), Math.min(accion.y0, accion.y1)];
    html += `<div class="rectangulo" style="left:${px(x)};top:${px(y)};width:${px(Math.abs(accion.x1 - accion.x0))};height:${px(Math.abs(accion.y1 - accion.y0))}"></div>`;
  }
  return html;
}

/** An object's label; an element's is clipped by its cluster's interior too (DT-106). */
function labelOf(n, ctx, p, { selected, publicClass }) {
  const box = cajaEtiqueta(n, ctx.medir, p.edicion);
  const holder = n.inside === undefined ? undefined : p.g.nodos.find((candidate) => candidate.id === n.inside);
  const interior = holder ? interiorBox(shellBox(holder)) : TP.clipOfPage(p.g, n);
  const clipPath = interior && clipPathOf(box, interior);
  return Et.pintar(n, box, { edicion: p.edicion, elegida: selected, publicClass, clipPath });
}

// ——— Editar ———

/** The id of the topmost empty Array whose shell (the box right of the index) holds the point, or undefined. */
function emptyShellAt(g, pt) {
  const holders = g.nodos.filter((n) => n.panel && isEmptyArrayShell(n) && CONTROLES[n.tipo]?.array).filter((n) => {
    const box = caja(n);
    return pt.x >= box.x + box.casilla && pt.x < box.x + box.ancho && pt.y >= box.y && pt.y < box.y + box.alto;
  });
  return holders.at(-1)?.id;
}

/** The topmost map or set with a place of an element at the point, and which place it is; undefined when there is none. */
function collectionPlaceAt(g, pt) {
  const places = objetos(g).filter(isCollectionObject).map((node) => ({ id: node.id, place: COL.placeAt(node, caja(node), pt) }));
  return places.filter(({ place }) => place).at(-1);
}

/** The state with the control `block` dropped into the place of a map or a set at the point (DT-179): the place takes its type, the object is empty and the control is none. Null when there is no place, or the control gives no type. */
function givingCollectionItsType(p, block, config, pt) {
  const target = collectionPlaceAt(p.g, pt);
  const held = target && typeGivenBy({ tipo: block, config });
  if (held === undefined) return null;
  const { [target.id]: _shown, ...valores } = p.valores ?? {};
  return { ...p, g: typedCollection(p.g, target.id, target.place, held), valores, seleccion: [target.id], accion: null, edicion: null };
}

/** Un control cogido de la paleta cuelga del cursor por el centro de su casilla, como en el vídeo. */
function esquina(bloque, pt, config) {
  const k = cajaObjeto(bloque, 0, 0, config);
  // Un booleano cuelga por el centro de su dibujo.
  const mitad = estiloDe(bloque, config) || ringMeasures(bloque, config) || CONTROLES[bloque]?.cadena || CONTROLES[bloque]?.array || CONTROLES[bloque]?.collection || CONTROLES[bloque]?.list || CONTROLES[bloque]?.grafico || claseError(bloque, config) || isUserCluster({ config }) ? k.ancho / 2 : k.casilla + MEDIDAS_PANEL.casilla / 2;
  return { x: Math.round(pt.x - mitad), y: Math.round(pt.y - k.alto / 2) };
}

/**
 * Coger un control de la paleta: queda colgando del cursor hasta soltarlo en el panel. `placement`: what a control read
 * from a file brings with it, its own `label`, its `size` (`{ w, h }`) and, when dropped from the tree, its `corner`, where the palette's gives its block's (DT-107).
 */
export const coger = (p, bloque, config, placement = {}) => ({ ...p, accion: { tipo: "colocar", bloque, config, ...placement }, edicion: null, menu: null });

/** `g` with the panel object `id` given the size a file stored for it. */
const withPanelSize = (g, id, { w, h }) => ({ ...g, nodos: g.nodos.map((n) => (n.id === id ? { ...n, panel: { ...n.panel, w, h } } : n)) });

/**
 * Soltar el control cogido: se crea con su terminal en el diagrama y su
 * etiqueta queda escrita y seleccionada, lista para cambiarla, como en el vídeo.
 * The object exists from this moment; the typing only changes its label
 * (`edicion.nuevo`: the editor closes the step of undo before it).
 */
function colocar(p, ctx, pt) {
  const { bloque, config, size } = p.accion;
  const label = p.accion.label ?? etiquetaNueva(bloque, config);
  const shellId = emptyShellAt(p.g, pt);
  const element = shellId && panelArrayFromElement(bloque, config);
  if (element) return { ...p, g: typeEmptyArray(p.g, shellId, element.elementType, element.block), seleccion: [shellId], accion: null, edicion: null };
  const typed = givingCollectionItsType(p, bloque, config, pt);
  if (typed) return typed;
  // A file dropped from the Project Explorer brings the corner of its box (DT-107); the palette's object hangs from its centre.
  const corner = p.accion.corner ?? esquina(bloque, pt, config);
  // Dropped on a cluster's interior it becomes the cluster's last element (DT-106).
  const cluster = clusterTaking(p.g, bloque, pt);
  if (cluster) return { ...p, g: createdInCluster(p.g, ctx.cat, cluster.id, { block: bloque, config, label, corner }).g, seleccion: [], accion: null, edicion: null };
  const { x, y } = corner;
  const top = topLevelOf(p.g);
  const created = Gr.crearEnPanel(top, ctx.cat, bloque, x, y, label, config);
  // A user's cluster has its type and value derived from its elements, none yet.
  const derived = isUserCluster({ config }) ? setClusterElements(created.g, ctx.cat, created.id, config.elements) : created.g;
  const grafted = graftedOnto(p.g, top, size ? withPanelSize(derived, created.id, size) : derived);
  // Dropped on the page of a Tab Control, it is on that page (DT-188).
  const g = TP.settledOnPages(grafted, [created.id], pt, p.valores);
  const n = g.nodos.find((m) => m.id === created.id);
  return { ...p, g, seleccion: [], accion: null, edicion: { ...Et.editar(n), nuevo: true } };
}

/**
 * Pulsar el botón principal en el panel. `sobre`: `{ tipo: "objeto", id }`,
 * `{ tipo: "etiqueta", id }` o `{ tipo: "fondo" }`; `pt`, el punto en el lienzo.
 */
export function pulsar(p, ctx, sobre, pt, shift = false, duplicate = false) {
  // Pulsar fuera de la etiqueta en la que se escribe confirma lo escrito, y
  // nada más.
  const enLoQueSeEscribe = sobre.id === p.edicion?.nodo && (p.edicion?.libre ? sobre.tipo === "objeto" : p.edicion?.valor ? (sobre.tipo === "elem" && sobre.k === p.edicion.elem) || (sobre.tipo === "casilla" && !p.edicion.campo && p.edicion.elem === undefined) || (sobre.tipo === "campo" && sobre.campo === p.edicion.campo) : sobre.tipo === "etiqueta");
  if (p.edicion?.listCell && LE.isBeingTyped(p.edicion, sobre)) return p;
  // Pulsar fuera de lo que se escribe lo confirma, y nada más, como en el vídeo.
  if (p.edicion && !enLoQueSeEscribe) return confirmar(p);
  if (p.edicion) return p;
  // A press anywhere else closes the list of a ring.
  if (p.lista) return { ...p, lista: null };
  if (p.accion?.tipo === "colocar") return colocar(p, ctx, pt);
  const elegir = (id) => {
    const ya = p.seleccion.includes(id);
    return shift ? (ya ? p.seleccion.filter((s) => s !== id) : [...p.seleccion, id]) : ya ? p.seleccion : [id];
  };
  // Un campo de un control de error: el status se alterna con un clic y code y source se escriben
  // (labview-captures/errores/35.png). En un indicador, el campo es el objeto.
  if (sobre.tipo === "campo") {
    const nodo = p.g.nodos.find((m) => m.id === sobre.id);
    if (!claseError(nodo?.tipo, nodo?.config)?.control) return pulsar(p, ctx, { tipo: "objeto", id: sobre.id }, pt, shift);
    if (sobre.campo === "status") return { ...p, g: CV.setCurrentValue(p.g, nodo.id, { ...valorError(nodo, p.valores), status: !valorError(nodo, p.valores).status }) };
    return editarValor(p, ctx, sobre.id, false, sobre.campo);
  }
  // The cells of a list or a table are typed into (reports/2026-12-31-panel-lists.md): once it is selected, a press moves it, as a numeric's box.
  if (LP.isListPanelObject(p.g.nodos.find((m) => m.id === sobre.id))) {
    const pressed = LE.pressInList(p, sobre, pt, caja);
    if (pressed) return pressed;
    if (sobre.tipo === "celda-lista" || sobre.tipo === "barra") return pulsar(p, ctx, { tipo: "objeto", id: sobre.id }, pt, shift, duplicate);
  }
  // A place of a map or a set is not typed into (measured): a press there is one on the object. Its bar goes through its elements.
  if (sobre.tipo === "lugar") return pulsar(p, ctx, { tipo: "objeto", id: sobre.id }, pt, shift, duplicate);
  if (sobre.tipo === "barra" || (sobre.tipo === "paso" && isCollectionObject(p.g.nodos.find((m) => m.id === sobre.id)))) return scrolledCollection(p, sobre, pt);
  // Las flechas del incrementador suman o restan 1 por clic, como en LabVIEW; en un array, mueven el índice.
  if (sobre.tipo === "paso") {
    const stepped = { ...p, g: esArrayPanel(p.g.nodos.find((m) => m.id === sobre.id)) ? pasoIndice(p.g, sobre.id, sobre.paso, sobre.eje) : pasoValor(p.g, sobre.id, sobre.paso) };
    // The arrows of a cluster's element operate it and select it (measured, reports/2026-11-23-cluster-elements.md Q2).
    return p.g.nodos.find((m) => m.id === sobre.id)?.inside === undefined ? stepped : { ...stepped, seleccion: [sobre.id] };
  }
  // An element of a typed array: the edge of its box selects it alone and drags it (out of the array, too); inside, a
  // control's element is typed into. An indicator's element is selected wherever it is pressed (unverified).
  if (sobre.tipo === "elem") {
    const nodo = p.g.nodos.find((m) => m.id === sobre.id);
    if (isUndefinedArray(nodo?.config?.type)) return pulsar(p, ctx, { tipo: "objeto", id: sobre.id }, pt, shift);
    const grabsElement = !CONTROLES[nodo.tipo]?.control || p.seleccion.includes(elementSelectionId(nodo.id)) || isInMoveBand(elementBox(nodo, sobre.k), pt);
    if (!grabsElement) return editarElemento(p, ctx, sobre.id, sobre.k, false);
    return { ...p, seleccion: [elementSelectionId(nodo.id)], accion: { tipo: "sacar-elemento", nodo: nodo.id, k: sobre.k, x0: pt.x, y0: pt.y, x: pt.x, y: pt.y, movido: false } };
  }
  // A tab shows its page and selects nothing (measured, DT-188): the edge of the page is what selects and drags the object.
  if (sobre.tipo === "pestana") {
    const { [sobre.id]: _shown, ...valores } = p.valores ?? {};
    return { ...p, g: TP.showingPage(p.g, sobre.id, sobre.k), valores };
  }
  // A handle of a free label resizes it (DT-085).
  if (sobre.tipo === "asa-libre") {
    const node = p.g.nodos.find((m) => m.id === sobre.id);
    return { ...p, seleccion: [sobre.id], accion: { tipo: "estirar-libre", nodo: sobre.id, lado: sobre.lado, x0: pt.x, y0: pt.y, g0: p.g, box0: caja(node, ctx.medir) } };
  }
  // A handle of a control resizes it (issue #21, control-resize.mjs).
  if (sobre.tipo === "asa-control") return { ...p, seleccion: [sobre.id], accion: startControlStretch(p.g, ctx, sobre, pt) };
  // A handle of a user's cluster resizes its shell (DT-095).
  if (sobre.tipo === "asa-cluster") return { ...p, seleccion: [sobre.id], accion: { tipo: "estirar-cluster", nodo: sobre.id, lado: sobre.lado, x0: pt.x, y0: pt.y, g0: p.g, box0: shellBox(p.g.nodos.find((m) => m.id === sobre.id)) } };
  if (sobre.tipo === "asa-array") {
    const nodo = p.g.nodos.find((m) => m.id === sobre.id);
    if (isUndefinedArray(nodo.config?.type)) return p;
    const [pasoAncho, pasoAlto] = dimensionsOfNode(nodo.config) === 2 ? pasoCeldas2D(tipoElemento(nodo)) : [elementSize1D(tipoElemento(nodo), CONTROLES[nodo.tipo].control)[0], 0];
    return { ...p, accion: { tipo: "estirar-array", nodo: sobre.id, lado: sobre.lado ?? "derecha", x0: pt.x, y0: pt.y, visibles0: visibleGrid(nodo.config), pasoAncho, pasoAlto } };
  }
  // A click in a control's value box types in it, with the caret at the end; its outer band moves it, and
  // so does all of it once the control is selected (2026-10-18-numeric-hover-selected.md §3).
  const n = p.g.nodos.find((m) => m.id === sobre.id);
  if (sobre.tipo === "casilla" && typesInValueBox(n) && !p.seleccion.includes(n.id) && !isInMoveBand(caja(n), pt)) return editarValor(p, ctx, sobre.id, false);
  // A Boolean element's button toggles on the press and the press selects it; its bevel moves it (measured, Q2 and Q4).
  if (pressesElementButton(n, sobre, pt)) return { ...p, g: alternar(p.g, n), seleccion: [n.id], accion: null };
  if (sobre.tipo === "objeto" || sobre.tipo === "casilla") return { ...p, seleccion: elegir(sobre.id), accion: { tipo: "mover", x: pt.x, y: pt.y, nodo: sobre.id, movido: false, ...(duplicate ? { duplicar: true } : {}) } };
  // The label of a selected object carries the object with it; otherwise it moves alone.
  if (sobre.tipo === "etiqueta" && !shift && p.seleccion.includes(sobre.id)) return { ...p, accion: { tipo: "mover", x: pt.x, y: pt.y, nodo: sobre.id, movido: false, byLabel: true } };
  if (sobre.tipo === "etiqueta") return { ...p, seleccion: elegir(idEtiqueta(sobre.id)), accion: { tipo: "etiqueta", nodo: sobre.id, x: pt.x, y: pt.y } };
  return { ...p, seleccion: shift ? p.seleccion : [], accion: { tipo: "rectangulo", x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y, base: shift ? p.seleccion : [] } };
}

/**
 * Whether a press is on the button of a Boolean control inside a cluster, which operates it instead of moving it: all of the
 * box but its outer band, as for a numeric's value box (the band stands for LabVIEW's bevel and shadow, which move it).
 */
const pressesElementButton = (n, sobre, pt) => n?.inside !== undefined && n.tipo === "bool-control" && sobre.tipo === "objeto" && !sobre.parte && !isInMoveBand(caja(n), pt);

/** A press on the bar of a map or a set, on an arrow of it or on its track. */
function scrolledCollection(p, target, pt) {
  const node = p.g.nodos.find((m) => m.id === target.id);
  const first = target.tipo === "paso" ? COL.steppedFirst(node, p.valores, target.paso) : COL.pressedFirst(node, p.valores, caja(node), pt);
  return first === (node.config?.indice ?? 0) ? p : { ...p, g: Gr.fijarConfig(p.g, node.id, { indice: first || undefined }) };
}

/** The drag a control's handle starts: its box, its default box and its label's offset when it began. */
function startControlStretch(g, ctx, handle, pt) {
  const node = g.nodos.find((m) => m.id === handle.id);
  const box = caja(node);
  const label = cajaEtiqueta(node, ctx.medir);
  const start = { box, defaultBox: cajaObjeto(node.tipo, box.x, box.y, node.config), labelOffset: [label.dx, label.dy] };
  return { tipo: "estirar-control", nodo: handle.id, lado: handle.lado, x0: pt.x, y0: pt.y, g0: g, start };
}

/** El ratón se mueve por el lienzo con el botón pulsado o con algo a medias. */
export function moverA(p, ctx, pt) {
  const { accion } = p;
  if (!accion) return p;
  switch (accion.tipo) {
    case "colocar":
      return { ...p, accion: { ...accion, ...esquina(accion.bloque, pt, accion.config), arrastrado: true } };
    case "mover": {
      const [dx, dy] = [Math.round(pt.x - accion.x), Math.round(pt.y - accion.y)];
      if (!dx && !dy) return p;
      // Ctrl+drag: the first move leaves the originals and carries numbered copies (REPORT.md §C).
      const dragged = accion.duplicar && !accion.duplicado ? duplicarSeleccion(p, ctx.cat) : p;
      // Mover un objeto se lleva su etiqueta; una etiqueta seleccionada sola se mueve sola.
      const nodos = dragged.seleccion.filter((id) => !esEtiqueta(id));
      let g = movedWithTheirElements(dragged.g, nodos, dx, dy);
      for (const id of dragged.seleccion.filter(esEtiqueta)) {
        const nodo = nodoDeEtiqueta(id);
        if (!nodos.includes(nodo)) g = moverEtiqueta(g, ctx, nodo, dx, dy);
      }
      return { ...dragged, g, accion: { ...accion, x: accion.x + dx, y: accion.y + dy, movido: true, ...(accion.duplicar ? { duplicado: true } : {}) } };
    }
    case "etiqueta": {
      const [dx, dy] = [Math.round(pt.x - accion.x), Math.round(pt.y - accion.y)];
      if (!dx && !dy) return p;
      return { ...p, g: moverEtiqueta(p.g, ctx, accion.nodo, dx, dy), accion: { ...accion, x: accion.x + dx, y: accion.y + dy } };
    }
    case "rectangulo":
      return { ...p, accion: { ...accion, x1: pt.x, y1: pt.y } };
    case "sacar-elemento":
      return pt.x === accion.x && pt.y === accion.y ? p : { ...p, accion: { ...accion, x: pt.x, y: pt.y, movido: true } };
    case "estirar-array":
      return { ...p, g: Gr.fijarConfig(p.g, accion.nodo, estirarArray(p.g.nodos.find((m) => m.id === accion.nodo), accion, pt)) };
    case "estirar-columna":
      return LE.columnDragged(p, pt);
    case "estirar-cluster": {
      const smallest = { ancho: CLUSTER_MEASURES.smallest, alto: CLUSTER_MEASURES.smallest };
      return { ...p, g: withShellAndElements(accion.g0, accion.nodo, FL.stretchedBox(accion.box0, accion.lado, pt.x - accion.x0, pt.y - accion.y0, smallest)) };
    }
    case "estirar-control": {
      const node = accion.g0.nodos.find((m) => m.id === accion.nodo);
      const [dx, dy] = [Math.round(pt.x - accion.x0), Math.round(pt.y - accion.y0)];
      const stretched = isCollectionObject(node) ? COL.stretchedCollection(node, accion.start.box, accion.lado, dx, dy) : stretchedControl(node, resizeRuleOf(node), accion.start, accion.lado, dx, dy);
      return { ...p, g: { ...accion.g0, nodos: accion.g0.nodos.map((m) => (m.id === node.id ? stretched : m)) } };
    }
    case "estirar-libre": {
      const node = accion.g0.nodos.find((m) => m.id === accion.nodo);
      const stretched = FL.resized(node, "panel", accion.box0, accion.lado, pt.x - accion.x0, pt.y - accion.y0);
      return { ...p, g: { ...accion.g0, nodos: accion.g0.nodos.map((m) => (m.id === node.id ? stretched : m)) } };
    }
    default:
      return p;
  }
}

/**
 * The copies Ctrl+drag carries: the selected objects, copied in place with
 * numbered labels and, on the diagram, their terminals a little down and to
 * the right of the originals' (where LabVIEW puts them is unverified).
 */
function duplicarSeleccion(p, cat) {
  const ids = p.seleccion.filter((id) => !esEtiqueta(id) && p.g.nodos.some((n) => n.id === id && n.panel));
  if (!ids.length) return p;
  const pasted = duplicated(p.g, cat, ids, REPEATED_PASTE_STEP);
  return { ...p, g: pasted.g, seleccion: pasted.ids };
}

function moverEtiqueta(g, ctx, id, dx, dy) {
  const n = g.nodos.find((m) => m.id === id);
  const k = cajaEtiqueta(n, ctx.medir);
  return Gr.fijarSitioEtiqueta(g, id, "panel", k.dx + dx, k.dy + dy);
}

/** Lo que toca un rectángulo: objetos y etiquetas, para seleccionar arrastrando por el fondo. */
function dentroDe(p, ctx, r) {
  const [x0, x1] = [Math.min(r.x0, r.x1), Math.max(r.x0, r.x1)];
  const [y0, y1] = [Math.min(r.y0, r.y1), Math.max(r.y0, r.y1)];
  const toca = (k) => k.x < x1 && k.x + k.ancho > x0 && k.y < y1 && k.y + k.alto > y0;
  const ids = [];
  for (const n of TP.shownObjects(p.g, p.valores)) {
    if (toca(caja(n))) ids.push(n.id);
    else if (labelShown(n) && toca(cajaEtiqueta(n, ctx.medir))) ids.push(idEtiqueta(n.id));
  }
  return ids;
}

/** Soltar el botón. */
export function soltar(p, ctx, sobre, pt) {
  const { accion } = p;
  if (!accion) return p;
  switch (accion.tipo) {
    case "colocar":
      // Arrastrado desde la paleta hasta el lienzo: se coloca al soltar. Si
      // sólo se pulsó, sigue colgando del cursor hasta el siguiente clic.
      return accion.arrastrado && sobre ? colocar(p, ctx, pt) : p;
    case "rectangulo": {
      // A click that did not drag selects nothing: on a cluster's empty interior it must not select the cluster, which
      // the zero-size rectangle would otherwise touch (measured, reports/2026-11-23-cluster-elements.md Q2).
      const dragged = accion.x0 !== accion.x1 || accion.y0 !== accion.y1;
      return { ...p, seleccion: [...new Set([...accion.base, ...(dragged ? dentroDe(p, ctx, accion) : [])])], accion: null };
    }
    case "sacar-elemento":
      return accion.movido ? takeElementOut(p, ctx, accion, pt) : { ...p, accion: null };
    case "mover": {
      // Pulsar un control booleano sin arrastrarlo cambia su valor (Switch When
      // Pressed, la acción mecánica de fábrica de los interruptores).
      const n = p.g.nodos.find((m) => m.id === accion.nodo);
      const toggles = n?.tipo === "bool-control" && !accion.movido && !accion.byLabel;
      // Controls dragged onto a cluster's interior become its elements, and elements dragged out become free (DT-106).
      if (accion.movido) return { ...settleMove(p, pt), accion: null };
      return { ...p, g: toggles ? alternar(p.g, n) : p.g, accion: null };
    }
    default:
      return { ...p, accion: null };
  }
}

/** The state after the dragged objects were let go at `pt`: where they belong (cluster-elements.mjs), still selected. */
function settleMove(p, pt) {
  const settled = settleDrop(p.g, p.seleccion.filter((id) => !esEtiqueta(id)), pt);
  const follow = (id) => (esEtiqueta(id) ? idEtiqueta(settled.renamed.get(nodoDeEtiqueta(id)) ?? nodoDeEtiqueta(id)) : settled.renamed.get(id) ?? id);
  const moved = p.seleccion.filter((id) => !esEtiqueta(id)).map(follow);
  return { ...p, g: TP.settledOnPages(settled.g, moved, pt, p.valores), seleccion: p.seleccion.map(follow) };
}

/**
 * The loose control or indicator that the element of the panel array `array` becomes, with its terminal on the
 * diagram, its box's corner at (x, y): `{ g, id }`, or null for an element that has none. Its label is the palette's
 * ("Numeric", measured); its value is its default, not the element's (unverified).
 */
function looseElement(g, ctx, array, x, y) {
  const made = controlForElement(array.config.type.array, array.tipo);
  if (!made) return null;
  return Gr.crearEnPanel(g, ctx.cat, made.block, x, y, etiquetaNueva(made.block, made.config), made.config);
}

/**
 * Releasing a dragged element outside its array takes it out (reports/2026-10-23-array-remove-element.md §1): it becomes
 * a loose control where it was dropped, with its own terminal, and the array is empty again, its wires kept to break.
 * Released inside the array, nothing changes.
 */
function takeElementOut(p, ctx, accion, pt) {
  const array = p.g.nodos.find((n) => n.id === accion.nodo);
  const box = caja(array);
  const inside = pt.x >= box.x && pt.x < box.x + box.ancho && pt.y >= box.y && pt.y < box.y + box.alto;
  if (inside) return { ...p, accion: null };
  const dropped = draggedElementBox(p, accion);
  const made = controlForElement(array.config.type.array, array.tipo);
  const valueBoxOffset = made ? cajaObjeto(made.block, 0, 0, made.config).casilla : 0;
  const loose = looseElement(emptyArrayAgain(p.g, array.id), ctx, array, dropped.x - valueBoxOffset, dropped.y);
  if (!loose) return { ...p, accion: null };
  return { ...p, g: loose.g, seleccion: [loose.id], accion: null };
}

/** Where the element being dragged out is, moved with the pointer. */
function draggedElementBox(p, accion) {
  const box = elementBox(p.g.nodos.find((n) => n.id === accion.nodo), accion.k);
  return { ...box, x: box.x + accion.x - accion.x0, y: box.y + accion.y - accion.y0 };
}

/**
 * Ctrl+C and Ctrl+X on a selected element: the loose control it would become, as a fragment to paste (unverified:
 * pasting what LabVIEW cut was not tried). `copyFragment` and `copySelection` take it from a graph that has it.
 */
export function elementFragment(p, ctx, copyOf) {
  const array = selectedElementArray(p);
  const loose = array && looseElement(p.g, ctx, array, array.panel.x, array.panel.y);
  return loose ? copyOf(loose.g, [loose.id]) : null;
}

/** A double click on a tab types the name of its page, with all of it selected (measured, DT-188). */
export const typePageName = (p, id, index) => ({ ...p, accion: null, menu: null, edicion: TP.typedPageName(p.g.nodos.find((n) => n.id === id), index) });

/** El valor de un control booleano pasa de TRUE a FALSE y al revés. */
const alternar = (g, n) => CV.setCurrentValue(g, n.id, !valorActual(n));

/** El menú de clic derecho de un objeto del panel, en el inventario; los numéricos aún no están capturados. */
export function menuDe(n, onElement = false, place) {
  if (isFreeLabel(n)) return FL.PANEL_MENU_ROOT;
  // A map or a set, and the place of its elements that was clicked (collection-menus.ts).
  if (isCollectionObject(n)) return COM.panelMenuRoot(n, place);
  if (LM.panelMenuRoot(n)) return LM.panelMenuRoot(n);
  if (TP.isTab(n)) return TM.TAB_MENU;
  // An array control (labview-captures/array-2d/panel-array-menu-index.png), the same for the indicator (measured, array-typing/). Its typed
  // ELEMENT has a menu of its own; the index and the margin of the shell keep the array's.
  // A user's cluster: its measured menu (cluster-menus.mjs). An element's own menu is not built yet; the shell's opens instead.
  if (isUserCluster(n)) return CLUSTER_MENU_ROOT;
  if (n.tipo === "arr-control" || n.tipo === "arr-indicator") return (onElement && elementMenuRoot(n)) || "context.panel-array";
  // A graph's menu, with its settings (labview-captures/graphs/10..45); the same root in Run mode is another one (graph-menus.mjs).
  if (isGraph(n)) return `context.${n.tipo}`;
  // A Text Ring or a Menu Ring has its own menus, measured (DT-091).
  if (isPanelRing(n)) return ringMenuRoot(n);
  // An enum control or indicator has its own menus, measured (DT-049).
  if (esEnum(n.config?.type) && (n.tipo === "control" || n.tipo === "indicator")) return n.tipo === "control" ? "context.enum-control" : "context.enum-indicator";
  // A VISA resource name (reports/2026-10-26-visa-resource-name-look.md Q5).
  // The panel's indicator was not measured: its menu does not open yet.
  if (n.tipo === "visa-control") return "context.visa-control";
  // A DAQ name control and indicator, by their kind (reports/2026-11-15-daqname-menus.md Q1).
  if (isDaqNamePanelObject(n)) return daqNamePanelMenuRoot(n);
  // A File Path Control and Indicator share a menu; the indicator's Change to Control is a variant (diagram-editing.mjs).
  if (n.tipo === "path-control" || n.tipo === "path-indicator") return "context.path-control";
  // A Time Stamp control and indicator share a menu (time-and-compare/time-stamp-control-menu.png).
  if (CONTROLES[n.tipo]?.timeStamp) return VM.TIME_STAMP_MENU;
  // A Variant control and indicator share a menu (variant-menus.mjs).
  if (VM.panelMenuRoot(n)) return VM.panelMenuRoot(n);
  // A numeric control, measured with its Create ▸ (property-node-panel/pc2.png); the indicator's was not read.
  if (n.tipo === "control") return "context.numeric-panel-control";
  if (n.tipo === "bool-control") return "context.boolean-control";
  if (n.tipo === "bool-indicator") return "context.boolean-indicator";
  // A String Control and Indicator (reports/2026-11-27-string-menus.md).
  return SM.panelMenuRoot(n);
}

// ——— Escribir en una etiqueta ———

/** Doble clic en una etiqueta: se escribe en ella, con todo el texto seleccionado. */
/**
 * A double click on empty panel space starts a free label there (DT-085), typed into at once. As on the diagram, the
 * graph before it is kept: cancelled or confirmed empty, it leaves no step of undo (measured).
 */
export function startFreeLabel(p, ctx, point) {
  const corner = FL.cornerForClick("panel", point);
  const created = Gr.crearNodo(p.g, ctx.cat, FREE_LABEL, undefined, undefined);
  // A free label of the panel has no place on the diagram.
  const onThePanel = ({ x: _x, y: _y, ...rest }) => ({ ...rest, panel: { x: corner.x, y: corner.y }, label: { text: "" } });
  const placed = { ...created.g, nodos: created.g.nodos.map((n) => (n.id === created.id ? onThePanel(n) : n)) };
  const g = TP.settledOnPages(placed, [created.id], point, p.valores);
  return { ...p, g, seleccion: [], accion: null, menu: null, edicion: { nodo: created.id, etiqueta: true, libre: true, texto: "", todo: false, graphBefore: p.g } };
}

/** A double click on a free label types into it again, with all its text selected. */
export function editFreeLabel(p, id) {
  const node = p.g.nodos.find((candidate) => candidate.id === id);
  return isFreeLabel(node) ? { ...p, edicion: { ...Et.editar(node), libre: true }, seleccion: [], accion: null } : p;
}

export function editar(p, id) {
  const n = p.g.nodos.find((m) => m.id === id);
  return n ? { ...p, edicion: Et.editar(n), seleccion: [], accion: null } : p;
}

/** Ctrl+A while typing into a label, a control's box or an array element: all its text is selected. */
export const seleccionarTodoTexto = (p) => (p.edicion ? { ...p, edicion: Et.seleccionarTodo(p.edicion) } : p);

export const teclear = (p, tecla) => {
  if (!p.edicion) return p;
  if (p.edicion.listCell && LE.NAVIGATING_KEYS.has(tecla)) return LE.navigate(p, tecla, caja);
  // En la casilla de un control numérico Intro no baja de línea: confirma. En la de
  // uno de cadena sí baja, y se confirma con Enter Text o con un clic fuera.
  if (p.edicion.valor && !p.edicion.cadena && tecla === "Enter") return confirmar(p);
  return { ...p, edicion: Et.teclear(p.edicion, tecla) };
};

/**
 * Escribir en la casilla de un control: con un clic, el cursor al final de lo
 * que hay; con doble clic, todo seleccionado.
 */
export function editarValor(p, ctx, id, todo, campo) {
  const n = p.g.nodos.find((m) => m.id === id);
  // En un control de error se escribe en code (un número) o en source (varias líneas; Ctrl+Intro confirma).
  if (n && campo) return { ...p, edicion: { nodo: id, valor: true, campo, texto: String(valorError(n, p.valores)[campo]), todo, ...(campo === "source" ? { cadena: true } : {}) }, seleccion: [], accion: null };
  // `shown` remembers the text the box showed, so that confirming it untouched keeps the value it rounds.
  const shown = n && textoValor(n, ctx, p.valores);
  // A VISA resource name is text on one line: Enter confirms it, and it is kept as typed.
  // A path is read as String To Path reads it, with the host's rules, when it is confirmed.
  const kindOfText = esCadena(n) ? (CONTROLES[n.tipo].visa ? { resourceName: true } : { cadena: true }) : CONTROLES[n?.tipo]?.path ? { pathRules: ctx.pathRules ?? hostPathRules() } : CONTROLES[n?.tipo]?.timeStamp ? { timeStamp: true } : {};
  return n ? { ...p, edicion: { nodo: id, valor: true, texto: shown, shown, todo, ...kindOfText }, seleccion: [], accion: null } : p;
}

/**
 * Stretching the box of a panel array shows one more column for each cell width dragged to the right and, with two
 * dimensions, one more row for each cell height dragged down (the corner handle does both).
 */
function estirarArray(nodo, accion, pt) {
  const dimensions = dimensionsOfNode(nodo.config);
  const growsColumns = accion.lado === "derecha" || accion.lado === "esquina";
  const growsRows = dimensions === 2 && (accion.lado === "abajo" || accion.lado === "esquina");
  const columns = growsColumns ? accion.visibles0.columns + Math.round((pt.x - accion.x0) / accion.pasoAncho) : accion.visibles0.columns;
  const rows = growsRows ? accion.visibles0.rows + Math.round((pt.y - accion.y0) / accion.pasoAlto) : accion.visibles0.rows;
  return { visibles: visibleSetting(dimensions, Math.max(1, rows), Math.max(1, columns)) };
}

/**
 * Una flecha del índice de un array: baja o sube la primera posición que se ve (nunca por debajo de 0). En uno de dos
 * dimensiones hay un índice por eje ("fila" o "columna").
 */
function pasoIndice(g, id, paso, eje = "columna") {
  const config = g.nodos.find((m) => m.id === id).config;
  const { row, column } = firstShown(config);
  const moved = eje === "fila" ? { row: Math.max(0, row + paso), column } : { row, column: Math.max(0, column + paso) };
  return Gr.fijarConfig(g, id, { indice: indexSetting(dimensionsOfNode(config), moved.row, moved.column) });
}

/** Escribir en un elemento de un array: con un clic, el cursor al final; con doble clic, todo seleccionado. */
export function editarElemento(p, ctx, id, k, todo) {
  const n = p.g.nodos.find((m) => m.id === id);
  if (!n || isUndefinedArray(n.config?.type)) return p;
  const t = tipoElemento(n);
  // Nothing is typed into a variant (measured on a Variant control).
  if (t === VARIANT) return p;
  // How a time stamp is typed in an array is not measured.
  if (t === TIME_STAMP) return p;
  if (isCollection(t)) return p;
  const dimensions = dimensionsOfNode(n.config);
  const v = readCell(valoresDeArray(n, p.valores), dimensions, k);
  // Un booleano se alterna con el clic, como un interruptor.
  if (t === "boolean") return { ...p, g: CV.setCurrentValue(p.g, id, writeCell(valoresDeArray(n, p.valores), dimensions, k, !v, t)), seleccion: [], accion: null };
  const texto = t === "string" ? String(v ?? "") : formatear(v ?? 0, t, ctx.separador);
  return { ...p, edicion: { nodo: id, valor: true, elem: k, texto, shown: texto, todo, ...(t === "string" ? { cadena: true } : {}) }, seleccion: [], accion: null };
}

/** The browse button of a path control chose `path`: it becomes the control's current value, as if it had been typed. */
export function fijarRuta(p, id, path) {
  const { [id]: _, ...valores } = p.valores ?? {};
  return { ...p, g: CV.setCurrentValue(p.g, id, path), valores };
}

/** The panel with the calendar of the Time Stamp control `id` open on the moment it shows. */
export function openTimeStampDialog(p, id, ctx) {
  const node = p.g.nodos.find((candidate) => candidate.id === id);
  return { ...p, timeStampDialog: TSD.open(node, p.valores?.[id] ?? valorActual(node), ctx.separador) };
}

/** Una flecha del incrementador: el valor sube o baja 1. */
function pasoValor(g, id, paso) {
  const n = g.nodos.find((m) => m.id === id);
  // The arrows of an enum move to the next or the previous item (whether they wrap around at
  // the ends is unverified; here they stop).
  if (isPanelRing(n)) return CV.setCurrentValue(g, id, arrowRingValue(ringItems(n.config), valorActual(n) ?? 0, paso));
  // The arrows of a time stamp move its seconds. Which part LabVIEW's move is not measured.
  if (CONTROLES[n.tipo]?.timeStamp) return CV.setCurrentValue(g, id, { seconds: BigInt(valorActual(n)?.seconds ?? 0) + BigInt(paso), fraction: BigInt(valorActual(n)?.fraction ?? 0) });
  const items = n.config?.type?.enum;
  if (items) return CV.setCurrentValue(g, id, Math.max(0, Math.min(items.length - 1, (valorActual(n) ?? 0) + paso)));
  return CV.setCurrentValue(g, id, steppedValue(valorActual(n), paso, tipoDe(n)));
}

/** Whether a press on `sobre` opens the list of a ring: operate mode, on a control's box (an indicator cannot be operated). */
export function opensRingList(p, sobre) {
  const node = p.g.nodos.find((candidate) => candidate.id === sobre?.id);
  return isPanelRing(node) && node.tipo === "control" && (sobre.tipo === "casilla" || sobre.tipo === "objeto");
}

/** The list of a ring's items, opened at the top left of its box (measured, reports/2026-11-15-rings.md §6). */
export function openRingList(p, id) {
  const box = caja(p.g.nodos.find((candidate) => candidate.id === id));
  return { ...p, lista: { nodo: id, x: box.x + box.casilla, y: box.y }, seleccion: [], accion: null };
}

/**
 * A press while the list is open: a row picks its item, which gives the ring the item's value; anywhere else (or on the
 * greyed `<Other>...` row) closes the list and does nothing.
 */
export function pressRingList(p, sobre) {
  const closed = { ...p, lista: null };
  if (sobre?.tipo !== "fila-ring") return closed;
  const { [sobre.id]: _, ...valores } = p.valores ?? {};
  return { ...closed, g: withPickedRingItem(p.g, sobre.id, sobre.k), valores };
}

/**
 * Confirmar lo escrito (Intro, el botón Enter Text o un clic fuera). Una
 * etiqueta cambia en los dos lienzos; en una casilla, lo que no es un número
 * deja el valor como estaba.
 */
export function confirmar(p) {
  const e = p.edicion;
  if (!e) return p;
  // A free label confirmed empty vanishes (measured).
  if (e.libre && e.texto === "") return { ...p, g: e.graphBefore ?? Gr.borrar(p.g, [e.nodo]), edicion: null, seleccion: [] };
  if (!e.valor) return { ...p, g: withLabelText(p.g, e.nodo, e.texto), edicion: null };
  if (e.listCell) return LE.takeTypedCell(p);
  if (e.tab !== undefined) return { ...p, g: withPageNamed(p.g, e.nodo, e.tab, e.texto), edicion: null };
  // A control shows 6 significant digits: reading back the text it showed would round its value.
  if (e.texto === e.shown) return { ...p, edicion: null };
  // Un elemento de un array: se lleva a su tipo; lo que no vale lo deja como estaba.
  if (e.elem !== undefined) {
    const n = p.g.nodos.find((m) => m.id === e.nodo);
    const t = tipoElemento(n);
    const v = leerElemento(e.texto, t);
    if (v === undefined) return { ...p, edicion: null };
    const { [e.nodo]: _, ...valores } = p.valores ?? {};
    return { ...p, g: CV.setCurrentValue(p.g, e.nodo, writeCell(valoresDeArray(n, p.valores), dimensionsOfNode(n.config), e.elem, v, t)), valores, edicion: null };
  }
  // Un campo de un control de error: code se lleva a I32 y source se guarda tal cual.
  if (e.campo) {
    const n = p.g.nodos.find((m) => m.id === e.nodo);
    const valor = e.campo === "code" ? (() => { const l = leerNumero(e.texto, "i32"); return l && convertirValor(l.valor, "i32"); })() : e.texto;
    if (valor === null || valor === undefined) return { ...p, edicion: null };
    const { [e.nodo]: _, ...valores } = p.valores ?? {};
    return { ...p, g: CV.setCurrentValue(p.g, e.nodo, { ...valorError(n, p.valores), [e.campo]: valor }), valores, edicion: null };
  }
  // A string is kept as typed, with its newlines, and read in its display style (DT-110); a VISA resource name as typed.
  if (e.cadena || e.resourceName) {
    const { [e.nodo]: _, ...valores } = p.valores ?? {};
    const node = p.g.nodos.find((m) => m.id === e.nodo);
    return { ...p, g: CV.setCurrentValue(p.g, e.nodo, e.cadena ? typedValue(e.texto, node?.config) : e.texto), valores, edicion: null };
  }
  // A text that says no time and no date leaves the value it had.
  if (e.timeStamp) {
    const node = p.g.nodos.find((m) => m.id === e.nodo);
    const typed = e.texto === e.shown ? null : timeStampFromText(e.texto, p.valores?.[e.nodo] ?? valorActual(node));
    return typed ? { ...fijarRuta(p, e.nodo, typed), edicion: null } : { ...p, edicion: null };
  }
  // Every text is a path: Not A Path when it says so, the empty path when it is empty (measured, reports/2026-10-26-path-type.md §4).
  if (e.pathRules) {
    const { [e.nodo]: _, ...valores } = p.valores ?? {};
    return { ...p, g: CV.setCurrentValue(p.g, e.nodo, pathFromText(e.texto, e.pathRules)), valores, edicion: null };
  }
  // A control's type does not change when typed into: the value is taken to its representation. An I64 or U64 is read
  // in it, digit by digit (DT-122); the others as a DBL first, so a fraction typed into an integer is rounded.
  const n = p.g.nodos.find((m) => m.id === e.nodo);
  const leido = leerNumero(e.texto, isWideInteger(representacion(tipoDe(n))) ? tipoDe(n) : "number");
  if (!leido) return { ...p, edicion: null };
  const { [e.nodo]: _, ...valores } = p.valores ?? {};
  return { ...p, g: CV.setCurrentValue(p.g, e.nodo, convertirValor(leido.valor, tipoDe(n))), valores, edicion: null };
}

// ——— Teclado ———

/** Esc deja la etiqueta como estaba o lo que está a medias; si no hay nada, vacía la selección. */
export function escape(p) {
  if (p.menu) return { ...p, menu: null };
  if (p.lista) return { ...p, lista: null };
  // Escape cancels a free label just started, the whole of it (measured).
  if (p.edicion?.graphBefore) return { ...p, g: p.edicion.graphBefore, edicion: null };
  if (p.edicion) return { ...p, edicion: null };
  if (p.accion) return { ...p, accion: null };
  return { ...p, seleccion: [] };
}

/**
 * Supr y Retroceso borran los objetos seleccionados; su terminal se va del diagrama, pero **sus cables se
 * quedan, rotos, con un extremo suelto donde estaba el terminal** (DT-046;
 * labview-captures/create-paste/panel-delete-control-diagram-leaves-broken-wire.png). `placeOf(node, port)`
 * es ese punto del diagrama. Una etiqueta sola no se borra.
 */
export function borrarSeleccion(p, placeOf) {
  // An element of a cluster that follows a type definition is the definition's: Delete does nothing (measured).
  if (selectsLockedElement(p.g, p.seleccion)) return p;
  // A selected element goes alone: the array is empty again, its wires kept to break (2026-10-23-array-remove-element.md §2).
  const array = selectedElementArray(p);
  if (array) return { ...p, g: emptyArrayAgain(p.g, array.id), seleccion: [] };
  const nodos = p.seleccion.filter((id) => !esEtiqueta(id));
  // A cluster takes its elements with it (DT-106).
  return nodos.length ? { ...p, g: Gr.borrarDejandoCables(p.g, withDescendants(p.g, nodos), placeOf), seleccion: [] } : p;
}

/** Las flechas mueven la selección un píxel; con Shift, 8 (spec/05 regla 36). */
export function flecha(p, ctx, tecla, shift) {
  const paso = shift ? 8 : 1;
  const [dx, dy] = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[tecla] ?? [0, 0];
  if (!p.seleccion.length || (!dx && !dy)) return p;
  const movido = moverA({ ...p, accion: { tipo: "mover", x: 0, y: 0 } }, ctx, { x: dx, y: dy });
  return { ...p, g: movido.g };
}

/** El grafo cambió en la otra ventana: se toma, y lo que ya no existe deja de estar seleccionado. */
export function recibir(p, g) {
  const existe = new Set(g.nodos.map((n) => n.id));
  const seleccion = p.seleccion.filter((id) => existe.has(esEtiqueta(id) ? nodoDeEtiqueta(id) : id));
  const edicion = p.edicion && existe.has(p.edicion.nodo) ? p.edicion : null;
  return { ...p, g, seleccion, edicion, menu: p.menu && existe.has(p.menu.nodo) ? p.menu : null };
}
