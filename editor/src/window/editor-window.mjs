// One editor window: the Front Panel or the Block Diagram, depending on the URL.
//
// It paints with window-view.mjs, block-diagram/diagram-view.mjs and
// front-panel/front-panel.mjs, and translates DOM events into window-state.mjs
// (windows and palettes), block-diagram/diagram-editing.mjs (the diagram) and
// front-panel/front-panel.mjs (the panel). It decides nothing on its own: what is
// done comes from the inventory (rule 55), and each block's terminals from the
// catalog (spec/03, rule 3).
//
// The two windows are two views of the same OVI (spec/05 §7): each one holds a
// copy of the graph and, every time its own comes to rest, sends it to the other
// over a BroadcastChannel (one per OVI, as several OVIs can be open: DT-045). So a
// control placed on the panel appears on the diagram, and a terminal deleted on
// the diagram disappears from the panel.
//
// An OVI is loaded with the subOVIs it calls: the main process reads their files
// and hierarchy-client.mjs turns them into the catalog view in which the ports of
// each `subvi` node come from the connector of the OVI it calls. That view
// replaces the plain catalog everywhere (`cat`).

import { openApplicationInstanceMenu } from "../common/application-instance-menu.mjs";
import * as CP from "../front-panel/connector-pane.mjs";
import * as CR from "../front-panel/cluster-reorder.mjs";
import * as DS from "../debugging/debug-state.mjs";
import * as DV from "../debugging/debug-view.mjs";
import * as EL from "../debugging/error-list.mjs";
import { buildDebugPlan, nodeDisplayName } from "../debugging/debug-plan.mjs";
import { createRunViewer } from "./run-viewer.mjs";
import * as D from "../block-diagram/diagram-view.mjs";
import * as DC from "../block-diagram/diagram-clipboard.mjs";
import * as ED from "../block-diagram/diagram-editing.mjs";
import * as LVM from "../block-diagram/local-variable-menus.mjs";
import * as GVM from "../block-diagram/global-variable-menus.mjs";
import * as OviReferenceMenus from "../block-diagram/ovi-reference-menus.ts";
import { GLOBAL_KIND, GLOBAL_VARIABLE, isGlobalText, placedGlobalConfig } from "../../../core/model/global-variable.ts";
import { unknownGlobalKeys } from "../block-diagram/global-variable-geometry.mjs";
import { instrumentIoPort } from "./run-io.mjs";
import { globalMenuVariant } from "./global-window.mjs";
import { globalPanelItems, startGlobalPanelLink } from "./global-panel-link.mjs";
import { DAQ_NAME_DROPDOWN_MENU } from "../common/daq-name-menus.mjs";
import * as UN from "../block-diagram/unbundle-by-name.mjs";
import { followWiredClusters } from "../../../core/model/wired-clusters.ts";
import * as PN from "../block-diagram/property-nodes.mjs";
import * as EM from "./edit-menu.mjs";
import * as PM from "./project-menus.mjs";
import { listedIndexOf } from "../common/window-list-menu.mjs";
import * as Et from "../common/labels.mjs";
import * as E from "./window-state.mjs";
import * as G from "../common/glyphs.mjs";
import * as Gr from "../../../core/model/graph.ts";
import { isFreeLabel } from "../../../core/model/free-label.ts";
import { clipboardPacket, clipboardText } from "../../../core/model/constant-values.ts";
import * as H from "../block-diagram/undo-history.mjs";
import { cargarInventario, esHueco, shortcutBlocked, ultimo } from "../common/labview-inventory.mjs";
import { addressFromText } from "../common/array-grid.mjs";
import * as PO from "../front-panel/panel-operation.mjs";
import * as MD from "./modal-dialog.mjs";
import * as ES from "../../../core/model/event-structure.ts";
import { createPanelLock } from "../front-panel/panel-lock.mjs";
import { CLOSE_OPERATION, createCloseQuestion } from "../front-panel/close-question.mjs";
import { createOperatorEvents, pointerPlace } from "../front-panel/operator-events.mjs";
import * as GM from "../front-panel/graph-menus.mjs";
import * as GS from "../front-panel/graph-state.mjs";
import * as FE from "../block-diagram/formula-node-editing.mjs";
import * as FT from "./formula-typing.mjs";
import { morphInnerHtml, morphOuterHtml } from "./dom-morph.mjs";
import { createFramePainter } from "./frame-painter.mjs";
import { applyPanelChange } from "./panel-changes.mjs";
import { listOperations } from "../front-panel/list-reports.ts";
import * as P from "../front-panel/front-panel.mjs";
import * as PC from "../front-panel/panel-clipboard.mjs";
import { customizableNode, customizedObject } from "../front-panel/customize-control.mjs";
import { controlToPlace, unknownDefinitionKeys } from "../front-panel/chosen-control.mjs";
import { constantToPlace } from "./chosen-constant.mjs";
import { FILE_DRAG_TYPE, carriesFile, constantDroppedOnDiagram, controlDroppedOnPanel } from "../common/dropped-file.mjs";
import * as Paths from "../common/ovi-paths.mjs";
import * as Q from "../../../core/model/ovi-format.ts";
import { controlEditorGraph, controlEditorText, definitionObjectOf, editedObjectsOf } from "../../../core/model/control-editor.ts";
import { controlOfConstant } from "../block-diagram/cluster-constant-panel.mjs";
import { followsAutomatically } from "../../../core/model/type-definition-follow.ts";
import { FOLLOW } from "../common/type-definition-publishing.mjs";
import { applyMenuVariant, createApplyTracker } from "./control-editor-apply.mjs";
import { createFollower, disconnectQuestion, fileNameOfDefinition, withAutoUpdateToggled, withoutTypeDefinition } from "./type-definition-instances.mjs";
import { KIND_TITLES, TYPE_DEFINITION_KINDS, isControlPath, linkFor, typeDefinitionText } from "../../../core/model/type-definition.ts";
import { typeDefinitionLink } from "../../../core/model/type-definition-link.ts";
import * as SN from "../block-diagram/subovi-nodes.mjs";
import * as PolymorphicNodes from "../block-diagram/polymorphic-nodes.mjs";
import * as ExpressNodes from "../block-diagram/express-nodes.mjs";
import * as ClusterConstant from "../block-diagram/cluster-constant.mjs";
import * as CallLibraryNodes from "../block-diagram/call-library-nodes.mjs";
import * as CallLibraryDialog from "../block-diagram/call-library-dialog.mjs";
import { commandForCtrlKey } from "./shortcuts.mjs";
import { createPanelGraphs } from "./panel-graphs.mjs";
import * as RV from "./run-values.mjs";
import { historyAfterRun, isOnlyOnDiagram, moveBetween, stepName as nameOfStep, touchedBy } from "./undo-steps.mjs";
import * as Scroll from "./scrolling.mjs";
import * as Sync from "./graph-sync.mjs";
import * as VP from "./ovi-properties.mjs";
import { createHelpSender } from "../context-help/help-sender.ts";
import { helpOf } from "../context-help/help-of-subject.ts";
import { CONVERT_STEP_NAME, STEP_NAME as CREATE_SUBOVI_STEP, createSubOVISteps, questionBefore, questionBeforeConverting } from "./create-subovi-command.mjs";
import { createSubOvi, createSubOviFromWires } from "../../../core/model/create-subovi.ts";
import { errorOnPanel, explainVariants, menuRootWithError } from "../front-panel/explain-error-menus.mjs";
import { errorOfRing, isErrorRing } from "../block-diagram/error-ring-node.mjs";
import * as V from "./window-view.mjs";
import { panelStyleFromQuery } from "../front-panel/panel-style.mjs";
import { followPanelStyle } from "../front-panel/panel-style-live.mjs";
import { applyWindowStyle } from "../front-panel/window-stylesheet.mjs";
import { buildHierarchy } from "./hierarchy-client.mjs";
import { onlyShowsOtherPages } from "../../../core/model/tab-control.ts";
import { changesWhatIsShown, isShown } from "../front-panel/tab-panel.ts";
import * as PP from "../front-panel/panel-properties.mjs";
import { compilar, runnableOVI } from "../../../core/compiler/compiler.ts";
import { patternOf, pruneConnector } from "../../../core/model/connector.ts";
import * as CV from "../../../core/model/control-values.ts";
import { pathFromText } from "../../../core/model/paths.ts";
import { connectDockedPage, outerHtmlOf } from "../common/docked-page.mjs";
import { CONTEXT_REGION_INDEX_ID, experimentalLabels, inventoryWithExtensions, isExperimentalOn } from "../common/solder-extensions.mjs";
import * as RegionIndex from "../block-diagram/context-region-index.mjs";
import * as ContextRegions from "../block-diagram/context-region-editing.mjs";
import { DEFAULT_REGION_LABEL, isContextRegion } from "../../../core/model/context-region.ts";
import { convertRegion } from "../../../core/model/convert-region.ts";
import { menuBarModel } from "../common/native-menu-model.mjs";

const nombre = new URLSearchParams(location.search).get("ventana") ?? "front-panel";
/** The style the Front Panel is drawn in (DT-058), chosen by the main process; Tools ▸ Options changes it live. */
let panelStyle = panelStyleFromQuery(new URLSearchParams(location.search).get("panelStyle"));
const prefijo = `window.${nombre}`;
document.title = V.TITULOS[nombre];

const fetchJson = (url) => fetch(url).then((response) => response.json());
const [inventoryData, baseCatalog] = await Promise.all([
  fetchJson("/inventario.json"),
  Promise.all([fetchJson("/blocks.json"), fetchJson("/properties.json")]).then(([blocks, properties]) => Gr.cargarCatalogo(blocks, properties)),
]);
/**
 * The inventory this window works from: LabVIEW's, plus Solder's own extensions while the Experimental switch is on
 * (DT-131 §1, common/solder-extensions.mjs). The switch is the docked view's, which any window can flip: the inventory is built again when it does
 * (see `onChanged` below). A Context Region already in an OVI is drawn and edited either way; only the palette entry that creates one needs it.
 */
const inventoryFor = (layout) => cargarInventario(inventoryWithExtensions(inventoryData, isExperimentalOn(layout)));
let inv = inventoryFor(await window.solder?.layout?.get());
/** The OVI these windows show, as the main process knows it (without it, as in a plain browser, a new OVI). */
const oviInfo = (await window.solder?.iniciar()) ?? { id: "0", text: null, key: Paths.untitledKey(0), name: "Untitled 1", untitledNumber: 1 };
applyWindowStyle(document, oviInfo.windowStyle);
window.solder?.alCambiarEstiloVentana((text) => applyWindowStyle(document, text));
/** The catalog of this OVI: the blocks, and for each subOVI node the connector of the OVI it calls. */
let cat = baseCatalog;
const glifos = D.glifosPorBloque(inv);
/** El Block Diagram edita el diagrama; el Front Panel, el panel. The control editor (DT-104) is the Front Panel page of the `.octl`'s one object. */
const conDiagrama = nombre === "block-diagram";
const esEditorControl = nombre === "control-editor";
const conPanel = nombre === "front-panel" || esEditorControl;
/** A global (DT-116 §1): this page is its Front Panel, the only window it has. */
const esGlobal = oviInfo.kind === GLOBAL_KIND;
/** The number in a global's corner: its "Global N" while untitled, 1 for a saved one (measured on G.vi, window report Q1; its meaning unverified). */
const globalCorner = esGlobal ? { number: oviInfo.untitledNumber ?? 1 } : undefined;

/** ¿Está instalada esta fuente? `document.fonts.check` no sirve para las del sistema. */
function existe(fuente) {
  const ctx = document.createElement("canvas").getContext("2d");
  const medir = (familia) => {
    ctx.font = `72px ${familia}`;
    return ctx.measureText("Solder abcdefghij 0123456789").width;
  };
  return medir(`"${fuente}", monospace`) !== medir("monospace");
}
// Segoe UI a 12 px, la de LabVIEW; si no, Noto Sans a 11,3 px (spec/06-visual.md §10).
document.documentElement.style.setProperty("--fuente", existe("Segoe UI") ? "12px" : "11.3px");

/** El separador decimal del sistema: LabVIEW usa el del idioma de Windows. */
const separador = (1.5).toLocaleString(navigator.language).includes(",") ? "," : ".";
/** El ancho de un texto en la fuente de la ventana, medido en un lienzo: el de los menús y las etiquetas. */
const medirMenu = (() => {
  const lienzo = document.createElement("canvas").getContext("2d");
  return (t) => {
    lienzo.font = `${getComputedStyle(document.documentElement).getPropertyValue("--fuente")} "Segoe UI", "Noto Sans", sans-serif`;
    return lienzo.measureText(t).width;
  };
})();
let ctx = D.contexto(cat, glifos, separador, medirMenu);

// Los cursores de la herramienta automática de LabVIEW.
for (const [clave, c] of Object.entries(G.CURSORES)) {
  document.documentElement.style.setProperty(`--cursor-${clave}`, `url("${c.url}") ${c.punto[0]} ${c.punto[1]}, crosshair`);
}

let estado = E.inicial();
// Where the pointer last was over the panel, to work its cursor out again after a repaint replaces the page,
// and the cursor shown there.
let lastPointer = null;
let lastPanelCursor = null;
// A new global starts as one: the text it is saved with says so (DT-116 §1).
let dia = esGlobal ? { ...ED.inicial(), g: { ...Gr.nuevo(), vi: { kind: GLOBAL_KIND } } } : ED.inicial();
let pan = P.inicial(dia.g);
let historial = H.nuevo(dia.g);

/**
 * The Front Panel edits the graph unfolded, each element of a user's cluster an object of its own (DT-106); everything
 * else —the other window, the undo history, the file, the compiler, a Run— sees it folded (panel-graphs.mjs).
 */
const graphs = createPanelGraphs(() => cat);

/** El grafo de esta ventana, como lo ve el OVI: con los elementos de un cluster dentro de él. */
const grafo = () => (conDiagrama ? dia.g : graphs.fold(pan.g));

// ——— The two windows, one OVI ———

const canal = new BroadcastChannel(`solder-vi-${oviInfo.id}`);
/** The last graph that was sent to the other window or came from it. */
let publicado = dia.g;
/** The stamp of the graph this window holds, to tell a newer copy from an older one (graph-sync.mjs). */
let stamp = Sync.initialStamp();
/** The window answers the other one only once it has loaded its OVI: before that, its graph is an empty one. */
let listo = false;
// The switch was flipped, from any window: the palette offers or stops offering Solder's own extensions.
window.solder?.layout?.onChanged((layout) => {
  inv = inventoryFor(layout);
  if (listo) pintar();
});
// Tools ▸ Options chose another panel style, in any window: this one follows at once (panel-style-live.mjs).
followPanelStyle(window.solder?.panelStyle, (name) => {
  panelStyle = name;
  if (listo) pintar();
});
/** Its part of the docked view (common/docked-page.mjs), connected once everything is declared. */
let docking = null;

/**
 * Sends the graph this window holds to the other one, stamped as a newer copy,
 * with the subOVI texts it needs to understand it. `markModified`: the main
 * process learns the OVI changed (the asterisk in the title); a graph rebuilt
 * after a hierarchy change is shared without it. `change`: what it is for the history of both windows (undo-history.mjs `CHANGE`).
 */
function publicarGrafo(g, { markModified = true, change } = {}) {
  publicado = g;
  stamp = Sync.afterLocalChange(stamp, nombre);
  canal.postMessage({ g, subOVITexts, stamp, change });
  if (markModified) avisar(g);
}

/**
 * The graph has come to rest —nothing half done, no text half written—: the
 * step is kept to undo it and the other window receives it. `move`: what it moved, if it is a move (undo-history.mjs `moveOf`).
 */
function quieto(g, stepName, move) {
  const shared = conDiagrama ? g : graphs.fold(g);
  // A gesture that ends as it began, as a handle pressed and let go, is no step.
  if (shared !== historial.base && JSON.stringify(shared) === JSON.stringify(historial.base)) historial = H.replaceCurrent(historial, shared);
  if (!ejecutando && shared !== historial.base && onlyShowsOtherPages(historial.base, shared)) {
    historial = H.replaceCurrent(historial, shared);
    if (shared !== publicado) publicarGrafo(shared, { markModified: false, change: { kind: H.CHANGE.REPLACE } });
    return;
  }
  const name = stepName ?? (ejecutando || shared === historial.base ? undefined : nameOfStep(historial.base, shared));
  // The values of a Run are not steps to undo.
  if (!ejecutando && shared !== historial.base) {
    historial = H.registrar(historial, shared, name, move);
    selectionsUndone.length = 0;
  }
  if (conDiagrama) setDebug(DS.pruneToGraph(debug, g));
  if (shared === publicado) return;
  publicarGrafo(shared, { change: { kind: H.CHANGE.STEP, name, move } });
}

// ——— The hierarchy: the subOVIs of this OVI ———
//
// An OVI is compiled and drawn with the connectors of the OVIs it calls. The main
// process reads their files from disk; a subOVI that is saved while its callers
// are open reaches them through `vi:saved` (alGuardarOtroOVI).

/** The path this OVI is saved at, or the key of an untitled one (see common/ovi-paths.mjs). */
let oviKey = oviInfo.key;
/** The control editor's ring (DT-104): the `.octl`'s kind, and the comments it was read with. */
let controlKind = "type-def";
let controlComments = null;
/** The control editor's File ▸ Apply Changes: the `.octl` last applied and whether the one edited now differs from it (control-editor-apply.mjs). */
const applying = createApplyTracker(oviInfo.applied ?? null);
const controlText = () => controlEditorText(controlKind, grafo(), cat, controlComments);
/** Where this Solder's ovi.lib is, which `<ovilib>/…` subOVI paths lead to (DT-073). */
const oviLibRoot = oviInfo.oviLibRoot ?? "";
/** The text of every other OVI of the hierarchy, by absolute path. */
let subOVITexts = {};
/** Why the hierarchy cannot be compiled: a subOVI that cannot be found, a recursive call… */
let hierarchyErrors = [];
/** The keys of the subOVIs this OVI reaches. */
let hierarchyKeys = [];
/** The objects that follow a type definition: the definitions they were last built from, and the ones left behind (DT-104 stage b). */
const follower = createFollower();
/** What stops the OVI from running because of its hierarchy: the subOVIs and definitions that cannot be found, and the instances left behind their definition. */
const hierarchyProblems = () => [...hierarchyErrors, ...follower.problems(grafo(), cat)];
/** `g` with its instances made to follow their definitions; `apply`: updated, else only checked (a definition saved and not applied breaks them). `only`: the ids to follow. */
const followTypeDefinitions = (g, { apply, only }) => follower.follow(g, { catalog: cat, oviKey, oviLibRoot, apply, only });

/** What a hierarchy reaches: its subOVIs and the type definitions its objects follow (DT-096), each by its key. */
const calledKeys = (hierarchy) => [...hierarchy.keys, ...hierarchy.typeDefinitions.keys()];

/**
 * The keys this OVI's hierarchy calls, told to the main process too: an open caller keeps a deferred subOVI in memory,
 * and an untitled type definition its objects follow (DT-104).
 */
function setHierarchyKeys(keys) {
  hierarchyKeys = keys;
  window.solder?.reportCallees?.(keys.filter((key) => key !== oviKey));
}

/**
 * Builds the catalog view of this OVI over `g` and the subOVI texts held now, and
 * returns `g` with the wires to ports a subOVI no longer has left broken, with a
 * loose end where those terminals were drawn (DT-046). The OVI is not marked
 * modified, as in LabVIEW (labview-captures/broken-wires/REPORT.md §2).
 */
function rebuildHierarchy(g) {
  const placeOfOldTerminal = ED.terminalPlacer(ctx, g);
  const result = buildHierarchy({ rootKey: oviKey, rootGraph: g, texts: subOVITexts, baseCatalog, readOVI: Q.leer, oviLibRoot });
  cat = result.catalog;
  ctx = D.contexto(cat, glifos, separador, medirMenu);
  hierarchyErrors = result.errors;
  follower.know(result.typeDefinitions);
  setHierarchyKeys(calledKeys(result));
  // A polymorphic node on Automatic follows what is wired, with the new hierarchy (DT-074).
  const loosened = Gr.aflojarCablesHuerfanos(Gr.adaptPolymorphicNodes(g, cat), cat, placeOfOldTerminal);
  // A Call By Reference takes the connector that the OVI of its reference has now (DT-181), as after any edit (settleEdit).
  return followWiredClusters(loosened, cat, placeOfOldTerminal);
}

/**
 * Puts a graph in this window's view, without it counting as an edit. `share`:
 * only this window computed it (the rest compute theirs), so the other one is sent it, if it differs.
 */
function ponerGrafo(g, { share = false } = {}) {
  const before = grafo();
  const changed = share && JSON.stringify(g) !== JSON.stringify(before);
  if (historial.base === before) historial = H.replaceCurrent(historial, g);
  if (conDiagrama) dia = { ...dia, g };
  else pan = { ...pan, g: graphs.unfold(g) };
  if (changed) publicarGrafo(g, { markModified: false, change: { kind: H.CHANGE.REPLACE } });
  else publicado = g;
}

/**
 * Reads the subOVI files again and redraws: a subOVI was saved, or a Run is about to start. `follow` (FOLLOW): a type
 * definition was applied (its instances are updated, silently) or saved (they are only checked, the ones that differ break).
 */
async function refrescarJerarquia({ follow } = {}) {
  const rebuilt = await withHierarchyTextsOf(grafo());
  ponerGrafo(follow ? followTypeDefinitions(rebuilt, { apply: follow === FOLLOW.apply }) : rebuilt, { share: true });
  pintar();
}

/** Reads the texts of what `g` calls and follows, and returns `g` over that hierarchy; the texts are kept for both windows. */
async function withHierarchyTextsOf(g) {
  const { texts } = await window.solder.textosDeSubOVIs(Q.aTexto(g, cat));
  subOVITexts = texts;
  return rebuildHierarchy(g);
}

/** Does this graph have a subOVI node whose callee this window does not know yet? */
const faltaSubOVI = (g) => g.nodos.some((n) => SN.namesOVI(n) && !cat.findSubOVI?.(n.config?.vi));

/** Does this graph call an OVI whose text is held but that the hierarchy, built before its node was there, does not list? */
const callsUnlistedOVI = (g) => SN.unlistedCalleeKeys(g, { knownKeys: hierarchyKeys, texts: subOVITexts, oviKey, oviLibRoot }).length > 0;

/**
 * The hierarchy is built again once a placed subOVI is in the diagram: its text was learned while it still hung from the
 * cursor, and a caller that does not list it ignores that it was edited or saved (alGuardarOtroOVI, onOVIEdited).
 */
function listPlacedSubOVIs() {
  if (callsUnlistedOVI(grafo())) ponerGrafo(rebuildHierarchy(grafo()), { share: true });
}

/** The name this OVI goes by now, in error sources, the toolbar and the debugging windows: it changes when the OVI is saved. */
const currentOVIName = () => Paths.oviDisplayName(oviKey, oviInfo.name);

/**
 * The page's own title follows the window's (which the main process sets, asterisk included):
 * tools that find a window by its page, as the tests under Xvfb do, saw "Untitled 1" in every OVI
 * (real-programs-0.3.md B16).
 */
