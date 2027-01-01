// The Error list window (View ▸ Error List, Ctrl+L, or the broken Run arrow):
// what stops a VI from running, as LabVIEW lists it (REPORT.md §5, captures 92-98).
//
// Pure: `collect` turns what the editor already knows (the broken wires `Gr.tipos`
// finds, the required inputs nobody wired, what the hierarchy and the compiler
// refuse) into rows; `view` in debug-view.mjs draws them. `collectWarnings` finds what
// LabVIEW warns about without breaking the VI (labview-captures/reports/2026-10-16-warnings-frame-stops.md §A),
// shown only with Show Warnings, a setting of the session shared by every OVI.

import * as Gr from "../../../core/model/graph.ts";
import { nodeDisplayName } from "./debug-plan.mjs";
import { formulaFault, isFormulaNode } from "../../../core/model/formula/formula-node.ts";
import { caseStructureProblems } from "../../../core/model/case-structure-problems.ts";
import { disableStructureProblems } from "../../../core/model/disable-structure.ts";
import { PARTLY_INITIALIZED_REASON, partlyInitializedRegisters } from "../../../core/model/shift-register-elements.ts";
import { dynamicEventProblems } from "../../../core/model/dynamic-event-problems.ts";
import { eventStructureProblems } from "../../../core/model/event-structure.ts";
import { localVariableProblems } from "../../../core/model/local-variable.ts";
import { globalVariableProblems } from "../../../core/model/global-variable.ts";
import { mechanicalAction } from "../../../core/compiler/panel-io.ts";

/** The name of an OVI not saved yet, which a local's error quotes as LabVIEW quotes "Untitled 1". */
const UNTITLED_OVI_NAME = "Untitled 1";

export const GROUP_TITLE = "Block Diagram Errors";
/** The errors of panel objects, such as an empty Array, go in a group of their own (array-typing stage 1). */
export const PANEL_GROUP_TITLE = "Front Panel Errors";
/** Every warning goes in one group, those of panel terminals too (measured: there is no Front Panel group). */
export const WARNING_GROUP_TITLE = "Block Diagram Warnings";

/**
 * The constants a user places and sets, which warn when nothing reads them. Measured on numeric and string
 * constants; the Boolean, enum, ring, array and error cluster constants are assumed to behave alike
 * (unverified), and the named constants of the palettes (pi, Tab…) are left out until measured.
 */
const USER_CONSTANTS = new Set(["const", "num-const", "str-const", "bool-const", "enum-const", "ring-const", "arr-const", "error-cluster-constant"]);
/** What the Details box says of each warning (own words). */
export const WARNING_DETAILS = {
  constant: "Nothing reads this constant on the block diagram. Wire it to an input or delete it.",
  terminal: "The terminal of this front panel control or indicator is not wired on the block diagram.",
};

/** What the Details box says of an unwired input (own words: the capture only fixes what it means). */
export const UNWIRED_DETAILS = "A required input of this function is not wired, or is wired in a way it cannot accept. Open the Context Help window to see which connections the function needs.";
/**
 * What the Details box says of a For Loop's unwired N and conditional terminal (own words; the rows' texts are LabVIEW's,
 * reports/2026-12-03-for-loop-conditional-run.md Q5, Q7, which the compiler gives).
 */
export const FOR_LOOP_TERMINAL_DETAILS = {
  "loop-count": "This For Loop does not know how many times to run. Wire a number to N, or wire an array to the loop so each of its elements is one iteration.",
  "loop-condition": "The conditional terminal needs a Boolean to say when the loop stops. Wire one to it, or remove the terminal with Visible Items > Conditional Terminal on the loop's border.",
};

/** What the Details box says of an output tunnel's unwired conditional terminal (own words; the row's text is LabVIEW's, DT-119). */
export const TUNNEL_CONDITION_DETAILS = "The tunnel's conditional terminal needs a Boolean to say which iterations it keeps. Wire one to the lower half of the tunnel, or remove the terminal with Tunnel Mode > Conditional.";

/** What the Details box says of an array with no element yet (own words; DT-060). */
export const UNDEFINED_ARRAY_DETAILS = {
  constant: "This array constant has no element, so its type is undefined. Drop a constant inside it to give it one.",
  panel: "This array has no element, so its type is undefined. Drop a control or an indicator inside it to give it one.",
};
const BROKEN_WIRE_DETAILS = "This wire cannot carry its data from one terminal to the other. Delete it or wire the terminals again.";
/**
 * What the Details box says of a wire with a loose end (own words; LabVIEW's measure what each case means,
 * labview-captures/broken-wires/REPORT.md §6): one that lost its source and one that reaches nothing.
 */
