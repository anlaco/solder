// User events and dynamic registration (DT-185): the types of their refnums, what each node gives for what is wired to it, and what
// an Event Structure's case reads of an event that came by a registration. Measured in LabVIEW 2026 Q3
// (labview-captures/reports/2027-01-01-dynamic-events.md). A pure module, shared by the editor, the compiler and the tests.
//
// A registration refnum carries its sources in its type, so an Event Structure knows what its cases can handle from the wire alone,
// through loops, clusters and subOVIs. A case names a source by its place in that list.

import { REGISTRATION_CLASS, USER_EVENT_CLASS, VARIANT, dimensionsOf, esArray, esCluster, esRefnum, iguales, strictRefnum } from "./types.ts";
import { isControlReference } from "./property-node.ts";
import type { DiagramNode, EventSource, HandledEvent } from "./graph-shapes.ts";
import type { DataType, RefnumType, RegisteredSource } from "./types.ts";

export const CREATE_USER_EVENT = "create-user-event";
export const REGISTER_FOR_EVENTS = "register-for-events";
/** The terminal of an Event Structure that a registration refnum is wired to, LabVIEW's left dynamic event terminal. */
export const EVENT_REGISTRATION_TERMINAL = "event-registration";
export const REGISTRATION_PORT = "registration";
/** What the name of a row of Register For Events begins with. */
const SOURCE_PORT_PREFIX = "event-source-";

export const USER_EVENT = "user-event";
/** What a user event's data node gives in Type: no place of the enumeration (measured). */
export const USER_EVENT_TYPE_NUMBER = 1000;
/** The row that gives the user event's own refnum. */
export const USER_EVENT_REFNUM_ITEM = "UsrEvtRef";
/** Before the name of a row that is an element of the user event's data: an element may be called as any other row, "Time" too. */
const DATA_ITEM_PREFIX = "data:";

export const userEventRefnum = (data: DataType, name: string): RefnumType => ({ ...strictRefnum(USER_EVENT_CLASS, data), name });
export const isUserEventRefnum = (type: unknown): type is RefnumType => esRefnum(type) && type.refnum === USER_EVENT_CLASS;
export const registrationRefnum = (sources: RegisteredSource[]): RefnumType => ({ refnum: REGISTRATION_CLASS, sources });
export const isRegistrationRefnum = (type: unknown): type is RefnumType => esRefnum(type) && type.refnum === REGISTRATION_CLASS;

/** The sources a registration refnum carries; none for any other type. */
export const sourcesOf = (type: DataType | undefined): RegisteredSource[] => (isRegistrationRefnum(type) ? type.sources ?? [] : []);

/** The place, in the registration, of the source a case's event comes from, or undefined for an event of the panel. */
export const dynamicSource = (source: EventSource | undefined): number | undefined => (typeof source === "object" && "dynamic" in source ? source.dynamic : undefined);

/** The source of `sources` that gives `event`, which a case handles; undefined when it is of the panel, or gone. */
export function registeredSource(event: HandledEvent, sources: readonly RegisteredSource[]): RegisteredSource | undefined {
  const place = dynamicSource(event.source);
  const source = place === undefined ? undefined : sources[place];
  return source?.event === event.event ? source : undefined;
}

/** The sources one row of Register For Events gives for what is wired to it; null for what raises no event. */
export function sourcesOfRow(row: number, wired: DataType, wireName: string, event: string): RegisteredSource[] | null {
  const sources: RegisteredSource[] = [];
  const addAll = (type: DataType, name: string, place: string): boolean => {
    const several = esArray(type);
    if (several && dimensionsOf(type) !== 1) return false;
    const one = several ? type.array : type;
    if (esCluster(one) && !several) return one.cluster.length > 0 && one.cluster.every((field) => addAll(field.type, `${place}.${field.name}`, `${place}.${field.name}`));
    if (isUserEventRefnum(one) && one.of !== undefined) sources.push({ row, event: USER_EVENT, name: several ? place : name || one.name || place, type: one, ...(several && { several }) });
    else if (isControlReference(one)) sources.push({ row, event, name: name || place, type: one, ...(several && { several }) });
    else return false;
    return true;
  };
  // An array's or a cluster's case is named by its row, "<#1>", "<#1.a>"; a user event's by the label of its data (measured).
  const isOneUserEvent = isUserEventRefnum(wired);
  return addAll(wired, isOneUserEvent ? wired.name ?? "" : wireName, `#${row + 1}`) ? sources : null;
}