const showOVINameInPageTitle = () =>
  (document.title = `${currentOVIName()} ${esEditorControl ? KIND_TITLES[controlKind] : conPanel ? "Front Panel" : "Block Diagram"}`);
showOVINameInPageTitle();

/** Some OVI was saved, here or elsewhere (preload `alGuardar`). */
function alGuardarOtroOVI({ id, key, from, follow }) {
  if (id !== oviInfo.id) {
    // The steps of Undo follow the file too: they would go back to a key that names nothing.
    if (from) historial = H.mapStates(historial, (g) => Paths.relinkUntitledFile(g, from, key, oviKey));
    if (from && from !== key && hierarchyKeys.includes(from)) return followSavedUntitledFile(from, key, follow);
    if (hierarchyKeys.includes(key)) refrescarJerarquia({ follow });
    return;
  }
  // This OVI was saved, maybe for the first time or somewhere else: its subOVI paths are now relative to the new file.
  if (key === oviKey) return;
  const old = oviKey;
  oviKey = key;
  showOVINameInPageTitle();
  historial = H.mapStates(historial, (g) => Paths.rebaseGraph(g, old, key));
  putReadAgain(rebuildHierarchy(Paths.rebaseGraph(grafo(), old, key)));
  pintar();
}
window.solder?.alGuardar(alGuardarOtroOVI);

/**
 * An untitled type definition this OVI follows (DT-104), or an untitled global its Global Variables link (DT-116 §8), was
 * saved: they now follow the file. It is no step to undo, but the OVI has changed and has to be saved.
 */
async function followSavedUntitledFile(fromKey, toKey, follow) {
  // Both windows hear of the save; the Front Panel makes the edit and sends it, with the new texts, to the Block Diagram.
  if (nombre !== "front-panel") return;
  const g = Paths.relinkUntitledFile(grafo(), fromKey, toKey, oviKey);
  if (g === grafo()) return refrescarJerarquia({ follow });
  const relinked = await withHierarchyTextsOf(g);
  putReadAgain(follow ? followTypeDefinitions(relinked, { apply: follow === FOLLOW.apply }) : relinked);
  publicarGrafo(grafo(), { change: { kind: H.CHANGE.REPLACE } });
  pintar();
}

/** Puts `g` in this window in the place of what it holds, in the history too. */
function putReadAgain(g) {
  ponerGrafo(g);
  historial = H.replaceCurrent(historial, grafo());
}

/** Puts `g` in this window's view as an edit that has come to rest: one step to undo, the OVI marked modified. */
function setGraphAndRest(g, stepName) {
  // Not ponerGrafo: it takes `g` as already published, and quieto would then neither send it nor mark the OVI.
  if (conDiagrama) dia = { ...dia, g };
  else pan = { ...pan, g: graphs.unfold(g) };
  quieto(g, stepName);
}

// ——— The OVI's project (DT-099 stage d) ———

/** Where this OVI is open, "P.sdproj/My Computer", or null outside a project: its project rows are greyed outside one (project-menus.mjs). */
let projectInstance = oviInfo.instance ?? null;
let inProject = projectInstance !== null;
/** The open windows the Window menu lists, as the main process gave them when it was last asked. */
let windowRows = [];
window.solder?.onInProject?.((instance) => {
  projectInstance = instance ?? null;
  inProject = projectInstance !== null;
  pintar();
});

/** Asks the main process for the open windows; a Window menu open meanwhile is drawn again with them. */
async function refreshWindowRows() {
  windowRows = (await window.solder?.project.windowList()) ?? [];
  if (estado.menuBarra?.id === PM.windowMenuId(nombre)) pintar();
}
addEventListener("focus", refreshWindowRows);
// A subOVI open elsewhere changed in memory or was closed: this caller shows and runs it as it is now (issue #20).
window.solder?.onOVIEdited(({ id, key, follow }) => {
  if (id !== oviInfo.id && hierarchyKeys.includes(key)) refrescarJerarquia({ follow });
});
// Leaving this window (switching to the other one) commits what is being typed, as clicking outside does.
addEventListener("blur", () => confirmarEscritura());

// ——— Save and open (core/model/ovi-format.ts) ———
//
// The page only turns the OVI into text and back; the disk, the system dialogs
// and the asterisk in the title belong to the main process
// (electron/main.mjs), which receives every change to know if anything is unsaved.

/** The entry has changed: the main process compares it with what was saved. The control editor reports its `.octl`'s text (DT-104). */
const avisar = (g) => {
  if (!window.solder) return;
  if (esEditorControl) {
    // Even empty: LabVIEW's control editor saves with no control (DT-107).
    window.solder.cambio(controlEditorText(controlKind, g, cat, controlComments));
    return;
  }
  window.solder.cambio(Q.aTexto(g, cat));
};

/** What is being typed is confirmed before saving, as with Enter Text. */
function confirmarEscritura() {
  if (conDiagrama && dia.edicion) cambiarDiagrama(ED.confirmar(dia, ctx));
  if (conPanel && pan.edicion) cambiarPanel(P.confirmar(pan));
}

/**
 * File ▸ Apply Changes of the control editor: the OVIs that follow its type definition apply what it says now, silently
 * (the main process publishes the text). The editor keeps its asterisk: Apply does not save (measured, Q6).
 */
function applyControlChanges() {
  if (!esEditorControl || !window.solder) return;
  confirmarEscritura();
  const text = controlText();
  applying.applied(text);
  window.solder.applyControl(text);
  pintar();
}

/** File ▸ Save and Save As. The control editor sends its `.octl`'s text, not an OVI's (DT-104). */
async function guardarOVI(como) {
  if (!window.solder) return;
  confirmarEscritura();
  const texto = esEditorControl ? controlEditorText(controlKind, grafo(), cat, controlComments) : Q.aTexto(grafo(), cat);
  await window.solder.guardar(texto, como);
}

/** An OVI just opened or created: it starts with no history and nothing selected. */
function cargar(g) {
  publicado = g;
  stamp = Sync.initialStamp();
  historial = H.nuevo(g);
  dia = { ...ED.inicial(), g };
  pan = P.inicial(graphs.unfold(g));
  scrollOrigin = g.windows?.[nombre]?.origin ?? { x: 0, y: 0 };
  pintar();
  avisar(g);
}

/** Loads the OVI the main process gave this window: its subOVIs first, so that its wires find their ports. */
async function cargarTexto(text) {
  const { texts } = await window.solder.textosDeSubOVIs(text);
  subOVITexts = texts;
  try {
    const result = buildHierarchy({ rootKey: oviKey, rootText: text, texts, baseCatalog, readOVI: Q.leer, oviLibRoot });
    cat = result.catalog;
    ctx = D.contexto(cat, glifos, separador, medirMenu);
    hierarchyErrors = result.errors;
    follower.know(result.typeDefinitions);
    setHierarchyKeys(calledKeys(result));
    // The OVI opens with its instances following their definitions, silently: it is not modified (measured: Q5).
    // Its Bundles and Unbundles follow what is wired to them from the start too: a file written by hand may say otherwise, and the first Run or edit marked it modified.
    cargar(followWiredClusters(followTypeDefinitions(Gr.adaptPolymorphicNodes(result.graph, cat), { apply: true }), cat));
  } catch (e) {
    window.solder.error(e.message);
    window.solder.cerrar();
  }
}

/** Loads the control editor's `.octl` (DT-104 stage a1): this page is the Front Panel editing the file's one object, with no hierarchy. */
async function cargarEditorControl(text) {
  const read = controlEditorGraph(text, baseCatalog);
  controlKind = read.kind;
  // The page's title was made before the file was read, with the default kind: it takes the kind the file holds (the window's own title is the main process's).
  showOVINameInPageTitle();
  controlComments = read.comments ?? null;
  cat = baseCatalog;
  ctx = D.contexto(cat, glifos, separador, medirMenu);
  hierarchyErrors = [];
  setHierarchyKeys([]);
  cargar(read.g);
}

/** File ▸ Open: another OVI, in its own windows (or those it already has). */
const abrirOVI = () => window.solder?.abrir();

// ——— Run ———
//
// Run compiles the OVI to WebAssembly (core/compiler/compiler.ts) and runs it in the run service (DT-134), where
// it executes by dataflow (DT-040) on the editor's engine; each window is a viewer of that Run (run-viewer.mjs), so
// both see it the same whichever pressed Run. While it runs, both windows
// are in Run mode, as in LabVIEW (labview-captures/run/): the arrow is filled,
// Abort lights up, the editing tools disappear, the panel loses its grid and the
// diagram cannot be edited. Indicators are painted as their data arrives;
// controls can be operated and the engine reads their new value; a Latch that
// has been read returns to FALSE by itself. With a broken arrow, Run says why,
// like LabVIEW's error list.

/** This window's viewer of its OVI's Run in the run service (DT-134 stage c), attached once the OVI is loaded. */
let run = null;
/**
 * The Front Panel answers the Run's questions —its error dialogs, file dialogs and Property Node rows— and tells the
 * main process the hierarchy the Run reserves; the Block Diagram only shows the Run (DT-134 stage c §3: two windows
 * answering would put up two system dialogs).
 */
const answersRun = nombre === "front-panel";

/**
 * A viewer's port to the run service, which the main process sends as a window message because a port cannot cross
 * the context bridge (preload.cjs).
 */
function runServicePort() {
  return new Promise((resolve) => {
    const receive = (event) => {
      if (event.source !== window || !event.data?.solderRunPort) return;
      window.removeEventListener("message", receive);
      resolve(event.ports[0]);
    };
    window.addEventListener("message", receive);
    window.solder.run.attach();
  });
}

/** Attaches this window to its OVI's Run: every message of the Run, whoever pressed Run, reaches `alMensaje`. */
async function attachToRun() {
  if (!window.solder?.run) return;
  run?.close();
  run = createRunViewer(await runServicePort(), alMensaje);
}

/** The OVI Properties dialog while it is open (ovi-properties.mjs), or `null`. */
let propiedades = null;
/** The OVI runs, started from either window: both are in Run mode. */
let ejecutando = false;
/** Whether the Run in progress is of Run Continuously, and will be made again (DT-160). */
let runsContinuously = false;
/** The value of each control the engine already knows, so that only what changes is sent. */
let vistos = {};

/**
 * What reaches the indicators: it is shown on the panel and does not change the OVI. `series`: each value
 * written to a Waveform Chart since the last time, in order; the chart adds them to its history, which
 * outlives the Run (labview-captures/graphs/REPORT.md §4).
 */
/**
 * What a Run sent reaches the panel at the next frame (frame-painter.mjs). The Block Diagram draws none of it: it only
 * keeps the values, which become the indicators' current values when the Run ends, so it never repaints for them (it
 * did, whole, on every message, and fell further behind the bigger it was: reports/2026-11-21-visual-faults-editor.md).
 */
function mostrarValores(valores, series = {}) {
  const shown = { ...(pan.valores ?? {}), ...valores };
  if (conDiagrama) return void (pan = { ...pan, valores: shown });
  pan = { ...pan, valores: shown, charts: appendSeries(pan.charts, series) };
  for (const nodeId of [...Object.keys(valores), ...Object.keys(series)]) valuesToRepaint.add(nodeId);
  requestRunPaint();
}

/** The objects whose value changed since the window was last painted. */
const valuesToRepaint = new Set();
/** The diagram's types at the last whole paint: a running OVI cannot be edited, so they hold while it runs. */
let lastResolvedTypes;

/**
 * Paints only the objects whose value changed (DT-127 §6): a whole paint cost ~7 ms a frame while an OVI ran, one
 * object costs what its own markup costs. An object hidden by Visible FALSE has nothing to paint; when another is not
 * drawn as it was (gone), false, so the caller paints the whole window. A change of Visible itself paints the whole
 * window first (requestRunPaint).
 */
function paintChangedValues() {
  if (!lastResolvedTypes || changesWhatIsShown(pan.g, valuesToRepaint)) return false;
  for (const nodeId of valuesToRepaint) {
    if (!PP.isVisible(pan.runProps, nodeId)) continue;
    // Nor has one on a page of a Tab Control that is not shown (DT-188).
    const node = pan.g.nodos.find((candidate) => candidate.id === nodeId);
    if (node && !isShown(pan.g, node, pan.valores)) continue;
    const element = document.querySelector(`.lienzo [data-nodo="${CSS.escape(nodeId)}"]`);
    const html = element && P.objectHtml(pan, ctx, nodeId, lastResolvedTypes);
    if (!html || !morphOuterHtml(element, html)) return false;
  }
  valuesToRepaint.clear();
  return true;
}

/** Whether what the Run changed since the last paint needs the whole window: a property, a control's value. */
let wholePaintPending = false;

/** What the Run changed is painted at the next frame, once, however many messages brought it (DT-127 §2). */
function requestRunPaint({ whole = false } = {}) {
  if (whole) wholePaintPending = true;
  valuePainter.request();
}

/** A paint for what the Run changed changes no menu and no toolbar, so the docked window is not sent them again. */
const valuePainter = createFramePainter({ paint: () => (!wholePaintPending && paintChangedValues()) || pintar({ chromeChanged: false }), requestFrame: requestAnimationFrame });

/** The charts with what the OVI wrote to them appended, by the type their wire carries now. */
function appendSeries(charts, series) {
  const nodeIds = Object.keys(series);
  if (!nodeIds.length) return charts;
  const resolved = Gr.tipos(grafo(), cat);
  return nodeIds.reduce((all, nodeId) => {
    const node = grafo().nodos.find((candidate) => candidate.id === nodeId);
    const type = GS.wireTypeOf(grafo(), resolved, nodeId);
    return node && type !== undefined ? GS.appendedToChart(all, nodeId, series[nodeId], type, GS.graphSettings(node).historyLength) : all;
  }, charts ?? {});
}

const valoresDeControles = (g) => RV.controlValues(g);

/**
 * A caller that calls this OVI runs: LabVIEW reserves the subVI, whose windows are in run mode and refuse every edit,
 * silently, until the caller stops (labview-captures/reports/2026-11-19-subvi-checks-0.14-labview.md §1).
 */
let reservado = false;

/** Este OVI pasa a reservado por un llamador que corre, o deja de estarlo; su propio Run no se toca. */
function reservar(si) {
  if (si === reservado || (si && ejecutando)) return;
  reservado = si;
  modoRun(si, { reserved: true });
}
window.solder?.reservedKeys?.().then((keys) => reservar(keys.includes(oviKey)));
window.solder?.onReserved?.((keys) => reservar(keys.includes(oviKey)));

/**
 * Las dos ventanas entran en modo Run o salen de él. `reserved`: the Run is a caller's, so this OVI's own values were
 * not touched and its leaving is no step to undo.
 */
function modoRun(si, { reserved = false } = {}) {
  ejecutando = si;
  // A Run works on the graph folded, its clusters holding their elements, which is how it is drawn and operated then.
  if (conPanel) pan = { ...pan, g: si ? graphs.fold(pan.g) : graphs.unfold(pan.g) };
  if (si) descartarTip();
  if (!si && !reserved) {
    // The controls keep what was operated; the indicators keep what they show, as their current value
    // (run-values.mjs). Each window does it with the same values, so nothing is shared. Only what was operated is a step to undo (DT-165).
    const after = RV.afterRun(grafo(), pan.valores);
    pan = { ...pan, valores: after.shownValues, listCursor: null };
    ponerGrafo(after.graph);
    historial = historyAfterRun(historial, after.graph, writtenByRun);
  }
  debug = si ? DS.startRun(debug, grafo(), Date.now()) : DS.endRun(debug, grafo());
  if (si) writtenByRun = new Set();
  vistos = si ? valoresDeControles(grafo()) : {};
  lockingControls = si ? ES.lockingControls(grafo()) : new Set();
  operatorEvents = createOperatorEvents(si ? ES.handledOperatorEvents(grafo()) : []);
  panelLock.end();
  closeQuestion.end();
  if (conPanel) window.solder?.asksBeforeClosing?.(si && ES.asksBeforeClosing(grafo()));
  if (si) {
    // Lo que estuviera a medias se deja: en modo Run no se edita.
    estado = { ...estado, paleta: null, abierta: null, menuBarra: null };
    dia = { ...dia, accion: null, menu: null, edicion: null, seleccion: [] };
    pan = { ...pan, accion: null, menu: null, seleccion: [] };
  }
  pintar();
}

/** A control changed while the OVI runs, or was typed again with the same value (`retyped`): the engine reads it at its next read, and the other window is told by the service. Gives the controls sent. */
function mandarControles(g, retyped = null) {
  if (!ejecutando) return [];
  const sent = Object.entries(valoresDeControles(g)).filter(([nodo, valor]) => nodo === retyped || !RV.sameValue(vistos[nodo], valor));
  for (const [nodo, valor] of sent) {
    vistos[nodo] = valor;
    run?.writeControl(nodo, valor);
  }
  return sent.map(([nodo]) => nodo);
}

/** While an event locks the panel, what the operator does waits here (panel-lock.mjs, DT-146). */
const panelLock = createPanelLock();
/** The controls whose changes lock the panel in this Run. */
let lockingControls = new Set();
/** What of the lists this Run keeps, by the names an operator's change of it goes under (list-reports.ts). */
let heardOfLists = new Set();

/** The window asked to close while the OVI runs (close-question.mjs); the main process closes it. */
const closeQuestion = createCloseQuestion({
  lock: panelLock,
  ask() {
    run?.raiseOperatorEvent(CLOSE_OPERATION);
    return ES.handlesPanelClose(grafo());
  },
  close: () => window.solder?.mayClose(),
});
// The Run may have ended while the main process asked.
window.solder?.onCloseAsked?.(() => (ejecutando ? closeQuestion.asked() : window.solder.mayClose()));

/** The mouse and the keyboard as events of the Event Structures of this Run (operator-events.mjs). */
let operatorEvents = createOperatorEvents();

/**
 * What the operator does to the running panel: `raises(pan)` gives the events it is, which go first, and `step(pan)` the
 * panel it leaves. An Escape takes no text. `replaces` is panel-lock.mjs's.
 */
function operarPanel(step, { cancels = false, raises = () => [], replaces = null } = {}) {
  panelLock.act(() => {
    const before = pan;
    const events = raises(before);
    events.forEach((event) => run?.raiseOperatorEvent(event));
    const after = step(before);
    // Before the values: a program that hears of one may ask what the list shows.
    for (const { nodo, value } of listOperations(before.g.nodos, after.g.nodos)) if (heardOfLists.has(nodo)) run?.writeControl(nodo, value);
    const changed = cambiarPanel(after, cancels ? null : PO.typedControl(before, after));
    return operatorEvents.lock(events) || changed.some((nodo) => lockingControls.has(nodo));
  }, { replaces });
}

const samePanel = (panel) => panel;
/** Whether the mouse and the keys are the running panel's: nothing is open over it. */
const listensToOperator = () => conPanel && ejecutando && operatorEvents.isWanted && !pan.menu && !estado.menuBarra && !propiedades && !dialogoModal();
/** Where the pointer is now: by the point, since a held button sends every move and release to where it was pressed. */
const placeOf = (ev) => pointerPlace(PO.panelTarget(document.elementFromPoint(ev.clientX, ev.clientY)), pan.g.nodos);
const isInWindow = (ev) => ev.clientX >= 0 && ev.clientY >= 0 && ev.clientX < innerWidth && ev.clientY < innerHeight;
/** Tells the Run of a mouse event that does nothing else to the panel; `make(place, point)` gives its events. */
function tellOfMouse(ev, make, options) {
  if (!listensToOperator()) return;
  const [place, point] = [placeOf(ev), punto(ev)];
  operarPanel(samePanel, { raises: () => make(place, point), ...options });
}
/** The events of a key, the control being typed into having it too. */
const keyEvents = (ev) => (panel) => (operatorEvents.isWanted ? operatorEvents.key(ev, panel.edicion ? pointerPlace({ id: panel.edicion.nodo }, panel.g.nodos).object : null) : []);

/** The controls the program has written in this Run: what it wrote is no step to undo (DT-165). */
let writtenByRun = new Set();

/** Un Latch leído vuelve a FALSE en las dos ventanas, sin que cuente como edición. */
const soltarLatch = (nodo) => setControlFromRun(nodo, false);

/**
 * A control the Run changed —a Latch read, back to FALSE, or Value written by a Property Node (DT-072)—, in both
 * windows and without counting as an edit; the worker already has it, so it is not sent back.
 */
function setControlFromRun(nodo, valor, { byOperator = false } = {}) {
  vistos[nodo] = valor;
  if (!byOperator) writtenByRun.add(nodo);
  if (conDiagrama) dia = { ...dia, g: CV.setCurrentValue(dia.g, nodo, valor) };
  else pan = { ...pan, g: CV.setCurrentValue(pan.g, nodo, valor) };
  requestRunPaint({ whole: true });
}

/** The panel's run state as `applyPanelChange` reads and changes it; both windows keep it. */
const runPanelState = {
  graph: () => grafo(),
  runState: () => pan.runProps,
  setGraph: (graph) => ponerGrafo(graph, { share: true }),
  setRunState: (runState) => {
    pan = { ...pan, runProps: runState };
    canal.postMessage({ runProps: runState });
    requestRunPaint({ whole: true });
  },
};

/** The panel's run state (panel-properties.mjs): what Property Nodes changed, drawn by the Front Panel. */
function setRunProps(runProps) {
  pan = { ...pan, runProps };
  requestRunPaint({ whole: true });
}

/** A Run was asked for, from either window: both go into Run mode, and the Front Panel reserves its hierarchy (DT-102). */
function runStarted(continuous) {
  if (ejecutando) return;
  runsContinuously = continuous === true;
  if (answersRun) window.solder?.runState?.(hierarchyKeys.filter((key) => key !== oviKey));
  modoRun(true);
}

/** The Run's questions, which only the Front Panel answers (DT-134 stage c §3). */
function askedByRun(data) {
  if (data.dialogo) answerErrorDialog(data.dialogo);
  if (data.archivo) answerFileDialog(data.archivo);
  if (data.questionClosed !== undefined) window.solder.closeErrorDialogRun(data.questionClosed);
}

/** Every message of the Run, as the run service sends it to each viewer (run-viewer.mjs). */
function alMensaje(data) {
  if (data.runStarted) runStarted(data.continuous);
  if (data.continuous === false && runsContinuously && !data.runStarted) {
    runsContinuously = false;
    pintar();
  }
  if (data.escritos || data.series) mostrarValores(data.escritos ?? {}, data.series);
  // What a Property Node changed, in order: the Run owns it (DT-127 §1), the window shows it.
  for (const change of data.propiedades ?? []) applyPanelChange(change, runPanelState);
  if (data.debug) applyDebugEvent(data.debug);
  if (data.soltar) soltarLatch(data.soltar);
  if (data.bloqueado !== undefined) panelLock.said(data.bloqueado);
  if (data.mayClose) closeQuestion.allowed();
  if (answersRun) askedByRun(data);
  for (const [nodo, valor] of Object.entries(data.controlesEscritos ?? {})) setControlFromRun(nodo, valor, data);
  if (data.fin) acabar(data);
}

/**
 * A Run's file dialog or confirmation (DT-067, amendment of 2026-10-29): the main process shows the system's own,
 * and the answer goes back to the Run; the service drops it if the Run no longer asks.
 */
