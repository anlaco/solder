// Los tipos de dato y cómo se convierten entre sí (spec/03-static-semantics.md
// §3 y DT-038).
//
// Módulo puro: sin DOM. Lo usan el modelo del grafo, la vista y los tests.
//
// Un tipo es una cadena si es escalar y un objeto si es compuesto:
// "i32", "number", { "array": "sgl" }, { "array": "sgl", "dims": 2 },
// { "enum": ["a", "b"] }. `number` es el
// DBL de LabVIEW, el f64: se conserva el nombre que ya usaban el esquema y el
// corpus.

import { daqNameConversion, daqNameInMemory, daqNameText, isDaqName } from "./daq-name.ts";
import { oviServerTypeName } from "./ovi-server-reference.ts";
import { isIntegerText, isWideInteger, toWideInteger } from "./wide-integers.ts";
import type { DaqNameType } from "./daq-name.ts";
import type { WideInteger } from "./wide-integers.ts";
import type { Value } from "./graph-shapes.ts";

/** Las representaciones numéricas de LabVIEW que tiene Solder. */
export const NUMERICOS = {
  i8: { bits: 8, entero: true, signo: true, abrev: "I8" },
  i16: { bits: 16, entero: true, signo: true, abrev: "I16" },
  i32: { bits: 32, entero: true, signo: true, abrev: "I32" },
  i64: { bits: 64, entero: true, signo: true, abrev: "I64" },
  u8: { bits: 8, entero: true, signo: false, abrev: "U8" },
  u16: { bits: 16, entero: true, signo: false, abrev: "U16" },
  u32: { bits: 32, entero: true, signo: false, abrev: "U32" },
  u64: { bits: 64, entero: true, signo: false, abrev: "U64" },
  sgl: { bits: 32, entero: false, signo: true, abrev: "SGL" },
  number: { bits: 64, entero: false, signo: true, abrev: "DBL" },
} as const;

/** A numeric representation's name: `number` is DBL. */
export type NumericType = keyof typeof NUMERICOS;

/** How many bits a representation has, whether it is an integer, whether it is signed, LabVIEW's abbreviation. */
export interface NumericInfo {
  bits: number;
  entero: boolean;
  signo: boolean;
  abrev: string;
}

/**
 * The scalar types: the numerics, and the types of their own (DT-060's void element, DT-066, DT-067, the TCP
 * connection); every other type is an object.
 */
export type ScalarType = NumericType | "boolean" | "string" | typeof VOID | typeof PATH | typeof TIME_STAMP | typeof VISA_RESOURCE | typeof FILE_REFNUM | typeof VARIANT | "tcp-connection";

/** An array: its element, never an array (LabVIEW has none of arrays), and its dimension count, left out for one (DT-044). */
export interface ArrayType {
  array: ElementType;
  dims?: number;
}

/** What an array holds: any type but an array. */
export type ElementType = Exclude<DataType, ArrayType>;

/** An enum (DT-049): its items, in order; its value is an item's index. */
export interface EnumType {
  enum: string[];
}

/** An element of a cluster: its name, its label's text, and its type. */
export interface ClusterField {
  name: string;
  type: DataType;
}

/** A cluster (DT-043, DT-095): its elements in cluster order. */
export interface ClusterType {
  cluster: ClusterField[];
}

/** A refnum of a class of LabVIEW's hierarchy (DT-072 §2), strict when it carries the data type `of` (DT-130 for queues). */
export interface RefnumType {
  refnum: string;
  of?: DataType;
  /** A strict OVI reference's (DT-181): the connector of the OVIs it can name. */
  connector?: ConnectorOfType;
  /** A user event's (DT-185): the label of its data, which names the event and is no part of whether two are of one type. */
  name?: string;
  /** An event registration's (DT-185): what it was registered for, in the order of Register For Events. */
  sources?: RegisteredSource[];
}

/** A source of an event registration (DT-185): one thing wired to Register For Events, or an element of the cluster wired there. */
export interface RegisteredSource {
  /** The row of Register For Events it came by. */
  row: number;
  /** The event it gives, by its name in Solder. */
  event: string;
  /** What a case of it is called. */
  name: string;
  /** The refnum of the user event or of the control. */
  type: DataType;
  /** An array of them, all of which one case handles. */
  several?: true;
}

/** The connector a strict OVI reference carries: its pattern and what is on each of its terminals. */
export interface ConnectorOfType {
  pattern?: number;
  terminals: ConnectorTerminalOfType[];
}

export interface ConnectorTerminalOfType {
  name: string;
  label: string;
  dir: "in" | "out";
  cell?: number;
  type: DataType;
  connection?: "required" | "recommended" | "optional";
}

/** A set (DT-179): elements of one type, in order and none twice. */
export interface SetType {
  set: DataType;
}

/** A map (DT-179): keys of one type, as a set's elements, with a value of another under each. */
export interface MapType {
  map: { key: DataType; value: DataType };
}

/** A type: what a wire carries and a terminal takes (spec/03 §3). */
export type DataType = ScalarType | ArrayType | EnumType | ClusterType | RefnumType | DaqNameType | SetType | MapType;

export const DBL: NumericType = "number";

export const esEnum = (t: unknown): t is EnumType => !!t && typeof t === "object" && Array.isArray((t as Partial<EnumType>).enum);
export const esArray = (t: unknown): t is ArrayType => !!t && typeof t === "object" && "array" in t;
/**
 * How many dimensions an array has (DT-044). As in LabVIEW's type descriptor,
 * an array is its element type plus a dimension count; `dims` is left out for
 * one dimension. The element is never an array: LabVIEW has no arrays of arrays.
 */
