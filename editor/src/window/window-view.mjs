// Las ventanas de un VI y sus paletas, calcadas de LabVIEW 2026Q3, como HTML.
//
// Qué se pinta, en qué orden y en qué estado sale del inventario (reglas 52 y
// 55); este módulo sólo decide la disposición, que es de spec/06-visual.md. Las
// posiciones se calculan aquí, con las medidas de las capturas, y no en el CSS:
// así un test puede comprobarlas sin navegador.
//
// Medidas: capturas a escala 150 %, divididas entre 1,5; la zona cliente empieza
// 2 px a la derecha y 38 px por debajo de la esquina de la captura.

import * as G from "../common/glyphs.mjs";
import { reorderToolbarHtml } from "../front-panel/cluster-reorder-view.mjs";
import { textWidth } from "../common/liberation-sans-width.mjs";
import { hidesToolbarItem } from "./global-window.mjs";
import { esHueco, nombreVeredicto, ultimo } from "../common/labview-inventory.mjs";
import { PALETTE_FOOT_ENTRIES, PALETTE_TITLE_ENTRIES, paletteElements } from "../common/palette-elements.mjs";

/** The classes that make a Front Panel's canvas the root of its panel style (DT-058), whichever it is. */
const panelStyleClasses = (panelStyle) => (panelStyle ? ` sd-panel sd-style-${panelStyle}` : "");

export const MEDIDAS = {
  altoMenus: 29 / 1.5, // filas 0–28 de la zona cliente
  altoSurco: 5 / 1.5, // filas 29–33
  altoBarra: 33 / 1.5, // filas 34–66
  altoBordeBarra: 3 / 1.5, // filas 67–69; el lienzo empieza en la 70
  altoEstado: 16, // 16 rows under the strip's 1 px top line (reports/2026-11-24-typedef-mark-and-footer.md Q3)
  anchoCanalon: 16, // la franja de la barra de desplazamiento: 24 px
  pasoRejilla: 12, // la rejilla del panel: cada 18 px, desde el borde
  margenBarra: 50.5, // el centro del glifo de Run cae en 93 px
  centroEnterText: 24 / 1.5, // la marca de Enter Text, en el hueco a la izquierda de Run
  anchoBoton: 23,
  anchoBotonDesplegable: 36.5,
  espacioSeparado: 4,
  anchoTextSettings: 146.7, // 399–619 px
  anchoControlType: 122, // the control editor's ring: "Strict Type Def." is its widest row
  anchoBusqueda: 300, // 1340–1790 px
  antesDeBusqueda: 25.3, // entre el indicador de versión y la búsqueda
  entreDerecha: 1.5,
  margenDerecha: 1.2, // entre la ayuda y la zona de los iconos
  pasoIcono: 33.3,
  ladoIcono: 32.7,
  iconoArriba: 5.3,
  iconoDerecha: 0.7,
};
MEDIDAS.altoCabecera = MEDIDAS.altoMenus + MEDIDAS.altoSurco + MEDIDAS.altoBarra + MEDIDAS.altoBordeBarra;

/**
 * La paleta, de `paletas/functions-programming-desplegada.png`. Las columnas y
 * las filas se cuentan desde su borde exterior, que mide 1 px; las medidas
 * quedan desde dentro del borde.
 */
const DENTRO = (px) => (px - 1) / 1.5;
export const MEDIDAS_PALETA = {
  ancho: 318 / 1.5, // columnas 0–317, con los bordes
  altoTitulo: 33 / 1.5, // filas 1–33
  altoSeparador: 3 / 1.5, // filas 34–36
  altoFila: 21, // paso de las categorías: 31,5 px
  altoCabecera: 16, // la cabecera de una categoría desplegada es más baja
  margenTexto: 8, // la tinta de la primera letra, en la columna 13
  flechaX: DENTRO(301), // columnas 301–310
  flechaArriba: 2, // 3 px bajo el borde de la fila
  pasoIcono: 48, // 72 px en los dos ejes
  anchoCarpeta: 40, // columnas 12–71
  altoCarpeta: 40, // de la pestaña, en la fila 84, al pie de la caja, en la 143
  margenRejilla: DENTRO(12),
  sobreRejilla: (84 - 37) / 1.5 - 16, // de la cabecera desplegada a la pestaña
  bajoRejilla: 7, // del pie de la última caja al fondo gris: 10,5 px
  columnas: 4,
  altoFlechas: 18, // el centro de las flechas dobles, 13,5 px bajo la última fila
  altoEnlace: 31 / 1.5,
  /** A grid whose folders carry their label (Connectivity's) is this much taller per row, for the label under each icon. */
  altoEtiqueta: 20,
  altoPie: 6.5 / 1.5,
};

/**
 * Una subpaleta, de `paletas/functions-numeric.png`: una ventana aparte, con
 * borde, sombra y barra de título como la paleta, y una rejilla de iconos.
 * Columnas y filas desde su borde exterior, en la columna 296 y la fila 117.
 */
export const MEDIDAS_SUBPALETA = {
  borde: 1 / 1.5,
  altoTitulo: 36 / 1.5, // filas 118–153: 2 px más que la de la paleta
  altoSeparador: 3 / 1.5, // filas 154–156
  lado: 32, // la caja de un icono: 48 px
  paso: 48, // 72 px en los dos ejes
  margenIzquierdo: (311 - 297) / 1.5, // de dentro del borde a la primera caja
  margenDerecho: (749 - 719) / 1.5, // de la última caja a fuera del borde
  sobreRejilla: (194 - 157) / 1.5, // del separador a la primera caja
  bajoRejilla: (696 - 674) / 1.5, // de la última caja a fuera del borde
  subeCarpeta: 4 / 1.5, // una carpeta va 4 px por encima del centro de su celda
  nombreArriba: 4, // el nombre de lo que está bajo el ratón: su centro, 12 px bajo el separador
  /** De la esquina de una carpeta, sin abrir, a la de su subpaleta. */
  anclaX: (296 - 231) / 1.5, // la carpeta Numeric empieza en la columna 231
  anclaY: (117 - 87) / 1.5, // y en la fila 87
};

/**
 * Cómo reparte LabVIEW cada subpaleta en su rejilla. Es disposición: el
 * inventario da el orden y esto, las columnas y las celdas que se saltan.
 * `celdas` fija [fila, columna] de un elemento; los siguientes siguen desde él.
 */
