// Edit Events, the dialog that says which events each case of an Event Structure handles (DT-146). Its lists, their order,
// what is greyed and ticked and what each part does were measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-22-event-structure-look-dialog.md; those of a registration, 2027-01-01-dynamic-events-dialog.md); its texts are our own where LabVIEW explains.
//
// Pure, like edit-items-dialog.mjs: `open` builds it from the structure, `key` and `click` turn what the user does into an
// intent, `apply` writes the cases into the OVI and `view` draws it. Nothing reaches the diagram before OK, so Cancel
// also takes back the case that Add Event Case... began.

import { EVENTS, EVENT_DATA_NODE, EVENT_FILTER_NODE, TIMEOUT_EVENT, caseNames, eventFrames, eventKey, eventNamed, eventScope, handledEvents, isFilterEvent } from "../../../core/model/event-structure.ts";
import { USER_EVENT, dynamicSource } from "../../../core/model/dynamic-events.ts";
import { registeredSourcesIn, tipos } from "../../../core/model/graph.ts";
import { withCases } from "../../../core/model/event-structure-edits.ts";
import { copyFragment, pasteFragment } from "../../../core/model/clipboard.ts";
import { EVENT_TREES, slugOf } from "./event-trees.mjs";

export const DIALOG_ID = "dialog.edit-events";

/** The dialog's parts at 1:1, from its top left corner (measured, ± 2 px). */
export const LAYOUT = {
  width: 780, height: 586,
  caseLabel: { x: 21, y: 4 }, caseRing: { x: 19, y: 20, w: 740, h: 24 },
  specifiersLabel: { x: 19, y: 49 }, specifiers: { x: 19, y: 69, w: 233, h: 337, divider: 96, header: 18, row: 17 },
  group: { x: 264, y: 69, w: 496, h: 338 },
  sources: { label: { x: 276, y: 85 }, filter: { x: 372, y: 79, w: 131, h: 20 }, list: { x: 275, y: 104, w: 230, h: 292 } },
  events: { label: { x: 516, y: 85 }, filter: { x: 611, y: 79, w: 131, h: 20 }, list: { x: 515, y: 104, w: 230, h: 292 } },
  treeRow: 17, treeIndent: 16,
  add: { x: 19, y: 424, w: 133, h: 22 }, remove: { x: 153, y: 424, w: 99, h: 22 },
  lock: { x: 273, y: 425 }, limit: { x: 273, y: 446 }, limitNumber: { x: 299, y: 466, w: 25, h: 22 }, limitLabel: { x: 330, y: 470 },
  description: { x: 19, y: 507, w: 485, h: 55 },
  ok: { x: 523, y: 533, w: 71, h: 23 }, cancel: { x: 604, y: 533, w: 71, h: 23 }, help: { x: 685, y: 533, w: 71, h: 23 },
};

/** The group of the events the registration wired to the structure brings; it is open from the start (measured). */
const DYNAMIC_GROUP = "dynamic";
const APPLICATION = { scope: "application" };
const isTimeout = (row) => row.event === TIMEOUT_EVENT;
const isFilter = (row) => isFilterEvent(eventNamed(row.event ?? ""));
/** A specifier with nothing chosen yet: `- | -`. */
const emptyRow = () => ({ source: null, event: null, lock: true, limit: null });

/** An event of the graph as a specifier of the dialog; Timeout is listed under the application (measured). */
const rowOf = ({ event, source, lock, limit }) => ({ source: event === TIMEOUT_EVENT ? APPLICATION : source, event, lock: !!lock || isFilterEvent(eventNamed(event)), limit: limit ?? null });
const caseOf = (frame, index) => ({ de: index, rows: handledEvents(frame).length ? handledEvents(frame).map(rowOf) : [emptyRow()] });

/**
 * The dialog over the Event Structure `structure` of `graph`: on the case in view (`on` "this"), or on a new one after the
 * others ("new", or "copy", which will hold a copy of what is inside the one in view; that LabVIEW copies it is unverified).
 */