export const dimensionsOf = (t: unknown): number => (esArray(t) ? t.dims ?? 1 : 0);

/**
 * The array whose elements are `element`. An array of arrays does not exist in
 * LabVIEW, so an array element adds dimensions instead (what an indexed output
 * tunnel does with the rows it receives).
 */
export function arrayOf(element: DataType, addedDimensions = 1): ArrayType {
  const elementType = esArray(element) ? element.array : element;
  const dims = dimensionsOf(element) + addedDimensions;
  return dims === 1 ? { array: elementType } : { array: elementType, dims };
}

/** What one index takes out of an array: a 2D gives a 1D row, a 1D gives its element. */
export const withoutOneDimension = (t: ArrayType): DataType => (dimensionsOf(t) > 1 ? arrayOf(t.array, dimensionsOf(t) - 1) : t.array);

/**
 * The element of an array that has none yet (DT-060): a new Array or Array
 * Constant is `{ array: "void" }` until an element is dropped inside, as in
 * LabVIEW, where its type reads "1D array of void".
 */
export const VOID = "void";

export const isSet = (t: unknown): t is SetType => !!t && typeof t === "object" && "set" in t;
export const isMap = (t: unknown): t is MapType => !!t && typeof t === "object" && "map" in t;
/** Is this a set or a map: a collection, as LabVIEW calls both? */
export const isCollection = (t: unknown): t is SetType | MapType => isSet(t) || isMap(t);

/** The types inside a collection: a set's element, or a map's key and value. */
export const typesInCollection = (t: SetType | MapType): DataType[] => (isSet(t) ? [t.set] : [t.map.key, t.map.value]);

/** The type of what an indexed tunnel takes out of a collection at each turn (measured, DT-179): a set's element, or a cluster of a map's key and value. */
export const itemOfCollection = (t: SetType | MapType): DataType => (isSet(t) ? t.set : { cluster: [{ name: "key", type: t.map.key }, { name: "value", type: t.map.value }] });

/** Is this an array with no element type yet? */
export const isUndefinedArray = (t: unknown): boolean => esArray(t) && t.array === VOID;

/** Does this type carry an undefined array anywhere (in a cluster field, too)? */
export const carriesUndefinedArray = (t: unknown): boolean => isUndefinedArray(t) || (esCluster(t) && t.cluster.some((field) => carriesUndefinedArray(field.type))) || (isCollection(t) && typesInCollection(t).some((type) => type === VOID || carriesUndefinedArray(type)));

export const esCluster = (t: unknown): t is ClusterType => !!t && typeof t === "object" && Array.isArray((t as Partial<ClusterType>).cluster);

/** A refnum of a class of LabVIEW's hierarchy, `{ refnum: "Numeric" }` (DT-072 §2): a control reference. */
export const esRefnum = (t: unknown): t is RefnumType => !!t && typeof t === "object" && typeof (t as Partial<RefnumType>).refnum === "string";

/**
 * A strict refnum: a control reference's class with the data type of the control it points at, `{ refnum: "Numeric",
 * of: "i32" }`, as LabVIEW's "DigNum (strict)". It carries Value's type along wires, tunnels and reference outs to any
 * Property Node it reaches (DT-072, amendment of 2026-11-03). With no data type known, it is the class alone.
 */
export const strictRefnum = (className: string, dataType?: DataType): RefnumType => ({ refnum: className, ...(dataType !== undefined && { of: dataType }) });

/**
 * A queue refnum (DT-130): a strict refnum of class "Queue" whose data type is its element's, so two queues of different
 * elements are different types (measured: "Wired refnums are of different types", reports/2026-12-10-queue-terminals.md).
 */
export const QUEUE_CLASS = "Queue";
export const queueRefnum = (elementType: DataType): RefnumType => strictRefnum(QUEUE_CLASS, elementType);
export const isQueueRefnum = (t: unknown): t is RefnumType => esRefnum(t) && t.refnum === QUEUE_CLASS;

/** A notifier refnum (DT-170): as a queue's, with the data type of its notification. */
export const NOTIFIER_CLASS = "Notifier";
export const notifierRefnum = (notificationType: DataType): RefnumType => strictRefnum(NOTIFIER_CLASS, notificationType);
/** An occurrence's refnum (DT-170), which carries no data. */
export const OCCURRENCE_CLASS = "Occurrence";
const SYNCHRONIZATION_CLASSES = new Set([QUEUE_CLASS, NOTIFIER_CLASS, OCCURRENCE_CLASS]);
/** The refnums of user events and of what is registered for (DT-185). */
export const USER_EVENT_CLASS = "User Event";
export const REGISTRATION_CLASS = "Event Registration";
/** A refnum of what the clumps of a Run wait on: a queue, a notifier or an occurrence. */
export const isSynchronizationRefnum = (t: unknown): t is RefnumType => esRefnum(t) && SYNCHRONIZATION_CLASSES.has(t.refnum);
export const isNotifierRefnum = (t: unknown): t is RefnumType => esRefnum(t) && t.refnum === NOTIFIER_CLASS;

/**
 * El cluster de error de LabVIEW (DT-043): status, code y source, en ese orden.
 * En el catálogo, un puerto de tipo `"error"` es este cluster.
 */
export const ERROR: Readonly<ClusterType> = Object.freeze<ClusterType>({ cluster: [{ name: "status", type: "boolean" }, { name: "code", type: "i32" }, { name: "source", type: "string" }] });
export const esError = (t: unknown): t is ClusterType => esCluster(t) && JSON.stringify(t) === JSON.stringify(ERROR);