const REJILLAS = {
  "palette.functions.programming.numeric": { columnas: 6, celdas: { "expression-node": [6, 5] } },
  "palette.controls.modern.numeric": { columnas: 4, celdas: {} },
  "palette.controls.modern.boolean": { columnas: 3, celdas: {} },
  "palette.functions.programming.numeric.conversion": { columnas: 4, celdas: {} },
  "palette.functions.programming.numeric.math-and-scientific-constants": { columnas: 4, celdas: {} },
  "palette.functions.programming.numeric.data-manipulation": { columnas: 4, celdas: {} },
  "palette.functions.programming.boolean": { columnas: 5, celdas: { "and-array-elements": [2, 0] } },
  "palette.functions.programming.comparison": { columnas: 3, celdas: {} },
  // Mathematics and its elementary functions (reports/2026-12-24-elementary-math.md §1).
  "palette.functions.mathematics": { columnas: 3, celdas: {} },
  "palette.functions.mathematics.elementary-and-special-functions": { columnas: 3, celdas: {} },
  "palette.functions.mathematics.elementary-and-special-functions.trigonometric-functions": { columnas: 6, celdas: {} },
  "palette.functions.mathematics.elementary-and-special-functions.exponential-functions": { columnas: 6, celdas: {} },
  "palette.functions.mathematics.elementary-and-special-functions.hyperbolic-functions": { columnas: 6, celdas: {} },
  // Its nine palettes of special functions (reports/2026-12-24-special-functions-look.md §1).
  "palette.functions.mathematics.elementary-and-special-functions.gating-functions": { columnas: 3, celdas: {} },
  "palette.functions.mathematics.elementary-and-special-functions.discrete-math": { columnas: 5, celdas: { permute: [1, 0], "continued-fraction": [2, 0] } },
  "palette.functions.mathematics.elementary-and-special-functions.bessel-functions": { columnas: 3, celdas: { "modified-bessel-function-iv": [1, 0], "spherical-bessel-function-jn": [2, 0], "airy-functions": [3, 0], "kelvin-functions-be": [4, 0] } },
  "palette.functions.mathematics.elementary-and-special-functions.gamma-functions": { columnas: 4, celdas: {} },
  "palette.functions.mathematics.elementary-and-special-functions.hypergeometric-functions": { columnas: 3, celdas: {} },
  "palette.functions.mathematics.elementary-and-special-functions.elliptic-integrals": { columnas: 2, celdas: {} },
  "palette.functions.mathematics.elementary-and-special-functions.exponential-integrals": { columnas: 3, celdas: {} },
  "palette.functions.mathematics.elementary-and-special-functions.error-functions": { columnas: 3, celdas: { "fresnel-integrals": [2, 0] } },
  "palette.functions.mathematics.elementary-and-special-functions.elliptic-and-parabolic-functions": { columnas: 2, celdas: {} },
  "palette.functions.programming.timing": { columnas: 4, celdas: {} },
  "palette.functions.programming.structures": { columnas: 4, celdas: {} },
  // String, de labview-captures/string/string-subpaleta.png: 5 columnas y 28 elementos.
  "palette.functions.programming.string": { columnas: 5, celdas: {} },
  // Number/String Conversion: 7 columnas; la segunda fila, cuatro funciones y Scan Value al final.
  "palette.functions.programming.string.number-string-conversion": { columnas: 7, celdas: { "scan-value": [1, 6] } },
  "palette.functions.programming.string.additional-string-functions": { columnas: 4, celdas: {} },
  "palette.functions.programming.string.path-array-string-conversion": { columnas: 4, celdas: {} },
  "palette.functions.programming.string.flatten-unflatten-string": { columnas: 2, celdas: {} },
  "palette.controls.modern.string-and-path": { columnas: 3, celdas: {} },
  // Variant & Class: Variant and LabVIEW Object (reports/2026-12-24-variant-look-panel.md Q1).
  "palette.controls.modern.variant-and-class": { columnas: 2, celdas: {} },
  // Array, de labview-captures/array/subpaleta-array-5-columnas.png: 5 columnas y 34 elementos; en la
  // última fila, Remove Duplicates y, dejando una celda libre, las tres carpetas.
  "palette.functions.programming.array": { columnas: 5, celdas: { unsorted: [6, 2] } },
  // Its folders, in two columns as LabVIEW for Linux draws them (reports/2026-12-25-array-rest.md §C).
  "palette.functions.programming.array.unsorted": { columnas: 2, celdas: {} },
  "palette.functions.programming.array.sorted-array": { columnas: 2, celdas: {} },
  "palette.functions.programming.array.matrix": { columnas: 5, celdas: {} },
  // Dialog & User Interface, de labview-captures/errores/59-paleta-dialog-ui.png: 4 columnas y 23 elementos.
  "palette.functions.programming.dialog-and-user-interface": { columnas: 4, celdas: { events: [5, 0] } },
  // Its folders begin a row, and Events has two (reports/2027-01-01-dynamic-events-look.md §1).
  "palette.functions.programming.dialog-and-user-interface.events": { columnas: 4, celdas: {} },
  // Cluster, Class, & Variant, from labview-captures/cluster/pal_s.png: 5 columns; rows 1 and 3 end with a free cell,
  // and the last row holds only the Variant folder, in its fifth column.
  "palette.functions.programming.cluster-class-and-variant": { columnas: 5, celdas: { "cluster-constant": [1, 0], "lv-object-constant": [3, 0], variant: [4, 4] } },
  // Variant: 3 columns; the second and the last rows have free cells (reports/2026-12-24-variant-look-diagram.md Q1).
  "palette.functions.programming.cluster-class-and-variant.variant": { columnas: 3, celdas: { "get-variant-attribute": [2, 0], "data-type-parsing": [3, 2] } },
  // Data Containers (Array, Matrix & Cluster), de errores/300-controls-data-containers.png: 2 columnas y 8 elementos.
  "palette.controls.modern.data-containers": { columnas: 2, celdas: {} },
  "palette.controls.modern.list-table-and-tree": { columnas: 3, celdas: {} },
  // Graph, from labview-captures/graphs/01-palette-graph-grid.png: 4 × 4; the last row has the folder Controls, a free cell, 3D Picture and 3D Graph.
  "palette.controls.modern.graph": { columnas: 4, celdas: { "3d-picture": [3, 2] } },
  // Its folder Controls, from 02-palette-graph-subfolder-controls.png: 4 + 3.
  "palette.controls.modern.graph.controls": { columnas: 4, celdas: {} },
  // I/O, from labview-captures/visa/controls-modern-io.png: 3 columns and 13 elements, five rows (reports/2026-10-25-visa-palettes.md §4).
  "palette.controls.modern.io": { columnas: 3, celdas: {} },
  // DAQ Name Controls, from labview-captures/daqmx-types/ctlpal.png (reports/2026-11-06-daqmx-types.md, "Panel"): rows of 2, 3 and 2.
  "palette.controls.modern.io.daqmx-name-controls": { columnas: 3, celdas: { "physical-channel": [1, 0], "device-name": [2, 0] } },
  // Application Control: 5 columns and 5 rows, every cell filled; the last row is the five subpalettes
  // (labview-captures/reports/2026-11-14-application-control-palette.md).
  "palette.functions.programming.application-control": { columnas: 5, celdas: {} },
  // Functions ▸ Instrument I/O and below, from labview-captures/visa/functions-*.png (reports/2026-10-25-visa-palettes.md §1–3).
  // Instrument I/O is a category of the palette, so it unfolds in the palette's four columns; its cells are the measured ones
  // (the window of LabVIEW is three columns wide: Instr Drivers alone on the first row, VISA, GPIB and Serial on the second).
  "palette.functions.instrument-io": { columnas: 3, celdas: { visa: [1, 0] } },
  "palette.functions.instrument-io.visa": { columnas: 3, celdas: {} },
  "palette.functions.instrument-io.visa.visa-advanced": { columnas: 3, celdas: {} },
  // Bus/Interface Specific: 5 × 3, the third cell of the first row empty.
  "palette.functions.instrument-io.visa.visa-advanced.bus-interface-specific": { columnas: 5, celdas: { "visa-set-i-o-buffer-size": [0, 3] } },
  "palette.functions.instrument-io.visa.visa-advanced.bus-interface-specific.visa-usb": { columnas: 4, celdas: { "visa-get-usb-interrupt-data-vi": [0, 3] } },
  "palette.functions.instrument-io.visa.visa-advanced.event-handling": { columnas: 4, celdas: { "select-event-type-ctl": [1, 3] } },
  // Register Access: 8 × 3; the last row has three functions, a gap of three cells, VISA Move and the Low Level folder.
  "palette.functions.instrument-io.visa.visa-advanced.register-access": { columnas: 8, celdas: { "visa-move": [2, 6] } },
  "palette.functions.instrument-io.visa.visa-advanced.register-access.low-level-register-access": { columnas: 4, celdas: { "visa-peek-8": [1, 0], "visa-poke-8": [2, 0] } },
  "palette.functions.instrument-io.visa.visa-advanced.bus-interface-specific.serial": { columnas: 4, celdas: {} },
  "palette.functions.instrument-io.serial": { columnas: 4, celdas: {} },
  // Functions ▸ Connectivity, from labview-captures/connectivity-palette/p2d.png (reports/2026-11-06-connectivity-palette.md): 4 columns, every
  // cell a folder with its label under the icon; the gaps are the entries that LabVIEW's folder lists without a palette of their own
  // (Advanced Memory, Internet, DIAdem). Libraries & Executables is one row of two cells.
  "palette.functions.connectivity": { columnas: 4, etiquetas: true, celdas: { "web-services": [0, 3], datafinder: [3, 1] } },
  "palette.functions.connectivity.libraries-executables": { columnas: 2, celdas: {} },
  // Functions ▸ Programming ▸ File I/O and its subpalettes, from labview-captures/file-io/ (reports/2026-10-26-file-io-palette.md §1-2).
  // The top level is 6 rows of 4: Waveform File I/O alone at the start of the last row and Advanced File Functions at its end.
  "palette.functions.programming.file-io": { columnas: 4, celdas: { "waveform-file-i-o": [5, 0], "advanced-file-functions": [5, 3] } },
  "palette.functions.programming.file-io.file-constants": { columnas: 3, celdas: {} },
  // Configuration File OVIs: 6 columns; the second row has Get Key Names, Get Section Names and, after a gap, Not A Config Data Refnum.
  "palette.functions.programming.file-io.configuration-file-vis": { columnas: 6, celdas: { "get-key-names-vi": [1, 1], "not-a-config-data-refnum-vi": [1, 4] } },
  // TDM Streaming: 4 columns; its third row ends with a gap and the folder Advanced TDMS.
  "palette.functions.programming.file-io.tdm-streaming": { columnas: 4, celdas: { "advanced-tdms": [2, 3] } },
  // Advanced TDMS: 5 columns; the third row has folders (only the first two were read).
  "palette.functions.programming.file-io.tdm-streaming.advanced-tdms": { columnas: 5, celdas: { "tdms-advanced-synchronous-i-o": [2, 0] } },
  // Storage/DataPlugin: 4 columns; Delete Data.vi sits at the end of the second row, after a gap.
  "palette.functions.programming.file-io.storage-dataplugin": { columnas: 4, celdas: { "delete-data-vi": [1, 3] } },
  // Advanced Storage: 3 columns; the first row has two VIs and a gap, the second row starts with Set Property.vi.
  "palette.functions.programming.file-io.storage-dataplugin.advanced-storage": { columnas: 3, celdas: { "set-property-vi": [1, 0] } },
  "palette.functions.programming.file-io.zip": { columnas: 3, celdas: {} },
  "palette.functions.programming.file-io.xml": { columnas: 1, celdas: {} },
  "palette.functions.programming.file-io.xml.labview-schema": { columnas: 2, celdas: {} },
  "palette.functions.programming.file-io.waveform-file-i-o": { columnas: 3, celdas: {} },
  // Advanced File Functions: 6 columns and 7 rows; row 5 is the path functions, row 6 ends with the folders Datalog and Packed Library.
  "palette.functions.programming.file-io.advanced-file-functions": { columnas: 6, celdas: {} },
  "palette.functions.programming.file-io.advanced-file-functions.datalog": { columnas: 3, celdas: { "read-datalog": [1, 0] } },
  "palette.functions.programming.file-io.advanced-file-functions.packed-library": { columnas: 3, celdas: {} },
  // Synchronization and its folders, and Controls ▸ Modern ▸ Refnum (reports/2026-12-27-synchronization-look.md §1, §7).
  "palette.functions.programming.synchronization": { columnas: 5, celdas: {} },
  "palette.functions.programming.synchronization.notifier-operations": { columnas: 5, celdas: { "wait-on-notification": [1, 2] } },
  "palette.functions.programming.synchronization.notifier-operations.advanced-notifier-waiting": { columnas: 2, celdas: {} },
  "palette.functions.programming.synchronization.occurrences": { columnas: 3, celdas: {} },
  // Collection and its folders (labview-captures/palettes-gap/map-palette.png, set-palette.png).
  "palette.functions.programming.collection": { columnas: 2, celdas: {} },
  "palette.functions.programming.collection.map": { columnas: 5, celdas: {} },
  "palette.functions.programming.collection.map.registration-map": { columnas: 3, celdas: {} },
  "palette.functions.programming.collection.set": { columnas: 5, celdas: { "set-union": [2, 0] } },
  "palette.controls.modern.refnum": { columnas: 5, celdas: { "datasocket-refnum": [1, 4], "event-callback-refnum": [2, 4] } },
  // Queue Operations: 5 columns, nine functions; the second row has four (the same report).
  "palette.functions.programming.synchronization.queue-operations": { columnas: 5, celdas: {} },
};
const REJILLA_POR_DEFECTO = { columnas: 6, celdas: {} };