async function answerFileDialog({ id, kind, request }) {
  const ask = { confirm: window.solder.confirmRun, "file-dialog": window.solder.fileDialogRun, "choose-file": window.solder.chooseRunFile }[kind];
  const answer = await ask(request);
  run?.answer(id, answer ?? null);
}

/**
 * The error dialog that waits for the user (DT-043): a window of its own, opened by the main process over the OVI's
 * windows (DT-137), as a Run's file dialogs are. The engine has stopped the OVI in the import and goes on once it is
 * answered; a dialog that went away unanswered (the Run ended) answers nothing, and the service drops a late answer.
 */
async function answerErrorDialog(question) {
  const answer = await window.solder.errorDialogRun(question);
  if (answer !== null && answer !== undefined) run?.answer(question.id, answer);
}

/** The OVI ended, by itself, with an error or aborted: both windows edit again; the Front Panel says why it failed. */
function acabar(data) {
  if (!ejecutando || reservado) return;
  if (answersRun) window.solder?.runState?.(null);
  modoRun(false);
  if (data.error && answersRun) window.solder?.avisar("The OVI stopped with an error.", data.error);
}

async function ejecutarOVI({ stepFirst = false, continuous = false } = {}) {
  // Run con el VI corriendo no hace nada, como en LabVIEW.
  if (ejecutando) return;
  confirmarEscritura();
  // The subOVIs may have been saved since this OVI was opened: Run compiles what is on disk now.
  await refrescarJerarquia();
  if (ejecutando) return;
  const g = grafo();
  // A VI that cannot run opens the Error list, as the broken arrow does in LabVIEW (REPORT.md §5).
  if (errorRows().length) return openErrorList();
  const c = compilar(g, cat, { name: currentOVIName(), key: oviKey });
  if (c.errores) return window.solder?.avisar("The OVI cannot run.", c.errores.map((e) => e.motivo).join("\n"));
  const debugging = allowsDebugging(g) ? { plan: buildDebugPlan(g, c.debugNodes, ctx, inv), config: DS.controllerConfig(debug, g), stepFirst } : null;
  if (!run) return window.solder?.avisar("The OVI cannot run.", "There is no run service: Solder runs OVIs only in its own application.");
  // Both windows go into Run mode when the service says the Run started (`runStarted`), this one included; a Run
  // asked for while another is in progress is refused there.
  heardOfLists = new Set(c.operatedSlots.map(({ nodo }) => nodo));
  run.run({ continuous, compilado: runnableOVI(c), depuracion: debugging, valores: RV.runStartValues(g, pan.valores, c), estadoPanel: PP.runStartState(g, pan.runProps, c.panelObjects.map(({ nodo }) => nodo)), separador, charts: g.nodos.filter((n) => n.tipo === "waveform-chart").map((n) => n.id) });
}

// When the run process ends, its Runs end with it: this window leaves Run mode, saying so, and attaches to the new
// one, where the main process holds the OVI again (DT-134 stage c §1).
window.solder?.io?.alTerminar(() => {
  acabar({ fin: true, error: "The process that runs OVIs ended." });
  attachToRun();
});

/** Run Continuously: runs the OVI again and again, or, pressed while it does, lets the round in progress be the last (measured, DT-160). */
function clickRunContinuously() {
  if (!ejecutando) return ejecutarOVI({ continuous: true });
  if (runsContinuously) run?.stopContinuing();
}

/**
 * Abort: el OVI para en el acto, aunque esté esperando. Si en medio segundo no llega el `fin` —un cálculo que no
 * cede—, el client mata la conexión entera (engine-interface.mjs).
 */
function abortar() {
  // A reserved OVI does not run itself: its caller is aborted from the caller's windows.
  if (!ejecutando || reservado) return;
  run?.abort();
}

/**
 * The Context Region index (DT-131 §6): a panel over the right edge of the diagram's canvas, shown from View ▸ Context Region
 * Index while the Experimental switch is on. Whether it is open and which branches are collapsed live here, not in the file.
 */
let regionIndex = RegionIndex.initialState();
const regionIndexShown = () => conDiagrama && regionIndex.open && !!inv.entrada(CONTEXT_REGION_INDEX_ID);
function toggleRegionIndex() {
  regionIndex = RegionIndex.toggleOpen(regionIndex);
  cambiar({ ...estado, menuBarra: null });
}

/** The splitter being dragged: where the pointer was and how wide the panel was. */
let indexSplit = null;
document.addEventListener("mousemove", (ev) => {
  if (!indexSplit) return;
  regionIndex = RegionIndex.resized(regionIndex, indexSplit.width + indexSplit.x - ev.clientX);
  pintar();
});
document.addEventListener("mouseup", () => {
  indexSplit = null;
});

/** A press on the panel: close it, fold or unfold a branch, or bring a region into view and select it. */
function pressRegionIndex(ev) {
  ev.preventDefault();
  if (ev.target.closest("[data-region-index-splitter]")) {
    indexSplit = { x: ev.clientX, width: regionIndex.width };
    return;
  }
  if (ev.target.closest("[data-region-index-close]")) return toggleRegionIndex();
  const toggle = ev.target.closest("[data-region-index-toggle]");
  if (toggle) {
    regionIndex = RegionIndex.toggleBranch(regionIndex, toggle.dataset.regionIndexToggle);
    return pintar();
  }
  const row = ev.target.closest("[data-region-index-row]");
  if (!row) return;
  const { d, origin } = RegionIndex.reveal(dia, row.dataset.regionIndexRow, visibleCanvasSize());
  cambiarDiagrama(d);
  if (origin) scrollTo(origin);
  else pintar();
}

// ——— Context Help (DT-162) ———

/** What the Context Help window is like now: `{ isOpen, isLocked, isFull }`. */
let helpState = { isOpen: false, isLocked: false, isFull: false };
/** It hears where the pointer is and sends the help of what it stays over. */
const helpSender = createHelpSender({
  isPanel: conPanel,
  // An element of a cluster is an object of its own only in the panel's graph (DT-106).
  helpOf: (subject, isFull) => helpOf(subject, { graph: subject.kind === "panel-object" ? pan.g : grafo(), resolved: lastResolvedTypes ?? Gr.tipos(grafo(), cat), drawing: ctx, inventory: inv, oviName: currentOVIName(), isRunning: ejecutando, isFull }),
  send: (content) => window.solder?.contextHelp.show(content),
});
function followHelpWindow(state) {
  helpState = state;
  helpSender.stateChanged(state);
  // The tip of the button it may be on says what it would do now.
  ocultarTip();
  if (listo) pintar();
}

/** Explain Error (DT-163): the window, with the error of an Error Ring or of an error cluster of the panel, or with none. */
const explainError = (error = null) => window.solder?.explainError.open(error);
/** The error of the object `nodeId` of this window, whose menu the row was in. */
function errorOfObject(nodeId) {
  const { status = true, code, source = "" } = conDiagrama ? errorOfRing(dia.g.nodos.find((node) => node.id === nodeId)) : errorOnPanel(pan.g, nodeId);
  return { status, code, source };
}

/** Las órdenes hechas del menú File, por el último segmento de su id. */
const ORDENES_MENU = {
  "context-region-index": () => (conDiagrama ? toggleRegionIndex() : undefined),
  "apply-changes": applyControlChanges,
  save: () => guardarOVI(false),
  "save-as": () => guardarOVI(true),
  open: abrirOVI,
  "new-vi": () => window.solder?.nuevoOVI(),
  new: () => window.solder?.nuevo(),
  // Tools ▸ Options...: the Options dialog (electron/options-dialog.mjs).
  options: () => window.solder?.options.open(),
  "create-project": () => window.solder?.project.create(),
  "open-project": () => window.solder?.project.open(),
  close: () => (confirmarEscritura(), window.solder?.cerrarVentana()),
  "close-all": () => (confirmarEscritura(), window.solder?.cerrarTodos()),
  exit: () => (confirmarEscritura(), window.solder?.salir()),
  "getting-started-window": () => window.solder?.inicio.mostrar(),
  "toggle-window": () => (confirmarEscritura(), window.solder?.alternarVentana()),
  // Window ▸ Show Block Diagram on the panel, Show Front Panel on the diagram: Ctrl+E's switch (reports/2026-11-22-vi-window-menu.md).
  "show-block-diagram": () => (confirmarEscritura(), window.solder?.alternarVentana()),
  "show-front-panel": () => (confirmarEscritura(), window.solder?.alternarVentana()),
  ...Object.fromEntries(Object.entries(PM.PROJECT_COMMANDS).map(([row, command]) => [row, () => window.solder?.projectCommand(command)])),
  "tile-left-and-right": () => (confirmarEscritura(), window.solder?.teselar()),
  "vi-properties": abrirPropiedades,
  // Help ▸ Explain Error... (DT-159).
  "explain-error": () => explainError(),
  // Help ▸ Show Context Help and Lock Context Help (DT-162).
  "show-context-help": () => window.solder?.contextHelp.toggle(),
  "lock-context-help": () => window.solder?.contextHelp.toggleLock(),
  // Edit menu (the same commands as the shortcuts):
  undo: () => deshacerPaso(),
  redo: () => rehacerPaso(),
  cut: () => cortar(),
  copy: () => copiar(),
  paste: () => pegar(),
  delete: () => borrarLoSeleccionado(),
  "remove-broken-wires-from-selection": () => quitarCablesRotos(),
  "make-current-values-default": () => changeDefaults(CV.makeCurrentValuesDefault),
  "reinitialize-values-to-default": () => changeDefaults(CV.reinitializeToDefault),
  "make-selected-values-default": () => changeDefaults(CV.makeCurrentValuesDefault),
  "reinitialize-selected-values-to-default": () => changeDefaults(CV.reinitializeToDefault),
  "select-all": () => seleccionarTodo(),
  "create-subvi": () => createSubOVI(),
  "create-context-region": () => createContextRegionOfSelection(),
  "customize-control": () => customizeControl(customizableNode(pan, cat)?.id),
  "remove-breakpoints-from-hierarchy": () => removeAllBreakpoints(),
  // View menu of the diagram:
  "debug-window": () => openDebugWindow(),
  "error-list": () => openErrorList(),
};

/** The orders of the context menus (subOVI node, connector pane, icon) that act on the window and not on the graph; they receive the node the menu was opened on. */
const ORDENES_CONTEXTUALES = {
  "vi-properties": () => abrirPropiedades(),
  "open-front-panel": (nodeId) => abrirSubOVI(nodeId),
  "open-polymorphic-ovi": (nodeId) => abrirPolimorfico(nodeId),
  "explain-error": (nodeId) => explainError(errorOfObject(nodeId)),
  "convert-to-subovi": (regionId) => convertRegionToSubOVI(regionId),
  "create-subvi-from-selected-wires": (wireId, menu) => createSubOVIFromWires(menu.cable ?? wireId, menu),
  "list-errors": (wireId) => openErrorList(`wire.${wireId}`),
  "make-type-def": (nodeId) => makeTypeDefinition(nodeId),
  customize: (nodeId) => customizeControl(nodeId),
  "open-type-def": (nodeId) => openTypeDefinition(nodeId),
  "disconnect-from-type-def": (nodeId) => disconnectFromTypeDefinition(nodeId),
  "auto-update-from-type-def": (nodeId) => toggleAutoUpdate(nodeId),
};

// ——— The Local Variable's menus that reach the other window (DT-111 §7) ———

/**
 * What the Local Variable's Find ▸ Control, Open Front Panel and Create ▸ Local Variable (from the panel) do: the other window of
 * the OVI comes forward (as Ctrl+E brings it) and is told what to do there, over the channel both share.
 */
function carryOutLocalVariableRequest(request) {
  confirmarEscritura();
  if (request.kind === "find-control") canal.postMessage({ selectObject: request.object });
  if (request.kind === "create-local") canal.postMessage({ pickUpLocal: request.config });
  window.solder?.alternarVentana();
}

/** The Front Panel selects the object `id` (Find ▸ Control of a local); the Block Diagram takes the local that hangs from the cursor. */
const selectObjectInPanel = (id) => conPanel && cambiarPanel({ ...pan, seleccion: [id], menu: null, accion: null });
const pickUpLocalOnDiagram = (config) => conDiagrama && cambiarDiagrama(ED.coger({ ...dia, menu: null }, "local-variable", config));

// ——— The Global Variable's Open Front Panel (DT-116 §9) ———

/** The "Global N" of each untitled global this window made for a node, by its key: the Error List names it so. */
const untitledGlobalNames = new Map();

/**
 * Open Front Panel on a Global Variable: its global's window, from memory when it is open. A node with no global gets a
 * new untitled "Global N", which it links by its key until the global is saved (window report Q6): an edit of this OVI.
 */
async function openGlobalOfNode(nodeId) {
  const path = grafo().nodos.find((candidate) => candidate.id === nodeId)?.config?.global;
  if (typeof path === "string") return window.solder?.abrirRuta(Paths.resolveRelative(oviKey, path, oviLibRoot));
  if (!window.solder?.newGlobalForNode) return;
  const { key, name } = await window.solder.newGlobalForNode(Q.aTexto({ ...Gr.nuevo(), vi: { kind: GLOBAL_KIND } }, baseCatalog));
  untitledGlobalNames.set(key, name);
  setGraphAndRest(await withHierarchyTextsOf(Gr.fijarConfig(grafo(), nodeId, { global: key })));
  pintar();
}

// ——— A global's open front panel (DT-116 §6) ———

/** A global's panel shows its items' values live and writes what is typed there into the store of globals. */
const globalPanel = esGlobal && window.solder?.io
  ? startGlobalPanelLink({ connectPort: instrumentIoPort, globalKey: () => oviKey, itemsOf: () => globalPanelItems(pan.g, cat), show: setControlFromRun })
  : null;
if (globalPanel) window.solder.io.alTerminar(globalPanel.ioExited);

// ——— Type definitions (DT-096, DT-104 stage a2) ———

/** The kind Make Type Def. gives: a Type Def., not strict (measured: the ring reads Type Def., Context Help "[non-strict]"). */
const MADE_TYPE_DEFINITION_KIND = "type-def";

/**
 * Make Type Def.: the main process keeps the object's `.octl` in memory as "Control N", with no window, and the object
 * follows it by its untitled key at once; the OVI is modified (measured: reports/2026-11-17-typedef-editor-entry.md Q2).
 */
async function makeTypeDefinition(nodeId) {
  const node = grafo().nodos.find((candidate) => candidate.id === nodeId);
  // A panel object is held as it is; a constant as the control it becomes (stage a2b).
  const object = node && (node.panel ? definitionObjectOf(node) : controlOfConstant(node));
  if (!object || !window.solder) return;
  const key = await window.solder.makeTypeDefinition(typeDefinitionText(MADE_TYPE_DEFINITION_KIND, [object]));
  const link = linkFor(key, MADE_TYPE_DEFINITION_KIND);
  const g = grafo();
  const linked = { ...g, nodos: g.nodos.map((candidate) => (candidate.id === nodeId ? { ...candidate, config: { ...candidate.config, typedef: link } } : candidate)) };
  // The new `.octl`'s text goes with the edit, so that the Block Diagram finds it too.
  setGraphAndRest(await withHierarchyTextsOf(linked));
  pintar();
}

/** Open Type Def.: the control editor of the `.octl` the object follows, from memory when it is untitled or open. */
function openTypeDefinition(nodeId) {
  const link = typeDefinitionLink(grafo().nodos.find((candidate) => candidate.id === nodeId));
  if (link?.path) window.solder?.abrirRuta(Paths.resolveRelative(oviKey, link.path, oviLibRoot));
}

/** The name the question about a definition gives it: its file's, or the "Control N" of an untitled one that the main process keeps. */
async function definitionNameOf(link) {
  if (!Paths.isUntitledKey(link.path)) return fileNameOfDefinition(link.path);
  return (await window.solder?.typeDefinitionName(link.path)) ?? link.path;
}

/**
 * Disconnect from Type Def.: after the question (OK is the default), the object stops following its definition and
 * nothing else of it changes; an edit that marks the OVI modified (measured on a panel control, a strict one and a
 * Cluster Constant: reports/2026-11-23-typedef-instances.md Q1).
 */
async function disconnectFromTypeDefinition(nodeId) {
  const node = grafo().nodos.find((candidate) => candidate.id === nodeId);
  const link = typeDefinitionLink(node);
  if (!link?.path || !window.solder) return;
  const question = disconnectQuestion(node.label?.text ?? "", await definitionNameOf(link));
  if (!(await window.solder.confirm({ message: question }))) return;
  setGraphAndRest(await withHierarchyTextsOf(withoutTypeDefinition(grafo(), nodeId)));
  pintar();
}

/**
 * Auto-Update from Type Def.: unticked, the object no longer follows by itself; ticked again, it follows at once, as an
 * edit that marks the OVI modified (measured, Q2). Both are stored on the link.
 */
async function toggleAutoUpdate(nodeId) {
  const toggled = withAutoUpdateToggled(grafo(), nodeId);
  const link = typeDefinitionLink(toggled.nodos.find((candidate) => candidate.id === nodeId));
  // Ticked it follows now; unticked it is checked, so that one that differs breaks as LabVIEW's does (Q2).
  setGraphAndRest(followTypeDefinitions(toggled, { apply: followsAutomatically(link), only: [nodeId] }));
  pintar();
}

// ——— Debugging (DT-047) ———
//
// Highlight Execution, Retain Wire Values, probes, breakpoints and the steps (debugging/debug-state.mjs)
// are state of the OVI that is open, shared by its two windows: the diagram is the one that changes it
// and sends it to the panel (`debugState`), and both apply what the run worker reports (`debugEvent`).
// The Debug Window and the Error list are windows of the diagram, drawn over it like the dialogs
// (debugging/debug-view.mjs). The controller that stops and paces the OVI is in the run worker.

let debug = DS.initial();
let errorList = EL.initial();
/** The object Show Error framed on the diagram: `{ node }` or `{ wire }`, until the next click on the diagram. */
let errorFocus = null;
/** What the floating windows remember: where they are, the popup that hangs from them and the question of the X. */
let debugUi = { debugWindowAt: null, errorListAt: null, menu: null, askingToCloseProbes: false, drag: null, speedMenuTimer: null, ignoreNextClick: false };
const allowsDebugging = (g) => g.vi?.execution?.["allow-debugging"] !== false;

/** The debug state changed here (the diagram): the panel gets it and the worker learns what it wants now. */
function setDebug(next) {
  if (next === debug) return;
  debug = next;
  if (conDiagrama) canal.postMessage({ debugState: debug });
  sendDebugConfig();
  pintar();
}

/** What the controller in the engine must know now: Highlight Execution, probes, breakpoints. */
function sendDebugConfig() {
  if (ejecutando) alMotor("debugConfig", [DS.controllerConfig(debug, grafo())]);
}

/** A debugger control for the Run, from either window: one named operation of the run client per control (DT-126 §8). */
function alMotor(metodo, args) {
  if (ejecutando) run?.[metodo](...args);
}

/** What the run worker said about the OVI; the service sends it to each window. */
function applyDebugEvent(event) {
  debug = DS.applyDebugEvent(debug, event, grafo(), Date.now());
  pintar();
}

/** The toolbar's debugging buttons in the state of the OVI now (debugging/debug-state.mjs `toolbarState`). */
function debugToolbar() {
  const paused = debug.run.paused;
  const node = paused && grafo().nodos.find((candidate) => candidate.id === paused.node);
  const container = paused?.container && grafo().nodos.find((candidate) => candidate.id === paused.container);
  return DS.toolbarState({
    phase: DS.phaseOf({ running: ejecutando, run: debug.run }),
    broken: !Gr.ejecutable(grafo(), cat, Gr.tipos(grafo(), cat)) || hierarchyProblems().length > 0,
    allowDebugging: allowsDebugging(grafo()),
    continuous: ejecutando && runsContinuously,
    highlight: debug.highlight,
    retain: debug.retain,
    oviName: currentOVIName(),
    nodeName: paused?.name ?? "",
    nodeIsSubOVI: !!node && SN.isSubOVI(node),
    container: container ? (container.tipo === "while-loop" || container.tipo === "for-loop" ? "loop" : "structure") : null,
    stop: paused ? { kind: paused.kind, phase: paused.phase } : null,
    parentName: container ? nodeDisplayName(container, inv) : null,
  });
}

/** The toolbar's buttons that change with the OVI: the debugging ones and the List Warnings triangle (Rule 89b). */
const toolbarButtons = () => ({
  ...debugToolbar(),
  "list-warnings": { enabled: true, tooltip: "List Warnings" },
  "show-context-help-window": { enabled: true, isPressed: helpState.isOpen, tooltip: helpState.isOpen ? "Hide Context Help Window" : "Show Context Help Window" },
});

/** Highlight Execution button: toggles; held, it opens the menu of speeds (REPORT.md §1). */
const clickHighlight = () => allowsDebugging(grafo()) && setDebug(DS.toggleHighlight(debug));
const clickRetain = () => allowsDebugging(grafo()) && setDebug(DS.toggleRetain(debug));

/** Pause, Continue and the three steps. In edit mode the steps start the OVI stopped at its first node (Start Single Stepping, unverified). */
function clickPause() {
  if (!allowsDebugging(grafo())) return;
  if (!ejecutando) return;
  if (debug.run.paused) return alMotor("debugResume", ["continue"]);
  alMotor("debugPause", []);
}

function clickStep(mode) {
  if (!allowsDebugging(grafo())) return;
  if (!ejecutando) return mode === "out" ? undefined : ejecutarOVI({ stepFirst: true });
  if (!debug.run.paused) return;
  if (mode === "into" && !debugToolbar()["step-into"].enabled) return;
  alMotor("debugResume", [mode]);
}

/** What each debugging button does, by the last segment of its id. */
const TOOLBAR_ACTIONS = {
  "highlight-execution": () => clickHighlight(),
  "retain-wire-values": () => clickRetain(),
  "run-continuously": () => clickRunContinuously(),
  pause: () => clickPause(),
  "step-into": () => clickStep("into"),
  "step-over": () => clickStep("over"),
  "step-out": () => clickStep("out"),
  // The triangle opens the Error list, as Ctrl+L does, with the warnings shown (warnings-frame-stops §A2).
  "list-warnings": () => openErrorList(),
  "show-context-help-window": () => window.solder?.contextHelp.toggle(),
  // The control editor's ring: its rows are the inventory's three kinds (DT-104).
  "control-type": () => openControlTypeMenu(),
};

/** The control editor's ring (DT-104): "Control Type", with Control, Type Def. and Strict Type Def. as its rows. */
const CONTROL_TYPE_BUTTON_ID = "window.control-editor.toolbar.control-type";

function openControlTypeMenu() {
  const button = document.querySelector(`[data-id="${CSS.escape(CONTROL_TYPE_BUTTON_ID)}"]`);
  if (button) cambiar(E.abrirMenuBarra({ ...estado, menuBarra: null }, inv, CONTROL_TYPE_BUTTON_ID, anclaMenu(button)));
}

/** Releasing over one of the ring's kinds sets it: the `.octl`'s kind changes and the entry is marked modified. */
function finishControlTypeMenu(ev) {
  const row = ev.target.closest?.(".item-menu");
  const kind = row && TYPE_DEFINITION_KINDS.find((candidate) => row.dataset.id === `${CONTROL_TYPE_BUTTON_ID}.${candidate}`);
  estado = { ...estado, menuBarra: null };
  if (kind && kind !== controlKind) {
    // The window's title keeps the kind it was opened with until reopening (measured), so the page's does not change here either.
    controlKind = kind;
    quieto(grafo(), "control-type");
  }
  pintar();
}