export function open(graph, cat, structure, on = "this") {
  const frames = eventFrames(structure);
  const inView = Math.min(structure.config?.activo ?? 0, frames.length - 1);
  const cases = frames.map(caseOf);
  if (on !== "this") cases.push({ de: undefined, rows: [emptyRow()], ...(on === "copy" && { copyOf: inView }) });
  const controls = graph.nodos.filter((node) => node.panel && cat.bloque(node.tipo).panel && node.inside === undefined).map((node) => ({ name: node.name, label: node.label?.text ?? node.name }));
  return { nodo: structure.id, graph, cat, cases, current: on === "this" ? inView : cases.length - 1, row: 0, controls, sources: registeredSourcesIn(graph, structure.id, tipos(graph, cat).entradas), opened: [DYNAMIC_GROUP], sourceFilter: "", eventFilter: "", focus: null, listOpen: false };
}

// ——— What the dialog says ———

const currentCase = (dialog) => dialog.cases[dialog.current];
const currentRow = (dialog) => currentCase(dialog).rows[dialog.row];
/** The events of a case, as the graph keeps them. */
const eventsOf = ({ rows }) => rows.filter((row) => row.event !== null).map((row) => ({
  ...(isTimeout(row) ? {} : { source: row.source }), event: row.event,
  ...(row.lock && !isTimeout(row) && !isFilter(row) && { lock: true }), ...(row.limit !== null && { limit: row.limit }),
}));
const caseTitles = (dialog) => caseNames(dialog.graph, dialog.cases.map((item) => ({ eventos: eventsOf(item) })), dialog.sources).map((name, index) => `[${index}] ${name}`);

const sourceText = (dialog, source) => {
  if (source === null || source === undefined) return "-";
  if (typeof source === "string") return dialog.controls.find(({ name }) => name === source)?.label ?? source;
  const place = dynamicSource(source);
  return place === undefined ? SCOPE_TEXTS[source.scope] : `Dynamic: ${dynamicName(dialog, place)}`;
};
const SCOPE_TEXTS = { application: "<Application>", "this-ovi": "<This OVI>", pane: "Pane" };

/** A source of the registration, as its case names it; by its place while nothing is wired. */
const dynamicName = (dialog, place) => `<${dialog.sources[place]?.name ?? `#${place + 1}`}>`;
const isDynamic = (row) => dynamicSource(row.source ?? undefined) !== undefined;

/** The case, other than the one in view, that already handles the event of the selected specifier; -1 when none does. */
function otherCaseOf(dialog) {
  const [event] = eventsOf({ rows: [currentRow(dialog)] });
  if (!event) return -1;
  return dialog.cases.findIndex((item, index) => index !== dialog.current && eventsOf(item).some((other) => eventKey(other) === eventKey(event)));
}

/** What the box at the bottom says (our own words): what is missing, or the case that already has this event, in red. */
export function description(dialog) {
  const other = otherCaseOf(dialog);
  if (other >= 0) return { text: `Case ${other} already handles this event. An event can be handled by one case only.`, warning: true };
  if (currentRow(dialog).event === null) return { text: "Choose where the event comes from in Event Sources, and then the event in Events." };
  return { text: "OK keeps these cases. Add Event makes this case handle one more event, and Remove takes away the selected one." };
}

/** Which parts answer: a specifier with no event has nothing to lock, to limit or to add after (measured). */
export function enabled(dialog, part) {
  const row = currentRow(dialog);
  const plain = row.event !== null && !isTimeout(row) && !isFilter(row) && !isDynamic(row);
  if (part === "lock" || part === "limit") return plain;
  if (part === "limit-number") return plain && row.limit !== null;
  if (part === "add") return row.event !== null;
  if (part === "remove") return row.event !== null || currentCase(dialog).rows.length > 1;
  return true;
}

// ——— The two trees ———

const matches = (text, filter) => text.toLowerCase().includes(filter.trim().toLowerCase());