/** Elementos de la barra que LabVIEW alinea a la derecha. Es disposición. */
const A_LA_DERECHA = ["save-version", "search", "nigel", "show-context-help-window"];
/**
 * Elementos de la barra que desaparecen mientras el OVI corre: los de editar.
 * Comprobado en LabVIEW 2026 Q3 (labview-captures/run/r1.png): quedan Run, Run
 * Continuously, Abort y Pause.
 */
const AL_EDITAR = ["text-settings", "align-objects", "distribute-objects", "resize-objects", "reorder", "clean-up-diagram"];
/** Elementos de la barra que sólo aparecen mientras se escribe, a la izquierda de Run. */
const AL_ESCRIBIR = ["enter-text", "list-warnings"];
/** De la paleta: lo que va en su barra de título o en su pie. */
const EN_TITULO = PALETTE_TITLE_ENTRIES;
const EN_PIE = PALETTE_FOOT_ENTRIES;
/** Filas que son órdenes y no llevan a una subpaleta: sin flecha. */
const ORDENES = ["select-a-vi", "select-a-control"];

export const TITULOS = {
  "front-panel": "Untitled 1 Front Panel",
  "block-diagram": "Untitled 1 Block Diagram",
  // Before the file is read: the page then sets its own title, with the kind the file holds (editor-window.mjs).
  "control-editor": "Control 1",
};