/** The speed menu hangs from the Highlight Execution button; its rows are the inventory's. */
const HIGHLIGHT_BUTTON_ID = "window.block-diagram.toolbar.highlight-execution";
const SPEED_ROWS = { slow: "slow", medium: "medium", fast: "fast", "very-fast": "very-fast" };

function openSpeedMenu(button) {
  const where = anclaMenu(button);
  estado = E.abrirMenuBarra({ ...estado, menuBarra: null }, inv, HIGHLIGHT_BUTTON_ID, where);
  pintar();
}

/** Releasing over a speed picks it; releasing anywhere else just closes the menu, and the bulb stays on (REPORT.md §1). */
function finishSpeedMenu(ev) {
  const row = ev.target.closest?.(".item-menu");
  const speed = row && Object.keys(SPEED_ROWS).find((key) => row.dataset.id === `${HIGHLIGHT_BUTTON_ID}.${key}`);
  estado = { ...estado, menuBarra: null };
  debugUi.ignoreNextClick = true;
  setDebug(speed ? DS.setHighlightSpeed(debug, speed) : debug.highlight.on ? debug : DS.toggleHighlight(debug));
  pintar();
}

// ——— Probes and breakpoints, from the menus of the diagram ———

/** The orders of the context menus that belong to the debugger; `target` is the node or the wire the menu was opened on. */
function breakpointTarget(menu) {
  return menu.raiz === ED.WIRE_MENU_ROOT ? { wire: menu.nodo } : { node: menu.nodo };
}

const DEBUG_CONTEXT_ORDERS = {
  "add-probe": (_id, menu) => setDebug(DS.addProbe(debug, menu.nodo)),
  "generic-probe": (_id, menu) => setDebug(DS.addProbe(debug, menu.nodo)),
  "add-breakpoint": (_id, menu) => {
    const target = breakpointTarget(menu);
    setDebug(DS.breakpointOn(debug, target) ? DS.removeBreakpoint(debug, target) : DS.addBreakpoint(debug, target));
  },
  "disable-breakpoint": (_id, menu) => setDebug(DS.toggleBreakpointEnabled(debug, breakpointTarget(menu))),
};

// ——— The Debug Window and the Error list ———

const WINDOW_MARGIN = 20;

function defaultWindowPosition(width, height, shift = 0) {
  const size = tamanoDelLienzo() ?? { width: innerWidth, height: innerHeight };
  return { x: Math.max(WINDOW_MARGIN, Math.round((size.width - width) / 2) + shift), y: Math.max(WINDOW_MARGIN, Math.round((size.height - height) / 2) + shift) };
}

function openDebugWindow() {
  if (!conDiagrama) return canal.postMessage({ showTool: "debug-window" });
  debugUi.debugWindowAt ??= defaultWindowPosition(DV.DEBUG_WINDOW.width, DV.DEBUG_WINDOW.height);
  setDebug(DS.openDebugWindow(debug));
}

/**
 * The errors of the OVI now, cached by graph. They need a compile (≈ 80 ms for an example OVI), so only what shows
 * them asks: Run and the Error list, never a paint of the toolbar (the first paint spent half its time on it:
 * reports/2026-11-21-visual-faults-editor.md). Only these stop Run.
 */
let errorRowsCache = { graph: null, hierarchy: null, rows: [] };
function errorRows() {
  const g = grafo();
  const problems = hierarchyProblems();
  const problemsKey = JSON.stringify(problems);
  if (errorRowsCache.graph === g && errorRowsCache.hierarchy === problemsKey) return errorRowsCache.rows;
  const compiled = compilar(g, cat, { name: currentOVIName(), key: oviKey });
  const rows = EL.collect({ graph: g, catalog: cat, resolved: Gr.tipos(g, cat), hierarchyErrors: problems, compileErrors: compiled.errores ?? [], inventory: inv, oviName: ctx.oviName, untitledGlobalName: (key) => untitledGlobalNames.get(key) });
  errorRowsCache = { graph: g, hierarchy: problemsKey, rows };
  return rows;
}

/** The warnings of the OVI now, cached by graph: they need no compile, so the toolbar's warning button asks them. */
let warningRowsCache = { graph: null, rows: [] };
function warningRows() {
  const g = grafo();
  if (warningRowsCache.graph !== g) warningRowsCache = { graph: g, rows: EL.collectWarnings({ graph: g, catalog: cat }) };
  return warningRowsCache.rows;
}

/** Everything the Error list may show: the errors and, after them, the warnings. */
const listRows = () => [...errorRows(), ...warningRows()];
/** The rows the Error list shows now, with or without the warnings. */
const shownRows = () => EL.visibleRows(listRows(), errorList.showWarnings);

/** Show Warnings is one setting for the whole session (measured): the main process keeps it for every OVI. */
function receiveShowWarnings(showWarnings) {
  if (errorList.showWarnings === !!showWarnings) return;
  errorList = { ...errorList, showWarnings: !!showWarnings };
  pintar();
}

/** View ▸ Error List; from a wire's menu (List Errors) the list opens with that wire's error selected. */
function openErrorList(selectedRowId) {
  if (!conDiagrama) return canal.postMessage({ showTool: "error-list" });
  debugUi.errorListAt ??= defaultWindowPosition(DV.ERROR_LIST.width, DV.ERROR_LIST.height, 30);
  const selected = shownRows().some((row) => row.id === selectedRowId) ? selectedRowId : (errorList.selected ?? shownRows()[0]?.id ?? null);
  errorList = { ...errorList, open: true, selected };
  // The tip of what the mouse was resting on would stay over the window until the mouse moved (real-programs-0.3.md B14).
  dia = ED.sobrevolar(dia, null);
  descartarTip();
  pintar();
}

/** Show Error and a double click on a row: the diagram comes to the front and the object gets its marching frame. */
function showError(rowId) {
  const row = shownRows().find((candidate) => candidate.id === (rowId ?? errorList.selected));
  if (!row?.target) return;
  errorFocus = row.target;
  window.focus();
  pintar();
}

/** Remove Breakpoints from Hierarchy: this OVI has no subOVI breakpoints yet (subOVIs are not debugged), so it clears its own. */
function removeAllBreakpoints() {
  const numbers = DS.breakpointsOf(debug).map((item) => item.number);
  if (numbers.length) setDebug(DS.removeItems(debug, numbers));
}

/** The floating windows and their popups, for `pintar`. */
function floatingWindows() {
  if (!conDiagrama) return { windows: "", popup: "" };
  let windows = "";
  let popup = "";
  if (debug.debugWindow.open) {
    windows += DV.debugWindow(inv, debug, grafo(), { oviName: currentOVIName(), separator: separador, position: debugUi.debugWindowAt ?? defaultWindowPosition(DV.DEBUG_WINDOW.width, DV.DEBUG_WINDOW.height) });
    if (debugUi.menu) popup += D.menuContextual(inv, debugUi.menu, DV.debugWindowMenuMarks(debug), medirMenu, DV.debugWindowMenuVariants(debug), windowSize());
    if (debugUi.askingToCloseProbes) windows += DV.closeProbesDialog(inv);
  }
  if (errorList.open) {
    windows += DV.errorListWindow(inv, { rows: listRows(), state: errorList, oviName: currentOVIName(), position: debugUi.errorListAt ?? defaultWindowPosition(DV.ERROR_LIST.width, DV.ERROR_LIST.height, 30) });
  }
  return { windows, popup };
}

/** Closing the Debug Window removes its probes, after asking if there are any (REPORT.md §3, 63). */
function closeDebugWindow() {
  if (DS.probesOf(debug).length) {
    debugUi.askingToCloseProbes = true;
    return pintar();
  }
  setDebug(DS.closeDebugWindow(debug));
}

/** A click on something of the Debug Window or the Error list; true if it was theirs. */
function clickFloating(ev) {
  const target = ev.target.closest("[data-id], [data-fila]");
  const id = target?.dataset.id ?? "";
  const DW = DV.DEBUG_WINDOW_ID;
  const EW = DV.ERROR_LIST_ID;
  if (!target && !debugUi.askingToCloseProbes) return false;
  if (debugUi.askingToCloseProbes) {
    if (id === `${DW}.close-dialog.yes`) {
      debugUi.askingToCloseProbes = false;
      debugUi.menu = null;
      setDebug(DS.closeDebugWindow(debug));
    } else if (id === `${DW}.close-dialog.no`) {
      debugUi.askingToCloseProbes = false;
      pintar();
    }
    return true;
  }
  if (debugUi.menu && target.classList.contains("item-menu")) return clickDebugPopup(id, target);
  if (id.startsWith(`${DW}.`)) return clickDebugWindow(ev, id, target);
  if (target.closest(".debug-window") && target.dataset.fila) {
    setDebug(DS.selectItem(debug, Number(target.dataset.fila), ev.ctrlKey || ev.metaKey));
    return true;
  }
  if (id.startsWith(`${EW}.`)) return clickErrorList(id);
  if (target.closest(".error-list") && target.dataset.fila) {
    errorList = EL.selectRow(errorList, target.dataset.fila);
    if (ev.detail >= 2) showError(target.dataset.fila);
    pintar();
    return true;
  }
  return false;
}

function clickDebugWindow(ev, id, target) {
  const DW = DV.DEBUG_WINDOW_ID;
  const entry = inv.resolver(id);
  if (id === `${DW}.close`) return closeDebugWindow(), true;
  if (id === `${DW}.toolbar.remove-selected`) return !target.classList.contains("desactivado") && setDebug(DS.removeItems(debug, debug.debugWindow.selected)), true;
  if (id === `${DW}.toolbar.enable-disable`) return !target.classList.contains("desactivado") && setDebug(DS.toggleSelectedEnabled(debug)), true;
  if (id === `${DW}.toolbar.debug-options` || id === `${DW}.probe-display.probe-options`) {
    const rect = target.getBoundingClientRect();
    debugUi.menu = debugUi.menu?.raiz === id ? null : { raiz: id, x: rect.left, y: rect.bottom };
    pintar();
    return true;
  }
  if (esHueco(entry)) {
    cambiar(E.clic(estado, inv, id, ancla(target)));
    return true;
  }
  return false;
}

/** A row of the Debug Options menu or of Probe Options. */
function clickDebugPopup(id, row) {
  const DW = DV.DEBUG_WINDOW_ID;
  const entry = inv.resolver(id);
  if (esHueco(entry)) return cambiar(E.clic(estado, inv, id, ancla(row))), true;
  debugUi.menu = null;
  if (id.startsWith(`${DW}.toolbar.debug-options.`)) setDebug(DS.toggleOption(debug, ultimo(id)));
  else pintar();
  return true;
}

function clickErrorList(id) {
  const EW = DV.ERROR_LIST_ID;
  if (id === `${EW}.close` || id === `${EW}.close-x`) {
    errorList = { ...errorList, open: false };
    pintar();
  } else if (id === `${EW}.show-error`) showError();
  else if (id === `${EW}.show-warnings`) {
    window.solder?.listaDeErrores.fijarMostrarAvisos(!errorList.showWarnings);
    receiveShowWarnings(!errorList.showWarnings);
  }
  else if (esHueco(inv.resolver(id))) cambiar(E.clic(estado, inv, id, { x: 40, y: 40 }));
  return true;
}

/** Dragging a floating window by its title bar. */
function startFloatingDrag(ev) {
  const title = ev.target.closest(".dw-titulo");
  const floating = title?.parentElement;
  if (!floating || ev.target.closest(".dw-cerrar")) return false;
  const isDebug = floating.classList.contains("debug-window");
  const current = isDebug ? debugUi.debugWindowAt : debugUi.errorListAt;
  debugUi.drag = { isDebug, dx: ev.clientX - current.x, dy: ev.clientY - current.y };
  return true;
}

function moveFloatingDrag(ev) {
  const { isDebug, dx, dy } = debugUi.drag;
  const position = { x: ev.clientX - dx, y: ev.clientY - dy };
  if (isDebug) debugUi.debugWindowAt = position;
  else debugUi.errorListAt = position;
  pintar();
}

// ——— Edit: undo, copy, cut, paste, delete and select all ———
//
// What is copied is plain data (core/model/clipboard.ts). It is kept here for
// this window and, through the main process, for every other open OVI: the
// system clipboard is not used, so that copying in one OVI and pasting in another
// does not depend on what else the user copied (spec/05 rule 73).

/** The last thing copied or cut in this window (`{ oviKey, fragment }`), and where the last paste was done. */
let portapapeles = { paquete: null, memoria: null };
/**
 * The last point of the canvas that was clicked: where Ctrl+V and Edit ▸ Paste centre what they paste. LabVIEW pastes
 * on the last click in the window, not where the pointer is (measured, reports/2026-11-14-editing-fixes.md §1).
 */
let punteroEnLienzo = null;

/** The size of this window's canvas: the best guess for the other window's, which this window cannot see. */
function tamanoDelLienzo() {
  const rect = document.querySelector(".lienzo")?.getBoundingClientRect();
  return rect ? { width: Math.round(rect.width), height: Math.round(rect.height) } : undefined;
}

/** Where to paste: the last click on the canvas, or its middle if it has not been clicked yet. */
function dondePegar() {
  if (punteroEnLienzo) return punteroEnLienzo;
  const tam = tamanoDelLienzo() ?? { width: 600, height: 400 };
  return { x: Math.round(tam.width / 2), y: Math.round(tam.height / 2) };
}

/** What the main process says was copied in any OVI (it tells every window, and a new window asks). */
function recibirPortapapeles(texto) {
  if (texto) portapapeles = { paquete: clipboardPacket(texto), memoria: null };
}

/** Keeps what was copied here and tells the main process, which hands it to the other OVIs. */
function guardarEnPortapapeles(fragment) {
  portapapeles = { paquete: { oviKey, fragment }, memoria: null };
  window.solder?.portapapeles.guardar(clipboardText(portapapeles.paquete));
}

/** The fragment as it reads in this OVI: the paths of its subOVIs are relative to the file it came from. */
function fragmentoParaEsteOVI({ oviKey: origen, fragment }) {
  if (origen === oviKey) return fragment;
  const nodes = fragment.nodes.map((n) => (SN.namesOVI(n) ? { ...n, config: { ...n.config, vi: Paths.rebaseStoredPath(n.config.vi, origen, oviKey) } } : n));
  return { ...fragment, nodes };
}

/** A pasted subOVI must be known before it is drawn: its file is read, like Select an OVI... does. */
async function conocerSubOVIs(fragment) {
  const faltan = fragment.nodes.filter((n) => SN.namesOVI(n) && !cat.findSubOVI?.(n.config.vi));
  for (const n of faltan) {
    const { texts } = await window.solder.textosDeOVI(Paths.resolveRelative(oviKey, n.config.vi, oviLibRoot));
    subOVITexts = { ...subOVITexts, ...texts };
  }
  if (faltan.length) ponerGrafo(rebuildHierarchy(grafo()));
}

function copiar() {
  const fragment = conDiagrama ? DC.copySelection(dia) : PC.copySelection(pan, ctx);
  if (fragment) guardarEnPortapapeles(fragment);
}

function cortar() {
  if (ejecutando) return;
  if (conDiagrama) {
    const cut = DC.cutSelection(dia);
    if (!cut) return;
    guardarEnPortapapeles(cut.fragment);
    return cambiarDiagrama(cut.d);
  }
  const cut = PC.cutSelection(pan, ctx);
  if (!cut) return;
  guardarEnPortapapeles(cut.fragment);
  cambiarPanel(cut.p);
}

async function pegar() {
  if (ejecutando) return;
  const { paquete } = portapapeles;
  if (!paquete) return;
  const fragment = fragmentoParaEsteOVI(paquete);
  if (conDiagrama) await conocerSubOVIs(fragment);
  const donde = dondePegar();
  if (conDiagrama) {
    const pasted = DC.pasteAt(dia, ctx, fragment, donde, portapapeles.memoria);
    portapapeles = { ...portapapeles, memoria: pasted.memory };
    return cambiarDiagrama(pasted.d);
  }
  const pasted = PC.pasteAt(pan, ctx, fragment, donde, portapapeles.memoria);
  portapapeles = { ...portapapeles, memoria: pasted.memory };
  cambiarPanel(pasted.p);
}

/** Delete (key and Edit menu): the wires of what goes stay, broken, where the terminals were (DT-046). */
function borrarLoSeleccionado() {
  if (ejecutando) return;
  if (conDiagrama) return cambiarDiagrama(ED.borrarSeleccion(dia, ctx));
  cambiarPanel(P.borrarSeleccion(pan, ED.terminalPlacer(ctx, pan.g)));
}

/** Edit ▸ Remove Broken Wires (Ctrl+B): all of them, or those in the selection. */
function quitarCablesRotos() {
  if (ejecutando || !conDiagrama) return;
  cambiarDiagrama(ED.removeBrokenWires(dia, ctx));
}
const seleccionarTodo = () => ejecutando || (conDiagrama ? cambiarDiagrama(ED.selectAll(dia)) : cambiarPanel(PC.selectAll(pan)));

/**
 * Make Current (or Selected) Values Default and Reinitialize (Selected) Values to Default (DT-053): on the
 * panel with something selected, only the selected objects; otherwise every one.
 */
function changeDefaults(operation) {
  const ids = conPanel && pan.seleccion.length ? PC.selectedObjects(pan) : undefined;
  if (ejecutando) return reinitializeGlobalWhileCallerRuns(operation, ids);
  confirmarEscritura();
  if (conDiagrama) cambiarDiagrama({ ...dia, g: operation(dia.g, ids) });
  else cambiarPanel({ ...pan, g: operation(pan.g, ids) });
}

/**
 * A global's panel while a caller runs: Reinitialize Values to Default puts the defaults on the panel as values, not as
 * an edit, and into the store, where the caller reads them (reports/2026-12-03-global-panel-store.md Q5: not modified).
 * Make Current Values Default is greyed then (Q1), and any other window in Run mode changes nothing.
 */
function reinitializeGlobalWhileCallerRuns(operation, ids) {
  if (!esGlobal || !reservado || operation !== CV.reinitializeToDefault) return;
  pan = { ...pan, g: operation(pan.g, ids) };
  globalPanel?.panelChanged();
  pintar();
}

const canStep = () => !ejecutando && !(conDiagrama ? dia.accion : pan.accion);

function deshacerPaso() {
  const step = canStep() && H.deshacer(historial);
  if (!step) return;
  const before = grafo();
  const [shownBefore, selected] = [ownGraph(), conDiagrama ? dia.seleccion : pan.seleccion];
  goToStep(step, H.CHANGE.UNDO).then((isDone) => {
    if (!isDone) return;
    selectionsUndone.push({ redoable: historial.despues.length, selected });
    select(touchedBy(shownBefore, ownGraph(), conPanel));
    subOVISteps.undone(before, grafo());
  });
}

function rehacerPaso() {
  const step = canStep() && H.rehacer(historial);
  // Redo selects what was selected before the Undo (measured).
  if (!step) return;
  const own = selectionsUndone.at(-1)?.redoable === historial.despues.length ? selectionsUndone.pop() : null;
  goToStep(step, H.CHANGE.REDO).then((isDone) => isDone && own && select(own.selected));
}

/** Goes to a step of the history. One that calls an OVI this window does not know now, since it left memory or was saved, has it read first: a call is not drawn without its connector. */
async function goToStep(step, kind) {
  const before = grafo();
  const { g } = step;
  // The catalog may still hold the connector of one that has left memory: the call is not enough to know it is there.
  if (!faltaSubOVI(g) && !subOVISteps.callsAgain(before, g)) return arrive({ h: H.replaceCurrent(step.h, g), g });
  const from = historial;
  await subOVISteps.returning(grafo(), g);
  const known = await withHierarchyTextsOf(g);
  // Meanwhile the diagram may have been changed: the step is then no longer the one asked for.
  return historial === from && arrive({ h: H.replaceCurrent(step.h, known), g: known });

  function arrive(there) {
    volver(there, kind);
    // The diagram, closed, opens to show what is undone or done again in it (measured).
    if (conPanel && isOnlyOnDiagram(before, there.g)) window.solder?.revealDiagram();
    return true;
  }
}

/** The graph as this window holds it: the panel's has each element of a cluster as an object of its own (DT-106). */
const ownGraph = () => (conDiagrama ? dia : pan).g;

/** What was selected in this window before each Undo done in it, the last one last, with how many steps could then be done again: one undone in the other window is not here. */
const selectionsUndone = [];

/** Selects those of `ids` that are in this window. */
function select(ids) {
  const seleccion = ids.filter((id) => !(conDiagrama ? dia : pan).g.nodos.every((node) => node.id !== String(id).split("#")[0]));
  if (conDiagrama) dia = { ...dia, seleccion };
  else pan = { ...pan, seleccion };
  pintar();
}

// ——— Create SubOVI (DT-164) ———

const subOVISteps = createSubOVISteps(window.solder?.subOVI);

/** Edit ▸ Create SubOVI: the selection becomes an OVI of its own and a call to it. A selection that is nothing to take out, as a tunnel alone, does nothing (measured). */
function createSubOVI() {
  if (!conDiagrama || ejecutando) return;
  confirmarEscritura();
  const selected = dia.seleccion.map((id) => id.split("#")[0]);
  carryOutCreateSubOVI(createSubOvi(dia.g, cat, selected.filter((id) => dia.g.nodos.some((node) => node.id === id)), boxInDiagram));
}

/** Create ▸ Create SubOVI from Selected Wires, on the wire `wireId` clicked at `menu`. */
function createSubOVIFromWires(wireId, menu) {
  const selected = dia.seleccion.map((id) => id.split("#")[0]).filter((id) => dia.g.cables.some((wire) => wire.id === id));
  const wires = selected.includes(wireId) ? selected : [wireId];
  carryOutCreateSubOVI(createSubOviFromWires(dia.g, cat, wires, menu.en, boxInDiagram));
}

const boxInDiagram = (node) => D.caja(node, ctx, undefined, dia.g);

/** Edit ▸ Create Context Region (DT-164 §2): a region round the selection, its name ready to be typed. */
function createContextRegionOfSelection() {
  if (!conDiagrama || ejecutando) return;
  confirmarEscritura();
  const { d, refused } = ED.createRegionOfSelection(dia, ctx);
  if (refused) return window.solder?.avisar("The Context Region cannot be created.", refused);
  cambiarDiagrama(d);
}

/** Convert to SubOVI, of a region's menu (DT-164 §3.2). The region's name, if it was given one, is proposed when the SubOVI is first saved. */
function convertRegionToSubOVI(regionId) {
  if (ejecutando) return;
  const label = dia.g.nodos.find((node) => node.id === regionId).label?.text;
  const proposedName = label === DEFAULT_REGION_LABEL ? undefined : label;
  carryOutCreateSubOVI(convertRegion(dia.g, cat, regionId, boxInDiagram), { ask: questionBeforeConverting, step: CONVERT_STEP_NAME, proposedName });
}