/** The rows of Event Sources, in LabVIEW's order; the groups closed until they are opened, or while something is filtered. */
export function sourceRows(dialog) {
  const filtering = dialog.sourceFilter.trim() !== "";
  const isOpen = (group) => filtering || dialog.opened.includes(group);
  const leaves = [
    { id: "source-application", text: SCOPE_TEXTS.application, source: APPLICATION, depth: 0 },
    { id: "source-this-ovi", text: SCOPE_TEXTS["this-ovi"], source: { scope: "this-ovi" }, depth: 0 },
    dialog.sources.length ? { id: "group-dynamic", text: "Dynamic", group: DYNAMIC_GROUP, depth: 0 } : { id: "source-dynamic", text: "Dynamic", unavailable: true, depth: 0 },
    ...dialog.sources.map(({ event }, place) => ({ id: `dynamic-${place}`, text: `${dynamicName(dialog, place)}: ${eventNamed(event).label}`, source: { dynamic: place }, event, depth: 1, in: DYNAMIC_GROUP })),
    { id: "group-panes", text: "Panes", group: "panes", depth: 0 },
    { id: "source-pane", text: "Pane", source: { scope: "pane" }, depth: 1, in: "panes" },
    { id: "source-splitters", text: "Splitters", hole: true, depth: 0 },
    { id: "group-controls", text: "Controls", group: "controls", depth: 0 },
    ...dialog.controls.map(({ name, label }, index) => ({ id: `control-${index}`, text: label, source: name, depth: 1, in: "controls" })),
  ];
  return leaves.filter((row) => (row.in ? isOpen(row.in) : true) && (!filtering || row.group || matches(row.text, dialog.sourceFilter))).map((row) => (row.group ? { ...row, open: isOpen(row.group) } : row));
}

/** The rows of Events for the source of the selected specifier: none until it has one. What Solder does not handle yet is a hole. */
export function eventRows(dialog) {
  const { source } = currentRow(dialog);
  if (source === null) return [];
  const place = dynamicSource(source);
  const registered = dialog.sources[place]?.event;
  const tree = registered === USER_EVENT ? [eventNamed(USER_EVENT).label] : EVENT_TREES[place === undefined ? eventScope(source) : "control"] ?? [];
  const offered = place === undefined ? EVENT_NAMES(eventScope(source)) : [registered].filter(Boolean);
  const filtering = dialog.eventFilter.trim() !== "";
  const rowsOf = (items, depth) => items.flatMap((item) => {
    if (typeof item !== "string") {
      const group = `events-${item.group.toLowerCase().replaceAll(" ", "-")}`;
      const isOpen = filtering || dialog.opened.includes(group);
      const inside = isOpen ? rowsOf(item.items, depth + 1) : [];
      return filtering && !inside.length ? [] : [{ id: `group-${group}`, text: item.group, group, open: isOpen, depth }, ...inside];
    }
    if (filtering && !matches(item, dialog.eventFilter)) return [];
    const event = offered.find((name) => eventNamed(name).label === item);
    return [{ id: `event.${slugOf(item)}`, text: item, event, hole: event === undefined, depth, filter: FILTER_EVENTS.has(item) }];
  });
  return registered === undefined && place !== undefined ? [] : rowsOf(tree, 0);
}

/** The events of Solder that a source of `scope` gives; Timeout is the application's in the dialog. */
const EVENT_NAMES = (scope) => EVENTS.filter(({ name, scopes }) => (name === TIMEOUT_EVENT ? scope === "application" : scopes.includes(scope))).map(({ name }) => name);
/** The events with a red arrow: those with a question mark and four of dragging without one (measured). */
const FILTER_EVENTS = new Set([...Object.values(EVENT_TREES).flat(2).flatMap((item) => (typeof item === "string" ? [item] : item.items)).filter((name) => name.endsWith("?")), "Drag Enter", "Drag Over", "Drag Source Update", "Drop"]);

// ——— What the user does ———

const withCase = (dialog, change) => ({ ...dialog, cases: dialog.cases.map((item, index) => (index === dialog.current ? { ...item, ...change } : item)) });
const withRow = (dialog, change) => withCase(dialog, { rows: currentCase(dialog).rows.map((row, index) => (index === dialog.row ? { ...row, ...change } : row)) });
const toggled = (list, item) => (list.includes(item) ? list.filter((other) => other !== item) : [...list, item]);