const px = (n) => `${Number(n.toFixed(2))}px`;
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rotulo = (e) => e.muestra ?? e.etiqueta;
const clases = (inv, id, base) => `${base}${esHueco(inv.resolver(id) ?? { estado: "todo" }) ? " hueco" : ""}`;

/** Ancho de un elemento de la barra; el indicador de versión se ajusta a su texto. */
export function anchoDe(e) {
  const n = ultimo(e.id);
  if (n === "text-settings") return MEDIDAS.anchoTextSettings;
  if (n === "control-type") return MEDIDAS.anchoControlType;
  if (n === "search") return MEDIDAS.anchoBusqueda;
  if (G.CON_DESPLEGABLE.has(n)) return MEDIDAS.anchoBotonDesplegable;
  if (G.BARRA[n]) return MEDIDAS.anchoBoton;
  return null;
}

/** Cuánto ocupa a la derecha la zona del connector pane y el icono. */
export const anchoZonaIconos = (ventana) =>
  (ventana === "front-panel" ? 2 : 1) * MEDIDAS.pasoIcono + MEDIDAS.iconoDerecha + 0.7;

/**
 * Dónde va cada elemento de la barra: los de la izquierda, por `left` desde el
 * margen; los de la derecha, por `right` desde la zona de los iconos.
 */
export function disposicionBarra(inv, ventana) {
  const elementos = inv.hijos(`window.${ventana}.toolbar`);
  const izquierda = elementos.filter((e) => !A_LA_DERECHA.includes(ultimo(e.id)) && !AL_ESCRIBIR.includes(ultimo(e.id)));
  const alEscribir = elementos.filter((e) => AL_ESCRIBIR.includes(ultimo(e.id)));
  const derecha = elementos.filter((e) => A_LA_DERECHA.includes(ultimo(e.id)));
  const sitios = new Map();
  let x = MEDIDAS.margenBarra;
  for (const e of izquierda) {
    if (e.separado) x += MEDIDAS.espacioSeparado;
    const ancho = anchoDe(e) ?? rotulo(e).length * 7 + 10;
    sitios.set(e.id, { left: x, ancho });
    x += ancho;
  }
  let r = MEDIDAS.margenDerecha;
  for (let i = derecha.length - 1; i >= 0; i--) {
    const e = derecha[i];
    const ancho = anchoDe(e);
    sitios.set(e.id, { right: r, ancho });
    if (i > 0) r += (ancho ?? 0) + (ultimo(derecha[i - 1].id) === "save-version" ? MEDIDAS.antesDeBusqueda : MEDIDAS.entreDerecha);
  }
  for (const e of alEscribir) sitios.set(e.id, { left: MEDIDAS.centroEnterText - MEDIDAS.anchoBoton / 2, ancho: MEDIDAS.anchoBoton, alEscribir: true });
  return { elementos: [...alEscribir, ...izquierda, ...derecha], sitios };
}