/**
 * LabVIEW's VISA resource name (DT-066): a scalar type of its own on wires, terminals and in the `.ovi`.
 * It carries the resource string and the session VISA Open gave it (measured over ActiveX as the pair
 * `[name, refnum]`, labview-captures/reports/2026-10-25-visa-read-socket.md).
 */
export const VISA_RESOURCE = "visa-resource";

/** How a VISA resource name lives in memory: its two parts, laid out as a cluster (DT-066). */
export const VISA_RESOURCE_LAYOUT: Readonly<ClusterType> = Object.freeze<ClusterType>({ cluster: [{ name: "resource name", type: "string" }, { name: "session", type: "u32" }] });

/**
 * LabVIEW's path (DT-067): a scalar type of its own that never coerces to or from a string (measured: the
 * wire breaks). Its value is a kind and components (core/model/paths.ts).
 */
export const PATH = "path";

/** A moment (DT-097): on a wire a type of its own, and in memory whole seconds since 1904-01-01 UTC and a fraction in units of 2^-64 s. */
export const TIME_STAMP = "timestamp";
export const TIME_STAMP_LAYOUT: Readonly<ClusterType> = Object.freeze<ClusterType>({ cluster: [{ name: "seconds", type: "i64" }, { name: "fraction", type: "u64" }] });

/**
 * LabVIEW's variant (DT-147): a value of any type together with its type and its attributes. Every type but itself
 * coerces to it, and nothing coerces from it: Variant To Data gives the data back.
 */
export const VARIANT = "variant";

/** Does a value of this type hold a variant, itself or inside? */
export const holdsVariant = (t: DataType): boolean => t === VARIANT || (esArray(t) && holdsVariant(t.array)) || (esCluster(t) && t.cluster.some((field) => holdsVariant(field.type))) || (isCollection(t) && typesInCollection(t).some(holdsVariant));

/**
 * LabVIEW's file refnum (DT-067 §5): a scalar type of its own, laid out as a U32 that names an open file in
 * `solder-io`; 0 is Not A Refnum. It never coerces to or from a number.
 */
export const FILE_REFNUM = "file-refnum";

/**
 * A type as the compiler lays it out in memory: a VISA resource name becomes its cluster, a path one
 * handle like a string's, whose block holds its kind and components (DT-067 §1), and a file refnum or a control
 * reference its U32, inside arrays and clusters too; every other type is itself, a variant among them: a cell with the
 * address of a counted body (DT-147, amendment of 2026-12-23). So is a collection, whatever is inside, which only the runtime
 * library lays out, and by its types in the diagram: a path is not placed as a string (DT-179).
 */
export function inMemory(t: DataType): DataType;
/** A terminal whose type is not known yet (an unwired chart's) stays unknown. */
export function inMemory(t: DataType | undefined): DataType | undefined;
export function inMemory(t: DataType | undefined): DataType | undefined {
  if (t === undefined) return undefined;
  if (t === VISA_RESOURCE) return VISA_RESOURCE_LAYOUT;
  if (isDaqName(t)) return daqNameInMemory(t);
  if (t === PATH) return "string";
  if (t === TIME_STAMP) return TIME_STAMP_LAYOUT;
  if (t === FILE_REFNUM || esRefnum(t)) return "u32";
  // An element's layout is never an array: only an array's is.
  if (esArray(t)) return { ...t, array: inMemory(t.array) as ElementType };
  if (esCluster(t)) return { ...t, cluster: t.cluster.map((field) => ({ ...field, type: inMemory(field.type) })) };
  return t;
}

/** Un enum es, para convertir, un entero sin signo de 16 bits, como en LabVIEW. */
export function representacion(t: NumericType | EnumType): NumericType;
export function representacion(t: DataType): DataType;
export function representacion(t: DataType | undefined): DataType | undefined;
export function representacion(t: DataType | undefined): DataType | undefined {
  return esEnum(t) ? "u16" : t;
}

/** ¿Es un escalar numérico, contando los enums? */
export const esNumerico = (t: unknown): t is NumericType | EnumType => (typeof t === "string" && t in NUMERICOS) || esEnum(t);

export const esEntero = (t: unknown): boolean => esNumerico(t) && NUMERICOS[representacion(t)].entero;

/** La representación que nombra una abreviatura de LabVIEW, en minúsculas: `dbl` → `number`, `i32` → `i32`. */
export const POR_ABREVIATURA = Object.fromEntries(Object.entries(NUMERICOS).map(([t, r]) => [r.abrev.toLowerCase(), t])) as Record<string, NumericType>;

/**
 * El tipo común de dos numéricos, el que toma una función que espera sus
 * entradas del mismo tipo. Regla de NI («Numeric Conversion»): gana la
 * representación con más bits y, con los mismos bits, la sin signo. Además, y
 * como hace LabVIEW, un número de coma flotante gana a un entero: I64 + DBL da
 * DBL, e I32 + SGL da SGL. Un enum cuenta como U16.
 */
export function comun(a: NumericType | EnumType, b: NumericType | EnumType): NumericType | EnumType {
  if (iguales(a, b)) return a;
  const [ra, rb] = [representacion(a), representacion(b)];
  const [na, nb]: NumericInfo[] = [NUMERICOS[ra], NUMERICOS[rb]];
  if (na.entero !== nb.entero) return na.entero ? rb : ra;
  if (na.bits !== nb.bits) return na.bits > nb.bits ? ra : rb;
  if (na.signo !== nb.signo) return na.signo ? rb : ra;
  return ra;
}