const LOOSE_WIRE_DETAILS = {
  [Gr.LOOSE_WIRE_REASONS.noSource]: "A wire needs exactly one data source, such as a control's terminal or a function output. Nothing feeds this wire, although it has sinks. Wire a source to its loose end (perhaps by changing an indicator to a control), or remove it with Edit > Remove Broken Wires.",
  [Gr.LOOSE_WIRE_REASONS.looseEnd]: "One end of this wire is not connected to any terminal. Wire the loose end to one, or choose Edit > Remove Broken Wires to delete every broken wire.",
};

/**
 * A row of what the hierarchy refuses: a text, which is its own details, or `{ text, details, node, onPanel }` for an
 * object of the OVI (an instance left behind its type definition), which Show Error frames, under Front Panel Errors
 * when it is a panel object.
 */
function hierarchyRow(problem, index) {
  if (typeof problem === "string") return { id: `hierarchy.${index}`, text: problem, details: problem, target: null };
  const { text, details, node, onPanel } = problem;
  return { id: `hierarchy.${index}`, text, details: details ?? text, target: node ? { node } : null, ...(onPanel && { group: PANEL_GROUP_TITLE }) };
}

/**
 * The rows of what an OVI's locals break (DT-111 §4), with LabVIEW's words and the OVI's name; a latched Boolean's under
 * Front Panel Errors. Their nodes are not listed again from the compiler's errors, which say the same.
 */
function localVariableRows(graph, catalog, oviName) {
  const problems = localVariableProblems(graph, {
    oviName: oviName ?? UNTITLED_OVI_NAME,
    mechanicalActionOf: (object) => mechanicalAction(catalog, object),
    isWired: (local) => graph.cables.some((wire) => wire.de.nodo === local.id || wire.a.nodo === local.id),
  });
  return problems.map(({ node, text, details, onPanel }, index) => ({ id: `local.${index}.${node}`, text, details, target: { node }, ...(onPanel && { group: PANEL_GROUP_TITLE }) }));
}

/** The rows of what an OVI's Event Structures break (DT-146), in our own words: LabVIEW lists an empty case as three errors. */
const eventStructureRows = (graph) => eventStructureProblems(graph).map(({ node, text }, index) => ({ id: `event.${index}.${node}`, text, details: EVENT_STRUCTURE_DETAILS, target: { node } }));
/** The rows of what user events and registrations break (DT-185). */
const dynamicEventRows = (graph, resolved) => dynamicEventProblems(graph, resolved).map(({ node, text }, index) => ({ id: `dynamic-event.${index}.${node}`, text, details: DYNAMIC_EVENT_DETAILS, target: { node } }));
const DYNAMIC_EVENT_DETAILS = "A user event is called as the label of its data, and a case handles it by its place in the registration wired to the structure. Give the data a label (a control has one; a constant's cannot be shown yet), or open Edit Events Handled by This Case and choose the event again under Dynamic.";
/** The rows of the Cases whose frames do not answer for their selector's values. */
const caseStructureRows = (graph, resolved) => caseStructureProblems(graph, resolved).map(({ node, text }, index) => ({ id: `case.${index}.${node}`, text, details: CASE_STRUCTURE_DETAILS, target: { node } }));
const CASE_STRUCTURE_DETAILS = "Each value of the selector goes to one case: every case has a value of the selector's type that no other has, or is the Default, which takes the values left. Double-click the selector label to edit the values of the case shown, or right-click the border to make it the Default.";
/** The rows of the Formula Nodes (DT-152): the first fault of each text, its line in the details with a # where it is, as LabVIEW shows it. */
const formulaRows = (graph, resolved) =>
  graph.nodos.filter(isFormulaNode).flatMap((node) => {
    const fault = formulaFault(node, resolved);
    if (!fault) return [];
    const details = fault.line ? `Line ${fault.line}, with a # where the fault is: "${fault.lineText.trim()}"` : "Double-click a terminal to type its name, a variable of the formula.";
    return [{ id: `formula.${node.id}`, text: `Formula Node: ${fault.message}`, details, target: { node: node.id } }];
  });