function elementoBarra(inv, e, sitio, extra) {
  const n = ultimo(e.id);
  // The same slot left of Run holds Enter Text while text is typed and, otherwise, the List Warnings triangle while
  // Show Warnings is on and the OVI has warnings (warnings-frame-stops §A2; which wins when both apply is unverified).
  const shown = n === "list-warnings" ? extra.conAvisos && !extra.editandoTexto : extra.editandoTexto;
  if (sitio.alEscribir && !shown) sitio = { ...sitio, oculto: true };
  // A global's toolbar leaves the places of Run, Abort, Pause and Search empty (global-window.mjs).
  if (extra.global && hidesToolbarItem(n)) sitio = { ...sitio, oculto: true };
  if (extra.ejecutando && AL_EDITAR.includes(n)) sitio = { ...sitio, oculto: true };
  const pos = sitio.left !== undefined ? `left:${px(sitio.left)}` : `right:${px(sitio.right)}`;
  const ancho = sitio.ancho !== null ? `;width:${px(sitio.ancho)}` : "";
  const estilo = `style="${pos}${ancho}${sitio.oculto ? ";visibility:hidden" : ""}"`;
  const id = `data-id="${esc(e.id)}"`;
  if (n === "text-settings")
    return `<div class="${clases(inv, e.id, "caja-valor")}" ${id} ${estilo}><span class="valor">${esc(rotulo(e))}</span><span class="triangulo">${G.TRIANGULO}</span></div>`;
  // The control editor's ring (DT-104): a value box showing the kind it has now, with its three kinds as the menu.
  if (n === "control-type")
    return `<div class="${clases(inv, e.id, "caja-valor")}" ${id} ${estilo}><span class="valor">${esc(extra.controlTypeLabel ?? rotulo(e))}</span><span class="triangulo">${G.TRIANGULO}</span></div>`;
  if (n === "search")
    return `<div class="${clases(inv, e.id, "caja-busqueda")}" ${id} ${estilo}><span class="selector">${G.SELECTOR}</span><span class="valor">${esc(rotulo(e))}</span><span class="lupa">${G.LUPA}</span></div>`;
  if (n === "save-version") return `<div class="${clases(inv, e.id, "texto-barra")}" ${id} ${estilo}>${esc(rotulo(e))}</div>`;
  if (G.BARRA[n]) {
    // The debugging buttons change glyph, enabled state and tooltip with the state of the OVI (debugging/debug-state.mjs).
    const state = extra.toolbar?.[n];
    const glifo = G.BARRA[state?.glyph] ?? (n === "run" && extra.ejecutando ? G.BARRA["run-en-marcha"] : n === "run" && extra.runRoto ? G.BARRA["run-roto"] : G.BARRA[n]);
    const triangulo = G.CON_DESPLEGABLE.has(n) ? `<span class="triangulo">${G.TRIANGULO}</span>` : "";
    // Abort sólo se enciende mientras el OVI corre (run/barra-run.png).
    const apagado = (state ? !state.enabled : n === "abort-execution" && !extra.ejecutando) ? " desactivado" : "";
    const tip = state?.tooltip ? ` data-tip="${esc(state.tooltip)}"` : "";
    return `<div class="${clases(inv, e.id, `boton${triangulo ? " con-desplegable" : ""}${apagado}${state?.isPressed ? " pulsado" : ""}`)}" ${id}${tip} ${estilo}><span class="glifo">${glifo}</span>${triangulo}</div>`;
  }
  // Algo que el editor aún no sabe dibujar: su etiqueta, para que aparezca igual.
  return `<div class="${clases(inv, e.id, "texto-barra")}" ${id} ${estilo}>${esc(rotulo(e))}</div>`;
}

const NO_SCROLL = { x: 0, y: 0 };

/** While a cluster is reordered, the Edit menu is greyed (reports/2026-11-16-cluster-panel.md §3). */
export const greyedWhileReordering = (menuId, extra) => !!extra.reorder && menuId.endsWith(".menu.edit");

/**
 * What is drawn on a canvas, shifted by its scroll `origin` (scrolling.mjs). The layer is the frame every object of
 * the canvas is placed in, so a point of the page minus the layer's corner is a point of the canvas.
 */
const scrolledLayer = (content, origin) => `<div class="capa-desplazada" style="transform:translate(${px(-origin.x)}, ${px(-origin.y)})">${content}</div>`;

/**
 * Pinta una ventana entera. `extra`: `lienzo`, lo que va dentro del lienzo (el
 * diagrama); `encima`, lo que va sobre todo (un menú de clic derecho);
 * `runRoto`, si el OVI no se puede ejecutar; `ejecutando`, si corre (modo Run),
 * `editandoTexto`, `conectorGlifo`, the connector pane drawn with its assigned cells,
 * `numeroOVI`, the number on the OVI's icon, `propiedades`, the OVI Properties dialog, and `panelStyle`, the style
 * the Front Panel is drawn in, `indice`, the HTML of a panel tiled at the right of the canvas and `anchoIndice`, its width (the Context Region index, DT-131 §6), `origin`, the point of the canvas at the top left of its visible area, and `reorder`,
 * the state of Reorder Controls In Cluster... while it is on (front-panel/cluster-reorder.mjs), and `global`,
 * `{ number }` for the window of a global (DT-116 §1).
 */