/**
 * Whether two types are one for a wire (spec/03 §3.4). The names of a cluster's elements do not count, only their types and
 * their order: LabVIEW wires clusters of other names whole (measured, DT-096 §1). An enum's items do.
 */
export function iguales(a: DataType | undefined, b: DataType | undefined): boolean {
  if (typeof a === "string" || typeof b === "string") return a === b;
  if (esArray(a) && esArray(b)) return dimensionsOf(a) === dimensionsOf(b) && iguales(a.array, b.array);
  if (esCluster(a) && esCluster(b)) return a.cluster.length === b.cluster.length && a.cluster.every((field, index) => iguales(field.type, b.cluster[index].type));
  if (esEnum(a) && esEnum(b)) return a.enum.length === b.enum.length && a.enum.every((x, i) => x === b.enum[i]);
  if (isSet(a) && isSet(b)) return iguales(a.set, b.set);
  if (isMap(a) && isMap(b)) return iguales(a.map.key, b.map.key) && iguales(a.map.value, b.map.value);
  // Two strict refnums are one type when their class and their data type are (measured: a DBL numeric's refnum wired
  // to an I32's breaks, "Class conflict", reports/2026-11-03-control-reference-subvi.md Q3).
  if (esRefnum(a) && esRefnum(b)) return a.refnum === b.refnum && (a.of === undefined) === (b.of === undefined) && (a.of === undefined || iguales(a.of, b.of)) && sameConnector(a.connector, b.connector) && sameSources(a.sources, b.sources);
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Whether two registrations are of one type: their sources', one by one (measured: another label is accepted, another data type breaks). */
function sameSources(one: RegisteredSource[] | undefined, other: RegisteredSource[] | undefined): boolean {
  if (!one || !other) return one === other;
  return one.length === other.length && one.every((source, index) => source.row === other[index].row && source.event === other[index].event && iguales(source.type, other[index].type));
}

/** Whether two strict OVI references name OVIs of one connector: the pattern, and the direction, place and type of each terminal; never their labels. */
function sameConnector(one: ConnectorOfType | undefined, other: ConnectorOfType | undefined): boolean {
  if (!one || !other) return one === other;
  return one.pattern === other.pattern && one.terminals.length === other.terminals.length
    && one.terminals.every((terminal, index) => terminal.dir === other.terminals[index].dir && terminal.cell === other.terminals[index].cell && iguales(terminal.type, other.terminals[index].type));
}

/** The type with no names for its elements: the same for every type `iguales` takes for one. */
export function withoutElementNames(type: DataType): DataType {
  if (esArray(type)) return { ...type, array: withoutElementNames(type.array) as ElementType };
  if (esCluster(type)) return { cluster: type.cluster.map((field) => ({ name: "", type: withoutElementNames(field.type) })) };
  if (isSet(type)) return { set: withoutElementNames(type.set) };
  if (esRefnum(type) && type.connector) return { ...type, connector: { ...type.connector, terminals: type.connector.terminals.map(({ dir, cell, type: carried }) => ({ name: "", label: "", dir, cell, type: withoutElementNames(carried) })) } };
  if (esRefnum(type) && type.sources) return { ...type, sources: type.sources.map((source) => ({ ...source, name: "", type: withoutElementNames(source.type) })) };
  if (esRefnum(type) && type.refnum === USER_EVENT_CLASS && type.of !== undefined) return { refnum: type.refnum, of: withoutElementNames(type.of) };
  if (isMap(type)) return { map: { key: withoutElementNames(type.map.key), value: withoutElementNames(type.map.value) } };
  return type;
}

/** Whether two types are the same down to the names of their elements: for who shows or looks for those names, never for whether a wire is whole. */
export const areSameWithNames = (one: DataType | undefined, other: DataType | undefined): boolean => JSON.stringify(one) === JSON.stringify(other);

/**
 * ¿Puede un cable llevar un valor de `desde` a un terminal de tipo `hacia`?
 * `"igual"` si los tipos coinciden; `"coercion"` si LabVIEW lo convierte, y
 * entonces el terminal lleva un punto de coerción; `null` si no se puede.
 * Entre numéricos siempre se puede, también de array a array.
 */
export function conversion(desde: DataType, hacia: DataType): Conversion {
  if (iguales(desde, hacia)) return "igual";
  if (hacia === VARIANT) return "coercion";
  // A strict OVI reference goes where one that is not strict does, never the reverse (measured for the reverse; whether LabVIEW draws a dot is not).
  if (esRefnum(desde) && esRefnum(hacia) && desde.refnum === hacia.refnum && desde.connector && !hacia.connector) return "coercion";
  if (esNumerico(desde) && esNumerico(hacia)) return "coercion";
  // An array wired into one of variants breaks. In LabVIEW, Insert Into Array and Replace Array Subset convert it element by
  // element (measured, 2026-12-23-variant-structures-and-nodes.md §3); a plain wire is not measured.
  if (esArray(hacia) && hacia.array === VARIANT) return null;
  if (esArray(desde) && esArray(hacia)) return dimensionsOf(desde) === dimensionsOf(hacia) && conversion(desde.array, hacia.array) ? "coercion" : null;
  return daqNameConversion(desde, hacia);
}

/** Whether a wire's value goes into a terminal as it is, with a coercion dot, or not at all. */
export type Conversion = "igual" | "coercion" | null;

/** How a type is named when explaining a broken wire: "DBL", "array of I32", "2D array of DBL". */
export function nombre(t: DataType | undefined): string {
  if (esEnum(t)) return "enum";
  if (t === VISA_RESOURCE) return "VISA resource name";
  if (isDaqName(t)) return daqNameText(t);
  if (t === PATH) return "path";
  if (t === TIME_STAMP) return "time stamp";
  // Unverified: the name LabVIEW gives this type in a broken wire's explanation.
  if (t === FILE_REFNUM) return "file refnum";
  // A VI Server reference is named as LabVIEW's Context Help names its wire (measured, DT-090); the rest unverified.
  // A queue's wire is "Queue Refnum" in Context Help, its element's type on the line below (measured, DT-130).
  if (isQueueRefnum(t)) return "Queue Refnum";
  // As the queue's, and an occurrence's in small letters (measured, reports/2026-12-27-synchronization-look.md §6).
  if (isNotifierRefnum(t)) return "Notifier Refnum";
  if (esRefnum(t) && t.refnum === OCCURRENCE_CLASS) return "occurrence";
  if (esRefnum(t) && t.refnum === USER_EVENT_CLASS) return "User Event Refnum";
  if (esRefnum(t) && t.refnum === REGISTRATION_CLASS) return "Event Registration Refnum";
  // As LabVIEW's Context Help names its wire (measured, DT-181).
  if (esRefnum(t) && t.connector) return "Strictly typed OVI Reference";
  if (esRefnum(t)) return oviServerTypeName(t.refnum) ?? `${t.refnum} refnum`;
  // Unverified: LabVIEW's words for these two in a broken wire's explanation.
  if (isSet(t)) return `set of ${nombre(t.set)}`;
  if (isMap(t)) return `map of ${nombre(t.map.key)} to ${nombre(t.map.value)}`;
  if (esArray(t)) return `${dimensionsOf(t) > 1 ? `${dimensionsOf(t)}D ` : ""}array of ${nombre(t.array)}`;
  if (typeof t === "string") return (NUMERICOS as Partial<Record<string, NumericInfo>>)[t]?.abrev ?? t;
  if (t && typeof t === "object" && "cluster" in t) return "cluster";
  return String(t);
}

/** How a wire of a type is drawn: its colour and dimension, and whether it is a squiggle, an error's, a cluster's or dashed. */
export interface WireLook {
  color: string;
  dimension: number;
  squiggle?: boolean;
  error?: boolean;
  cluster?: boolean;
  dashed?: boolean;
  /** Its inner rows alternate its colour and white, pixel by pixel (a variant's). */
  checkered?: boolean;
  /** Its inner row is white with one pixel of its colour every four (a time stamp's, measured in reports/2026-12-25-time-and-compare.md §2). */
  speckled?: boolean;
  /** Its rows are a pattern of 8 px in its colour (a map's or a set's, measured in reports/2026-12-31-collections-look.md §3). */
  collection?: boolean;
  /** Its inner row alternates two pixels of its colour and two white (an event registration's, measured in reports/2027-01-01-dynamic-events-look.md §3). */
  striped?: boolean;
  /** What a queue, a notifier or a user event carries: its wire goes inside the refnum's (measured, reports/2026-12-27-synchronization-look.md §5, 2027-01-01-dynamic-events-look.md §3). */
  carried?: DataType;
}

/**
 * Cómo se pinta un cable de ese tipo (spec/06-visual.md §4): el color es la
 * familia —naranja la coma flotante, azul los enteros y los enums, verde los
 * booleanos, rosa las cadenas— y el grosor, la dimensión.
 */
export function aspecto(t: DataType): WireLook {
  // A VISA resource name: purple, 2 px, drawn as a squiggle (measured, labview-captures/reports/2026-10-26-visa-resource-name-look.md Q2).
  if (t === VISA_RESOURCE) return { color: COLORES.visa, dimension: 0, squiggle: true };
  // Every kind of DAQ name: the same purple and the same two-row zigzag (measured, reports/2026-11-06-daqmx-types.md).
  if (isDaqName(t)) return { color: COLORES.visa, dimension: 0, squiggle: true };
  // El cluster de error: oliva, con trazos amarillos y negros (docs/reference/labview-errors.md §1).
  if (esError(t)) return { color: COLORES.error, dimension: 0, error: true };
  // A user's cluster: 3 px, brown when it holds only numbers (or nothing) and magenta when mixed (measured, DT-095).
  if (esCluster(t)) return { color: clusterColor(t), dimension: 0, cluster: true };
  if ((isQueueRefnum(t) || isNotifierRefnum(t) || (esRefnum(t) && t.refnum === USER_EVENT_CLASS)) && t.of !== undefined) return { color: COLORES.path, dimension: 0, carried: t.of };
  if (esRefnum(t) && t.refnum === REGISTRATION_CLASS) return { color: COLORES.path, dimension: 0, striped: true };
  const dimension = dimensionsOf(t);
  const base = esArray(t) ? aspecto(t.array).color : colorEscalar(t);
  // A path, alone or in an array, is dashed three on and one off in its colour (measured, reports/2026-10-26-path-type.md §2).
  // A variant, alone or in an array: checkered inside (measured, reports/2026-12-24-variant-look-diagram.md Q4).
  return { color: base, dimension, ...(isPathOrArrayOfPaths(t) ? { dashed: true } : {}), ...(isVariantOrArrayOfVariants(t) ? { checkered: true } : {}), ...(isTimeStampOrArrayOfThem(t) ? { speckled: true } : {}), ...(isCollectionOrArrayOfThem(t) ? { collection: true } : {}) };
}

/** Is this type a map or a set, or an array of them? */
const isCollectionOrArrayOfThem = (t: DataType): boolean => (esArray(t) ? isCollectionOrArrayOfThem(t.array) : isCollection(t));

/** Is this type a variant, or an array whose elements are variants? */
const isVariantOrArrayOfVariants = (t: DataType): boolean => (esArray(t) ? isVariantOrArrayOfVariants(t.array) : t === VARIANT);

/** Is this type a time stamp, or an array whose elements are? */
const isTimeStampOrArrayOfThem = (t: DataType): boolean => (esArray(t) ? isTimeStampOrArrayOfThem(t.array) : t === TIME_STAMP);

/** Is this type a path, or an array whose elements are paths? */
function isPathOrArrayOfPaths(t: DataType): boolean {
  return esArray(t) ? isPathOrArrayOfPaths(t.array) : t === PATH;
}

/**
 * The colors of each type family. DBL orange is #ff7f00, measured at 1:1 in
 * LabVIEW 2026 Q3 on wires, constants and connector cells
 * (labview-captures/array-2d/wire-2d-dbl.png, subvi/connector-assigned-zoom8x.png);
 * the #fb7c00 read before from compressed videos was off. I32 is pure blue.
 * The palette icons use another orange (#ff6633), which is their own. Boolean
 * #007f00 and string #ff00ff are measured at 1:1 on wires and on the names of an
 * Unbundle By Name (labview-captures/reports/2026-10-15-unbundle-by-name.md Q1, Q7).
 */
export const COLORES = {
  flotante: "#ff7f00",
  entero: "#0000ff",
  booleano: "#007f00",
  cadena: "#ff00ff",
  otro: "#7f3f00",
  /** El borde de un cable de error y de su terminal y su constante: #7f7f00, medido en LabVIEW 2026 Q3. */
  error: "#7f7f00",
  /** The wire, terminals and constant of a VISA resource name and of every DAQ name: #7f007f, measured in LabVIEW 2026 Q3 (reports/2026-10-26-visa-resource-name-look.md Q1-Q3, 2026-11-06-daqmx-types.md). */
  visa: "#7f007f",
  /** The wire, terminals and constants of a path: teal #007f7f, measured in LabVIEW 2026 Q3 (reports/2026-10-26-path-type.md §2). */
  path: "#007f7f",
  /** The wire, terminals and constant of a time stamp: #990000, measured in LabVIEW 2026 Q3 for Linux (reports/2026-12-25-time-and-compare.md §2). */
  timeStamp: "#990000",
  /** The wire, terminals and constant of a variant: #7f007f, measured in LabVIEW 2026 Q3 (reports/2026-12-24-variant-look-diagram.md Q4-Q6). */
  variant: "#7f007f",
  /** The wire, terminals and constant of a cluster that holds only numbers, or nothing: brown #993300, measured in LabVIEW 2026 Q3 (reports/2026-11-16-cluster-diagram.md Q1, Q6). */
  cluster: "#993300",
  /** The same, for a cluster of mixed kinds: magenta #ff00ff (reports/2026-11-16-cluster-panel.md §5). */
  clusterMixed: "#ff00ff",
};

/** The colour of a cluster's wire, terminal and constant: brown if every element is numeric (an empty one too), magenta otherwise. */
export const clusterColor = (t: ClusterType): string => (t.cluster.every((field) => esNumerico(field.type)) ? COLORES.cluster : COLORES.clusterMixed);

function colorEscalar(t: DataType): string {
  if (esNumerico(t)) return esEntero(t) ? COLORES.entero : COLORES.flotante;
  if (t === "boolean") return COLORES.booleano;
  if (t === "string") return COLORES.cadena;
  if (t === VISA_RESOURCE || isDaqName(t)) return COLORES.visa;
  if (t === PATH) return COLORES.path;
  if (t === VARIANT) return COLORES.variant;
  if (t === TIME_STAMP) return COLORES.timeStamp;
  // A file refnum is the path's teal, solid where the path is dashed (measured, reports/2026-10-28-file-nodes-look.md §2-3).
  if (t === FILE_REFNUM) return COLORES.path;
  // A control reference's wire is the same teal, 1 px and solid (measured, reports/2026-11-03-control-references.md Q2).
  if (esRefnum(t)) return COLORES.path;
  // A set has its element's colour and a map its value's (measured, reports/2026-12-31-collections-look.md §3).
  if (isSet(t)) return aspecto(t.set).color;
  if (isMap(t)) return aspecto(t.map.value).color;
  return COLORES.otro;
}

const RANGOS: Record<string, [number, number]> = {
  i8: [-128, 127], i16: [-32768, 32767], i32: [-2147483648, 2147483647], i64: [-(2 ** 63), 2 ** 63 - 1],
  u8: [0, 255], u16: [0, 65535], u32: [0, 4294967295], u64: [0, 2 ** 64 - 1],
};

/**
 * Los límites de una representación, los que da Range Limits For Type: los de un
 * entero, de 0 al último valor de un enum, y ±Inf para la coma flotante (un
 * DBL da +Inf, comprobado en LabVIEW 2026 Q3; el mínimo y el SGL, por simetría).
 * Los enteros van como BigInt: I64 y U64 no caben en un número.
 */
export function limites(t: DataType): { min: bigint | number; max: bigint | number } {
  if (esEnum(t)) return { min: 0n, max: BigInt(Math.max(0, t.enum.length - 1)) };
  if (esEntero(t)) {
    const integerRanges: Record<string, [bigint, bigint]> = { i8: [-128n, 127n], i16: [-32768n, 32767n], i32: [-(2n ** 31n), 2n ** 31n - 1n], i64: [-(2n ** 63n), 2n ** 63n - 1n], u8: [0n, 255n], u16: [0n, 65535n], u32: [0n, 2n ** 32n - 1n], u64: [0n, 2n ** 64n - 1n] };
    const [min, max] = integerRanges[t as string];
    return { min, max };
  }
  return { min: -Infinity, max: Infinity };
}

/** Redondea al entero más cercano y, en un empate, al par: 2,5 → 2 y 3,5 → 4, como LabVIEW (comprobado en 2026 Q3). */
const alPar = (x: number): number => {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
};

/**
 * El valor de una constante o de un control al cambiarle la representación: un
 * entero se redondea al más cercano y se satura en su rango, un SGL pierde la
 * precisión que no cabe en 32 bits. 3,7 pasa a 4 en una I32; 300 pasa a 255 en
 * una U8 (la saturación entre enteros está sin comprobar en LabVIEW).
 */
export function convertirValor(valor: Value, tipo: DataType): number | bigint {
  if (isWideInteger(representacion(tipo))) return toWideInteger(valor, representacion(tipo) as WideInteger, alPar);
  const v = Number(valor);
  if (esEntero(tipo)) {
    if (Number.isNaN(v)) return 0;
    const [min, max] = RANGOS[representacion(tipo) as NumericType];
    return Math.min(max, Math.max(min, alPar(v))) || 0;
  }
  return tipo === "sgl" ? Math.fround(v) : v;
}

/**
 * The significant digits of LabVIEW's default display format ("Automatic formatting", trailing
 * zeros hidden): 13 on a block diagram constant, 6 on a front panel control or indicator
 * (labview-captures/reports/2026-10-15-numeric-display.md).
 */
export const CONSTANT_DIGITS = 13;
export const CONTROL_DIGITS = 6;
/** Below 1E-4 LabVIEW switches to an exponent, as C's %g does. */
const SMALLEST_EXPONENT_WITHOUT_E = -4;
/** A SGL holds about 7 decimal digits; more would show its rounding noise. Unverified in LabVIEW. */
const SINGLE_PRECISION_DIGITS = 6;

/**
 * How a numeric shows its value with LabVIEW's default format: integers in full, floating point
 * like C's %g with `significantDigits` ("43.3", "123456789", "1.23457E+8", "1E-5"). `separador` is
 * the system's decimal separator: LabVIEW uses the one of the Windows language.
 */
export function formatear(valor: number | bigint, tipo: DataType | undefined, separador = ".", significantDigits = CONTROL_DIGITS): string {
  // An enum's value is the index of its item, and what LabVIEW shows is the item's name.
  if (esEnum(tipo)) return tipo.enum[Number(valor)] ?? String(valor);
  if (valor === Infinity) return "Inf";
  if (valor === -Infinity) return "-Inf";
  if (typeof valor === "bigint") return String(valor);
  if (Number.isNaN(valor)) return "NaN";
  if (esEntero(tipo)) return String(Math.trunc(valor));
  const digits = tipo === "sgl" ? Math.min(significantDigits, SINGLE_PRECISION_DIGITS) : significantDigits;
  return formatSignificant(valor, digits).replace(".", separador);
}

/** C's %g without trailing zeros, with LabVIEW's exponent: "E+13", "E-5", never padded. */
function formatSignificant(value: number, digits: number): string {
  if (value === 0) return "0";
  const [mantissa, exponentText] = value.toExponential(digits - 1).split("e");
  const exponent = Number(exponentText);
  if (exponent < SMALLEST_EXPONENT_WITHOUT_E || exponent >= digits) {
    return `${withoutTrailingZeros(mantissa)}E${exponent < 0 ? "-" : "+"}${Math.abs(exponent)}`;
  }
  return withoutTrailingZeros(value.toFixed(digits - 1 - exponent));
}

const withoutTrailingZeros = (text: string): string => (text.includes(".") ? text.replace(/\.?0+$/, "") : text);

/**
 * Lee lo que se ha escrito en una constante numérica. Devuelve el valor y el
 * tipo con que queda, o `null` si no es un número. Como en el vídeo de
 * LabVIEW: un número con decimales escrito en una constante entera la vuelve
 * DBL; un entero escrito en una DBL la deja DBL. Un entero fuera de rango se
 * satura (ayuda de NI, «Numeric Conversion»). Se aceptan la coma y el punto.
 */
export function leerNumero(texto: string, tipo: DataType): { valor: number | bigint; tipo: DataType } | null {
  const t = texto.trim().replace(",", ".");
  if (/^[+-]?inf$/i.test(t)) return { valor: t.startsWith("-") ? -Infinity : Infinity, tipo: esEntero(tipo) ? DBL : tipo };
  if (/^nan$/i.test(t)) return { valor: NaN, tipo: esEntero(tipo) ? DBL : tipo };
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) return null;
  // An I64 or U64 is read digit by digit (DT-122): through a number it would lose the last ones.
  if (isWideInteger(representacion(tipo)) && isIntegerText(t)) return { valor: toWideInteger(t, representacion(tipo) as WideInteger), tipo };
  const valor = Number(t);
  if (esEntero(tipo)) {
    if (!Number.isInteger(valor) || /[.e]/i.test(t)) return { valor, tipo: DBL };
    const [min, max] = RANGOS[representacion(tipo) as NumericType];
    return { valor: Math.min(max, Math.max(min, valor)), tipo };
  }
  return { valor, tipo };
}

