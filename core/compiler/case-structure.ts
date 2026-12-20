// The Case Structure: its selector, its frames and its tunnels.
// Part of compileOVI (compile-ovi.ts): `ovi` is the state of the OVI being compiled, shared by its parts; a part
// calls another's functions through it, when they are called.

import { coversEveryError, isErrorFrameValue } from "../model/error-case.ts";
import { callRuntimeLibrary } from "./runtime-functions.ts";
import { ERROR_FIELDS, constantOf } from "./constants.ts";
import { esCluster, esEnum, esError } from "../model/types.ts";
import { ins } from "./instructions.ts";
import { coercion, valueTypeOf, wasmTypeOf } from "./wasm-types.ts";
import { framesOf } from "./sequences.ts";
import type { Frame, FrameRange, FrameValue, NodeId } from "../model/graph-shapes.ts";
import type { EnumType } from "../model/types.ts";
import type { CompileError, FunctionBody } from "./compiler-shapes.ts";
import type { OviCompilation } from "./ovi-compilation.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** What createCaseStructure adds to the OVI being compiled. */
export interface CaseStructure {
  coversEveryItem(t: EnumType, frames: Frame[]): boolean;
  emitirCase(sid: NodeId, k: FunctionBody): void;
}

/**
 * A frame value read as a range: a range itself, or an error selector's No Error, which has neither end; null for a
 * single value.
 */
const asRange = (value: FrameValue | undefined): FrameRange | null => (value && typeof value === "object" ? (value as FrameRange) : null);

const isInteger = (value: unknown): value is number => Number.isInteger(value);

/**
 * A frame value that no longer names an item — a stale name left by deleting the item in Edit Items — breaks the
 * Case, as in LabVIEW; the wire stays whole (measured, DT-049).
 */
function reportStaleEnumItems(t: EnumType, frames: Frame[], errores: CompileError[], sid: NodeId): void {
  const isItem = (name: string | number) => typeof name === "string" && t.enum.includes(name);
  for (const frame of frames) {
    for (const value of frame.valores ?? []) {
      const range = asRange(value);
      const wrongType = typeof value === "string" ? !isItem(value) : range ? (range.min !== undefined && !isItem(range.min)) || (range.max !== undefined && !isItem(range.max)) : true;
      if (wrongType) errores.push({ nodo: sid, motivo: "Case Structure: Selector values have wrong type" });
    }
  }
}

/** Whether a frame value of a numeric or Boolean selector is of its kind: a number, a Boolean, or a range of integers. */
const isWrongKind = (value: FrameValue): boolean =>
  typeof value === "number" || typeof value === "boolean"
    ? false
    : value && typeof value === "object"
      ? [asRange(value)?.min, asRange(value)?.max].some((bound) => bound !== undefined && !Number.isInteger(bound))
      : true;

/**
 * A frame value of another kind on a numeric or Boolean selector — a string, as a hand-written file carries (issue
 * #12) — breaks the Case as a stale enum name does (DT-049), with the same words: the selector's kind is known only
 * once it is wired, so the check belongs to the compiler's error list.
 */
function reportWrongKindValues(frames: Frame[], errores: CompileError[], sid: NodeId): void {
  for (const frame of frames) {
    for (const value of frame.valores ?? []) if (isWrongKind(value)) errores.push({ nodo: sid, motivo: "Case Structure: Selector values have wrong type" });
  }
}

/**
 * The i32 a numeric or Boolean selector compares a frame value with, rounded as the selector is; null when the value
 * is of another kind, which contributes no comparison (its error is reported above) instead of a NaN that would die
 * in the encoder (issue #12).
 */
const i32OfValue = (value: FrameValue): number | null => (value === true ? 1 : value === false ? 0 : typeof value === "number" ? Math.round(value) : null);

/**
 * The comparisons a range `{ min, max }` leaves on the stack for the selector in local `sel`, in order; a bound that
 * is not an integer contributes none (its error is reported above; only an integer can be an i32 constant).
 */
function rangeCondition(sel: number, bounds: FrameRange): Instruction[][] {
  const partes: Instruction[][] = [];
  if (isInteger(bounds.min)) partes.push([ins("local.get", sel), ins("i32.const", bounds.min), ins("i32.ge_s")]);
  if (isInteger(bounds.max)) partes.push([ins("local.get", sel), ins("i32.const", bounds.max), ins("i32.le_s")]);
  return partes;
}