export function ventana(inv, nombre, estado, extra = {}) {
  const { lienzo = "", encima = "", origin = NO_SCROLL } = extra;
  const pre = `window.${nombre}`;
  const zona = anchoZonaIconos(nombre);
  const M = MEDIDAS;

  const menus = inv
    .hijos(`${pre}.menu`)
    // El texto va dos veces: el derecho, invisible, fija el ancho, para que la
    // cursiva de un hueco no desplace a los menús siguientes.
    .map((e) => `<div class="${clases(inv, e.id, `menu${estado.menuBarra?.id === e.id ? " abierto" : ""}${greyedWhileReordering(e.id, extra) ? " desactivado" : ""}`)}" data-id="${esc(e.id)}"><span class="medida">${esc(e.etiqueta)}</span><span class="texto">${esc(e.etiqueta)}</span></div>`)
    .join("");

  const { elementos, sitios } = disposicionBarra(inv, nombre);
  // Reorder Controls In Cluster... replaces the whole toolbar with its own (reports/2026-11-17-cluster-reorder.md §2).
  const barra = extra.reorder ? `<div class="sd-reorder-toolbar">${reorderToolbarHtml(extra.reorder)}</div>` : elementos.map((e) => elementoBarra(inv, e, sitios.get(e.id), extra)).join("");

  const iconos = [];
  let x = 1.3;
  // A global has no connector pane: its corner is one box with the globe, where the icon always is (global-window.mjs).
  if (nombre === "front-panel") {
    if (!extra.global) iconos.push(icono(inv, `${pre}.connector-pane`, x, extra.conectorGlifo ?? G.CONNECTOR_PANE));
    x += M.pasoIcono;
  }
  iconos.push(icono(inv, `${pre}.icon`, x, extra.global ? G.globalIcon(extra.global.number) : G.iconoOVI(extra.numeroOVI)));

  // The project and target the OVI is open in ("NewVI14.lvproj/My Computer", reports/2026-11-19-project-new-vi.md Q1), in a
  // box as wide as its text; an OVI in no project shows nothing there (reports/2026-11-24-typedef-mark-and-footer.md Q3, Q4).
  const instancia = extra.applicationInstance ? inv.entrada(`${pre}.application-instance`) : null;
  const estadoHTML = instancia ? `<div class="${clases(inv, instancia.id, "instancia")}" data-id="${esc(instancia.id)}">${esc(extra.applicationInstance)}</div>` : "";

  return `<div class="ventana ventana-${nombre}${extra.ejecutando ? " ejecutando" : ""}" data-id="${pre}">
  <div class="cabecera" style="height:${px(M.altoCabecera)}">
    <div class="menus" style="height:${px(M.altoMenus)};right:${px(zona)}">${menus}</div>
    <div class="surco" style="top:${px(M.altoMenus)};height:${px(M.altoSurco)};right:${px(zona)}"></div>
    <div class="barra" style="top:${px(M.altoMenus + M.altoSurco)};height:${px(M.altoBarra)};right:${px(zona)}">${barra}</div>
    <div class="borde-barra" style="top:${px(M.altoMenus + M.altoSurco + M.altoBarra)};height:${px(M.altoBordeBarra)}"></div>
    <div class="zona-iconos" style="width:${px(zona)};height:${px(M.altoMenus + M.altoSurco + M.altoBarra)}">${iconos.join("")}</div>
  </div>
  <div class="zona-lienzo" style="top:${px(M.altoCabecera)};bottom:${px(M.altoEstado)}">
    <div class="lienzo lienzo-${nombre}${extra.resaltando ? " resaltando" : ""}${extra.reorder ? " reordenando" : ""}${panelStyleClasses(extra.panelStyle)}" data-id="${pre}.workspace" style="background-position:${px(-origin.x)} ${px(-origin.y)}">${scrolledLayer(lienzo, origin)}</div>
    <div class="canalon" style="width:${px(M.anchoCanalon)}"><div class="barra-desplazamiento vertical" data-axis="y"></div></div>
    ${extra.indice ?? ""}
  </div>
  <div class="barra-estado" style="height:${px(M.altoEstado)}">${estadoHTML}<div class="barra-desplazamiento horizontal" data-axis="x" style="margin-right:calc(${px(M.anchoCanalon)} + ${px(extra.anchoIndice ?? 0)})"></div></div>
  ${estado.paleta ? paleta(inv, estado.paleta) + subpaletas(inv, estado.paleta) : ""}
  ${extra.propiedades ?? ""}
  ${extra.flotantes ?? ""}
  ${encima}
  ${estado.abierta ? explicacionFlotante(inv, estado.abierta) : ""}
</div>`;
}

function icono(inv, id, left, glifo) {
  return `<div class="${clases(inv, id, "icono-vi")}" data-id="${esc(id)}" style="left:${px(left)};top:${px(MEDIDAS.iconoArriba)};width:${px(MEDIDAS.ladoIcono)};height:${px(MEDIDAS.ladoIcono)}">${glifo}</div>`;
}

/** La paleta abierta. */
export function paleta(inv, estado) {
  const raiz = inv.entrada(estado.raiz);
  if (!raiz) return "";
  const P = MEDIDAS_PALETA;
  const hijo = (n) => inv.entrada(`${raiz.id}.${n}`);

  const chincheta = hijo("thumbtack");
  const busqueda = hijo("search");
  let html = `<div class="paleta" data-id="${esc(raiz.id)}" style="left:${px(estado.x)};top:${px(estado.y)};width:${px(P.ancho)}">`;
  html += `<div class="paleta-titulo" style="height:${px(P.altoTitulo)}">`;
  if (chincheta) html += `<div class="${clases(inv, chincheta.id, "chincheta")}" data-id="${esc(chincheta.id)}">${G.CHINCHETA}</div>`;
  // El nombre de la paleta es el título de una ventana: no se pinta como hueco.
  html += `<span class="paleta-nombre">${esc(raiz.etiqueta)}</span>`;
  if (busqueda)
    html += `<div class="${clases(inv, busqueda.id, "paleta-busqueda")}" data-id="${esc(busqueda.id)}"><span class="lupa">${G.LUPA_PALETA}</span><span class="valor">${esc(rotulo(busqueda))}</span></div>`;
  html += `</div><div class="paleta-separador" style="height:${px(P.altoSeparador)}"></div>`;

  for (const e of inv.hijos(raiz.id)) {
    const n = ultimo(e.id);
    if (EN_TITULO.includes(n) || EN_PIE.includes(n) || (e.oculto && !estado.verOcultas)) continue;
    const desplegada = estado.desplegadas.includes(e.id) && inv.tieneContenido(e.id);
    const flecha = ORDENES.includes(n) ? "" : `<span class="flecha" style="left:${px(P.flechaX)}">${G.FLECHA_CATEGORIA}</span>`;
    html += `<div class="${clases(inv, e.id, `fila${desplegada ? " desplegada" : ""}`)}" data-id="${esc(e.id)}" style="height:${px(desplegada ? P.altoCabecera : P.altoFila)}"><span class="fila-texto" style="left:${px(P.margenTexto)}">${esc(rotulo(e))}</span>${flecha}</div>`;
    if (desplegada) html += rejilla(inv, e.id, estado.cascada?.[0]?.id);
  }

  const flechas = hijo("double-arrows");
  if (flechas)
    html += `<div class="${clases(inv, flechas.id, "flechas-dobles")}" data-id="${esc(flechas.id)}" style="height:${px(P.altoFlechas)}">${G.flechasDobles(estado.verOcultas)}</div>`;
  const enlace = hijo("change-visible-palettes");
  if (enlace && (!enlace.oculto || estado.verOcultas))
    html += `<div class="${clases(inv, enlace.id, "paleta-enlace")}" data-id="${esc(enlace.id)}" style="height:${px(P.altoEnlace)}"><span class="valor">${esc(rotulo(enlace))}</span></div>`;
  html += `<div class="paleta-pie" style="height:${px(P.altoPie)}"></div>`;
  return `${html}</div>`;
}