async function carryOutCreateSubOVI(created, { ask = questionBefore, step = CREATE_SUBOVI_STEP, proposedName } = {}) {
  if (created.nothing) return;
  if (created.refused) return window.solder?.avisar("The SubOVI cannot be created.", created.refused);
  const question = ask(created);
  if (question && !(await window.solder?.confirm(question))) return;
  const text = Q.aTexto(Paths.rebaseGraph(created.subOvi, oviKey, null), cat);
  if (!created.callerWith) return window.solder?.subOVI.openApart(text);
  const key = await window.solder.subOVI.make(text, proposedName);
  const { g, call } = created.callerWith(key);
  setGraphAndRest(await withHierarchyTextsOf(g), step);
  cambiarDiagrama({ ...dia, seleccion: [call], menu: null });
}

/** What the Edit menu greys out and renames, from what this window knows now. */
function variantesDelMenuEdit() {
  const seleccion = conDiagrama ? dia.seleccion : pan.seleccion;
  const hayParaCopiar = conDiagrama ? ED.copyableIds(dia).length > 0 : PC.hasSelection(pan);
  return EM.editMenuVariants(nombre, {
    // Greyed while it runs (measured).
    canUndo: !ejecutando && historial.antes.length > 0,
    canRedo: !ejecutando && historial.despues.length > 0,
    undoName: H.undoName(historial),
    redoName: H.redoName(historial),
    canCopy: hayParaCopiar,
    hasSelection: seleccion.length > 0 && !(conPanel && PC.selectionIsLocked(pan)),
    canCustomize: conPanel && !!customizableNode(pan, cat),
    clipboardFilled: !!portapapeles.paquete,
  });
}

// ——— OVI Properties (ovi-properties.mjs) ———

function abrirPropiedades() {
  if (ejecutando || propiedades) return;
  confirmarEscritura();
  estado = { ...estado, paleta: null, abierta: null, menuBarra: null };
  dia = { ...dia, menu: null };
  pan = { ...pan, menu: null };
  propiedades = VP.open(grafo());
  pintar();
}

/** OK writes the dialog into the OVI; Cancel leaves it as it was. */
function cerrarPropiedades(aceptar) {
  const dialogo = propiedades;
  propiedades = null;
  estado = { ...estado, abierta: null, menuBarra: null };
  const nuevo = VP.apply(grafo(), dialogo);
  if (aceptar && JSON.stringify(nuevo.vi) !== JSON.stringify(grafo().vi)) {
    if (conDiagrama) cambiarDiagrama({ ...dia, g: nuevo });
    else cambiarPanel({ ...pan, g: graphs.unfold(nuevo) });
  }
  pintar();
}

/** A click inside the dialog: its buttons, the checkboxes and the reentrancy options that work and, on what is not done, its explanation. */
function clicPropiedades(ev) {
  const elemento = ev.target.closest("[data-id]");
  if (!elemento) return;
  const id = elemento.dataset.id;
  if (id === `${VP.DIALOG_ID}.ok`) return cerrarPropiedades(true);
  if (id === `${VP.DIALOG_ID}.cancel`) return cerrarPropiedades(false);
  if (id === VP.CATEGORIES_ID) return cambiar(E.abrirMenuBarra(estado, inv, id, anclaMenu(elemento)));
  const toggled = VP.toggle(propiedades, id);
  if (toggled) {
    propiedades = toggled;
    return pintar();
  }
  const opcion = VP.REENTRANCY_OPTIONS.find((o) => o.id === id);
  if (opcion && !esHueco(inv.resolver(id))) {
    propiedades = VP.choose(propiedades, opcion.value);
    return pintar();
  }
  cambiar(E.clic(estado, inv, id, ancla(elemento)));
}

// ——— Graphs: their menus in Run mode and the Chart History Length dialog ———

/** The menus of the parts of a graph that have one (labview-captures/graphs/90..98). */
const PART_MENUS = { legend: "context.plot-legend", "plot-swatch": "context.plot-swatch" };

/** The right-click menu of a graph while the OVI runs (88, 89); nothing else on the panel has one yet. */
function runModeMenu(ev) {
  if (!conPanel) return;
  const sobre = PO.panelTarget(ev.target);
  const node = sobre?.tipo === "objeto" && !sobre.parte && pan.g.nodos.find((candidate) => candidate.id === sobre.id);
  if (node && GS.isGraph(node)) cambiarPanel(ED.abrirMenu(pan, GM.runMenuRoot(node), node.id, ev.clientX, ev.clientY));
}

/** The modal dialog open over this window, if any: Edit Items... or Chart History Length... */
const dialogoModal = () => MD.openDialog(conDiagrama ? dia : null, conPanel ? pan : null);

/** Whichever modal dialog is open, drawn by its own module. */
const dibujarDialogoModal = () => {
  const abierto = dialogoModal();
  return abierto ? abierto.mod.view(inv, abierto.dialog) : "";
};

/**
 * What a key or a click on the open dialog meant (`modal-dialog.mjs` asked its module): the
 * window only applies it. Accepting writes the dialog into the OVI; an OVI that does not change
 * records no step of undo.
 */
function aplicarEnDialogo(intent, abierto) {
  if (!intent) return;
  const [actual, cambiarActual] = abierto.side === "diagram" ? [dia, cambiarDiagrama] : [pan, cambiarPanel];
  if (intent.dialog && !intent.accept) return cambiarActual({ ...actual, [abierto.field]: intent.dialog });
  if (intent.cancel) return cambiarActual({ ...actual, [abierto.field]: null });
  if (!intent.accept) return;
  const g = MD.accepted(intent.dialog ? { ...abierto, dialog: intent.dialog } : abierto, actual.g);
  return cambiarActual({ ...actual, ...(g !== actual.g && { g }), [abierto.field]: null }, abierto.mod.stepName?.());
}

/**
 * A click on a modal dialog closes the explanation open over it before `manejar` answers the click.
 * The repaint comes last: repainting first would take the clicked part out of the page, and the next
 * explanation would be anchored at the window's corner.
 */
function conExplicacionCerrada(manejar) {
  const antes = estado;
  estado = E.clicEnDialogoModal(estado, { enExplicacion: false });
  manejar();
  if (estado !== antes) pintar();
}

/** A click on the open dialog: its parts, and on what is not done, its explanation. */
function clicEnDialogo(ev, abierto) {
  const elemento = ev.target.closest("[data-id]");
  const intent = MD.clickIntent(abierto, elemento?.dataset.id, ev.detail);
  // The veil and the parts without an id are not a click on anything.
  if (intent?.explain) return cambiar(E.clic(estado, inv, elemento.dataset.id, ancla(elemento)));
  if (intent?.browse) return browseForLibrary();
  return aplicarEnDialogo(intent, abierto);
}

/**
 * The browse button of the Call Library Function Node's dialog opens the system's file dialog, and the library chosen becomes
 * the text of its library box. Without the Electron bridge (a plain browser) there is no dialog and the button does nothing.
 */
async function browseForLibrary() {
  const chosen = await window.solder?.elegirBiblioteca?.();
  if (chosen && dia.callLibraryDialog) cambiarDiagrama({ ...dia, callLibraryDialog: CallLibraryDialog.withLibrary(dia.callLibraryDialog, chosen) });
}

// ——— SubOVIs: placing one, opening its Front Panel ———

/** Select an OVI...: the file dialog, then the OVI follows the cursor until a click drops it (labview-captures/subvi/select-a-vi-dialog.png). */
async function seleccionarOVI() {
  if (!conDiagrama || ejecutando) return;
  estado = { ...estado, paleta: null, abierta: null };
  pintar();
  const absolutePath = await window.solder?.elegirOVI();
  if (!absolutePath) return;
  if (isControlPath(absolutePath)) return carryConstantOfDefinition(absolutePath);
  const { texts } = await window.solder.textosDeOVI(absolutePath);
  const g = learnCallee(texts);
  const storedPath = Paths.storedPathFor(oviKey, absolutePath, oviLibRoot);
  let config;
  try {
    // A global becomes a Global Variable writing its first item (DT-116 §9, window report stage 5), not a subOVI.
    if (isGlobalText(texts[absolutePath])) return carryGlobalNode(g, placedGlobalConfig(storedPath, { g: Q.leer(texts[absolutePath], baseCatalog), cat: baseCatalog }));
    config = SN.placedConfig(storedPath, texts[absolutePath]);
  } catch (error) {
    return window.solder.error(error.message);
  }
  dia = ED.coger({ ...dia, g }, "subvi", config);
  pintar();
}

/**
 * Browse for Path... of a Static OVI Reference (DT-181): the file dialog, then the reference names the OVI chosen, which is read with
 * this one as a subOVI's is. Only an OVI can be called by reference: a type definition, a polymorphic OVI and a global are refused.
 */
async function linkStaticReference(nodeId) {
  const absolutePath = await window.solder?.elegirOVI();
  if (!absolutePath) return;
  const { texts } = await window.solder.textosDeOVI(absolutePath);
  if (!Paths.isOVIFile(absolutePath) || isGlobalText(texts[absolutePath])) return window.solder.error("A Static OVI Reference can only be linked to an OVI.");
  subOVITexts = { ...subOVITexts, ...texts };
  const linked = Gr.fijarConfig(dia.g, nodeId, { vi: Paths.storedPathFor(oviKey, absolutePath, oviLibRoot) });
  setGraphAndRest(rebuildHierarchy(linked));
  pintar();
}

/** The Global Variable `config` hangs from the cursor until a click drops it; `g` is the diagram over its new hierarchy. */
function carryGlobalNode(g, config) {
  dia = ED.coger({ ...dia, g }, GLOBAL_VARIABLE, config);
  pintar();
}

/**
 * Edit ▸ Customize Control... and Advanced ▸ Customize... (DT-107): the main process opens an unlinked copy of the panel
 * object `nodeId` in a control editor of its own.
 */
function customizeControl(nodeId) {
  const object = nodeId && customizedObject(grafo(), cat, nodeId);
  if (object) window.solder?.customizeControl(object);
}

/**
 * Controls ▸ Select a Control... (DT-107): the file dialog, then the control of the `.octl` hangs from the cursor until a
 * click drops it. A file with no object or several places nothing, silently (measured); a type definition is placed linked.
 */
async function selectControl() {
  if (!conPanel || ejecutando) return;
  estado = { ...estado, paleta: null, abierta: null };
  pintar();
  const chosen = await window.solder?.chooseControl?.();
  if (!chosen) return;
  let placed;
  try {
    placed = controlToPlace(chosen.text, cat, Paths.storedPathFor(oviKey, chosen.path, oviLibRoot));
  } catch (error) {
    return window.solder.error(error.message);
  }
  if (!placed) return;
  pan = P.coger(pan, placed.bloque, placed.config, placed.placement);
  pintar();
}

/**
 * An object linked to a definition the hierarchy has not read (a chosen control just dropped, a pasted one), or a Global
 * Variable linked to a global it has not read (DT-116), makes the hierarchy load it. Each key is asked once.
 */
const askedDefinitionKeys = new Set();
function learnPlacedDefinitions() {
  const unknownKeys = [...unknownDefinitionKeys(grafo(), hierarchyKeys, oviKey, oviLibRoot), ...unknownGlobalKeys(grafo(), hierarchyKeys, oviKey, oviLibRoot)];
  const unknown = unknownKeys.filter((key) => !askedDefinitionKeys.has(key));
  if (!unknown.length) return;
  for (const key of unknown) askedDefinitionKeys.add(key);
  refrescarJerarquia();
}

/** Select an OVI... on a type definition (DT-107): the constant that follows it hangs from the cursor; a file that makes none places nothing. */
async function carryConstantOfDefinition(absolutePath) {
  const { texts } = await window.solder.textosDeOVI(absolutePath);
  let placed;
  try {
    placed = texts[absolutePath] && constantToPlace(texts[absolutePath], cat, Paths.storedPathFor(oviKey, absolutePath, oviLibRoot));
  } catch (error) {
    return window.solder.error(error.message);
  }
  if (!placed) return;
  dia = ED.coger(dia, placed.bloque, placed.config);
  pintar();
}

// ——— An `.octl` dragged from the Project Explorer's tree (DT-107 §4) ———

const canTakeDroppedFile = () => (conDiagrama || (conPanel && !esEditorControl)) && !ejecutando;

// Deviation: whether the file holds exactly one object is read on drop, so a file of none or of several shows the copy
// cursor and places nothing (LabVIEW shows the "no" cursor).
addEventListener("dragover", (ev) => {
  if (!carriesFile(ev.dataTransfer?.types) || !canTakeDroppedFile() || !ev.target.closest?.(".lienzo")) return;
  ev.preventDefault();
  ev.dataTransfer.dropEffect = "copy";
});
addEventListener("drop", (ev) => {
  if (!carriesFile(ev.dataTransfer?.types) || !canTakeDroppedFile() || !ev.target.closest?.(".lienzo")) return;
  ev.preventDefault();
  placeDroppedFile(ev.dataTransfer.getData(FILE_DRAG_TYPE), punto(ev));
});

/** The file `absolutePath` dropped at `point` (canvas coordinates): its object on the panel, or its constant on the diagram. */
async function placeDroppedFile(absolutePath, point) {
  const { texts } = await window.solder.textosDeOVI(absolutePath);
  const storedPath = Paths.storedPathFor(oviKey, absolutePath, oviLibRoot);
  try {
    if (conDiagrama) return dropConstantOfDefinition(texts[absolutePath], storedPath, point);
    dropControlOfFile(texts[absolutePath], storedPath, point);
  } catch (error) {
    window.solder.error(error.message);
  }
}

function dropControlOfFile(text, storedPath, point) {
  const placed = text && controlDroppedOnPanel(text, cat, storedPath, point);
  if (!placed) return;
  const carried = P.coger(pan, placed.bloque, placed.config, { ...placed.placement, arrastrado: true });
  cambiarPanel(P.soltar(carried, ctx, true, point));
}

function dropConstantOfDefinition(text, storedPath, point) {
  const placed = text && constantDroppedOnDiagram(text, cat, storedPath);
  if (!placed) return;
  const carried = ED.coger(dia, placed.bloque, placed.config);
  cambiarDiagrama(ED.soltar({ ...carried, accion: { ...carried.accion, arrastrado: true } }, ctx, true, point));
}

/** Adds the texts of a callee (and of what it reaches) to the hierarchy and rebuilds it; returns the diagram's graph over it. */
function learnCallee(texts) {
  subOVITexts = { ...subOVITexts, ...texts };
  return rebuildHierarchy(dia.g);
}

/**
 * A palette element that places a subOVI (`bloque: "subvi"` with its `config.vi`, as VISA Configure Serial Port's): the callee's texts
 * are read first, as Select an OVI... does, so that the node is drawn with its icon and its terminals at once.
 */
async function carrySubOVIFromPalette(entry, where) {
  const { texts } = await window.solder.textosDeOVI(Paths.resolveRelative(oviKey, entry.config.vi, oviLibRoot));
  const g = learnCallee(texts);
  dia = ED.moverA(ED.coger({ ...dia, g }, entry.bloque, entry.config), ctx, where);
  dia = { ...dia, accion: { ...dia.accion, arrastrado: false } };
  pintar();
}

/** Open Polymorphic OVI: the window that edits the `.sdp` the node calls. */
function abrirPolimorfico(nodeId) {
  const polymorphic = cat.polymorphicOf?.(grafo().nodos.find((n) => n.id === nodeId));
  if (polymorphic) window.solder?.abrirRuta(polymorphic.key);
}

/** Opens the windows of the OVI that a `subvi` node calls or a static reference names (or brings them forward if they are open). */
function abrirSubOVI(nodeId) {
  const file = SN.fileToOpen(grafo().nodos.find((n) => n.id === nodeId), cat, oviKey, oviLibRoot);
  if (file) window.solder?.abrirRuta(file);
}

/** The right-click menu of the connector pane (on a cell) or of the icon of the OVI. */
function menuDelIcono(ev, elemento) {
  const esConector = elemento.dataset.id === `${prefijo}.connector-pane`;
  const raiz = esConector ? CP.MENU_ROOT : CP.ICON_MENU_ROOT;
  const celda = esConector ? CP.clickedCell(elemento, ev, patternOf(grafo())) : null;
  estado = { ...estado, paleta: null, abierta: null };
  if (conDiagrama) return cambiarDiagrama(CP.openMenu(dia, raiz, ev.clientX, ev.clientY, celda));
  cambiarPanel(CP.openMenu(pan, raiz, ev.clientX, ev.clientY, celda));
}

/** The Application Instance box's menu (it shows only in a project, with the project's instance as its text). */
function applicationInstanceMenu(ev) {
  estado = { ...estado, paleta: null, abierta: null };
  if (conDiagrama) return cambiarDiagrama(openApplicationInstanceMenu(dia, ev.clientX, ev.clientY, projectInstance));
  cambiarPanel(openApplicationInstanceMenu(pan, ev.clientX, ev.clientY, projectInstance));
}

canal.onmessage = ({ data }) => {
  // Before this window has loaded its OVI, what it holds is not the OVI.
  if (!listo) return;
  // Una ventana que acaba de abrirse pide el OVI; la que lo tiene lo manda.
  if (data.pide) return canal.postMessage({ g: grafo(), subOVITexts, stamp, change: { kind: H.CHANGE.REPLACE } });
  if (data.debugState) {
    debug = data.debugState;
    return pintar();
  }
  if (data.showTool) return conDiagrama && (data.showTool === "debug-window" ? openDebugWindow() : openErrorList());
  if (data.selectObject) return selectObjectInPanel(data.selectObject);
  if (data.pickUpLocal) return pickUpLocalOnDiagram(data.pickUpLocal);
  // A Property Node's row the Front Panel answered (DT-134 stage c §3); every other message of the Run comes from the service.
  if (data.runProps) return setRunProps(data.runProps);
  if (data.nuevo) return cargar(data.g);
  if (!data.g) return;
  // A copy older than the one this window holds is not taken: it is answered with the newer one (graph-sync.mjs).
  const verdict = Sync.judgeIncoming(stamp, data.stamp);
  if (verdict === "stale") return canal.postMessage({ g: grafo(), subOVITexts, stamp });
  stamp = data.stamp;
  if (JSON.stringify(data.g) === JSON.stringify(grafo())) {
    if (!ejecutando && data.change) historial = H.follow(historial, data.change, grafo());
    return;
  }
  let g = data.g;
  // The other window may have placed a subOVI this one has not read yet: its view of the hierarchy comes first.
  if (data.subOVITexts && (JSON.stringify(data.subOVITexts) !== JSON.stringify(subOVITexts) || faltaSubOVI(g) || callsUnlistedOVI(g))) {
    subOVITexts = data.subOVITexts;
    g = rebuildHierarchy(g);
  }
  publicado = g;
  if (!ejecutando) historial = H.follow(historial, data.change, g);
  if (conDiagrama) dia = ED.recibir(dia, g);
  else pan = P.recibir(pan, graphs.unfold(g));
  pintar();
};

/** Lo que no se activa con un clic: la ventana, el lienzo y el fondo de las paletas. */
const inerte = (el) => el.dataset.id === prefijo || el.dataset.id === `${prefijo}.workspace` || el.classList.contains("paleta");

/** El nivel de la paleta en que está un elemento: 0 la paleta, 1 su primera subpaleta… */
const nivelDe = (el) => Number(el.closest(".paleta")?.dataset.nivel ?? 0);

/** ¿Es una carpeta de una rejilla, con su subpaleta declarada? */
const abreSubpaleta = (el) => el.classList.contains("carpeta") && inv.tieneContenido(el.dataset.id);

/** The size of this window's page, the room a menu has to open in. */
const windowSize = () => ({ width: innerWidth, height: innerHeight });

function dentro(el, max) {
  const r = el.getBoundingClientRect();
  if (r.right > max.width) el.style.left = `${Math.max(0, max.width - r.width - 2)}px`;
  if (r.bottom > max.height) el.style.top = `${Math.max(0, max.height - r.height - 2)}px`;
}


/** Keeps the open palette and its subpalettes in the window as LabVIEW keeps them on the screen (window-view.mjs). */
function placePalettes(room) {
  if (!estado.paleta) return;
  const move = (el, { x, y }) => Object.assign(el.style, { left: `${x}px`, top: `${y}px` });
  const sizeOf = (el) => ({ width: el.offsetWidth, height: el.offsetHeight });
  const palette = document.querySelector(".paleta:not(.subpaleta)");
  if (palette) move(palette, V.placePalette(estado.paleta, sizeOf(palette), room));
  estado.paleta.cascada.forEach((anchor, i) => {
    const sub = document.querySelector(`.subpaleta[data-nivel="${i + 1}"]`);
    if (sub) move(sub, V.placeSubpalette(anchor, anchor.x - V.MEDIDAS_SUBPALETA.anclaX, sizeOf(sub), room));
  });
}

/** Draws the whole window from its state; `chromeChanged` false when only the values a Run sent changed. */
function pintar({ chromeChanged = true } = {}) {
  valuePainter.painted();
  valuesToRepaint.clear();
  wholePaintPending = false;
  ctx.panelSize = tamanoDelLienzo();
  ctx.panelStyle = panelStyle;
  // The name a Local Variable's label shows (DT-111).
  ctx.oviName = currentOVIName();
  const resueltos = Gr.tipos(grafo(), cat);
  lastResolvedTypes = resueltos;
  // A chart whose wire changed has lost its history (REPORT §4).
  const charts = GS.reconciledCharts(pan.charts, grafo(), resueltos);
  if (charts !== pan.charts) pan = { ...pan, charts };
  const floating = floatingWindows();
  const extra = { toolbar: toolbarButtons(), resaltando: debug.highlight.on && ejecutando, flotantes: floating.windows, runRoto: !Gr.ejecutable(grafo(), cat, resueltos) || hierarchyProblems().length > 0, ejecutando, conAvisos: !ejecutando && EL.showsWarningButton(warningRows(), errorList.showWarnings), numeroOVI: oviInfo.untitledNumber ?? undefined, global: globalCorner, applicationInstance: projectInstance ?? undefined, controlTypeLabel: esEditorControl ? KIND_TITLES[controlKind] : undefined, propiedades: (propiedades ? VP.view(inv, propiedades) : "") + dibujarDialogoModal() };
  if (conDiagrama) {
    extra.lienzo = D.contenido({ ...dia, debug: DV.canvasView(debug, dia.g, ejecutando) }, ctx, resueltos) + DV.overlay(debug, dia.g, ctx, resueltos, { now: Date.now(), separator: separador, running: ejecutando, pausedAt: debug.run.paused, errorFocus });
    extra.encima = (dia.menu ? D.menuContextual(inv, dia.menu, ED.marcados(dia, ctx), medirMenu, DV.mergeVariants(ED.variantes(dia, ctx, inv), DV.menuVariants(debug, dia.g, resueltos, dia.menu)), windowSize()) : "") + floating.popup;
    extra.editandoTexto = !!dia.edicion;
    extra.reorder = dia.reorder;
  } else {
    extra.lienzo = P.contenido(pan, ctx, resueltos);
    extra.panelStyle = panelStyle;
    extra.conectorGlifo = CP.paneGlyph(pan.g, cat, pan.conector?.celda ?? null);
    extra.encima = pan.menu ? D.menuContextual(inv, pan.menu, ED.marcados(pan, ctx), medirMenu, DV.mergeVariants(ED.variantes(pan, ctx, inv), explainVariants(pan, inv)), windowSize()) : "";
    extra.editandoTexto = !!pan.edicion;
    extra.reorder = pan.reorder;
  }
  // El menú de la barra que está abierto, bajo su título.
  if (estado.menuBarra) {
    const variantes = menuBarVariant(estado.menuBarra.id);
    extra.encima = (extra.encima ?? "") + D.menuContextual(inv, { raiz: estado.menuBarra.id, x: estado.menuBarra.x, y: estado.menuBarra.y }, marcasDelMenuBarra(estado.menuBarra.id), medirMenu, variantes, windowSize());
  }
  extra.origin = scrollOrigin;
  if (regionIndexShown()) [extra.indice, extra.anchoIndice] = [RegionIndex.indexHtml(dia.g, regionIndex, dia.seleccion), regionIndex.width];
  morphInnerHtml(document.body, V.ventana(inv, nombre, estado, extra));
  drawScrollbars();
  if (conDiagrama) settleFormulaTexts();
  const ventana = document.querySelector(".ventana");
  ventana.classList.toggle("cableando", dia.accion?.tipo === "cablear");
  // Mientras se arrastra un control desde la paleta, el lienzo lleva un borde punteado.
  ventana.classList.toggle("colocando", pan.accion?.tipo === "colocar" && !!pan.accion.arrastrado);
  // The right-click menus place themselves inside the window (diagram-view.mjs `placeMenu`); the rest is pushed back in here.
  const tam = windowSize();
  placePalettes(tam);
  for (const el of document.querySelectorAll(".explicacion, .lista-marcos")) dentro(el, tam);
  if (tip.visible) ponerTip();
  if (conPanel) showPanelCursor();
  if (chromeChanged) docking?.afterPaint();
}

