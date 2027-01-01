// The menu of a row of Register For Events (DT-185), as measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2027-01-01-dynamic-events-dialog.md, Q5). Its rows are the inventory's; this module fills Events ▸ with what
// the source of the row gives, and ticks the event it is registered for. Adding and removing rows is measured-nodes.mjs's.

import { REGISTER_FOR_EVENTS, USER_EVENT, registeredEventOf, sourcePort, sourcesOfRow } from "../../../core/model/dynamic-events.ts";
import { eventNamed } from "../../../core/model/event-structure.ts";
import { growingRows, rowOfPort } from "../../../core/model/growing-rows.ts";
import { tipos } from "../../../core/model/graph.ts";
import { ROWS_MENU } from "./measured-nodes.mjs";
import type { Catalog } from "../../../core/model/catalog-shapes.ts";
import type { Graph } from "../../../core/model/graph-shapes.ts";
import type { RegisteredSource } from "../../../core/model/types.ts";

interface DiagramState { g: Graph; menu: { nodo: string; raiz: string; puerto?: string | null } | null }
interface Context { cat: Catalog }
interface MenuRow { id: string; etiqueta: string; estado: string }

const MENU_ROOT: string = ROWS_MENU[REGISTER_FOR_EVENTS];
const EVENTS_ROW = `${MENU_ROOT}.events`;
/** The rows that only the reference of a control has. */
const CONTROL_ROWS = ["lock-panel-until-handler-completes", "application-control-palette"].map((name) => `${MENU_ROOT}.${name}`);
/** The entry of the inventory that says why another event of a control cannot be picked. */
const EVENT_HOLE = "context.event-by-reference-not-done";

/** The events of a control's reference, in LabVIEW's order (measured). */
const CONTROL_EVENTS = [
  "Drag Ended", "Drag Enter", "Drag Leave", "Drag Over", "Drag Source Update", "Drop", "Key Down", "Key Down?", "Key Repeat", "Key Repeat?", "Key Up", "Mouse Down", "Mouse Down?", "Mouse Enter",
  "Mouse Leave", "Mouse Move", "Mouse Up", "Mouse Wheel", "Shortcut Menu Activation?", "Shortcut Menu Dismissed", "Shortcut Menu Selection? (App)", "Shortcut Menu Selection (App)",
  "Shortcut Menu Selection (User)", "Value Change",
];
const NO_EVENTS = "No Events";

/** The source of the row the menu is on; undefined with nothing wired to it, null on another menu. */
function sourceUnderMenu(d: DiagramState, ctx: Context): RegisteredSource | undefined | null {
  const node = d.menu?.raiz === MENU_ROOT ? d.g.nodos.find(({ id }) => id === d.menu!.nodo) : undefined;
  if (!node) return null;
  const row = rowOfPort(growingRows(ctx.cat, node)!, d.menu!.puerto)!;
  const wired = tipos(d.g, ctx.cat).entradas.get(`${node.id}.${sourcePort(row)}`);
  return wired === undefined ? undefined : sourcesOfRow(row, wired, "", registeredEventOf(node, row))?.[0];
}

const isUserEvent = (source: RegisteredSource | undefined): boolean => source?.event === USER_EVENT;
const labelOf = (event: string): string => eventNamed(event)!.label;
const eventRows = (labels: string[]): MenuRow[] => labels.map((etiqueta, index) => ({ id: `${EVENTS_ROW}.${index}`, etiqueta, estado: "built" }));
const labelsOf = (source: RegisteredSource | undefined): string[] => (source === undefined ? [NO_EVENTS] : isUserEvent(source) ? [labelOf(USER_EVENT)] : CONTROL_EVENTS);

export function menuMarks(d: DiagramState, ctx: Context): string[] {
  const source = sourceUnderMenu(d, ctx);
  return source ? [`${EVENTS_ROW}.${labelsOf(source).indexOf(labelOf(source.event))}`] : [];
}

export function menuVariants(d: DiagramState, ctx: Context) {
  const source = sourceUnderMenu(d, ctx);
  if (source === null) return {};
  const rows = eventRows(labelsOf(source));
  const isOfAControl = source !== undefined && !isUserEvent(source);
  const notDone = isOfAControl ? rows.filter(({ etiqueta }) => etiqueta !== labelOf(source.event)) : [];
  return {
    ocultos: new Set(isOfAControl ? [] : CONTROL_ROWS),
    desactivados: new Set(source === undefined ? [rows[0].id] : []),
    submenus: new Map([[EVENTS_ROW, rows]]),
    redirigidos: new Map(notDone.map(({ id }) => [id, EVENT_HOLE])),
  };
}

/** Choosing an event: the only one that is done is the one the row already has. */
export function menuCommand<State extends DiagramState>(d: State, id: string): State | null {
  return d.menu?.raiz === MENU_ROOT && id.startsWith(`${EVENTS_ROW}.`) ? { ...d, menu: null } : null;
}