/**
 * El glifo de una carpeta: las de Controls tienen los suyos, porque sus nombres
 * se repiten en Functions (Numeric, Boolean) con otro contenido.
 */
const glifoCarpeta = (id) => (id.startsWith("palette.controls.") ? G.CARPETAS_CONTROLES : G.SUBPALETAS)[ultimo(id)];

/** El glifo de un elemento de una subpaleta: una función o un control. */
const glifoIcono = (id) => (id.startsWith("palette.controls.") ? G.CONTROLES : G.FUNCIONES)[ultimo(id)];

/**
 * The icon of a palette element that places an OVI is the OVI's own, as in LabVIEW, never one the palette stores. An OVI
 * keeps no icon in its file yet (the icon editor is postponed), so it is the standard one, the same that the node shows
 * on the diagram (`subOVIIcon`); when OVIs carry their icons, both read them from the OVI. Found by trying an add-on's
 * palette in the running editor: without this its elements were invisible.
 */
const iconoDeOVI = (entrada) => (entrada.bloque === "subvi" ? G.iconoOVI() : "");

/** Una carpeta de una rejilla; la abierta lleva el marco de LabVIEW. */
function carpeta(inv, e, left, top, abierta, conEtiqueta = false) {
  const glifo = glifoCarpeta(e.id) ?? "";
  const P = MEDIDAS_PALETA;
  const marco = abierta ? `<div class="marco"></div>` : "";
  // The hover name of a labelled folder is its whole name; under the icon goes the label LabVIEW shows, which may be clipped.
  const etiqueta = conEtiqueta ? `<div class="etiqueta-carpeta" style="top:${px(P.altoCarpeta + 1)};height:${px(P.altoEtiqueta - 2)}">${esc(rotulo(e))}</div>` : "";
  const nombre = conEtiqueta ? ` title="${esc(e.etiqueta)}"` : "";
  return `<div class="${clases(inv, e.id, `carpeta${abierta ? " abierta" : ""}`)}" data-id="${esc(e.id)}"${nombre} style="left:${px(left)};top:${px(top)};width:${px(P.anchoCarpeta)};height:${px(P.altoCarpeta)}">${marco}<div class="pestana"></div><div class="lomo"></div><div class="caja-carpeta">${glifo}</div>${etiqueta}</div>`;
}

/** A palette's measured grid, or the one an add-on's palette file gives (`columns` and spacers, core/model/palette.ts). */
const gridOf = (inv, id) => REJILLAS[id] ?? inv.entrada(id)?.rejilla;

function rejilla(inv, categoria, abierta) {
  const P = MEDIDAS_PALETA;
  const hijos = inv.hijos(categoria).filter((e) => !e.oculto);
  // A category whose cells are measured skips the ones LabVIEW leaves empty (`celdas` of REJILLAS); the others fill in order.
  const fijas = gridOf(inv, categoria)?.celdas ?? {};
  let siguiente = 0;
  const sitios = hijos.map((e) => {
    const fija = fijas[ultimo(e.id)];
    if (fija) siguiente = fija[0] * P.columnas + fija[1];
    return siguiente++;
  });
  const filas = Math.floor(Math.max(0, ...sitios) / P.columnas) + 1;
  const conEtiquetas = Boolean(gridOf(inv, categoria)?.etiquetas);
  const paso = P.pasoIcono + (conEtiquetas ? P.altoEtiqueta : 0);
  const alto = P.sobreRejilla + (filas - 1) * paso + P.altoCarpeta + (conEtiquetas ? P.altoEtiqueta : 0) + P.bajoRejilla;
  const carpetas = hijos
    .map((e, i) => {
      const [f, c] = [Math.floor(sitios[i] / P.columnas), sitios[i] % P.columnas];
      return carpeta(inv, e, P.margenRejilla + c * P.pasoIcono, P.sobreRejilla + f * paso, e.id === abierta, conEtiquetas);
    })
    .join("");
  return `<div class="rejilla" style="height:${px(alto)}">${carpetas}</div>`;
}

/** Dónde abre su subpaleta una carpeta cuya esquina, sin abrir, está en `r`. */
export const anclaSubpaleta = (r) => ({ x: r.left + MEDIDAS_SUBPALETA.anclaX, y: r.top + MEDIDAS_SUBPALETA.anclaY });

/**
 * How LabVIEW keeps a palette on the screen (labview-captures/reports/2026-10-15-palette-edges.md). Solder's screen is the
 * OVI window's page, since its palettes live in the page.
 */
export const PALETTE_EDGES = {
  /** A palette or subpalette never ends lower than this above the bottom of the room (B1, B2: 1025 for 1040). */
  bottomMargin: 15,
  /** The palette's top sits this far above the click (B1). */
  aboveClick: 2,
  /** A palette flipped above the click ends this far below it (B1). */
  flippedBelowClick: 41,
  /**
   * The furthest a palette is pushed up to fit before it flips above the click instead: 71 px still pushes and 86 px
   * flips (B1). Unverified between the two.
   */
  maxPushUp: 78,
  /** A palette that does not fit right of the click ends this far left of it (B3). */
  leftOfClick: 2,
};

/** Where the palette opened by a click at `click` goes, given its size and the room it has. */
export function placePalette(click, size, room) {
  const E = PALETTE_EDGES;
  const x = click.x + size.width <= room.width ? click.x : click.x - E.leftOfClick - size.width;
  const top = click.y - E.aboveClick;
  const lowest = room.height - E.bottomMargin;
  let y = top;
  if (top + size.height > lowest) {
    const pushedUp = lowest - size.height;
    y = top - pushedUp <= E.maxPushUp ? pushedUp : click.y + E.flippedBelowClick - size.height;
  }
  return { x: Math.max(0, x), y: Math.max(0, y) };
}

/**
 * Where a subpalette goes, opened from a folder whose left edge is `folderLeft`, `anchor` being where it opens when
 * it fits: pushed up when it would end too low (B2), and left of its folder when it would leave the room on the right
 * (B3: its right edge about 16 px left of the mouse on the folder, so at the folder's left edge within a few px).
 */