/**
 * This window's menus and toolbar for the docked window's own (DT-101 §7): the menu rows with the variants and ticks the
 * drawn menus have, and the toolbar and icons as drawn here, with the window's classes (running, broken arrow…).
 */
function dockedChromeModel() {
  return {
    menus: menuBarModel(inv, `window.${nombre}`, { variantOf: menuBarVariant, marksOf: marcasDelMenuBarra }),
    toolbar: { kind: nombre, windowClasses: document.querySelector(".ventana")?.className ?? "", html: outerHtmlOf(".ventana > .cabecera > .barra, .ventana > .cabecera > .zona-iconos") },
  };
}

/** What a menu of the bar greys, renames and lists, from what this window knows now: the Edit menu's state and the project's. */
function menuBarVariant(id) {
  const apply = esEditorControl ? applyMenuVariant(id, editedObjectsOf(grafo(), cat).length > 0 && applying.hasChanges(cat, grafo(), controlKind, controlText)) : {};
  const global = esGlobal ? globalMenuVariant(id, { callerRuns: reservado }) : {};
  // Lock Context Help is greyed with the window closed (measured).
  const isLockGreyed = id === `${prefijo}.menu.help` && !helpState.isOpen;
  const solderOwn = { rotulos: experimentalLabels(inv, id), ...(isLockGreyed && { desactivados: new Set([`${id}.lock-context-help`]) }) };
  return DV.mergeVariants(DV.mergeVariants(DV.mergeVariants(DV.mergeVariants(id === EM.editMenuId(nombre) ? variantesDelMenuEdit() : {}, PM.projectMenuVariant(inv, nombre, id, { inProject, windowRows })), apply), global), solderOwn);
}

/** A row of the menu bar: what is done is done; a hole is explained at `where`. Clicked here, or chosen in the docked window's menu. */
function runBarMenuRow(id, where) {
  const listed = windowRows[listedIndexOf(id)];
  if (listed) {
    cambiar({ ...estado, menuBarra: null });
    return window.solder?.project.activateWindow(listed.key);
  }
  const orden = !esHueco(inv.resolver(id)) && ORDENES_MENU[id.slice(id.lastIndexOf(".") + 1)];
  if (orden) {
    cambiar({ ...estado, menuBarra: null });
    return orden();
  }
  return cambiar(E.clic({ ...estado, menuBarra: null }, inv, id, where));
}

/** Where an explanation opens for a row chosen in the docked window's native menu: near the top left of the page. */
const DOCKED_EXPLANATION_POINT = { x: 40, y: 40 };

/** The check marks of a menu opened from the page and not from the menu bar: the current page of OVI Properties. */
const marcasDelMenuBarra = (id) =>
  new Set(
    id === VP.CATEGORIES_ID
      ? [`${VP.CATEGORIES_ID}.execution`]
      : id === HIGHLIGHT_BUTTON_ID
        ? [`${HIGHLIGHT_BUTTON_ID}.${debug.highlight.speed}`]
        : id === CONTROL_TYPE_BUTTON_ID
          ? [`${CONTROL_TYPE_BUTTON_ID}.${controlKind}`]
          : id === `${prefijo}.menu.view` && regionIndexShown()
            ? [CONTEXT_REGION_INDEX_ID]
            : id === `${prefijo}.menu.help`
              ? [...(helpState.isOpen ? [`${id}.show-context-help`] : []), ...(helpState.isLocked ? [`${id}.lock-context-help`] : [])]
              : [],
  );

function cambiar(nuevo) {
  if (nuevo === estado) return;
  const windowMenuOpened = nuevo.menuBarra?.id === PM.windowMenuId(nombre) && estado.menuBarra?.id !== nuevo.menuBarra.id;
  estado = nuevo;
  if (windowMenuOpened) refreshWindowRows();
  ocultarEmergente();
  pintar();
}

/**
 * The one place where an edit is settled before it is drawn and kept: a deleted control or indicator leaves the
 * connector pane too (its terminal goes with it), and a polymorphic node on Automatic calls the instance its wires
 * pick, its wires to terminals the new instance lacks left loose (DT-074). The adaptation belongs to the edit that
 * caused it, not to an undo step of its own. A Bundle or Unbundle follows the cluster wired to it, so after every edit —a
 * wire, a deleted node, an element of a Cluster Constant, a reorder, a Change to, a paste— it takes the wired cluster's
 * type again (DT-098), and a Call By Reference the connector of the reference wired to it (DT-181); the undo and redo restore graphs that were already settled. `before` is the view the edit started from.
 */
function settleEdit(before, view) {
  // The Front Panel's graph is unfolded: these rules read the OVI as it is shared, clusters whole (DT-106).
  const shared = (g) => (conPanel ? graphs.fold(g) : g);
  const pruned = pruneConnector(shared(view.g), cat);
  const followed = followWiredClusters(pruned, cat, ED.terminalPlacer(ctx, pruned));
  const g = PolymorphicNodes.settlePolymorphicNodes(shared(before.g), followed, cat, ED.terminalPlacer(ctx, shared(before.g)));
  if (g === shared(view.g)) return view;
  return { ...view, g: conPanel ? graphs.unfold(g) : g };
}

/**
 * Changes the diagram. When it comes to rest —nothing half done, no text half
 * written—, the step is kept to undo it, with its name if it has one.
 */
function cambiarDiagrama(nuevo, stepName, { byArrow = false } = {}) {
  if (nuevo === dia) return;
  const move = moveBetween("diagram", dia, nuevo, byArrow);
  dia = settleEdit(dia, nuevo);
  // What Create made is a step of undo before its value or label is typed: the typing is another one (REPORT.md §A).
  if (Et.graphAtRest(dia)) {
    // What a program writes on the panel moves nothing here. The step is called by what was done, and not by what grew with it.
    const grown = ejecutando ? dia : ED.withGrownStructures(historial.base, dia, ctx);
    const name = grown === dia ? stepName : stepName ?? nameOfStep(historial.base, dia.g);
    dia = grown;
    quieto(dia.g, name, move);
    listPlacedSubOVIs();
    learnPlacedDefinitions();
  }
  pintar();
}

/** Cambiar el panel. Como el diagrama: el paso se guarda cuando queda quieto. */
function cambiarPanel(nuevo, retyped = null, { byArrow = false } = {}) {
  if (nuevo === pan) return [];
  const move = moveBetween("panel", pan, nuevo, byArrow);
  pan = settleEdit(pan, nuevo);
  if (Et.graphAtRest(pan)) {
    quieto(pan.g, undefined, move);
    learnPlacedDefinitions();
  }
  const sent = mandarControles(pan.g, retyped);
  globalPanel?.panelChanged();
  pintar();
  return sent;
}

function volver(r, kind) {
  if (!r) return;
  historial = r.h;
  if (conDiagrama) dia = { ...dia, g: r.g, accion: null, menu: null, edicion: null };
  else pan = { ...pan, g: graphs.unfold(r.g), accion: null, edicion: null };
  // What was selected stays, if it is still there; Undo and Redo then select their own, in the window they were done in (DT-165).
  const ids = new Set([...ownGraph().nodos, ...ownGraph().cables].map(({ id }) => String(id)));
  const stays = (id) => ids.has(String(id).split("#")[0]);
  if (conDiagrama) dia = { ...dia, seleccion: dia.seleccion.filter(stays) };
  else pan = { ...pan, seleccion: pan.seleccion.filter(stays) };
  publicarGrafo(r.g, { change: { kind } });
  pintar();
}

/** The point of the event in canvas coordinates: the page point plus how far the canvas is scrolled. */
function punto(ev) {
  const r = document.querySelector(".lienzo").getBoundingClientRect();
  return { x: ev.clientX - r.left + scrollOrigin.x, y: ev.clientY - r.top + scrollOrigin.y };
}

/**
 * Qué hay bajo el ratón en el diagrama, en el orden de spec/05 §3.2: terminal,
 * nodo, tramo de cable, fondo. Fuera del lienzo, nada.
 */
/** What is under the mouse on the diagram at a point: as `objetivo`, but a terminal under a wire wins. */
const objetivoEn = (x, y) => ED.preferTerminalUnderWire(document.elementsFromPoint(x, y).map(objetivo));

function objetivo(el) {
  if (!el?.closest(".lienzo")) return null;
  const etiqueta = el.closest(".etiqueta");
  if (etiqueta) return { tipo: "etiqueta", id: etiqueta.dataset.etiqueta };
  const asa = el.closest(".asa");
  if (asa) return { tipo: "asa", nodo: asa.dataset.nodo, lado: asa.dataset.asa };
  // El selector de marcos de un Case y las filas de su lista; la de ítems, de una constante de enum o de ring.
  const filaValor = el.closest(".item-valor");
  if (filaValor) return { tipo: "fila-valor", nodo: filaValor.dataset.nodo, k: Number(filaValor.dataset.valor) };
  const fila = el.closest(".item-marco");
  if (fila) return { tipo: "fila-marco", nodo: fila.dataset.nodo, k: Number(fila.dataset.marco) };
  // The rows of Read Delimited Spreadsheet's instance list.
  const filaInstancia = el.closest(".item-instancia");
  if (filaInstancia) return { tipo: "fila-instancia", nodo: filaInstancia.dataset.nodo, instancia: filaInstancia.dataset.instancia };
  // The names in the list of an Unbundle By Name.
  const filaElemento = el.closest(".item-elemento");
  if (filaElemento) return { tipo: "fila-elemento", nodo: filaElemento.dataset.nodo, k: Number(filaElemento.dataset.elemento) };
  const zona = el.closest(".marco-zona");
  if (zona) return { tipo: "marco", nodo: zona.dataset.nodo, zona: zona.dataset.zona };
  const looseEnd = el.closest(".extremo-suelto");
  if (looseEnd) return { tipo: "suelto", cable: looseEnd.dataset.cable, extremo: looseEnd.dataset.extremo };
  const t = el.closest(".terminal");
  if (t) return { tipo: "terminal", nodo: t.dataset.nodo, puerto: t.dataset.puerto, dir: t.dataset.dir };
  const n = el.closest(".nodo");
  // Un nodo con celdas (la constante de error) dice sobre cuál se pulsó.
  if (n && !n.closest(".fantasma")) return { tipo: "nodo", id: n.dataset.nodo, ...(el.closest("[data-formula-terminal]") ? { formulaTerminal: el.closest("[data-formula-terminal]").dataset.formulaTerminal } : {}), ...(FT.formulaTextOf(el) ? { formulaText: true } : {}), ...(el.closest(".celda-error") ? { campo: el.closest(".celda-error").dataset.campo } : {}), ...(el.closest(".fila-nombre") ? { fila: Number(el.closest(".fila-nombre").dataset.fila) } : {}), ...(el.closest(".fila-propiedad") ? { filaPropiedad: Number(el.closest(".fila-propiedad").dataset.filaPropiedad) } : {}), ...(el.closest(".anillo-instancia") ? { anillo: true, anilloEn: topLeftOf(el.closest(".anillo-instancia")) } : {}), ...(el.closest(".celda-array, .celda-grid") ? { campo: addressFromText(el.closest(".celda-array, .celda-grid").dataset.campo) } : {}) };
  const c = el.closest(".tramo-zona");
  if (c) return { tipo: "tramo", cable: c.dataset.cable, k: Number(c.dataset.tramo) };
  return { tipo: "fondo" };
}

/** The text of the Formula Node `id` is being typed (DT-152); what was typed before elsewhere ends. */
function typeInFormula(id) {
  if (dia.edicion?.formulaText && dia.edicion.nodo === id) return;
  cambiarDiagrama(FE.startText(ED.confirmar(dia, ctx), id));
}

// What is typed is kept beside the diagram, which is not painted for it: the element shows it already.
addEventListener("input", (ev) => {
  if (FT.formulaTextOf(ev.target) && dia.edicion?.formulaText) dia = { ...dia, edicion: { ...dia.edicion, texto: ev.target.value } };
});
addEventListener("focusout", (ev) => {
  if (FT.formulaTextOf(ev.target) && dia.edicion?.formulaText) cambiarDiagrama(ED.confirmar(dia, ctx));
});

/** After a paint, each Formula Node's text shows the diagram's (after an undo, say), but the one being typed, which keeps the keyboard. */
function settleFormulaTexts() {
  for (const textarea of document.querySelectorAll("textarea[data-formula-text]")) {
    const isTyped = dia.edicion?.formulaText && dia.edicion.nodo === FT.formulaNodeOfText(textarea);
    textarea.readOnly = ejecutando;
    if (isTyped) continue;
    if (document.activeElement === textarea) textarea.blur();
    if (textarea.value !== textarea.defaultValue) textarea.value = textarea.defaultValue;
  }
}

/** What `objetivoPanel` calls the parts of a panel object, where its right-click menu opens. */
const PANEL_OBJECT_TARGETS = new Set(["objeto", "casilla", "paso", "elem", "lugar", "pestana", "celda-lista", "divisor-lista", "barra", "campo", "asa-array"]);

/** The wire under the pointer: see `ED.wireForMenu`. */
const cableBajoElRaton = (sobreElRaton) => ED.wireForMenu(dia.g, sobreElRaton);

/** The node of what is under the mouse, if it is a node, one of its terminals or one of its stretch handles (they lie on a structure's border band, which answers with its menu). */
const nodoDe = (o) => (o?.tipo === "terminal" || o?.tipo === "marco" || o?.tipo === "asa" ? o.nodo : o?.tipo === "nodo" ? o.id : null);

/** Un menú de la barra se abre justo bajo su título, alineado con él. */
const anclaMenu = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.bottom };
};

/** The top-left corner of an element in window pixels: where a ring's menu opens from. */
const topLeftOf = (el) => {
  const box = el.getBoundingClientRect();
  return { x: box.left, y: box.top };
};

const ancla = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.bottom + 2 };
};

/**
 * The arrow of a VISA resource name (the constant's, or the control's button) opens the menu of the VISA resources
 * flush left under it, and a second press closes it. Solder cannot find resources yet, so the menu only has its
 * greyed Refresh row, which says why (spec/05-editor.md, VISA resource name). The arrow of a DAQ name control
 * does the same with its own list, which has Browse..., greyed for the same reason.
 */
function toggleNameDropdown(ev, arrow, menuRoot = ED.VISA_DROPDOWN_MENU) {
  ev.preventDefault();
  const nodeId = arrow.closest("[data-nodo]")?.dataset.nodo;
  const owner = conPanel ? pan : dia;
  if (!nodeId) return;
  const closing = owner.menu?.raiz === menuRoot;
  const settled = conPanel ? P.confirmar(pan) : ED.confirmar(dia, ctx);
  const box = arrow.closest(".constante, .objeto-panel").getBoundingClientRect();
  const next = closing ? { ...settled, menu: null } : ED.abrirMenu(settled, menuRoot, nodeId, box.left, box.bottom);
  if (conPanel) cambiarPanel(next);
  else cambiarDiagrama(next);
}

/**
 * The browse button of a File Path Control opens the system's file dialog and the path chosen becomes the control's
 * value, as if it had been typed. The dialog's options (Browse Options..., spec/05-editor.md) are not offered yet: it picks
 * one existing file. Without the Electron bridge (a plain browser) there is no dialog and the button does nothing.
 */
async function browseForPath(ev, button) {
  ev.preventDefault();
  const nodeId = button.closest("[data-nodo]")?.dataset.nodo;
  if (!conPanel || !nodeId || !window.solder?.elegirRuta) return;
  const chosen = await window.solder.elegirRuta();
  if (chosen) cambiarPanel(P.fijarRuta(P.confirmar(pan), nodeId, pathFromText(chosen, ctx.pathRules)));
}

/** The calendar button of a Time Stamp control opens its dialog. */
function openCalendar(ev, button) {
  ev.preventDefault();
  const nodeId = button.closest("[data-nodo]")?.dataset.nodo;
  if (conPanel && nodeId) cambiarPanel(P.openTimeStampDialog(P.confirmar(pan), nodeId, ctx));
}

addEventListener("mousedown", (ev) => {
  if (ev.button !== 0) return tellOfMouse(ev, (place, point) => operatorEvents.press(place, point, ev));
  if (ev.target.closest?.(".lienzo")) punteroEnLienzo = punto(ev);
  // Press and hold on Highlight Execution opens its speed menu (REPORT.md §1).
  const bulb = ev.target.closest?.(`[data-id="${HIGHLIGHT_BUTTON_ID}"]`);
  if (bulb && !bulb.classList.contains("desactivado")) debugUi.speedMenuTimer = setTimeout(() => openSpeedMenu(bulb), DS.SPEED_MENU_HOLD_MS);
  if (conDiagrama) {
    if (startFloatingDrag(ev)) return ev.preventDefault();
    if (debugUi.menu && !ev.target.closest(".menu-contextual")) {
      debugUi.menu = null;
      pintar();
    }
    // The frame of Show Error stays until something is clicked on the diagram (unverified how LabVIEW clears it).
    if (errorFocus && ev.target.closest(".lienzo")) errorFocus = null;
  }
  // OVI Properties is modal too: its buttons answer to the click event.
  if (propiedades && !estado.menuBarra) return;
  // Con un menú de la barra abierto, pulsar fuera de él y de los títulos lo cierra.
  if (estado.menuBarra && !ev.target.closest(".menu-contextual, .menu")) return cambiar({ ...estado, menuBarra: null });
  if (estado.menuBarra) return;
  // A modal dialog swallows the mousedown: its parts answer to the click event.
  if (dialogoModal()) return ev.preventDefault();
  const browseButton = ev.target.closest?.("[data-browse]");
  if (browseButton && !ev.target.closest(".menu-contextual")) return browseForPath(ev, browseButton);
  const calendarButton = ev.target.closest?.("[data-calendar]");
  if (calendarButton && !ev.target.closest(".menu-contextual")) return openCalendar(ev, calendarButton);
  const visaDropdown = ev.target.closest?.("[data-visa-dropdown]");
  if (visaDropdown && !ev.target.closest(".menu-contextual")) return toggleNameDropdown(ev, visaDropdown);
  const daqDropdown = ev.target.closest?.("[data-daq-dropdown]");
  if (daqDropdown && !ev.target.closest(".menu-contextual")) return toggleNameDropdown(ev, daqDropdown, DAQ_NAME_DROPDOWN_MENU);
  if (reorderOfWindow()) return pressWhileReordering(ev);
  const regionIndexPanel = ev.target.closest?.(".indice-regiones");
  if (regionIndexPanel) return pressRegionIndex(ev);
  if (!dia.menu && !pan.menu && PO.isOnScrollBar(ev)) return;
  if (ejecutando && !pan.menu) return pulsarEnRun(ev);
  if (dia.menu) {
    if (ev.target.closest(".menu-contextual")) return;
    return cambiarDiagrama({ ...dia, menu: null });
  }
  if (pan.menu) {
    if (ev.target.closest(".menu-contextual")) return;
    return cambiarPanel({ ...pan, menu: null });
  }
  // Una función de la paleta que está hecha se coge: la paleta, que es
  // temporal, se cierra, y el bloque cuelga del cursor hasta soltarlo.
  const funcion = ev.target.closest(".paleta .icono-funcion");
  const e = funcion && inv.resolver(funcion.dataset.id);
  if (e && !esHueco(e) && e.bloque && !!cat.bloque(e.bloque).panel === conPanel) {
    ev.preventDefault();
    estado = { ...estado, paleta: null, abierta: null };
    // A subOVI (a polymorphic OVI of ovi.lib, say) is carried once its file has been read, so that it is drawn with its icon.
    if (conDiagrama && e.bloque === "subvi") {
      carrySubOVIFromPalette(e, punto(ev));
      return pintar();
    }
    if (conDiagrama) {
      dia = ED.moverA(ED.coger(dia, e.bloque, e.config), ctx, punto(ev));
      dia = { ...dia, accion: { ...dia.accion, arrastrado: false } };
    } else {
      pan = P.moverA(P.coger(pan, e.bloque, e.config), ctx, punto(ev));
      pan = { ...pan, accion: { ...pan.accion, arrastrado: false } };
    }
    return pintar();
  }
  if (estado.paleta || estado.abierta) {
    const enPaleta = !!ev.target.closest(".paleta");
    const enExplicacion = !!ev.target.closest(".explicacion");
    if (enPaleta && (enExplicacion || !estado.abierta)) return;
    return cambiar(E.clicFuera(estado, { enPaleta, enExplicacion }));
  }
  // A click on a cell of the connector pane selects it, to give it a control or an indicator next.
  const panelConector = conPanel && ev.target.closest(`[data-id="${prefijo}.connector-pane"]`);
  if (panelConector) {
    ev.preventDefault();
    return cambiarPanel(CP.selectCell(pan, CP.clickedCell(panelConector, ev, patternOf(grafo()))));
  }
  if (conPanel) return pulsarPanel(ev);
  // A press in a Formula Node's text is the text's: the browser puts its caret there.
  const formulaText = FT.formulaTextOf(ev.target);
  if (formulaText && !dia.accion && !dia.lista) return typeInFormula(FT.formulaNodeOfText(formulaText));
  const sobreDiagrama = objetivoEn(ev.clientX, ev.clientY);
  if (!sobreDiagrama) {
    // Fuera del lienzo: Enter Text, o cualquier otro sitio, confirma lo que se escribe.
    if (dia.edicion) return cambiarDiagrama(ED.confirmar(dia, ctx));
    if (dia.accion) cambiarDiagrama(ED.escape(dia));
    return;
  }
  ev.preventDefault();
  // El doble clic en una constante la edita. Se mira el número de pulsación y
  // no el evento dblclick, que se pierde si el primer clic repinta.
  if (ev.detail >= 2 && sobreDiagrama.tipo === "etiqueta") return cambiarDiagrama(ED.editarEtiqueta(dia, sobreDiagrama.id));
  if (ev.detail >= 2 && sobreDiagrama.formulaTerminal) return cambiarDiagrama(FE.startName(dia, sobreDiagrama.id, sobreDiagrama.formulaTerminal));
  // Un doble clic en el texto del selector de marcos de un Case escribe en él.
  if (ev.detail >= 2 && sobreDiagrama.tipo === "marco" && sobreDiagrama.zona === "texto") return cambiarDiagrama(ED.editarMarco(dia, sobreDiagrama.nodo, ctx));
  // A double click on a subOVI opens its Front Panel.
  if (ev.detail >= 2 && sobreDiagrama.tipo === "nodo" && SN.isSubOVI(dia.g.nodos.find((n) => n.id === sobreDiagrama.id))) return abrirSubOVI(sobreDiagrama.id);
  // A double click on an Express OVI opens its configuration dialog (DT-069 §3).
  const doubleClicked = ev.detail >= 2 && sobreDiagrama.tipo === "nodo" && dia.g.nodos.find((n) => n.id === sobreDiagrama.id);
  if (doubleClicked && ExpressNodes.isExpressNode(doubleClicked, cat)) return cambiarDiagrama(ED.openConfiguration(dia, ctx, doubleClicked.id));
  // A double click on an Error Ring, or a click on its arrow, opens Select Error (DT-159).
  const pressedRing = ev.target.closest?.(".er-arrow") ? dia.g.nodos.find((n) => n.id === sobreDiagrama.id) : doubleClicked;
  if (isErrorRing(pressedRing || undefined) && !ejecutando) return cambiarDiagrama(ED.openErrorRing(dia, pressedRing.id));
  // A double click on a Call Library Function Node opens its configuration dialog (DT-080).
  if (doubleClicked && CallLibraryNodes.isCallLibraryNode(doubleClicked)) return cambiarDiagrama(ED.openCallLibraryConfiguration(dia, doubleClicked.id));
  // A double click on empty space starts a free label; on a free label, types into it again (DT-085).
  if (ev.detail >= 2 && sobreDiagrama.tipo === "fondo" && !dia.accion?.tipo?.startsWith("colocar")) return cambiarDiagrama(ED.startFreeLabel(dia, ctx, punto(ev)));
  if (doubleClicked && isFreeLabel(doubleClicked) && !dia.edicion) return cambiarDiagrama(ED.editFreeLabel(dia, doubleClicked.id));
  // A double click on a Context Region's title bar types into its name (DT-131).
  if (doubleClicked && isContextRegion(doubleClicked) && !dia.edicion) return cambiarDiagrama(ContextRegions.editRegionLabel(dia, doubleClicked.id));
  const id = ev.detail >= 2 && nodoDe(sobreDiagrama);
  // A double click on an element of a Cluster Constant types into it as into a free constant (DT-095).
  if (id && ClusterConstant.isEditableElement(dia.g, id)) return cambiarDiagrama(ED.editar(dia, ctx, id));
  if (id && (D.CONSTANTES[dia.g.nodos.find((n) => n.id === id)?.tipo]?.editable || dia.g.nodos.find((n) => n.id === id)?.tipo === "expression-node")) return cambiarDiagrama(ED.editar(dia, ctx, id, sobreDiagrama.campo));
  cambiarDiagrama(ED.pulsar(dia, ctx, sobreDiagrama, punto(ev), ev.shiftKey, ev.ctrlKey || ev.metaKey));
});