/** What Register For Events takes and gives: of each row the type it expects, and of its refnum. */
export interface RegisterTypes {
  rows: (DataType | undefined)[];
  registration: RefnumType | undefined;
}

/**
 * The types of a Register For Events whose rows are wired with `wired` (and the names of those wires), and its refnum input with
 * `incoming`. A row with nothing wired keeps the source it had (measured), so its type is the incoming refnum's.
 */
export function registerTypes(node: DiagramNode, wired: (DataType | undefined)[], names: string[], incoming: DataType | undefined): RegisterTypes {
  const before = sourcesOf(incoming);
  const sources: RegisteredSource[] = [];
  const rows = wired.map((type, row) => {
    const given = type === undefined ? before.filter((source) => source.row === row) : sourcesOfRow(row, type, names[row], registeredEventOf(node, row));
    if (!given?.length) return undefined;
    sources.push(...given);
    return type ?? given[0].type;
  });
  return { rows, registration: rows.includes(undefined) ? undefined : registrationRefnum(sources) };
}

/** The event a row of Register For Events wired with a control's reference registers for. */
export const registeredEventOf = (node: DiagramNode, row: number): string => (node.config?.["source-events"] as string[] | undefined)?.[row] ?? "value-change";

export const sourcePort = (row: number): string => `${SOURCE_PORT_PREFIX}${row}`;
export const isSourcePort = (port: string): boolean => port.startsWith(SOURCE_PORT_PREFIX);

/** The rows of an event data node that are the data of the user event whose refnum is `type`, by their items: a cluster's elements, or the data whole (measured). */
function dataRows(type: DataType): Map<string, DataType> {
  const { of: data, name = "" } = type as RefnumType;
  if (data === undefined) return new Map();
  return new Map(esCluster(data) ? data.cluster.map((field): [string, DataType] => [`${DATA_ITEM_PREFIX}${field.name}`, field.type]) : [[`${DATA_ITEM_PREFIX}${name}`, data]]);
}

/** The name of the element a row shows, or undefined when it is not one of a user event's data. */
export const dataElementOf = (item: string): string | undefined => (item.startsWith(DATA_ITEM_PREFIX) ? item.slice(DATA_ITEM_PREFIX.length) : undefined);

/** The words a row shows. */
export const itemLabel = (item: string): string => dataElementOf(item) ?? item;

/**
 * What the user events `sources` of one case carry, by item: their refnum, and their data when all have the same, names too. That
 * several with other data give only what they share is unverified.
 */
export function userEventItems(sources: readonly RegisteredSource[]): Map<string, DataType> {
  const [first, ...rest] = sources;
  if (!first || sources.some((source) => source.event !== USER_EVENT)) return new Map();
  const alike = rest.every((source) => iguales(source.type, first.type));
  const rows = [...dataRows(first.type)];
  const sameRows = rest.every((source) => JSON.stringify([...dataRows(source.type).keys()]) === JSON.stringify(rows.map(([item]) => item)));
  return new Map([...(alike ? [[USER_EVENT_REFNUM_ITEM, first.type] as const] : []), ...(alike && sameRows ? rows : [])]);
}

/** Whether a source is a control, by its reference, and not a user event. */
export const isControlReferenceSource = (source: RegisteredSource): boolean => isControlReference(source.type);

/** The type of the value a registered control's event carries: its reference's, or a variant by one that does not say it (measured). */
export const valueTypeOfSource = (source: RegisteredSource): DataType => (source.type as RefnumType).of ?? VARIANT;