// ——— Los elementos de un array escalar (M6) ———

/** El valor de un elemento nuevo de un array de `t`: lo que LabVIEW pone por defecto. */
export const elementoPorDefecto = (t: DataType): Value => (t === "string" ? "" : t === "boolean" ? false : isWideInteger(t) ? 0n : 0);

/** A numeric's value moved `step` by the arrows of its incrementer, kept in its representation. */
export const steppedValue = (value: Value, step: number, t: DataType): number | bigint =>
  isWideInteger(representacion(t)) ? convertirValor(toWideInteger(value, representacion(t) as WideInteger) + BigInt(step), t) : convertirValor((value as number | undefined ?? 0) + step, t);

/** Lo escrito en la casilla de un elemento de tipo `t`, o `undefined` si no vale. Un booleano acepta T, TRUE o 1. */
export function leerElemento(texto: string, t: DataType): Value {
  if (t === "string") return texto;
  if (t === "boolean") return /^(t|true|1)$/i.test(texto.trim());
  const l = leerNumero(texto, t);
  return l ? convertirValor(l.valor, t) : undefined;
}

/** Un array con el elemento `k` cambiado; si `k` pasa del final, lo que falta se rellena con el valor por defecto. */
export function ponerElemento(lista: Value[] | undefined, k: number, valor: Value, t: DataType): Value[] {
  const r = [...(lista ?? [])];
  while (r.length < k) r.push(elementoPorDefecto(t));
  r[k] = valor;
  return r;
}