// ——— Accionar el panel en modo Run ———
//
// Mientras el OVI corre, un clic acciona el control: nada se mueve, se
// selecciona ni se borra, y el diagrama no se edita. Un booleano cambia según
// su acción mecánica: los «When Pressed» al pulsar, los «When Released» al
// soltar; un Switch alterna y un Latch pasa a TRUE hasta que el diagrama lo lee.
// Un numérico se escribe en su casilla o con sus flechas, como parado.

/**
 * A press while Reorder Controls In Cluster... is on: an element's frame takes the field's number, ✓ and ✗ answer, and
 * anything else does nothing (front-panel/cluster-reorder.mjs).
 */
function pressWhileReordering(ev) {
  if (ev.target.closest(".menus")) return;
  ev.preventDefault();
  const frame = ev.target.closest("[data-reorder-element]");
  const button = ev.target.closest("[data-reorder]");
  const hit = frame ? { element: Number(frame.dataset.reorderElement) } : button ? { button: button.dataset.reorder } : null;
  if (conPanel) cambiarPanel(CR.pressInReorder(pan, cat, hit));
  else cambiarDiagrama(CR.pressInReorder(dia, cat, hit));
}

/** The state of Reorder Controls In Cluster... of the window in view, on the panel or on a Cluster Constant, or null. */
const reorderOfWindow = () => (conPanel ? pan : dia).reorder ?? null;

/** El booleano pulsado, para cambiarlo al soltar si su acción es «When Released». */
let pulsado = null;

function pulsarEnRun(ev) {
  if (!conPanel) return;
  const target = PO.panelTarget(ev.target);
  if (target) ev.preventDefault();
  const [place, point] = [placeOf(ev), punto(ev)];
  const step = (current) => {
    const { panel, pressed } = PO.pressWhileRunning(current, ctx, target, point, { shift: ev.shiftKey, ctrl: ev.ctrlKey || ev.metaKey, twice: ev.detail >= 2 });
    pulsado = pressed;
    return panel;
  };
  operarPanel(step, { raises: () => operatorEvents.press(place, point, ev) });
}

function soltarEnRun(ev) {
  const [place, point] = [placeOf(ev), punto(ev)];
  const step = (current) => {
    const pressed = pulsado;
    pulsado = null;
    return PO.releaseWhileRunning(current, pressed);
  };
  operarPanel(step, { raises: () => operatorEvents.release(place, point, ev) });
}

/** Is the panel object an element of a user's cluster? It has no terminal, so no cell of the connector pane. */
const isClusterElement = (id) => pan.g.nodos.find((node) => node.id === id)?.inside !== undefined;

/** What can be clicked on a panel object to give it a cell of the connector pane. */
const CONECTABLES = ["objeto", "casilla", "campo", "elem", "lugar", "pestana", "celda-lista", "divisor-lista", "barra", "paso", "asa-array"];

/**
 * The edit-mode pointer over the panel (styles.css): worked out again on every move and every repaint, since
 * selecting a control changes it without moving. While a press drags something, the pointer stays as it was.
 */
function showPanelCursor() {
  const canvas = document.querySelector(".lienzo");
  if (!canvas || !lastPointer) return;
  if (pan.accion) {
    if (lastPanelCursor) canvas.dataset.cursor = lastPanelCursor;
    return;
  }
  const under = document.elementFromPoint(lastPointer.clientX, lastPointer.clientY);
  lastPanelCursor = ejecutando ? null : P.hoverCursor(pan, PO.panelTarget(under), punto(lastPointer));
  if (lastPanelCursor) canvas.dataset.cursor = lastPanelCursor;
  else delete canvas.dataset.cursor;
}

/** Pulsar en el panel: como en el diagrama, un doble clic en una etiqueta escribe en ella. */
function pulsarPanel(ev) {
  const sobre = PO.panelTarget(ev.target);
  if (!sobre) {
    // Fuera del lienzo: Enter Text, o cualquier otro sitio, confirma lo que se escribe.
    if (pan.edicion) return cambiarPanel(P.confirmar(pan));
    if (pan.accion) cambiarPanel(P.escape(pan));
    return;
  }
  ev.preventDefault();
  // A cell of the connector pane is waiting for a control or an indicator: this click gives it one.
  if (pan.conector) return cambiarPanel(CP.assignClicked(pan, cat, CONECTABLES.includes(sobre.tipo) && !isClusterElement(sobre.id) ? sobre.id : null));
  if (ev.detail >= 2 && sobre.tipo === "etiqueta") return cambiarPanel(P.editar(pan, sobre.id));
  // A double click on empty space starts a free label; on a free label, types into it again (DT-085).
  if (ev.detail >= 2 && sobre.tipo === "fondo" && pan.accion?.tipo !== "colocar") return cambiarPanel(P.startFreeLabel(pan, ctx, punto(ev)));
  if (ev.detail >= 2 && sobre.tipo === "objeto" && !pan.edicion && isFreeLabel(pan.g.nodos.find((n) => n.id === sobre.id))) return cambiarPanel(P.editFreeLabel(pan, sobre.id));
  // Doble clic en la casilla de un control: todo el valor seleccionado.
  if (ev.detail >= 2 && sobre.tipo === "casilla" && (pan.edicion?.valor || P.doubleClickTypes(pan, sobre, punto(ev)))) return cambiarPanel(P.editarValor(pan, ctx, sobre.id, true));
  if (ev.detail >= 2 && sobre.tipo === "pestana" && !pan.edicion) return cambiarPanel(P.typePageName(pan, sobre.id, sobre.k));
  if (ev.detail >= 2 && sobre.tipo === "celda-lista" && pan.edicion?.listCell) return cambiarPanel(P.seleccionarTodoTexto(pan));
  if (ev.detail >= 2 && sobre.tipo === "elem" && pan.edicion?.elem === sobre.k) return cambiarPanel(P.editarElemento(pan, ctx, sobre.id, sobre.k, true));
  if (ev.detail >= 2 && sobre.tipo === "campo" && pan.edicion?.campo === sobre.campo) return cambiarPanel(P.editarValor(pan, ctx, sobre.id, true, sobre.campo));
  cambiarPanel(P.pulsar(pan, ctx, sobre, punto(ev), ev.shiftKey, ev.ctrlKey || ev.metaKey));
}

// ——— Scrolling the canvas (scrolling.mjs) ———

/** The point of the canvas at the top left of its visible area; saved with the OVI, never marking it modified. */
let scrollOrigin = { x: 0, y: 0 };
/** Per axis, what the bars were last drawn from: `{ range, visible, trackLength, thumb }`, or null when nothing scrolls. */
const scrollAxes = { x: null, y: null };
/** A press on a bar that is still held: an arrow repeating, or the thumb being dragged. */
let barPress = null;
/** The frame loop that scrolls while something is dragged outside the canvas. */
let autoscroll = null;

const AXIS_SIZE = { x: "width", y: "height" };
const BAR_START = { x: "left", y: "top" };
const POINTER_ALONG = { x: "clientX", y: "clientY" };
const MILLISECONDS_PER_SECOND = 1000;

/**
 * The size of what the canvas shows now, as it is: where the index brings a region to, and what Fit to Visible Area gives a
 * Context Region (DT-131 §5). With the index open the canvas is narrower, and that is what is seen.
 */
function visibleCanvasSize() {
  const { width, height } = document.querySelector(".lienzo").getBoundingClientRect();
  return { ancho: Math.round(width), alto: Math.round(height) };
}

/** Every box drawn on the canvas, in canvas coordinates: what the scroll range is measured from. */
function canvasContentBoxes() {
  const layer = document.querySelector(".capa-desplazada");
  if (!layer) return [];
  const corner = layer.getBoundingClientRect();
  // The wires' layer covers the whole canvas: its paths are measured instead.
  const drawn = [...layer.children].filter((element) => !element.matches("svg.cables"));
  const wires = [...layer.querySelectorAll("svg.cables > *")];
  return [...drawn, ...wires]
    .map((element) => element.getBoundingClientRect())
    .filter((box) => box.width > 0 || box.height > 0)
    .map((box) => ({ left: box.left - corner.left, top: box.top - corner.top, right: box.right - corner.left, bottom: box.bottom - corner.top }));
}

/** Draws both bars from the canvas as it is now painted: the range is worked out again every time (no memory). */
function drawScrollbars() {
  const canvas = document.querySelector(".lienzo");
  if (!canvas) return;
  const boxes = canvasContentBoxes();
  const visibleSize = canvas.getBoundingClientRect();
  for (const axis of ["x", "y"]) {
    const bar = document.querySelector(`.barra-desplazamiento[data-axis="${axis}"]`);
    const visible = visibleSize[AXIS_SIZE[axis]];
    const range = Scroll.scrollRange(Scroll.contentExtent(boxes, axis), scrollOrigin[axis], visible);
    const trackLength = bar.getBoundingClientRect()[AXIS_SIZE[axis]] - 2 * Scroll.ARROW_BUTTON_LENGTH;
    if (!Scroll.isScrollable(range) || trackLength <= 0) {
      scrollAxes[axis] = null;
      bar.innerHTML = "";
      continue;
    }
    const thumb = Scroll.thumbOf(range, scrollOrigin[axis], visible, trackLength);
    scrollAxes[axis] = { range, visible, trackLength, thumb };
    bar.innerHTML = `<div class="flecha atras"></div><div class="pulgar" style="${BAR_START[axis]}:${Scroll.ARROW_BUTTON_LENGTH + thumb.start}px;${AXIS_SIZE[axis]}:${thumb.length}px"></div><div class="flecha adelante"></div>`;
  }
}

/** Shows the canvas from `origin` and tells the main process, which saves it with the OVI. */
function scrollTo(origin) {
  const rounded = { x: Math.round(origin.x), y: Math.round(origin.y) };
  if (rounded.x === scrollOrigin.x && rounded.y === scrollOrigin.y) return;
  scrollOrigin = rounded;
  window.solder?.scrolled(scrollOrigin);
  pintar();
}

const scrollBy = (axis, distance) => scrollTo({ ...scrollOrigin, [axis]: scrollOrigin[axis] + distance });

/** One step of a press on a bar: an arrow moves by the window's step, the track by a whole view. */
function stepBar(axis, part) {
  const visible = scrollAxes[axis]?.visible ?? 0;
  const steps = { "arrow-back": -Scroll.ARROW_STEP[nombre], "arrow-forward": Scroll.ARROW_STEP[nombre], "track-back": -visible, "track-forward": visible };
  scrollBy(axis, steps[part]);
}

function pressBar(ev, bar) {
  const axis = bar.dataset.axis;
  const drawn = scrollAxes[axis];
  ev.preventDefault();
  ev.stopPropagation();
  if (!drawn) return;
  const position = ev[POINTER_ALONG[axis]] - bar.getBoundingClientRect()[BAR_START[axis]];
  const part = Scroll.partOfBar(position, drawn.trackLength + 2 * Scroll.ARROW_BUTTON_LENGTH, drawn.thumb);
  if (part === "thumb") {
    barPress = { axis, thumbStart: drawn.thumb.start, pointerStart: ev[POINTER_ALONG[axis]], range: drawn.range };
    return;
  }
  stepBar(axis, part);
  // An arrow held down repeats (measured); a press on the track pages once (holding it was not measured).
  if (!part.startsWith("arrow")) return;
  const repeat = () => {
    stepBar(axis, part);
    barPress.timer = setTimeout(repeat, Scroll.ARROW_REPEAT.interval);
  };
  barPress = { axis, timer: setTimeout(repeat, Scroll.ARROW_REPEAT.firstDelay) };
}

function dragThumb(ev) {
  const { axis, thumbStart, pointerStart, range } = barPress;
  const drawn = scrollAxes[axis];
  if (!drawn) return;
  const moved = ev[POINTER_ALONG[axis]] - pointerStart;
  scrollTo({ ...scrollOrigin, [axis]: Scroll.originAtThumb(thumbStart + moved, range, drawn.visible, drawn.trackLength) });
}

function releaseBar() {
  clearTimeout(barPress?.timer);
  barPress = null;
}

/** Whether something is being dragged on the canvas: what scrolls by itself when taken outside it. */
function isDraggingOnCanvas() {
  const action = conPanel ? pan.accion : dia.accion;
  // A control chosen from the palette and placed by a click is not dragged until the button goes down.
  return !!action && !(action.tipo === "colocar" && !action.arrastrado);
}

/** Starts or stops the autoscroll from where the pointer is while a drag goes on (measured on the Front Panel). */
function followDragPointer(ev) {
  const canvas = document.querySelector(".lienzo")?.getBoundingClientRect();
  if (!canvas || !isDraggingOnCanvas()) return stopAutoscroll();
  const outside = { x: Scroll.distanceOutside(ev.clientX, canvas.left, canvas.right), y: Scroll.distanceOutside(ev.clientY, canvas.top, canvas.bottom) };
  if (!outside.x && !outside.y) return stopAutoscroll();
  const pointer = { clientX: ev.clientX, clientY: ev.clientY };
  if (autoscroll) return Object.assign(autoscroll, { outside, pointer });
  autoscroll = { outside, pointer, lastTime: performance.now(), frame: requestAnimationFrame(autoscrollFrame) };
}

function autoscrollFrame(now) {
  if (!autoscroll || !isDraggingOnCanvas()) return stopAutoscroll();
  const seconds = (now - autoscroll.lastTime) / MILLISECONDS_PER_SECOND;
  autoscroll.lastTime = now;
  const advance = (distance) => Math.sign(distance) * Scroll.autoscrollSpeed(Math.abs(distance)) * seconds;
  const { outside, pointer } = autoscroll;
  autoscroll.carried = { x: (autoscroll.carried?.x ?? 0) + advance(outside.x), y: (autoscroll.carried?.y ?? 0) + advance(outside.y) };
  // Whole pixels only; what is left over waits for the next frame.
  const whole = { x: Math.trunc(autoscroll.carried.x), y: Math.trunc(autoscroll.carried.y) };
  autoscroll.carried = { x: autoscroll.carried.x - whole.x, y: autoscroll.carried.y - whole.y };
  if (whole.x || whole.y) {
    scrollOrigin = { x: scrollOrigin.x + whole.x, y: scrollOrigin.y + whole.y };
    window.solder?.scrolled(scrollOrigin);
    // What is dragged stays under the pointer while the canvas moves under it.
    if (conPanel) pan = P.moverA(pan, ctx, punto(pointer));
    else dia = ED.moverA(dia, ctx, punto(pointer));
    pintar();
  }
  autoscroll.frame = requestAnimationFrame(autoscrollFrame);
}

function stopAutoscroll() {
  if (autoscroll) cancelAnimationFrame(autoscroll.frame);
  autoscroll = null;
}

// A bigger or smaller window sees more or less of the canvas: the bars are drawn again.
addEventListener("resize", drawScrollbars);
addEventListener(
  "mousedown",
  (ev) => {
    const bar = ev.button === 0 && ev.target.closest?.(".barra-desplazamiento");
    if (bar) pressBar(ev, bar);
  },
  { capture: true },
);
addEventListener(
  "mousemove",
  (ev) => {
    if (barPress?.thumbStart !== undefined) {
      ev.stopPropagation();
      return dragThumb(ev);
    }
    followDragPointer(ev);
  },
  { capture: true },
);
addEventListener(
  "mouseup",
  (ev) => {
    stopAutoscroll();
    if (!barPress) return;
    releaseBar();
    ev.stopPropagation();
  },
  { capture: true },
);

// The wheel over a menu taller than the window scrolls it (diagram-view.mjs `menuScroll`); over the canvas or its
// bars, it scrolls the canvas vertically, also with Shift (measured), and Ctrl with the wheel does nothing.
addEventListener(
  "wheel",
  (ev) => {
    // The list of an Edit Items dialog scrolls with the wheel; over the rest of the dialog the wheel does nothing.
    const openDialog = dialogoModal();
    if (openDialog) {
      ev.preventDefault();
      return ev.target.closest?.(".ficha-lista, .er-list, .er-list-row") ? aplicarEnDialogo(MD.wheelIntent(openDialog, ev.deltaY), openDialog) : undefined;
    }
    const list = ev.target.closest?.(".menu-contextual.desplazable");
    if (!list) {
      if (ev.ctrlKey || !ev.target.closest?.(".lienzo, .barra-desplazamiento")) return;
      // Over a list that runs, the wheel goes through its rows and not the panel (measured).
      const overList = conPanel && ejecutando && PO.wheelWhileRunning(pan, PO.panelTarget(ev.target), Math.sign(ev.deltaY)) && PO.panelTarget(ev.target);
      if (overList) {
        ev.preventDefault();
        const place = placeOf(ev);
        return operarPanel((current) => PO.wheelWhileRunning(current, overList, Math.sign(ev.deltaY)) ?? current, { raises: () => (listensToOperator() ? operatorEvents.wheel(place, punto(ev), ev) : []) });
      }
      const scrollsText = PO.wheelScrollsText(ev);
      if (!scrollsText) ev.preventDefault();
      tellOfMouse(ev, (place, point) => operatorEvents.wheel(place, point, ev));
      if (scrollsText) return;
      return scrollBy("y", Scroll.wheelScroll(ev));
    }
    ev.preventDefault();
    const scroll = (state) => ED.desplazarMenu(state, list.dataset.menu, ev.deltaY, Number(list.dataset.scrollMax));
    if (conDiagrama && dia.menu) dia = scroll(dia);
    else if (pan.menu) pan = scroll(pan);
    pintar();
  },
  { passive: false },
);

addEventListener("mousemove", (ev) => {
  if (debugUi.drag) return moveFloatingDrag(ev);
  tellOfMouse(ev, (place, point) => (isInWindow(ev) ? operatorEvents.move(place, point) : operatorEvents.leave()), { replaces: operatorEvents.moveLocks ? "move" : null });
  mostrarTip(ev);
  helpSender.pointerOver(ev.target, ev.buttons);
  if (conPanel) {
    // Pasar por una fila con submenú lo abre; por otra, lo cierra.
    const fila = pan.menu && ev.target.closest(".item-menu");
    if (fila) {
      const nuevo = ED.sobreMenu(pan, fila.dataset.row ?? fila.dataset.id, ED.menuRowHasSubmenu(pan, ctx, inv, fila.dataset.id));
      if (nuevo !== pan) {
        pan = nuevo;
        pintar();
      }
    }
    if (pan.accion) {
      pan = P.moverA(pan, ctx, punto(ev));
      pintar();
    }
    lastPointer = { clientX: ev.clientX, clientY: ev.clientY };
    showPanelCursor();
    return;
  }
  let nuevo = dia;
  const item = ev.target.closest(".item-menu");
  if (nuevo.menu && item) nuevo = ED.sobreMenu(nuevo, item.dataset.row ?? item.dataset.id, ED.menuRowHasSubmenu(nuevo, ctx, inv, item.dataset.id));
  if (!nuevo.menu) nuevo = ED.sobrevolar(nuevo, objetivoEn(ev.clientX, ev.clientY));
  if (nuevo.accion) nuevo = ED.moverA(nuevo, ctx, punto(ev));
  if (nuevo !== dia) {
    dia = nuevo;
    pintar();
  }
});

addEventListener("mouseup", (ev) => {
  if (ev.button !== 0) return tellOfMouse(ev, (place, point) => operatorEvents.release(place, point, ev));
  clearTimeout(debugUi.speedMenuTimer);
  if (debugUi.drag) debugUi.drag = null;
  if (estado.menuBarra?.id === HIGHLIGHT_BUTTON_ID) return finishSpeedMenu(ev);
  if (estado.menuBarra?.id === CONTROL_TYPE_BUTTON_ID) return finishControlTypeMenu(ev);
  // Also with nothing pressed yet: the press may be waiting for the panel's lock.
  if (conPanel && ejecutando && !pan.menu) return soltarEnRun(ev);
  if (conPanel && pan.accion) return cambiarPanel(P.soltar(pan, ctx, PO.panelTarget(document.elementFromPoint(ev.clientX, ev.clientY)), punto(ev)));
  if (!conDiagrama || !dia.accion) return;
  cambiarDiagrama(ED.soltar(dia, ctx, objetivoEn(ev.clientX, ev.clientY), punto(ev)));
});