/** Choosing a source leaves the specifier without its event (measured: `source | -`), and one with the event completes it. */
function chosen(dialog, part) {
  const source = sourceRows(dialog).find((row) => row.id === part);
  if (source?.group) return { ...dialog, opened: toggled(dialog.opened, source.group) };
  // One of a registration comes with its event, and has no lock nor limit of its own (measured).
  if (source?.event !== undefined) return withRow(dialog, { source: source.source, event: source.event, lock: false, limit: null });
  if (source?.source !== undefined) return withRow(dialog, { source: source.source, event: null, lock: true, limit: null });
  const event = eventRows(dialog).find((row) => row.id === part);
  if (event?.group) return { ...dialog, opened: toggled(dialog.opened, event.group) };
  // Lock panel is ticked for a new event; a Timeout has nobody to lock out (measured).
  if (event?.event && isDynamic(currentRow(dialog))) return dialog;
  if (event?.event) return withRow(dialog, { event: event.event, lock: event.event !== TIMEOUT_EVENT, limit: null });
  return null;
}

const MOST_INSTANCES = 2147483647;

/** What a click on the part `id` means. */
export function click(dialog, id) {
  const part = id.slice(DIALOG_ID.length + 1);
  const closed = dialog.listOpen ? { ...dialog, listOpen: false } : dialog;
  if (part === "ok") return { accept: true };
  if (part === "cancel") return { cancel: true };
  if (part === "help" || eventRows(dialog).some((row) => row.id === part && row.hole) || sourceRows(dialog).some((row) => row.id === part && row.hole)) return { explain: true };
  if (part === "case-ring") return { dialog: { ...dialog, listOpen: !dialog.listOpen } };
  const pickedCase = /^case-(\d+)$/.exec(part)?.[1];
  if (pickedCase !== undefined) return { dialog: { ...closed, current: Number(pickedCase), row: 0, focus: null } };
  const pickedRow = /^row-(\d+)$/.exec(part)?.[1];
  if (pickedRow !== undefined) return { dialog: { ...closed, row: Number(pickedRow), focus: null } };
  if (["source-filter", "event-filter", "limit-number"].includes(part)) return { dialog: { ...closed, focus: part !== "limit-number" || enabled(dialog, part) ? part : null } };
  const acted = (enabled(dialog, part) && ACTIONS[part]?.(closed)) || chosen(closed, part);
  return { dialog: acted ? { ...acted, focus: null } : closed };
}

const ACTIONS = {
  add: (dialog) => ({ ...withCase(dialog, { rows: [...currentCase(dialog).rows, emptyRow()] }), row: currentCase(dialog).rows.length }),
  remove(dialog) {
    const rows = currentCase(dialog).rows.filter((_, index) => index !== dialog.row);
    return { ...withCase(dialog, { rows: rows.length ? rows : [emptyRow()] }), row: Math.max(0, Math.min(dialog.row, rows.length - 1)) };
  },
  lock: (dialog) => withRow(dialog, { lock: !currentRow(dialog).lock }),
  // Its number starts at 1 (measured).
  limit: (dialog) => withRow(dialog, { limit: currentRow(dialog).limit === null ? 1 : null }),
};

/** What a key means: it goes to the field that has the focus; Enter is OK and Escape Cancel, the window's default buttons (unverified). */
export function key(dialog, event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.key === "Escape") return { cancel: true };
  if (event.key === "Enter") return { accept: true };
  const erased = (text) => text.slice(0, -1);
  if (dialog.focus === "limit-number") {
    const text = String(currentRow(dialog).limit ?? "");
    const next = event.key === "Backspace" ? erased(text) : /^\d$/.test(event.key) ? (dialog.limitTyped ? text : "") + event.key : null;
    return next === null ? null : { dialog: { ...withRow(dialog, { limit: Math.min(MOST_INSTANCES, Math.max(1, Number(next))) }), limitTyped: true } };
  }
  const field = { "source-filter": "sourceFilter", "event-filter": "eventFilter" }[dialog.focus];
  if (!field) return null;
  if (event.key === "Backspace") return { dialog: { ...dialog, [field]: erased(dialog[field]) } };
  return event.key.length === 1 ? { dialog: { ...dialog, [field]: dialog[field] + event.key } } : null;
}