// ——— Multidimensional array values (DT-044) ———
// On the panel and in a constant, an array of N dimensions is N nested
// JavaScript arrays; in memory, its sizes and its elements in row order.

/**
 * The sizes and the row-order elements of a nested value with `dims`
 * dimensions. A ragged value becomes rectangular: each dimension is as long as
 * its longest part, and what is missing gets `defaultValue`.
 */
export function flattenArrayValue(value: Value, dims: number, defaultValue: Value): { sizes: number[]; elements: Value[] } {
  const sizes: number[] = Array(dims).fill(0);
  const measure = (part: Value, depth: number): void => {
    const list = Array.isArray(part) ? part : [];
    sizes[depth] = Math.max(sizes[depth], list.length);
    if (depth + 1 < dims) list.forEach((inner) => measure(inner, depth + 1));
  };
  measure(value, 0);
  const elements: Value[] = [];
  const collect = (part: Value, depth: number): void => {
    for (let k = 0; k < sizes[depth]; k++) {
      const inner = Array.isArray(part) ? part[k] : undefined;
      if (depth + 1 < dims) collect(inner, depth + 1);
      else elements.push(inner === undefined ? defaultValue : inner);
    }
  };
  if (sizes.every((size) => size > 0)) collect(value, 0);
  return { sizes, elements };
}