addEventListener("click", (ev) => {
  if (debugUi.ignoreNextClick) {
    debugUi.ignoreNextClick = false;
    return;
  }
  if (conDiagrama && clickFloating(ev)) return;
  // The Edit menu is greyed while a cluster is reordered.
  if (ev.target.closest(".menu.desactivado")) return;
  if (ev.target.closest(".explicacion")) return;
  if (propiedades && !ev.target.closest(".menu-contextual")) return conExplicacionCerrada(() => clicPropiedades(ev));
  const enDialogo = dialogoModal();
  if (enDialogo) return conExplicacionCerrada(() => clicEnDialogo(ev, enDialogo));
  // Una fila del menú de la barra: lo hecho se hace; un hueco, se explica.
  const filaBarra = estado.menuBarra && ev.target.closest(".item-menu");
  if (filaBarra) {
    // A row greyed by the state of the window (Cut with nothing selected) does nothing and leaves the menu open.
    if (filaBarra.classList.contains("desactivado")) return;
    return runBarMenuRow(filaBarra.dataset.id, ancla(filaBarra));
  }
  // Una fila de un menú de clic derecho: un submenú se abre, lo hecho se hace y
  // un hueco se explica (regla 53).
  const fila = (conDiagrama ? dia : pan).menu && ev.target.closest(".item-menu");
  if (fila) {
    const id = fila.dataset.id;
    // The menu belongs to the diagram or the panel: both are handled with the same functions (diagram-editing.mjs).
    const [actual, cambiarActual] = conDiagrama ? [dia, cambiarDiagrama] : [pan, cambiarPanel];
    if (ED.menuRowHasSubmenu(actual, ctx, inv, id)) return cambiarActual(ED.sobreMenu(actual, id, true));
    const e = ED.menuRowEntry(actual, ctx, inv, id);
    if (!esHueco(e)) {
      // A row greyed by the context (no terminal under the cursor) does nothing.
      if (fila.classList.contains("desactivado")) return;
      // The Local Variable's rows that bring the other window forward come before the orders found by a row's last word.
      const localVariableRequest = LVM.windowRequest(actual, id);
      if (localVariableRequest) {
        cambiarActual({ ...actual, menu: null });
        return carryOutLocalVariableRequest(localVariableRequest);
      }
      const globalVariableRequest = GVM.windowRequest(actual, id);
      if (globalVariableRequest) {
        cambiarActual({ ...actual, menu: null });
        return openGlobalOfNode(globalVariableRequest.node);
      }
      const referenceToLink = conDiagrama && OviReferenceMenus.nodeToLink(actual, id);
      if (referenceToLink) {
        cambiarActual({ ...actual, menu: null });
        return linkStaticReference(referenceToLink);
      }
      const orden = ORDENES_CONTEXTUALES[ultimo(id)] ?? DEBUG_CONTEXT_ORDERS[ultimo(id)];
      if (orden) {
        cambiarActual({ ...actual, menu: null });
        return orden(actual.menu.nodo, actual.menu);
      }
      return cambiarActual(ED.orden(actual, id, { ...ctx, visibleCanvas: visibleCanvasSize() }, inv));
    }
    const donde = ancla(fila);
    if (conDiagrama) dia = { ...dia, menu: null };
    else pan = { ...pan, menu: null };
    return cambiar(E.clic(estado, inv, id, donde));
  }
  const el = ev.target.closest("[data-id]");
  if (!el || inerte(el)) return;
  const toolbarAction = el.dataset.id.startsWith(`${prefijo}.toolbar.`) && !esHueco(inv.resolver(el.dataset.id)) && !el.classList.contains("desactivado") && TOOLBAR_ACTIONS[ultimo(el.dataset.id)];
  if (toolbarAction) return toolbarAction();
  // La flecha de Run, hecha: ejecuta el OVI; rota, dice por qué no se puede.
  if (el.dataset.id === `${prefijo}.toolbar.run` && !esHueco(inv.resolver(el.dataset.id))) return ejecutarOVI();
  if (el.dataset.id === `${prefijo}.toolbar.abort-execution`) return abortar();
  if (el.dataset.id === "palette.functions.select-a-vi" && !esHueco(inv.resolver(el.dataset.id))) return seleccionarOVI();
  if (el.dataset.id === "palette.controls.select-a-control" && !esHueco(inv.resolver(el.dataset.id))) return selectControl();
  const donde = abreSubpaleta(el) ? V.anclaSubpaleta(el.getBoundingClientRect()) : el.classList.contains("menu") ? anclaMenu(el) : ancla(el);
  cambiar(E.clic(estado, inv, el.dataset.id, donde, nivelDe(el)));
});

addEventListener("contextmenu", (ev) => {
  ev.preventDefault();
  if (propiedades || dialogoModal()) return;
  // In Run mode LabVIEW gives another menu (the run-time one): captured only for the graphs.
  if (ejecutando) return runModeMenu(ev);
  // Reorder Controls In Cluster... answers only to presses (reports/2026-11-17-cluster-reorder.md §4).
  if (reorderOfWindow()) return;
  // The connector pane and the icon have menus of their own.
  const iconoOVI = ev.target.closest(".icono-vi");
  if (iconoOVI) return menuDelIcono(ev, iconoOVI);
  if (ev.target.closest(".instancia")) return applicationInstanceMenu(ev);
  if (!ev.target.closest(".lienzo")) return;
  // On the panel the palette comes up over the background and an object's menu over any part of it
  // (its box, arrows, elements or fields too). A numeric indicator has no captured menu yet: nothing opens.
  if (conPanel) {
    if (pan.edicion) cambiarPanel(P.confirmar(pan));
    const sobrePanel = PO.panelTarget(ev.target);
    if (PANEL_OBJECT_TARGETS.has(sobrePanel?.tipo)) {
      const raizPanel = sobrePanel.parte ? PART_MENUS[sobrePanel.parte] : menuRootWithError(pan.g, sobrePanel.id, P.menuDe(pan.g.nodos.find((k) => k.id === sobrePanel.id), sobrePanel.tipo === "elem", sobrePanel.lugar));
      if (raizPanel) {
        estado = { ...estado, paleta: null, abierta: null };
        return cambiarPanel(ED.abrirMenuDelPanel(pan, raizPanel, sobrePanel.id, ev.clientX, ev.clientY, sobrePanel.lugar ?? sobrePanel.cell));
      }
    }
    // The free panel and a cluster's empty interior open the Controls palette (measured, Q6).
    if (sobrePanel?.tipo !== "fondo" && sobrePanel?.tipo !== "interior") return cambiarPanel(pan);
    pan = { ...pan, menu: null };
    quieto(pan.g);
  }
  // Sobre un nodo, su menú; sobre el fondo, la paleta.
  const o = conDiagrama && objetivo(ev.target);
  // On a wire, or on a terminal that has one, the menu is the wire's (REPORT.md §A).
  const cable = cableBajoElRaton(o);
  if (cable) {
    estado = { ...estado, paleta: null, abierta: null };
    return cambiarDiagrama(ED.abrirMenu(ED.confirmar(dia, ctx), ED.wireMenuRoot(dia, cable.id), cable.id, ev.clientX, ev.clientY, null, punto(ev)));
  }
  const id = nodoDe(o);
  // An element of a Cluster Constant is no node of the graph: its menu is its own and the right-click selects it alone.
  const n = id && (dia.g.nodos.find((k) => k.id === id) ?? ClusterConstant.elementNodeAt(dia.g, id));
  // A name row of an Unbundle By Name has the menu of its output terminal; a row of a Property Node, its row's menu.
  const puerto = o?.tipo === "terminal" ? o.puerto : o?.fila !== undefined ? UN.portOfRow(o.fila) : o?.filaPropiedad !== undefined ? PN.portOfRow(o.filaPropiedad) : o?.formulaTerminal ?? null;
  const raiz = o?.formulaText ? FE.menuRoot({ isText: true }) : n && D.menuDe(n, puerto, dia.g, o?.campo !== undefined, cat);
  if (raiz) {
    estado = { ...estado, paleta: null, abierta: null };
    const opened = ED.abrirMenu(ED.confirmar(dia, ctx), raiz, id, ev.clientX, ev.clientY, puerto, punto(ev));
    return cambiarDiagrama(ClusterConstant.isElementId(id) ? { ...opened, seleccion: [id] } : opened);
  }
  if (dia.menu) dia = { ...dia, menu: null };
  cambiar(E.clicDerecho(estado, inv, nombre, { x: ev.clientX, y: ev.clientY }));
});

addEventListener("keydown", (ev) => {
  const ctrl = ev.ctrlKey || ev.metaKey;
  // OVI Properties: Esc cancels (or closes what is open over it) and Enter accepts.
  if (propiedades) {
    ev.preventDefault();
    if (ev.key === "Escape") return estado.abierta || estado.menuBarra ? cambiar(E.escape(estado)) : cerrarPropiedades(false);
    if (ev.key === "Enter") cerrarPropiedades(true);
    return;
  }
  // A modal dialog (Edit Items..., Select Item..., Chart History Length...): its own module says what the key
  // means — in Edit Items, Enter while a row is being written commits it and opens an empty one
  // below, which is what the window used to take for OK.
  const conTeclaEnDialogo = dialogoModal();
  if (conTeclaEnDialogo) {
    ev.preventDefault();
    // What is open over the dialog takes Escape first and the dialog stays, as in OVI Properties
    // above: otherwise closing the explanation of a greyed tab closed the whole dialog with it.
    if (ev.key === "Escape" && (estado.abierta || estado.menuBarra)) return cambiar(E.escape(estado));
    return aplicarEnDialogo(MD.keyIntent(conTeclaEnDialogo, ev), conTeclaEnDialogo);
  }
  // While a cluster is reordered every key goes to the field: digits and deletions; Escape and Enter do nothing (§4-5).
  if (reorderOfWindow()) {
    ev.preventDefault();
    const typed = { reorder: CR.typeInField(reorderOfWindow(), ev.key) };
    return conPanel ? cambiarPanel({ ...pan, ...typed }) : cambiarDiagrama({ ...dia, ...typed });
  }
  if (FT.formulaTextOf(ev.target) && dia.edicion?.formulaText) {
    const owner = FT.keyOwner(ev);
    if (owner === "text") return;
    if (owner !== "editor") ev.preventDefault();
    if (owner === "nothing") return;
    cambiarDiagrama(ED.confirmar(dia, ctx));
    if (owner === "end") return;
  }
  // Numpad Enter and Ctrl+Enter end the editing of a label, owned or free, where Enter starts another line (measured,
  // DT-085, labview-captures/reports/2026-11-15-label-enter.md).
  if (Et.endsLabelEdit(ev) && (conDiagrama ? dia.edicion?.etiqueta : conPanel && pan.edicion?.etiqueta)) {
    ev.preventDefault();
    return conDiagrama ? cambiarDiagrama(ED.confirmar(dia, ctx)) : cambiarPanel(P.confirmar(pan));
  }
  // A key pressed behind something the lock holds waits too: that press may be what opens the text it goes to.
  const waits = conPanel && ejecutando && panelLock.isHolding() && !ctrl;
  if (waits || (conPanel && PO.typeInPanel(pan, ev, { isRunning: ejecutando }))) {
    ev.preventDefault();
    if (!ejecutando) return cambiarPanel(PO.typeInPanel(pan, ev));
    const pressedKey = { key: ev.key, code: ev.code, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, shiftKey: ev.shiftKey, altKey: ev.altKey, timeStamp: ev.timeStamp };
    return operarPanel((current) => PO.typeInPanel(current, pressedKey, { isRunning: true }) ?? current, { cancels: ev.key === "Escape", raises: keyEvents(ev) });
  }
  // The OVI hears the shortcuts too, before they do what they do (measured).
  if (listensToOperator()) operarPanel(samePanel, { raises: keyEvents(ev) });
  // Ctrl+A while a text is being typed selects all of it (LabVIEW: click in the box, then Ctrl+A).
  if (ctrl && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === "a" && conDiagrama && dia.edicion) {
    ev.preventDefault();
    return cambiarDiagrama(ED.seleccionarTodoTexto(dia));
  }
  // Ctrl+Shift+L: Lock Context Help (DT-162).
  if (ctrl && ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === "l") {
    ev.preventDefault();
    return window.solder?.contextHelp.toggleLock();
  }
  // LabVIEW's Ctrl shortcuts that run a menu command (shortcuts.mjs).
  if (ctrl && !ev.shiftKey && !ev.altKey) {
    // A shortcut whose rows in this window's inventory are all holes or never does nothing (measured in the control editor: Ctrl+E, Ctrl+S, Ctrl+I, Ctrl+R, Ctrl+T).
    const orden = commandForCtrlKey(ev.key);
    if (orden && !shortcutBlocked(inv, prefijo, ev.key)) {
      ev.preventDefault();
      return ORDENES_MENU[orden]();
    }
    // Ctrl+R: Run, y Ctrl+.: Abort, los atajos de LabVIEW.
    if (ev.key.toLowerCase() === "r" && !shortcutBlocked(inv, prefijo, "r")) {
      ev.preventDefault();
      return ejecutarOVI();
    }
    if (ev.key === ".") {
      ev.preventDefault();
      return abortar();
    }
  }
  if (conDiagrama && dia.edicion && !ctrl) {
    ev.preventDefault();
    // En una constante numérica Intro confirma; en una etiqueta o una cadena empieza otra línea, y
    // se confirma con Enter Text o con un clic fuera, como en LabVIEW.
    if (ev.key === "Enter" && !dia.edicion.etiqueta && !dia.edicion.cadena) return cambiarDiagrama(ED.confirmar(dia, ctx));
    if (ev.key === "Escape") return cambiarDiagrama(ED.escape(dia));
    return cambiarDiagrama(ED.teclear(dia, ev.key));
  }
  // En modo Run no se edita: ni borrar, ni mover con las flechas, ni deshacer.
  if (ejecutando) return;
  if (ev.key === "Escape") {
    if (estado.paleta || estado.abierta || estado.menuBarra) return cambiar(E.escape(estado));
    return conDiagrama ? cambiarDiagrama(ED.escape(dia)) : cambiarPanel(P.escape(pan));
  }
  // Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+A and Ctrl+B: the Edit menu's shortcuts, on what is selected on this canvas.
  const ordenEdicion = ctrl && !ev.shiftKey && !ev.altKey && !estado.paleta && !(conDiagrama ? dia.edicion : pan.edicion) && { c: copiar, x: cortar, v: pegar, a: seleccionarTodo, b: quitarCablesRotos }[ev.key.toLowerCase()];
  if (ordenEdicion) {
    ev.preventDefault();
    return ordenEdicion();
  }
  if (conPanel && !estado.paleta) {
    if (ctrl && ev.key.toLowerCase() === "z" && !pan.accion) {
      ev.preventDefault();
      return ev.shiftKey ? rehacerPaso() : deshacerPaso();
    }
    if (ev.key === "Delete" || ev.key === "Backspace") return borrarLoSeleccionado();
    if (ev.key.startsWith("Arrow")) {
      ev.preventDefault();
      return cambiarPanel(P.flecha(pan, ctx, ev.key, ev.shiftKey), null, { byArrow: true });
    }
  }
  if (conDiagrama && !estado.paleta) {
    if (ctrl && ev.key.toLowerCase() === "z" && !dia.accion) {
      ev.preventDefault();
      return ev.shiftKey ? rehacerPaso() : deshacerPaso();
    }
    if (ev.key === "Delete" || ev.key === "Backspace") return borrarLoSeleccionado();
    if (ev.key.startsWith("Arrow")) {
      ev.preventDefault();
      return cambiarDiagrama(ED.flecha(dia, ev.key, ev.shiftKey, ctx), undefined, { byArrow: true });
    }
  }
  const pulsacion = { ctrl, shift: ev.shiftKey, alt: ev.altKey, tecla: ev.key };
  const anclaDe = (id) => {
    const el = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
    return el ? ancla(el) : null;
  };
  const nuevo = E.tecla(estado, inv, prefijo, pulsacion, anclaDe);
  if (nuevo !== estado) {
    ev.preventDefault();
    cambiar(nuevo);
  }
});

// Al pasar el ratón por un hueco, su explicación (regla 54). Por una carpeta
// con contenido, su subpaleta se abre al lado, como en LabVIEW; por otra
// carpeta, se cierra lo que colgaba de esa paleta.
let temporizador = null;
let temporizadorCarpeta = null;
let sobre = null;
let emergente = null;

function ocultarEmergente() {
  clearTimeout(temporizador);
  emergente?.remove();
  emergente = null;
}

addEventListener("mouseover", (ev) => {
  // Con un menú de la barra abierto, pasar por otro título lo abre en su lugar.
  const titulo = estado.menuBarra && ev.target.closest(".menu");
  if (titulo && titulo.dataset.id !== estado.menuBarra.id && inv.tieneContenido(titulo.dataset.id)) {
    return cambiar(E.abrirMenuBarra({ ...estado, menuBarra: null }, inv, titulo.dataset.id, anclaMenu(titulo)));
  }
  let el = ev.target.closest("[data-id]");
  if (el === sobre) return;
  sobre = el;
  // En una subpaleta, lo que está bajo el ratón se enmarca y su nombre sale bajo el título.
  if (estado.paleta) {
    const icono = el?.closest(".subpaleta") && (el.classList.contains("icono-funcion") || el.classList.contains("carpeta")) ? el.dataset.id : null;
    if (icono !== (estado.paleta.sobre ?? null)) {
      // Se repinta después del evento: si el ratón llega y pulsa a la vez, la
      // pulsación tiene que caer en el icono que había, no en uno repintado.
      setTimeout(() => {
        if (!estado.paleta || (estado.paleta.sobre ?? null) === icono) return;
        estado = E.sobrePaleta(estado, icono);
        pintar();
        sobre = icono ? document.querySelector(`[data-id="${CSS.escape(icono)}"]`) : null;
      });
    }
  }
  ocultarEmergente();
  clearTimeout(temporizadorCarpeta);
  if (el?.classList.contains("carpeta") && estado.paleta) {
    const [id, nivel] = [el.dataset.id, nivelDe(el)];
    if (abreSubpaleta(el)) {
      const donde = V.anclaSubpaleta(el.getBoundingClientRect());
      temporizadorCarpeta = setTimeout(() => cambiar(E.abrirSubpaleta(estado, inv, id, nivel, donde)), 250);
      return;
    }
    // Otra carpeta: lo que colgaba de su paleta se cierra ya, y después sale su
    // explicación, anclada en la carpeta repintada.
    cambiar(E.cerrarSubpaletas(estado, nivel));
    el = sobre = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
  }
  // The rows of a right-click menu are explained by clicking them, except the nameless thumbnails of the connector patterns: hovering one says why it is greyed.
  if (!el || inerte(el) || ev.target.closest(".explicacion") || (el.closest(".menu-contextual") && !el.classList.contains("celda-patron"))) return;
  const e = inv.resolver(el.dataset.id);
  if (!e || !esHueco(e)) return;
  temporizador = setTimeout(() => {
    emergente = document.createElement("div");
    emergente.className = "emergente";
    emergente.innerHTML = V.explicacion(inv, e);
    const { x, y } = ancla(el);
    emergente.style.left = `${x}px`;
    emergente.style.top = `${y}px`;
    document.body.append(emergente);
    dentro(emergente, { width: innerWidth, height: innerHeight });
  }, 500);
});

addEventListener("mouseleave", ocultarEmergente);
document.documentElement.addEventListener("mouseleave", (ev) => tellOfMouse(ev, () => operatorEvents.leave()));
addEventListener("keyup", (ev) => {
  if (listensToOperator()) operarPanel(samePanel, { raises: keyEvents(ev) });
});

// El tip strip de LabVIEW: el nombre de un terminal, de una función de la
// paleta o, en un cable roto, por qué lo está. Sale enseguida, debajo del
// ratón, y sobrevive a los repintados mientras el ratón siga en lo mismo.
const tip = { clave: null, texto: "", x: 0, y: 0, visible: false, temporizador: null, descartada: null };

function ponerTip() {
  const el = document.createElement("div");
  el.className = "tip";
  el.textContent = tip.texto;
  el.style.left = `${tip.x}px`;
  el.style.top = `${tip.y}px`;
  document.body.append(el);
  dentro(el, { width: innerWidth, height: innerHeight });
}

function ocultarTip() {
  clearTimeout(tip.temporizador);
  document.querySelector(".tip")?.remove();
  Object.assign(tip, { clave: null, visible: false });
}

/**
 * Run and the Error list take away the tip the mouse was resting on, and it stays away until the
 * mouse goes to something else: the repaint makes Chromium send a mouse move at the same place,
 * which showed it again (real-programs-0.3.md B14).
 */
function descartarTip() {
  const dismissed = tip.clave;
  ocultarTip();
  tip.descartada = dismissed;
}

function mostrarTip(ev) {
  const el = ev.target.closest?.("[data-tip]");
  const e = el?.dataset.id && inv.resolver(el.dataset.id);
  const ocupado = ["colocar", "mover", "tramo", "rectangulo", "etiqueta"].includes((dia.accion ?? pan.accion)?.tipo);
  if (!el || (e && esHueco(e)) || ocupado || dia.menu) return ocultarTip();
  const clave = `${el.dataset.nodo ?? ""}.${el.dataset.puerto ?? el.dataset.cable ?? el.dataset.id ?? ""}`;
  if (clave === tip.clave || clave === tip.descartada) return;
  ocultarTip();
  tip.descartada = null;
  Object.assign(tip, { clave, texto: el.dataset.tip, x: ev.clientX - 3, y: ev.clientY + 24 });
  tip.temporizador = setTimeout(() => {
    tip.visible = true;
    ponerTip();
  }, 150);
}

// Docked (DT-101 §7), the window's menus and toolbar are the docked window's: it sends here what is chosen there.
docking = connectDockedPage({ layoutApi: window.solder?.layout, buildModel: dockedChromeModel, runMenuRow: (id) => runBarMenuRow(id, DOCKED_EXPLANATION_POINT), repaint: () => listo && pintar() });

// Everything above is declared: now the OVI is loaded and the window starts to talk to the other one.
window.solder?.portapapeles.alCambiar(recibirPortapapeles);
window.solder?.contextHelp.onStateChanged(followHelpWindow);
window.solder?.contextHelp.onShown(() => helpSender.shownElsewhere());
if (window.solder) followHelpWindow(await window.solder.contextHelp.state());
window.solder?.listaDeErrores.alCambiar(receiveShowWarnings);
receiveShowWarnings(await window.solder?.listaDeErrores.mostrarAvisos());
recibirPortapapeles(await window.solder?.portapapeles.leer());
if (esEditorControl) {
  if (oviInfo.text) await cargarEditorControl(oviInfo.text);
} else if (oviInfo.text) await cargarTexto(oviInfo.text);
pintar();
// Only now is the window shown: before, its body was empty (electron/first-paint.mjs).
window.solder?.pagePainted();
avisar(grafo());
listo = true;
canal.postMessage({ pide: true });
// Only now, with its OVI loaded, does it attach to the Run: one in progress is taken in as it stands.
await attachToRun();