/** The OVI with the cases as the dialog leaves them, the one it was on in view. OK with a case that has no event is taken, and breaks it (measured). */
export function apply(g, dialog) {
  const cases = dialog.cases.map((item) => ({ eventos: eventsOf(item), ...(item.de !== undefined && { de: item.de }) }));
  const changed = cases.length !== eventFrames(dialog.graph.nodos.find((node) => node.id === dialog.nodo)).length;
  const same = !changed && JSON.stringify(cases.map(({ eventos }) => eventos)) === JSON.stringify(eventFrames(g.nodos.find((node) => node.id === dialog.nodo)).map(handledEvents));
  if (same) return g;
  const edited = withCases(g, dialog.cat, dialog.nodo, cases, dialog.current);
  const copied = dialog.cases.at(-1).copyOf;
  return copied === undefined ? edited : withCopiedContents(edited, dialog.cat, dialog.nodo, copied, dialog.cases.length - 1);
}

/** What is inside case `from` copied into case `to`, but for its event data and filter nodes, which each case has its own. */
function withCopiedContents(g, cat, structure, from, to) {
  const inside = g.nodos.filter((node) => node.dentro === structure && node.marco === from && ![EVENT_DATA_NODE, EVENT_FILTER_NODE].includes(node.tipo) && !node.panel).map((node) => node.id);
  if (!inside.length) return g;
  const pasted = pasteFragment(g, copyFragment(g, inside), { scope: structure });
  const tops = new Set(pasted.ids);
  return { ...pasted.g, nodos: pasted.g.nodos.map((node) => (tops.has(node.id) ? { ...node, marco: to } : node)) };
}

// ——— Its picture ———

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const place = ({ x, y, w, h }) => `left:${x}px;top:${y}px;${w === undefined ? "" : `width:${w}px;`}${h === undefined ? "" : `height:${h}px`}`;
const dataId = (part) => `data-id="${DIALOG_ID}.${part}"`;

const text = (at, words) => `<div class="pv-etiqueta" style="${place(at)}">${esc(words)}</div>`;
const button = (dialog, part, words, at, extra = "") => `<div class="pv-boton${enabled(dialog, part) ? "" : " desactivado"}${extra}" ${dataId(part)} style="${place(at)}">${esc(words)}</div>`;
const tick = (dialog, part, words, at, ticked) =>
  `<div class="pv-check${ticked ? " marcada" : ""}${enabled(dialog, part) ? "" : " desactivada"}" ${dataId(part)} style="${place(at)}"><span class="pv-casilla"></span><span class="pv-texto">${esc(words)}</span></div>`;
const field = (dialog, part, value, at, placeholder = "") =>
  `<div class="pv-campo${enabled(dialog, part) ? "" : " desactivada"}" ${dataId(part)} style="${place(at)}">${value === "" && dialog.focus !== part ? `<span class="edit-events-placeholder">${placeholder}</span>` : `<span>${esc(value)}</span>`}${dialog.focus === part ? '<span class="caret"></span>' : ""}</div>`;

const ARROW = (filter) => `<svg class="edit-events-arrow" width="12" height="10" viewBox="0 0 12 10"><path d="M0.5,3.5h5v-3l6,4.5l-6,4.5v-3h-5z" fill="${filter ? "#ff0000" : "#33cc33"}" stroke="#000"/></svg>`;

function tree(rows, at, isSelected) {
  const L = LAYOUT;
  const drawn = rows.map((row, index) => {
    const mark = row.group ? `<span class="edit-events-group">${row.open ? "−" : "+"}</span>` : row.filter !== undefined ? ARROW(row.filter) : "";
    return `<div class="edit-events-row${isSelected(row) ? " elegida" : ""}${row.hole || row.unavailable ? " hueco" : ""}" ${dataId(row.id)} style="top:${index * L.treeRow}px;height:${L.treeRow}px;padding-left:${4 + row.depth * L.treeIndent}px">${mark}<span>${esc(row.text)}</span></div>`;
  }).join("");
  return `<div class="edit-events-list" style="${place(at)}">${drawn}</div>`;
}

