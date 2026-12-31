// References to OVIs (DT-181): the Static OVI Reference, Open OVI Reference, Close Reference and Call By Reference, and the strict
// refnum that carries a connector. Measured in LabVIEW 2026 Q3 on 2026-12-31 (labview-captures/reports/2026-12-31-ovi-references.md).
// A pure module, shared by the model, the compiler and the editor.

import { OVI_CLASS, THIS_OVI_TYPE } from "./ovi-server-reference.ts";
import { PREALLOCATED, SHARED_CLONE } from "./recursion.ts";
import { esRefnum, isSynchronizationRefnum } from "./types.ts";
import type { LoadedOvi, Port, Ports } from "./catalog-shapes.ts";
import { PATH_KIND, pathToText } from "./paths.ts";
import type { PathValue } from "./paths.ts";
import type { DiagramNode, Graph } from "./graph-shapes.ts";
import type { ConnectorOfType, DataType, RefnumType } from "./types.ts";

export const STATIC_OVI_REFERENCE = "static-ovi-reference";
export const OPEN_OVI_REFERENCE = "open-ovi-reference";
export const CLOSE_REFERENCE = "close-reference";
export const CALL_BY_REFERENCE = "call-by-reference";
export const START_ASYNCHRONOUS_CALL = "start-asynchronous-call";
export const WAIT_ON_ASYNCHRONOUS_CALL = "wait-on-asynchronous-call";

/** The nodes with the terminals of the strict reference wired to them, and which of those each has (DT-181, DT-182). */
const CONNECTOR_DIRECTIONS: Readonly<Record<string, readonly ("in" | "out")[]>> = { [CALL_BY_REFERENCE]: ["in", "out"], [START_ASYNCHRONOUS_CALL]: ["in"], [WAIT_ON_ASYNCHRONOUS_CALL]: ["out"] };
/** Whether a node of type `block` has a terminal for each of the connector's in direction `dir`. */
export const hasConnectorSide = (block: string, dir: "in" | "out"): boolean => CONNECTOR_DIRECTIONS[block]?.includes(dir) ?? false;
export const callsByConnector = (node: DiagramNode | undefined): boolean => node !== undefined && node.tipo in CONNECTOR_DIRECTIONS;

export const isOviReference = (type: unknown): type is RefnumType => esRefnum(type) && type.refnum === OVI_CLASS;
/** A strict one: the only kind that Call By Reference takes (measured). */
export const isStrictOviReference = (type: unknown): type is RefnumType & { connector: ConnectorOfType } => isOviReference(type) && type.connector !== undefined;

/** The strict refnum of an OVI with the connector of `ports`: its pattern, and each terminal's cell, direction and type. */
export function strictOviReference(ports: Ports): RefnumType {
  const terminals = [...ports.in, ...ports.out].map(({ name, label, dir, cell, type, connection }) => ({
    // A connector's terminals have their panel objects' types, never a pattern.
    name, label: label ?? "", dir, ...(cell !== undefined && { cell }), type: type as DataType, ...(connection !== undefined && { connection }),
  }));
  const pattern = [...ports.in, ...ports.out][0]?.pattern;
  return { refnum: OVI_CLASS, connector: { ...(pattern !== undefined && { pattern: pattern as number }), terminals } };
}

/** The type of a Static OVI Reference to an OVI with the connector of `ports`, null when it is linked to none. */
export const staticReferenceType = (node: DiagramNode, ports: Ports | null): RefnumType => (node.config?.strict && ports ? strictOviReference(ports) : THIS_OVI_TYPE);

const REFERENCE: Omit<Port, "type" | "dir"> = { name: "reference", label: "reference" };
const ERROR_IN: Port = { name: "error-in", label: "error in (no error)", type: "error", default: 0, dir: "in" };
const ERROR_OUT: Port = { name: "error-out", label: "error out", type: "error", dir: "out" };

/**
 * The ports of a Call By Reference, or of a Start or a Wait On Asynchronous Call: the refnum's and the error's, then a terminal for each of the connector it has adapted to
 * (`config.type`), named after its cell so that a control's name is never one of the node's own. An input left unwired takes the
 * called OVI's default.
 */
