// A value of any type in one line, for the places of a map or a set (DT-179), on the panel and on the diagram. What LabVIEW shows there of a
// type inside another is not measured: a cluster, an array or a collection is told by a mark and how many it has.

import { PATH, TIME_STAMP, VARIANT, elementoPorDefecto, esArray, esCluster, esEnum, formatear, isCollection } from "../../../core/model/types.ts";
import type { DataType } from "../../../core/model/types.ts";
import type { Value } from "../../../core/model/graph-shapes.ts";
import { EMPTY_PATH, pathToText } from "../../../core/model/paths.ts";
import { timeStampText } from "./time-stamp-text.mjs";

interface TextContext { separador?: string; pathRules?: unknown }

export function valueText(type: DataType, value: Value | undefined, ctx: TextContext): string {
  if (type === "void") return "";
  if (type === "string") return String(value ?? "");
  if (type === "boolean") return value ? "T" : "F";
  if (type === PATH) return pathToText((value ?? EMPTY_PATH) as never, ctx.pathRules as never);
  if (type === TIME_STAMP) return timeStampText(value as never, ctx.separador as never);
  if (type === VARIANT) return "";
  if (esEnum(type)) return type.enum[Number(value ?? 0)] ?? "";
  if (esCluster(type)) return "{…}";
  if (esArray(type)) return `[${Array.isArray(value) ? value.length : 0}]`;
  if (isCollection(type)) return `{${Array.isArray(value) ? value.length : 0}}`;
  return typeof type === "string" ? formatear((value ?? elementoPorDefecto(type)) as never, type as never, ctx.separador as never) : "";
}
