// Programming ▸ Dialog & User Interface ▸ Events (DT-185): the six functions, computed inside the module by the runtime library
// (native/solder-library/src/event_registration_exports.rs) on the Run's events. The outputs are left on the stack in the
// catalog's order.

import { USER_EVENT_TYPE_NUMBER, isControlReferenceSource, isSourcePort, isUserEventRefnum, sourcesOf } from "../../model/dynamic-events.ts";
import { EVENT_TYPE_ITEMS } from "../../model/event-structure.ts";
import { inMemory } from "../../model/types.ts";
import { flattenInto } from "../flat-values.ts";
import { i32Const, ins } from "../instructions.ts";
import { callRuntimeLibrary, callScheduler } from "../runtime-functions.ts";
import { carriedType, errorPlace, loadWord, word } from "./synchronization-emission.ts";
import type { RegisteredSource } from "../../model/types.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** How a source is in its row, a byte each (event_registration_exports.rs IS_ARRAY, IS_CONTROL). */
const SOURCE_SHAPE = { array: 1, control: 2 } as const;
/** The places of the inputs whose being wired matters: Register's refnum, and Flush's two. */
const REGISTRATION_INPUT = 0;
const INCLUDE_STATIC_INPUT = 1;
const EVENT_TYPE_INPUT = 2;
/** The cell of a row of Register For Events with nothing wired, and of a structure's record outside of any. */
const NONE = 0;
/** What Flush is given for an input that says nothing (event_registration_exports.rs NOTHING_WIRED, ANY_EVENT). */
const ANY = -1;
/** The place of User Event in LabVIEW's enumeration of types, whose events have another number in Type. */
const USER_EVENT_ITEM = EVENT_TYPE_ITEMS.indexOf("User Event");

/** Create User Event: inputs user event datatype, error in. */
function createUserEvent(node: NodeEmission): Instruction[] {
  const [refnum, errorOut] = [word(node), errorPlace(node)];
  return [...node.entrada(1), i32Const(refnum), i32Const(errorOut), callRuntimeLibrary("user_event_create"), ...loadWord(refnum), i32Const(errorOut)];
}

/** Generate User Event: inputs user event, event data, priority, error in. */
function generateUserEvent(node: NodeEmission): Instruction[] {
  const event = node.logicalTIn(0);
  const [data, errorOut] = [node.celda(), errorPlace(node)];
  return [
    ...flattenInto(carriedType(isUserEventRefnum(event) ? event.of : undefined, "a user event"), node.entrada(1), data, node.temporal),
    ...node.entrada(0), i32Const(data), ...node.entrada(2), callScheduler("reloj"), ...node.entrada(3), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("user_event_generate"),
    ...node.entrada(0), i32Const(errorOut),
  ];
}

/** Destroy User Event: inputs user event, error in. */
function destroyUserEvent(node: NodeEmission): Instruction[] {
  const errorOut = errorPlace(node);
  return [...node.entrada(0), ...node.entrada(1), i32Const(errorOut), callRuntimeLibrary("user_event_destroy"), i32Const(errorOut)];
}

const shapeOf = (source: RegisteredSource): number => (source.several ? SOURCE_SHAPE.array : 0) | (isControlReferenceSource(source) ? SOURCE_SHAPE.control : 0);

/** Register For Events: inputs event registration refnum, error in and a row for each source, left one after another in a list for the library. */
function registerForEvents(node: NodeEmission): Instruction[] {
  const [list, refnum, errorOut] = [node.celda(), word(node), errorPlace(node)];
  const sources = sourcesOf(node.logicalTOut(0));
  const rows = node.cat.puertos(node.nodo).in.map(({ name }, input) => ({ name, input })).filter(({ name }) => isSourcePort(name));
  const added = rows.flatMap(({ name, input }, row) => {
    const isWired = node.cableada(input);
    const cell = isWired ? node.celda() : NONE;
    const shapes = node.cadena(Uint8Array.from(sources.filter((source) => source.row === row).map(shapeOf)));
    return [
      ...(isWired ? flattenInto(inMemory(node.logicalTIn(input)), node.entrada(input), cell, node.temporal) : []),
      i32Const(list), i32Const(row === 0 ? 1 : 0), i32Const(cell), i32Const(shapes), callRuntimeLibrary("event_source_add"),
    ];
  });
  return [
    ...added,
    ...(node.cableada(REGISTRATION_INPUT) ? node.entrada(0) : [i32Const(NONE)]), i32Const(list), ...node.entrada(1), i32Const(refnum), i32Const(errorOut), callRuntimeLibrary("event_register"),
    ...loadWord(refnum), i32Const(errorOut),
  ];
}

/** Unregister For Events: inputs event registration refnum, error in. */
function unregisterForEvents(node: NodeEmission): Instruction[] {
  const errorOut = errorPlace(node);
  return [...node.entrada(0), ...node.entrada(1), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("event_unregister"), i32Const(errorOut)];
}

/** What Flush takes, as its two arguments: the number in Type of its events and the refnum of a user event, either of them ANY. */
function flushedEvents(node: NodeEmission): Instruction[] {
  if (!node.cableada(EVENT_TYPE_INPUT)) return [i32Const(ANY), i32Const(ANY)];
  if (isUserEventRefnum(node.logicalTIn(2))) return [i32Const(ANY), ...node.entrada(2)];
  const item = node.temporal("i32");
  return [i32Const(USER_EVENT_TYPE_NUMBER), ...node.entrada(2), ins("local.tee", item), ins("local.get", item), i32Const(USER_EVENT_ITEM), ins("i32.eq"), ins("select"), i32Const(ANY)];
}

/** Flush Event Queue: inputs event registration refnum, include static events?, event type or object, error in, oldest event time, keep most recent. */
function flushEventQueue(node: NodeEmission): Instruction[] {
  const [count, errorOut] = [word(node), errorPlace(node)];
  return [
    ...node.entrada(0), i32Const(node.eventStructureAround()), ...(node.cableada(INCLUDE_STATIC_INPUT) ? node.entrada(1) : [i32Const(ANY)]), ...flushedEvents(node),
    ...node.entrada(4), ...node.entrada(5), ...node.entrada(3), i32Const(count), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("event_flush"),
    ...node.entrada(0), ...loadWord(count), i32Const(errorOut),
  ];
}

/** The emitters of these functions, by block, for node-table.ts. */
export const DYNAMIC_EVENT_EMITTERS: Record<string, NodeEmitter> = {
  "create-user-event": createUserEvent,
  "generate-user-event": generateUserEvent,
  "destroy-user-event": destroyUserEvent,
  "register-for-events": registerForEvents,
  "unregister-for-events": unregisterForEvents,
  "flush-event-queue": flushEventQueue,
};
