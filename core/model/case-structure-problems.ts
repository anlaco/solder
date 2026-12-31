// What breaks a Case Structure whose wires are whole: a selector value with no frame, a value the selector's type does not hold or that two frames
// have, a frame with none. It is known once the types are resolved, so the Run arrow, the Error List and the compiler all ask here.
// LabVIEW compares in the selector's own type, at its full width and with its sign, and a value that type does not hold, as -1 for a U32,
// breaks the Case (measured, reports/2026-12-24-case-wide-selectors.md).

import { repeatedValues } from "./case-frame-values.ts";
import { coversEveryError, isErrorFrameValue, isNoError } from "./error-case.ts";
import { NUMERICOS, esCluster, esEntero, esEnum, esError, limites } from "./types.ts";
import type { ResolvedTypes } from "./catalog-shapes.ts";
import type { DiagramNode, Frame, FrameRange, FrameValue, Graph, NodeId } from "./graph-shapes.ts";
import type { DataType, EnumType, NumericType } from "./types.ts";

/** An error's code, a Boolean and a float, which is rounded first (Rule 17b), are compared as this. */
const DEFAULT_COMPARED: NumericType = "i32";

/** The type a selector of type `selector` is compared as: its own when it is an integer. */
export const comparedType = (selector: DataType | undefined): NumericType =>
  esEntero(selector) && !esEnum(selector) && Object.hasOwn(NUMERICOS, selector as string) ? (selector as NumericType) : DEFAULT_COMPARED;

/** Whether `value` is an integer that `type` holds. In a range, a bound out of the type is taken for the same fault, unverified. */
export function holds(type: NumericType, value: unknown): value is number | bigint {
  if (typeof value !== "bigint" && !Number.isInteger(value)) return false;
  const { min, max } = limites(type);
  return (value as number | bigint) >= min && (value as number | bigint) <= max;
}

/** Whether `value` can be a frame's for a selector compared as `type`: an integer of it, a Boolean, or a range of such integers. */
export function isFrameValueOf(type: NumericType, value: FrameValue): boolean {
  if (typeof value === "boolean") return true;
  if (value === null || typeof value !== "object") return holds(type, value);
  const { min, max } = value as FrameRange;
  return [min, max].every((bound) => bound === undefined || holds(type, bound));
}

/** A frame value read as a range: a range itself, or an error selector's No Error, which has neither end; null for a single value. */
export const asRange = (value: FrameValue | undefined): FrameRange | null => (value && typeof value === "object" ? (value as FrameRange) : null);

/** Whether `value` names items of the enum. A stale name, left by deleting the item in Edit Items, breaks the Case and its wire stays whole (measured, DT-049). */
function namesItems({ enum: items }: EnumType, value: FrameValue): boolean {
  const isItem = (name: unknown): boolean => typeof name === "string" && items.includes(name);
  const range = asRange(value);
  return range ? [range.min, range.max].every((bound) => bound === undefined || isItem(bound)) : isItem(value);
}

/** Whether the frames give every item of the enum a frame; ranges include both ends (spec/04 Rule 17e). A name that is not an item covers nothing. */
function coversEveryItem({ enum: items }: EnumType, frames: Frame[]): boolean {
  const indexOf = (name: unknown): number => (typeof name === "string" ? items.indexOf(name) : -1);
  const covers = (value: FrameValue, item: number): boolean => {
    const range = asRange(value);
    if (!range) return indexOf(value) === item;
    return (range.min === undefined || (indexOf(range.min) >= 0 && indexOf(range.min) <= item)) && (range.max === undefined || item <= indexOf(range.max));
  };
  return items.every((_, item) => frames.some((frame) => (frame.valores ?? []).some((value) => covers(value, item))));
}

const WRONG_TYPE = "Selector values have wrong type";
const NO_CASE_FOR_SOME = "No case for some selector values";

/** Whether a frame's value is of a kind and in the range that the selector's type can have. */
function fitsSelector(selector: DataType | undefined, value: FrameValue): boolean {
  if (selector === "string") return true;
  if (esEnum(selector)) return namesItems(selector, value);
  if (esError(selector)) return isErrorFrameValue(value) && (isNoError(value) || isFrameValueOf(comparedType(selector), value));
  return isFrameValueOf(comparedType(selector), value);
}

/** Whether every value the selector can have goes to a frame, the Default apart. */
function coversSelector(selector: DataType | undefined, frames: Frame[]): boolean {
  if (esError(selector)) return coversEveryError(frames);
  if (esEnum(selector)) return coversEveryItem(selector, frames);
  return selector === "boolean" && [true, false].every((value) => frames.some((frame) => frame.valores?.includes(value)));
}

/** What is wrong with the frames of a Case whose selector is of type `selector`. */
function problemsOfFrames(selector: DataType | undefined, frames: Frame[], caseInsensitive: boolean): string[] {
  if (esCluster(selector) && !esError(selector)) return ["Only an error cluster can select a case, not another cluster"];
  const hasDefault = frames.some((frame) => frame.default);
  const values = frames.flatMap((frame) => frame.valores ?? []);
  return [
    ...(hasDefault || coversSelector(selector, frames) ? [] : [selector === "boolean" ? "It needs a True case and a False case" : esError(selector) ? NO_CASE_FOR_SOME : `${NO_CASE_FOR_SOME}: it needs a Default case`]),
    // Every frame needs a value, or to be the Default (measured on strings and error clusters, reports/2026-10-10-string-case.md Q3
    // and 2026-11-06-case-error-selector-2.md; on the other selectors, unverified).
    ...(frames.some((frame) => !frame.default && !frame.valores?.length) ? ["A case has no selector value"] : []),
    ...(values.every((value) => fitsSelector(selector, value)) ? [] : [WRONG_TYPE]),
    ...repeatedValues(frames, { enumType: esEnum(selector) ? selector : null, caseInsensitive }),
  ];
}

/** A fault of a Case, in our own words but for those LabVIEW's list was seen to say. */
export interface CaseProblem {
  node: NodeId;
  text: string;
}

const framesOf = (caseNode: DiagramNode): Frame[] => (Array.isArray(caseNode.config?.marcos) ? caseNode.config.marcos : []);

/** What breaks the Cases of `g`, whose types are `resolved`. */
export function caseStructureProblems(g: Graph, resolved: ResolvedTypes): CaseProblem[] {
  return g.nodos.filter((node) => node.tipo === "case-structure").flatMap((caseNode) => {
    const terminal = g.nodos.find((node) => node.dentro === caseNode.id && node.tipo === "case-selector");
    const selector = terminal && resolved.entradas.get(`${terminal.id}.selector`);
    return problemsOfFrames(selector, framesOf(caseNode), !!caseNode.config?.caseInsensitive).map((problem) => ({ node: caseNode.id, text: `Case Structure: ${problem}` }));
  });
}