export function placeSubpalette(anchor, folderLeft, size, room) {
  const x = anchor.x + size.width <= room.width ? anchor.x : folderLeft - size.width;
  const lowest = room.height - PALETTE_EDGES.bottomMargin;
  const y = anchor.y + size.height <= lowest ? anchor.y : lowest - size.height;
  return { x: Math.max(0, x), y: Math.max(0, y) };
}

/** Dónde cae cada elemento de una subpaleta: fila y columna de su celda. */
export function celdasSubpaleta(inv, id) {
  const { columnas, celdas } = gridOf(inv, id) ?? REJILLA_POR_DEFECTO;
  const elementos = paletteElements(inv, id);
  const sitios = [];
  let i = 0;
  for (const e of elementos) {
    const fija = celdas[ultimo(e.id)];
    if (fija) i = fija[0] * columnas + fija[1];
    sitios.push({ e, fila: Math.floor(i / columnas), columna: i % columnas });
    i++;
  }
  return { columnas, sitios };
}

/** Where a subpalette's title starts (styles.css `.subpaleta .paleta-nombre`) and what is left after it, in px. The size is over the
 * text's 11.3 px, since the system's font may be wider than the one measured with. */
const TITLE_PLACE = { left: 43, right: 10, fontSize: 13 };

/** El tamaño exterior de una subpaleta, con sus bordes. */
export function tamanoSubpaleta(inv, id) {
  const S = MEDIDAS_SUBPALETA;
  const { columnas, sitios } = celdasSubpaleta(inv, id);
  const filas = Math.max(1, ...sitios.map((s) => s.fila + 1));
  // LabVIEW widens a palette whose title does not fit over its columns (Elementary & Special Functions, elementary-math/02-elementary.png).
  const titleWidth = TITLE_PLACE.left + textWidth(inv.entrada(id)?.etiqueta ?? "", TITLE_PLACE.fontSize) + TITLE_PLACE.right;
  return {
    ancho: Math.max(titleWidth, S.borde + S.margenIzquierdo + (columnas - 1) * S.paso + S.lado + S.margenDerecho),
    alto: S.borde + S.altoTitulo + S.altoSeparador + S.sobreRejilla + (filas - 1) * S.paso + S.lado + S.bajoRejilla,
  };
}

/** Las subpaletas abiertas en cascada al lado de la paleta. */
export function subpaletas(inv, estado) {
  return (estado.cascada ?? [])
    .map((c, i) => {
      const e = inv.entrada(c.id);
      if (!e) return "";
      const S = MEDIDAS_SUBPALETA;
      const { ancho, alto } = tamanoSubpaleta(inv, c.id);
      const chincheta = inv.entrada(`${c.id}.thumbtack`);
      let html = `<div class="paleta subpaleta" data-id="${esc(c.id)}" data-nivel="${i + 1}" style="left:${px(c.x)};top:${px(c.y)};width:${px(ancho)};height:${px(alto)}">`;
      html += `<div class="paleta-titulo" style="height:${px(S.altoTitulo)}">`;
      if (chincheta) html += `<div class="${clases(inv, chincheta.id, "chincheta")}" data-id="${esc(chincheta.id)}">${G.CHINCHETA}</div>`;
      html += `<span class="paleta-nombre">${esc(e.etiqueta)}</span></div>`;
      html += `<div class="paleta-separador" style="height:${px(S.altoSeparador)}"></div>`;
      html += `<div class="rejilla-subpaleta">`;
      const abierta = estado.cascada[i + 1]?.id;
      // El nombre de lo que está bajo el ratón, centrado bajo el título: el
      // hueco sobre la rejilla es para él (numeric-nombre-al-pasar.png).
      const sobre = estado.sobre && inv.entrada(estado.sobre);
      if (sobre && estado.sobre.startsWith(`${c.id}.`) && !estado.sobre.slice(c.id.length + 1).includes(".")) {
        // Solder's own entries say so in red, so that a LabVIEW user knows they are not LabVIEW's (DT-131 §1).
        const tag = sobre.experimental ? `<span class="etiqueta-experimental">Experimental</span>` : "";
        html += `<div class="nombre-sobre" style="top:${px(S.nombreArriba)}">${esc(sobre.etiqueta)}${tag}</div>`;
      }
      for (const { e: hijo, fila, columna } of celdasSubpaleta(inv, c.id).sitios) {
        const cx = S.margenIzquierdo + columna * S.paso + S.lado / 2;
        const cy = S.sobreRejilla + fila * S.paso + S.lado / 2;
        if (glifoCarpeta(hijo.id)) {
          const P = MEDIDAS_PALETA;
          html += carpeta(inv, hijo, cx - P.anchoCarpeta / 2, cy - P.altoCarpeta / 2 - S.subeCarpeta, hijo.id === abierta || hijo.id === estado.sobre);
        } else {
          html += `<div class="${clases(inv, hijo.id, "icono-funcion")}" data-id="${esc(hijo.id)}" style="left:${px(cx - S.lado / 2)};top:${px(cy - S.lado / 2)};width:${px(S.lado)};height:${px(S.lado)}">${hijo.id === estado.sobre ? `<div class="marco marco-funcion"></div>` : ""}${glifoIcono(hijo.id) ?? iconoDeOVI(hijo)}</div>`;
        }
      }
      return `${html}</div></div>`;
    })
    .join("");
}

/** What a hole says about itself (rule 54). */
export function explicacion(inv, e) {
  const { labview, solder } = inv.explicacion(e);
  return `<div class="explicacion-cabeza"><strong>${esc(e.etiqueta)}</strong> <em>${esc(nombreVeredicto(e.estado))}</em></div>${
    labview ? `<p>In ${esc(inv.referencia)}: ${esc(labview)}</p>` : ""
  }<p>In Solder: ${esc(solder)}</p><code>${esc(e.id)}</code>`;
}

function explicacionFlotante(inv, abierta) {
  const e = inv.resolver(abierta.id);
  if (!e) return "";
  return `<div class="explicacion" data-explicacion="${esc(abierta.id)}" style="left:${px(abierta.x)};top:${px(abierta.y)}">${explicacion(inv, e)}</div>`;
}

/** Los ids del inventario pintados en un HTML, en orden. Para los tests. */
export const idsPintados = (html) => [...html.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