/** The rows of the Disable structures with nothing to run, or with an empty condition (DT-150). */
const disableStructureRows = (graph) => disableStructureProblems(graph).map(({ node, text }) => ({ id: `disable.${node}`, text, details: DISABLE_STRUCTURE_DETAILS, target: { node } }));
const DISABLE_STRUCTURE_DETAILS = "A Disable structure compiles one of its subdiagrams. Right-click its border to enable one, to edit the condition of the one shown, or to make it the Default.";
const PARTLY_INITIALIZED_DETAILS = "The left side of this shift register has several elements. The loop starts either with a value wired to each of them or with what all of them kept from its last run, never with a mix. Wire the elements that lack an initial value, or remove the wires of the others.";
const EVENT_STRUCTURE_DETAILS = "Each case of an Event Structure needs an event of its own. Right-click its border and choose Edit Events Handled by This Case to see and change them.";

/**
 * The rows of what an OVI's Global Variables break (DT-116 §8), with LabVIEW's words: unwired, a missing global, an item
 * not found. Like a local's, their nodes are not listed again from the compiler's errors.
 */
function globalVariableRows(graph, catalog, untitledGlobalName) {
  const problems = globalVariableProblems(graph, {
    globalOf: (node) => catalog.findGlobal?.(node.config?.global) ?? null,
    isWired: (node) => graph.cables.some((wire) => wire.de.nodo === node.id || wire.a.nodo === node.id),
    untitledName: untitledGlobalName,
  });
  return problems.map(({ node, text, details }, index) => ({ id: `global.${index}.${node}`, text, details, target: { node } }));
}

/**
 * The rows of the error list of an OVI: `{ id, text, details, target }`, where `target` is the object
 * Show Error frames: `{ node }`, `{ wire }` or nothing. `untitledGlobalName(key)` names an untitled global ("Global 3").
 */
export function collect({ graph: diagram, catalog, resolved: resolvedDiagram, hierarchyErrors = [], compileErrors = [], inventory, oviName, untitledGlobalName }) {
  // What is in a frame of a Disable structure that is not active breaks nothing, and is not listed (DT-150).
  const { g: graph, resolved } = Gr.activeDiagram(diagram, catalog, resolvedDiagram);
  const rows = [];
  const nameOf = (nodeId) => nodeDisplayName(graph.nodos.find((node) => node.id === nodeId) ?? { tipo: "node" }, inventory);
  const listedNodes = new Set();

  for (const problem of hierarchyErrors) rows.push(hierarchyRow(problem, rows.length));
  for (const row of [...disableStructureRows(diagram), ...eventStructureRows(graph), ...dynamicEventRows(graph, resolved), ...caseStructureRows(graph, resolved), ...formulaRows(graph, resolved), ...localVariableRows(graph, catalog, oviName), ...globalVariableRows(graph, catalog, untitledGlobalName)]) {
    listedNodes.add(row.target.node);
    rows.push(row);
  }

  const wired = new Set(graph.cables.map((wire) => `${wire.a.nodo}.${wire.a.puerto}`));
  for (const node of graph.nodos) {
    // A node already listed (a local with nothing wired has its own row) is not listed again by the generic one.
    if (catalog.bloque(node.tipo).panel || listedNodes.has(node.id)) continue;
    const missing = catalog.puertos(node).in.some((port) => Gr.requerido(graph, node, port) && !wired.has(`${node.id}.${port.name}`));
    if (!missing) continue;
    listedNodes.add(node.id);
    // A For Loop's N and conditional terminal say what the compiler says, not the general words (it names them, as LabVIEW does).
    const forLoopProblem = compileErrors.find((error) => error.nodo === node.id && error.motivo.startsWith("For Loop:") && FOR_LOOP_TERMINAL_DETAILS[node.tipo]);
    if (forLoopProblem) {
      rows.push({ id: `node.${node.id}`, text: forLoopProblem.motivo, details: FOR_LOOP_TERMINAL_DETAILS[node.tipo], target: { node: node.id } });
      continue;
    }
    const tunnelProblem = compileErrors.find((error) => error.nodo === node.id && error.motivo.startsWith("Loop Tunnel:"));
    if (tunnelProblem) {
      rows.push({ id: `node.${node.id}`, text: tunnelProblem.motivo, details: TUNNEL_CONDITION_DETAILS, target: { node: node.id } });
      continue;
    }
    rows.push({ id: `node.${node.id}`, text: `${nameOf(node.id)}: Contains unwired or bad terminal`, details: UNWIRED_DETAILS, target: { node: node.id } });
  }

  for (const register of partlyInitializedRegisters(graph)) {
    listedNodes.add(register.id);
    rows.push({ id: `node.${register.id}`, text: PARTLY_INITIALIZED_REASON, details: PARTLY_INITIALIZED_DETAILS, target: { node: register.id } });
  }
  for (const node of Gr.undefinedArrayNodes(graph)) {
    listedNodes.add(node.id);
    const onPanel = node.tipo !== "arr-const";
    rows.push(onPanel
      ? { id: `node.${node.id}`, text: `Array '${nameOf(node.id)}': Control contains no elements and is undefined`, details: UNDEFINED_ARRAY_DETAILS.panel, target: { node: node.id }, group: PANEL_GROUP_TITLE }
      : { id: `node.${node.id}`, text: `${nameOf(node.id)}: Constant has undefined type`, details: UNDEFINED_ARRAY_DETAILS.constant, target: { node: node.id } });
  }
  for (const nodeId of Gr.nodesWithUndefinedInput(graph, resolved)) {
    if (listedNodes.has(nodeId)) continue;
    listedNodes.add(nodeId);
    rows.push({ id: `node.${nodeId}`, text: `${nameOf(nodeId)}: Contains unwired or bad terminal`, details: UNWIRED_DETAILS, target: { node: nodeId } });
  }

  // A local with no item that is wired to an indicator also gets the wire's "type cannot be determined" row. LabVIEW lists "No item with
  // this name" plus a wire message of its own (behavior report Q7d, whose text was cut): kept until that text is measured.
  for (const wire of graph.cables) {
    const reason = resolved.cables.get(wire.id)?.roto;
    if (reason) rows.push({ id: `wire.${wire.id}`, text: `Wire: ${reason}`, details: LOOSE_WIRE_DETAILS[reason] ?? `${reason} ${BROKEN_WIRE_DETAILS}`, target: { wire: wire.id } });
  }

  for (const error of compileErrors) {
    // A node already listed, or a broken wire (listed above from the resolved types), is not listed twice.
    if ((error.nodo && listedNodes.has(error.nodo)) || error.cable) continue;
    rows.push({ id: `compile.${rows.length}`, text: error.nodo ? `${nameOf(error.nodo)}: ${error.motivo}` : error.motivo, details: error.motivo, target: error.nodo ? { node: error.nodo } : null });
  }
  return rows;
}