/** The nested value of row-order `elements` with those `sizes`: the inverse of flattenArrayValue. */
export function nestArrayValue(elements: Value[], sizes: number[]): Value[] {
  if (sizes.length <= 1) return elements.slice(0, sizes[0] ?? elements.length);
  const innerCount = sizes.slice(1).reduce((product, size) => product * size, 1);
  return Array.from({ length: sizes[0] }, (_, row) => nestArrayValue(elements.slice(row * innerCount, (row + 1) * innerCount), sizes.slice(1)));
}

// ——— What a chart or a graph accepts (labview-captures/graphs/REPORT.md) ———

const isNumericArray = (t: unknown, dims = 1): boolean => esArray(t) && dimensionsOf(t) === dims && esNumerico(t.array);
const isNumericCluster = (t: unknown): boolean => esCluster(t) && t.cluster.length > 0 && t.cluster.every((f) => esNumerico(f.type));
/** A cluster of x0, dx and a 1D array of values: a waveform for the Waveform Graph. */
const isTimedArray = (t: unknown): boolean => esCluster(t) && t.cluster.length === 3 && esNumerico(t.cluster[0].type) && esNumerico(t.cluster[1].type) && isNumericArray(t.cluster[2].type);
/** A cluster of an X array and a Y array: one plot of the XY Graph. */
const isXYPlot = (t: unknown): boolean => esCluster(t) && t.cluster.length === 2 && t.cluster.every((f) => isNumericArray(f.type));
/** A cluster of two numbers: one (X, Y) point. */
const isPoint = (t: unknown): boolean => esCluster(t) && t.cluster.length === 2 && t.cluster.every((f) => esNumerico(f.type));

/**
 * Whether a Waveform Chart, Waveform Graph or XY Graph accepts data of type `t`
 * (the types its context help lists, measured: a chart takes a number, a 1D or
 * 2D array or a cluster of numbers and breaks a cluster of arrays; a graph a
 * 1D or 2D array or a cluster of x0, dx and an array; an XY graph a cluster of
 * two arrays, an array of them, or an array of points). Arrays of timed clusters
 * for the graph and of points for the XY graph are unverified.
 */
export function graphAccepts(kind: string, t: DataType): boolean {
  if (kind === "formula-input") return esNumerico(t) || isNumericArray(t, 1) || isNumericArray(t, 2);
  if (kind === "waveform-chart") return esNumerico(t) || isNumericArray(t, 1) || isNumericArray(t, 2) || isNumericCluster(t);
  if (kind === "waveform-graph") return isNumericArray(t, 1) || isNumericArray(t, 2) || isTimedArray(t) || (esArray(t) && dimensionsOf(t) === 1 && isTimedArray(t.array));
  if (kind === "xy-graph") return isXYPlot(t) || (esArray(t) && dimensionsOf(t) === 1 && (isXYPlot(t.array) || isPoint(t.array)));
  return false;
}
