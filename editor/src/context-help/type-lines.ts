// A type as the Context Help window writes it: a tree with a line for each element (labview-captures/reports/2026-12-25-context-help.md §5).

import { NUMERICOS, PATH, TIME_STAMP, VARIANT, VISA_RESOURCE, aspecto, dimensionsOf, esArray, esCluster, esEnum, esNumerico, esRefnum, isNotifierRefnum, isQueueRefnum, limites, nombre } from "../../../core/model/types.ts";
import { cellCount } from "../../../core/model/connector.ts";
import { isUserEventRefnum } from "../../../core/model/dynamic-events.ts";
import { isOviReference, isStrictOviReference } from "../../../core/model/ovi-references.ts";
import type { ConnectorOfType, DataType } from "../../../core/model/types.ts";
import type { TypeLine } from "./help-content.ts";

/** What LabVIEW calls each width. DBL, I32 and U32 were measured; the others follow them (unverified). */
const INTEGER_NAMES: Readonly<Record<number, string>> = { 8: "byte", 16: "word", 32: "long", 64: "quad" };
const REAL_NAMES: Readonly<Record<number, string>> = { 32: "single [32-bit real (~6 digit precision)]", 64: "double [64-bit real (~15 digit precision)]" };

function numberText(type: DataType): string {
  const { bits, entero: isInteger, signo: isSigned } = NUMERICOS[(esEnum(type) ? "u16" : type) as keyof typeof NUMERICOS];
  if (!isInteger) return REAL_NAMES[bits] ?? nombre(type);
  const { min, max } = limites(type);
  return `${isSigned ? "" : "unsigned "}${INTEGER_NAMES[bits]} [${bits}-bit integer (${min} to ${max})]`;
}

function typeText(type: DataType): string {
  if (esEnum(type)) return `enum {${type.enum.map((item) => `"${item}"`).join(", ")}}`;
  if (esNumerico(type)) return numberText(type);
  if (type === "boolean") return "boolean (TRUE or FALSE)";
  if (esArray(type)) return `${dimensionsOf(type)}D array of`;
  if (esCluster(type)) return `cluster of ${type.cluster.length} element${type.cluster.length === 1 ? "" : "s"}`;
  // Measured, with VI for OVI (labview-captures/references/callref-help-wire-*.png).
  if (isOviReference(type)) return isStrictOviReference(type) ? "Strictly typed OVI Reference" : "Generic OVI Reference";
  return nombre(type);
}

/** A strict reference's connector: a line for each of its terminals in their order, with nothing on those that have nothing (measured). */
function connectorLines({ pattern, terminals }: ConnectorOfType, depth: number): TypeLine[] {
  const plain = (text: string, lineDepth: number): TypeLine => ({ depth: lineDepth, name: "", type: `(${text})`, color: UNUSED_COLOR });
  return [plain("function", depth), ...Array.from({ length: cellCount(pattern) }, (_, index) => {
    const terminal = terminals.find(({ cell }) => cell === index);
    return terminal ? typeLines(terminal.type, terminal.label, depth + 1) : [plain("void", depth + 1)];
  }).flat()];
}
/** The frame of what has no type: black (measured). */
const UNUSED_COLOR = "#000000";

/** What an unnamed value is called at the top of its tree, as LabVIEW calls what a palette gives with no other label. */
function genericName(type: DataType): string {
  if (esEnum(type)) return "Enum";
  if (esNumerico(type)) return "Numeric";
  if (esArray(type)) return "Array";
  if (esCluster(type)) return "Cluster";
  const names: Record<string, string> = { boolean: "Boolean", string: "String", [PATH]: "Path", [TIME_STAMP]: "Time Stamp", [VARIANT]: "Variant", [VISA_RESOURCE]: "VISA resource name" };
  return typeof type === "string" ? names[type] ?? "" : "";
}

/** The lines of `type`, of a value called `name`. */
export function typeLines(type: DataType, name = genericName(type), depth = 0): TypeLine[] {
  const line = { depth, name, type: `(${typeText(type)})`, color: aspecto(type).color };
  if (esArray(type)) return [line, ...typeLines(type.array, undefined, depth + 1)];
  if (esCluster(type)) return [line, ...type.cluster.flatMap((field) => typeLines(field.type, field.name, depth + 1))];
  if ((isQueueRefnum(type) || isNotifierRefnum(type) || isUserEventRefnum(type)) && type.of !== undefined) return [line, ...typeLines(type.of, "", depth + 1)];
  if (isStrictOviReference(type)) return [line, ...connectorLines(type.connector, depth + 1)];
  return [line];
}