export function createCaseStructure(ovi: OviCompilation): CaseStructure {
  const { nodeOf, llegaA, cadena, valor, errores, ids } = ovi;
  // The other parts' functions are looked up when they are called: some are added to `ovi` after this one.
  const borderHook: OviCompilation["borderHook"] = (...args) => ovi.borderHook(...args);
  const contexto: OviCompilation["contexto"] = (...args) => ovi.contexto(...args);
  const dejar: OviCompilation["dejar"] = (...args) => ovi.dejar(...args);
  const emitirCuerpo: OviCompilation["emitirCuerpo"] = (...args) => ovi.emitirCuerpo(...args);
  const frameHook: OviCompilation["frameHook"] = (...args) => ovi.frameHook(...args);

  /**
   * Un Case, en línea (DT-041): los túneles de entrada se leen una vez; el
   * selector, redondeado a entero si es decimal, elige un marco por una cadena
   * de if/else (sus valores y rangos, en orden; el Default, al final); sólo corre
   * lo de ese marco, y cada túnel de salida toma lo que le llega en él, o el
   * valor por defecto con Use Default If Unwired.
   */
  /**
   * Whether the frames give every item of the enum `t` a frame; ranges include both ends
   * (spec/04 Rule 17e). A frame's values are item names (DT-049); a name that is not an
   * item covers nothing.
   */
  function coversEveryItem(t: EnumType, frames: Frame[]): boolean {
    const at = (name: string | number) => (typeof name === "string" ? t.enum.indexOf(name) : -1);
    const covered = (item: number) =>
      frames.some((frame) => (frame.valores ?? []).some((v) => {
        if (typeof v === "string") return at(v) === item;
        const range = asRange(v);
        if (range) {
          const lo = range.min === undefined ? 0 : at(range.min);
          const hi = range.max === undefined ? t.enum.length - 1 : at(range.max);
          return lo <= item && item <= hi;
        }
        return false;
      }));
    return t.enum.every((_, item) => covered(item));
  }

  /** The local an input tunnel's value was left in, which emitirCase has just done. */
  function tunnelLocal(id: NodeId): number {
    const carried = valor.get(`${id}.y`);
    if (!carried) throw new Error(`The input tunnel ${id} has no value yet.`);
    return carried.local;
  }

  function emitirCase(sid: NodeId, k: FunctionBody): void {
    const s = nodeOf(sid);
    const marcos = framesOf(s);
    const deAqui = ids.filter((id) => nodeOf(id).dentro === sid);
    const c = k.cuerpo;
    const L = (vt: ValueType) => k.locales.push(vt) - 1;
    for (const id of deAqui.filter((x) => nodeOf(x).tipo === "tunnel-in")) {
      const x = contexto(id, k);
      const l = L(valueTypeOf(x.tOut(0)));
      c.push(...x.entrada(0), ins("local.set", l));
      valor.set(`${id}.y`, { local: l, clump: k });
    }
    // The selector: a Boolean or an integer as an i32, or a string by its handle.
    const sel = L("i32");
    let stringSelector = false;
    // An enum selector travels as its item index (U16) and names its frames by item (DT-049).
    let enumSelector: EnumType | null = null;
    // An error cluster selector keeps its code in `sel` and its status here.
    let errorSelector = false;
    const errorStatus = L("i32");
    // Lo que rompe la flecha de Run en LabVIEW: un selector numérico sin Default,
    // uno booleano sin sus dos marcos, o un valor en dos marcos.
    const nombre = s.label?.text ?? s.name;
    const vistos = new Set<string>();
    for (const m of marcos) {
      for (const v of m.valores ?? []) {
        const clave = JSON.stringify(v);
        if (vistos.has(clave)) errores.push({ nodo: sid, motivo: `In "${nombre}", the value ${clave} is in two frames.` });
        vistos.add(clave);
      }
    }
    for (const id of deAqui.filter((x) => nodeOf(x).tipo === "case-selector")) {
      const x = contexto(id, k);
      const t = x.tIn(0);
      // An error cluster selects by its status and code (DT-083): No Error when status is F, a warning
      // included, and otherwise the frame whose codes hold the code ("Error 7", "Error .." for any code).
      errorSelector = esError(t);
      if (esCluster(t) && !errorSelector) errores.push({ nodo: sid, motivo: `The selector of "${nombre}" is a cluster: only an error cluster can select a frame.` });
      if (errorSelector && marcos.some((m) => (m.valores ?? []).some((v) => !isErrorFrameValue(v)))) errores.push({ nodo: sid, motivo: "Case Structure: Selector values have wrong type" });
      if (errorSelector && !marcos.some((m) => m.default) && !coversEveryError(marcos)) errores.push({ nodo: sid, motivo: "Case Structure: No case for some selector values" });
      if (t === "boolean" && !(vistos.has("true") && vistos.has("false")) && !marcos.some((m) => m.default)) errores.push({ nodo: sid, motivo: `"${nombre}" needs a True frame and a False frame.` });
      if (t !== "boolean" && !errorSelector && !marcos.some((m) => m.default) && !(esEnum(t) && coversEveryItem(t, marcos))) errores.push({ nodo: sid, motivo: `"${nombre}" needs a Default frame: some selector values have no frame.` });
      if (t === "string" && marcos.some((m) => !m.default && !m.valores?.length)) errores.push({ nodo: sid, motivo: `In "${nombre}", a frame has no selector value.` });
      stringSelector = t === "string";
      enumSelector = esEnum(t) ? t : null;
      c.push(...x.entrada(0));
      if (errorSelector) {
        const cluster = L("i32");
        c.push(ins("local.tee", cluster), ins("i32.load", ERROR_FIELDS.status), ins("local.set", errorStatus), ins("local.get", cluster), ins("i32.load", ERROR_FIELDS.code));
      }
      else if (t !== "boolean" && !stringSelector && !esCluster(t)) c.push(...coercion(t, "i32"));
      c.push(ins("local.set", sel));
    }
    // A frame value that no longer names an item — a stale name left by deleting the item in
    // Edit Items — breaks the Case, as in LabVIEW; the wire stays whole (measured, DT-049).
    if (enumSelector) reportStaleEnumItems(enumSelector, marcos, errores, sid);
    // A frame value of another kind (a string, as a hand-written file carries) reached `valorI32` and died in the
    // encoder, NaN into BigInt (issue #12); it breaks the Case as a stale name does, with the same words.
    if (!stringSelector && !enumSelector && !errorSelector) reportWrongKindValues(marcos, errores, sid);
    // Its input tunnels show their values once the selector has arrived, as the frame starts (measured).
    for (const id of deAqui.filter((x) => nodeOf(x).tipo === "tunnel-in")) c.push(...borderHook(id, "y", tunnelLocal(id), k));
    c.push(...frameHook(sid, "start"));
    const salidas = deAqui.filter((x) => nodeOf(x).tipo === "case-tunnel-out").map((id) => {
      const x = contexto(id, k);
      const l = L(valueTypeOf(x.tOut(0)));
      c.push(...constantOf(x.tOut(0), 0), ins("local.set", l));
      return { id, l, x };
    });
    const marco = (m: number) => {
      emitirCuerpo(deAqui.filter((id) => nodeOf(id).marco === m), sid, k);
      for (const t of salidas) {
        if (!llegaA.has(`${t.id}.x-${m}`)) continue;
        c.push(...t.x.entrada(m), ins("local.set", t.l));
      }
    };
    // A string selector compares on the host: equal to a value, or min ≤ selector < max in a range.
    const compareSelectorTo = (text: string) => [ins("local.get", sel), ins("i32.const", cadena(text)), callRuntimeLibrary(s.config?.caseInsensitive ? "cmp_ci" : "cmp")];
    const stringCondition = (v: FrameValue): Instruction[] => {
      if (typeof v === "string") return [...compareSelectorTo(v), ins("i32.eqz")];
      const range = asRange(v) ?? {};
      const bounds: Instruction[][] = [];
      if (typeof range.min === "string") bounds.push([...compareSelectorTo(range.min), ins("i32.const", 0), ins("i32.ge_s")]);
      if (typeof range.max === "string") bounds.push([...compareSelectorTo(range.max), ins("i32.const", 0), ins("i32.lt_s")]);
      return bounds.length === 2 ? [...bounds.flat(), ins("i32.and")] : bounds.length ? bounds[0] : [ins("i32.const", 1)];
    };
    // An enum value is an item name: it selects by the item's index. A stale name (already
    // reported above) selects nothing.
    const enumIndex = (selector: EnumType, name: string | number | undefined): number | null => (name === undefined ? null : typeof name === "string" ? selector.enum.indexOf(name) : -1);
    const enumCondition = (selector: EnumType, v: FrameValue): Instruction[] => {
      if (typeof v === "string") {
        const i = enumIndex(selector, v) ?? -1;
        return i >= 0 ? [ins("local.get", sel), ins("i32.const", i), ins("i32.eq")] : [];
      }
      const range = asRange(v);
      if (range) {
        const lo = enumIndex(selector, range.min);
        const hi = enumIndex(selector, range.max);
        const partes: Instruction[][] = [];
        if (lo !== null && lo >= 0) partes.push([ins("local.get", sel), ins("i32.const", lo), ins("i32.ge_s")]);
        if (hi !== null && hi >= 0) partes.push([ins("local.get", sel), ins("i32.const", hi), ins("i32.le_s")]);
        return partes.length === 2 ? [...partes.flat(), ins("i32.and")] : partes.length ? partes[0] : [];
      }
      return [];
    };
    // An integer value or range over the code, held only when the status is T; No Error, only when it is F.
    // A value of the wrong kind contributes nothing: its error was reported above (issue #12).
    const errorCondition = (v: FrameValue): Instruction[] => {
      if (v && typeof v === "object" && "noError" in v) return [ins("local.get", errorStatus), ins("i32.eqz")];
      const range = asRange(v);
      const partes = range ? rangeCondition(sel, range) : isInteger(v) ? [[ins("local.get", sel), ins("i32.const", v), ins("i32.eq")]] : [];
      partes.push([ins("local.get", errorStatus), ins("i32.const", 0), ins("i32.ne")]);
      return [...partes.flat(), ...partes.slice(1).map(() => ins("i32.and"))];
    };
    const condicion = (valores: FrameValue[]) => {
      // Each value leaves one boolean on the stack, joined with or; a value that matches
      // nothing (a stale enum name) contributes none.
      const trozos = valores
        .map((v) => {
          if (stringSelector) return stringCondition(v);
          if (enumSelector) return enumCondition(enumSelector, v);
          if (errorSelector) return errorCondition(v);
          const range = asRange(v);
          if (range) {
            const partes = rangeCondition(sel, range);
            return [...partes.flat(), ...(partes.length === 2 ? [ins("i32.and")] : partes.length ? [] : [ins("i32.const", 1)])];
          }
          // A value of another kind contributes nothing: its error was reported above (issue #12).
          const i32Value = i32OfValue(v);
          return i32Value === null ? [] : [ins("local.get", sel), ins("i32.const", i32Value), ins("i32.eq")];
        })
        .filter((trozo) => trozo.length);
      const r = trozos.flatMap((trozo, j) => (j ? [...trozo, ins("i32.or")] : trozo));
      return r.length ? r : [ins("i32.const", 0)];
    };
    const conValores = marcos.map((m, i) => ({ m, i })).filter(({ m }) => m.valores?.length);
    const porDefecto = marcos.findIndex((m) => m.default);
    // if (marco 0) … else if (marco 1) … else (Default)
    for (const { m, i } of conValores) {
      // Un marco con valores que además es el Default: sus valores van al Default.
      if (i === porDefecto) continue;
      c.push(...condicion(m.valores ?? []), ins("if"));
      marco(i);
      c.push(ins("else"));
    }
    if (porDefecto >= 0) marco(porDefecto);
    for (const { i } of conValores) if (i !== porDefecto) c.push(ins("end"));
    c.push(...frameHook(sid, "end"));
    for (const t of salidas) {
      dejar(k, t.id, "y", t.l, wasmTypeOf(t.x.tOut(0)));
      c.push(...borderHook(t.id, "y", t.l, k));
    }
  }

  return { coversEveryItem, emitirCase };
}