export function callByReferencePorts(node: DiagramNode): Ports {
  const type = node.config?.type;
  const reference: DataType = isStrictOviReference(type) ? type : THIS_OVI_TYPE;
  const terminals = isStrictOviReference(type) ? type.connector.terminals : [];
  const ofConnector = (dir: "in" | "out"): Port[] => terminals.flatMap((terminal, index) => (terminal.dir === dir && hasConnectorSide(node.tipo, dir) ? [{
    name: connectorPortName(index), label: terminal.label, type: terminal.type, dir, cell: terminal.cell, connection: terminal.connection,
    ...(dir === "in" && terminal.connection !== "required" && { optional: true }),
  }] : []));
  return {
    in: [{ ...REFERENCE, type: reference, dir: "in" }, ERROR_IN, ...ofConnector("in")],
    out: [{ ...REFERENCE, name: "reference-out", label: "reference out", type: reference, dir: "out" }, ERROR_OUT, ...ofConnector("out")],
  };
}

/** The port of a Call By Reference for terminal `index` of its connector, and back. */
const CONNECTOR_PORT = "terminal-";
export const connectorPortName = (index: number): string => `${CONNECTOR_PORT}${index}`;
export const isConnectorPort = (portName: string): boolean => portName.startsWith(CONNECTOR_PORT);
export const connectorIndexOf = (portName: string): number => Number(portName.slice(CONNECTOR_PORT.length));

/** The Static OVI References of a diagram that are linked to an OVI: what they name is loaded and compiled with it. */
export const linkedStaticReferences = (graph: Graph): DiagramNode[] => graph.nodos.filter((node) => node.tipo === STATIC_OVI_REFERENCE && typeof node.config?.vi === "string");

export const PATH_CONSTANT = "path-constant";
const OVI_EXTENSION = /\.(ovi|sdg|qvi)$/i;

/** The path a Path Constant holds, as text, when it is a whole path to an OVI's file; else null. */
export function oviPathOfConstant(path: PathValue | undefined): string | null {
  if (path?.kind !== PATH_KIND.ABSOLUTE || !path.components?.length) return null;
  const text = pathToText(path);
  return OVI_EXTENSION.test(text) ? text : null;
}

/** The paths of the Path Constants wired straight into an Open OVI Reference: the OVIs there are part of the program, when they exist. */
export function constantPathsOpened(graph: Graph): string[] {
  const nodes = new Map(graph.nodos.map((node) => [node.id, node]));
  return graph.cables.flatMap(({ de, a }) => {
    const [source, opener] = [nodes.get(de.nodo as string), nodes.get(a.nodo as string)];
    if (source?.tipo !== PATH_CONSTANT || opener?.tipo !== OPEN_OVI_REFERENCE || a.puerto !== "ovi-path") return [];
    return [oviPathOfConstant(source.config?.value as PathValue | undefined)].filter((path) => path !== null);
  });
}

/** Whether each reference opened to `ovi` has a clone of its own (measured: a counter in one does not see the other's calls). */
export const hasClonePerReference = (ovi: LoadedOvi): boolean => [SHARED_CLONE, PREALLOCATED].includes(ovi.g.vi?.execution?.reentrancy as string);

export const isUnlinkedReference = (node: DiagramNode): boolean => node.tipo === STATIC_OVI_REFERENCE && typeof node.config?.vi !== "string";

/** What Close Reference closes: a reference of LabVIEW's VI Server; a queue, a notifier or an occurrence is released by its own function. */
export const isClosedReference = (type: unknown): type is RefnumType => esRefnum(type) && !isSynchronizationRefnum(type);

/** Why a wire of type `arriving` cannot go into the reference of a Call By Reference or an asynchronous call, null when that is not where it goes. */
export function callByReferenceWireReason(node: DiagramNode | undefined, port: string, arriving: DataType): string | null {
  return callsByConnector(node) && port === REFERENCE.name && isOviReference(arriving) && !isStrictOviReference(arriving) ? notStrictReason(node!.tipo) : null;
}

/** LabVIEW's words in the Error List (measured, with OVI for VI, DT-071). */
export const UNLINKED_REFERENCE_REASON = "Static OVI Reference is not currently linked to an OVI.";
const CALL_NAMES: Readonly<Record<string, string>> = { [CALL_BY_REFERENCE]: "Call By Reference", [START_ASYNCHRONOUS_CALL]: "Start Asynchronous Call", [WAIT_ON_ASYNCHRONOUS_CALL]: "Wait On Asynchronous Call" };
/** Measured for Call By Reference; the asynchronous calls' is unverified. */
const notStrictReason = (block: string): string => `The reference input of ${CALL_NAMES[block]} must be a strict OVI reference.`;