const sameSource = (one, other) => one !== null && one !== undefined && JSON.stringify(one) === JSON.stringify(other);

function specifiers(dialog) {
  const L = LAYOUT.specifiers;
  const rows = currentCase(dialog).rows.map((row, index) => `<div class="edit-events-row${index === dialog.row ? " elegida" : ""}" ${dataId(`row-${index}`)} style="top:${L.header + index * L.row}px;height:${L.row}px"><span class="edit-events-cell" style="width:${L.divider}px">${esc(sourceText(dialog, row.source))}</span><span>${esc(row.event === null ? "-" : eventNamed(row.event)?.label ?? row.event)}</span></div>`).join("");
  const header = `<div class="edit-events-header" style="height:${L.header}px"><span class="edit-events-cell" style="width:${L.divider}px">Event Source</span><span>Event</span></div>`;
  return `<div class="edit-events-list" style="${place(L)}">${header}${rows}<div class="edit-events-divider" style="left:${L.divider}px"></div></div>`;
}

function caseList(dialog) {
  if (!dialog.listOpen) return "";
  const { x, y, w, h } = LAYOUT.caseRing;
  const rows = caseTitles(dialog).map((title, index) => `<div class="edit-events-row${index === dialog.current ? " elegida" : ""}" ${dataId(`case-${index}`)} style="position:relative;height:${LAYOUT.treeRow}px">${esc(title)}</div>`).join("");
  return `<div class="edit-events-popup" style="${place({ x, y: y + h, w })}">${rows}</div>`;
}

/** What only an event of the panel has; the place is empty for one of a registration (measured). */
const lockAndLimit = (dialog, row) => [
  tick(dialog, "lock", "Lock panel (defer processing of user actions) until the event case completes", LAYOUT.lock, row.lock && !isTimeout(row)),
  tick(dialog, "limit", "Limit maximum instances of this event in event queue", LAYOUT.limit, row.limit !== null),
  field(dialog, "limit-number", String(row.limit ?? 1), LAYOUT.limitNumber), text(LAYOUT.limitLabel, "Instances"),
];

/** The dialog, modal over the window like the others. */
export function view(_inv, dialog) {
  const L = LAYOUT;
  const row = currentRow(dialog);
  const { text: words, warning } = description(dialog);
  const parts = [
    text(L.caseLabel, "Event case"),
    `<div class="pv-combo edit-events-ring" ${dataId("case-ring")} style="${place(L.caseRing)}"><span class="pv-texto">${esc(caseTitles(dialog)[dialog.current])}</span><span class="pv-flecha"></span></div>`,
    text(L.specifiersLabel, "Event Specifiers"), specifiers(dialog),
    `<div class="pv-grupo" style="${place(L.group)}"></div>`,
    text(L.sources.label, "Event Sources"), field(dialog, "source-filter", dialog.sourceFilter, L.sources.filter, "Filter"),
    tree(sourceRows(dialog), L.sources.list, (item) => sameSource(item.source, row.source)),
    text(L.events.label, "Events"), field(dialog, "event-filter", dialog.eventFilter, L.events.filter, "Filter"),
    tree(eventRows(dialog), L.events.list, (item) => item.event !== undefined && item.event === row.event),
    button(dialog, "add", "+ Add Event", L.add), button(dialog, "remove", "✕ Remove", L.remove),
    ...(isDynamic(row) ? [] : lockAndLimit(dialog, row)),
    `<div class="edit-events-description${warning ? " aviso" : ""}" style="${place(L.description)}">${esc(words)}</div>`,
    button(dialog, "ok", "OK", L.ok, " defecto"), button(dialog, "cancel", "Cancel", L.cancel), button(dialog, "help", "Help", L.help, " hueco"),
    caseList(dialog),
  ];
  return `<div class="pv-velo"><div class="pv-dialogo dialogo-edit-events" data-dialogo="${DIALOG_ID}" style="width:${L.width}px;height:${L.height}px">${parts.join("")}</div></div>`;
}