/**
 * The warnings of an OVI, as rows like the errors' with `warning: true`: a constant nothing reads and a panel
 * terminal with no wire. They never break the OVI: Run works.
 */
export function collectWarnings({ graph, catalog }) {
  const touched = new Set(graph.cables.flatMap((wire) => [wire.de.nodo, wire.a.nodo]));
  const reads = new Set(graph.cables.map((wire) => wire.de.nodo));
  const rows = [];
  for (const node of graph.nodos) {
    if (USER_CONSTANTS.has(node.tipo) && !reads.has(node.id)) {
      rows.push({ id: `warning.${node.id}`, text: "Diagram Constant: unwired block diagram constant", details: WARNING_DETAILS.constant, target: { node: node.id }, warning: true });
    } else if (catalog.bloque(node.tipo).panel && !touched.has(node.id)) {
      const label = node.label?.text ?? node.name;
      rows.push({ id: `warning.${node.id}`, text: `Front Panel Terminal '${label}': unwired front panel terminal`, details: WARNING_DETAILS.terminal, target: { node: node.id }, warning: true });
    }
  }
  return rows;
}

/** "3 errors and warnings", as the label above the list: it counts the rows shown, warnings included. */
export const countLabel = (rows) => `${rows.length} errors and warnings`;

export const initial = () => ({ open: false, showWarnings: false, selected: null });

/** The rows the list shows: the errors, and the warnings after them only with Show Warnings. */
export const visibleRows = (rows, showWarnings = false) => [...rows.filter((row) => !row.warning), ...(showWarnings ? rows.filter((row) => row.warning) : [])];

/** Whether the toolbars show the List Warnings triangle: Show Warnings is on and the OVI has some. */
export const showsWarningButton = (rows, showWarnings) => showWarnings && rows.some((row) => row.warning);

export function selectRow(state, rowId) {
  return { ...state, selected: rowId };
}
