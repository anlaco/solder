// The menus of the Invoke Node (DT-184): its own, whose rows are the inventory's, and the Create ▸ of a panel object, of its terminal and of a
// reference, which make one. Measured: labview-captures/reports/2026-12-31-invoke-node-look.md Q2 to Q4. The lists of methods are
// invoke-node-methods.ts's; one that does not run is greyed and explains itself with an entry of the inventory. Pure functions over the
// state of diagram-editing.mjs.

import { classOfPanelBlock } from "../../../core/model/property-node.ts";
import { crearNodo, fijarConfig, tipos } from "../../../core/model/graph.ts";
import { linkInvokeTo, selectClass, selectMethod } from "../../../core/model/invoke-node-edits.ts";
import { CONTROL_CLASS, INVOKE_NODE, METHOD, OVI_CLASS, UNSET_CLASS, canReinitialize, invokeConfig, isLinkedInvoke, linkedClassOf, methodOf, runsByReference } from "../../../core/model/invoke-node.ts";
import { OVI_SERVER_REFERENCE } from "../../../core/model/ovi-server-reference.ts";
import { STATIC_OVI_REFERENCE } from "../../../core/model/ovi-references.ts";
import { esError } from "../../../core/model/types.ts";
import { strictMenuName } from "./control-references.mjs";
import { caja } from "./diagram-view.mjs";
import { canRun, methodMenuOf, methodRows } from "./invoke-node-methods.ts";
import * as View from "./invoke-node-view.ts";
import { typePaletteLabel } from "./unbundle-by-name.mjs";
import type { Catalog } from "../../../core/model/catalog-shapes.ts";
import type { DiagramNode, Graph } from "../../../core/model/graph-shapes.ts";
import type { PlaceOf } from "../../../core/model/moved-terminals.ts";
import type { MenuRow, MethodRows } from "./invoke-node-methods.ts";

interface DiagramState { g: Graph; menu: { nodo: string; raiz: string; puerto?: string | null } | null }
interface Context { cat: Catalog; medir: (text: string) => number }
/** What the state changes in the rows of a menu (`variantes` in diagram-editing.mjs). */
interface Variants { ocultos: Set<string>; desactivados: Set<string>; rotulos: Map<string, string>; separadores: Map<string, boolean>; submenus: Map<string, MenuRow[]>; redirigidos: Map<string, string> }

export const MENU_ROOT = "context.invoke-node";
/** The entries of the inventory that say why a method cannot be picked. */
const METHOD_HOLE = "context.method-not-done";
const BY_REFERENCE_HOLE = "context.method-by-reference-not-done";
const CLASS_HOLE = "context.methods-of-class-not-done";

const noVariants = (): Variants => ({ ocultos: new Set(), desactivados: new Set(), rotulos: new Map(), separadores: new Map(), submenus: new Map(), redirigidos: new Map() });
const nodeOf = (d: DiagramState): DiagramNode | undefined => (d.menu ? d.g.nodos.find(({ id }) => id === d.menu!.nodo) : undefined);

// ——— Create ▸ Invoke Node ▸ and Create ▸ Method for … Class ▸ ———

/** The menus of a terminal on the diagram: from them the node hangs from the cursor. From the panel's it is put beside the terminal, as the Property Node. */
const TERMINAL_MENUS = new Set(["numeric-control", "numeric-indicator", "boolean-control-terminal", "string-control-terminal", "string-indicator-terminal", "visa-control-terminal", "visa-indicator-terminal", "daq-name-control-terminal", "daq-name-indicator-terminal", "list-terminal"].map((name) => `context.${name}`));
/** How far right of the terminal's box a node made from the panel lands (unverified). */
const BESIDE_TERMINAL = 20;

interface Creation { row: string; className: string; link: string | null; rows: MethodRows }

/** The class whose methods Create ▸ Method for … Class ▸ of `node` lists: of the reference it is, or of the one that goes into it. */
function classOfReferenceNode(node: DiagramNode): string | undefined {
  if (node.tipo === STATIC_OVI_REFERENCE) return OVI_CLASS;
  if (node.tipo === OVI_SERVER_REFERENCE || node.tipo === "control-reference") return (node.config?.type as { refnum?: string } | undefined)?.refnum ?? OVI_CLASS;
  if (node.tipo === INVOKE_NODE || node.tipo === "property-node") return node.config?.class as string | undefined;
  return undefined;
}

/** What the Create ▸ of the open menu can make, or null when it has no such row. */
function creationOf(d: DiagramState, node: DiagramNode, cat: Catalog): Creation | null {
  const root = d.menu!.raiz;
  const className = classOfReferenceNode(node);
  if (className !== undefined) {
    const row = `${root}.create.method-for-class`;
    return { row, className, link: null, rows: methodRows(methodMenuOf(className), row, { runs: (method) => canRun(className, method) && runsByReference(method) }) };
  }
  if (!cat.bloque(node.tipo).panel) return null;
  const row = `${root}.create.invoke-node`;
  const linkedClass = linkedClassOf(node.tipo);
  return { row, className: linkedClass, link: node.name ?? null, rows: methodRows(methodMenuOf(linkedClass, node.tipo), row, { runs: (method) => canReinitialize(node) && canRun(linkedClass, method) }) };
}

/** Which entry explains each method that cannot be picked: Reinitialize To Default runs, but not by a reference. */
const explained = (rows: MethodRows, byReference: boolean): Map<string, string> =>
  new Map([...rows.holes].map((id) => [id, byReference && id.endsWith(".reinitialize-to-default") ? BY_REFERENCE_HOLE : METHOD_HOLE]));

export function createVariants(d: DiagramState, ctx: Context): Partial<Variants> {
  const node = nodeOf(d);
  const creation = node && creationOf(d, node, ctx.cat);
  if (!creation) return {};
  const { row, className, rows } = creation;
  if (className === UNSET_CLASS || className === "Instr") return { redirigidos: new Map([[row, CLASS_HOLE]]) };
  return { submenus: rows.submenus, redirigidos: explained(rows, creation.link === null) };
}

type PickUp = <State>(d: State, block: string, config: unknown) => State;

/** A method picked in Create ▸: the new state, or null when `id` is another row. */
export function createCommand<State extends DiagramState>(d: State, id: string, ctx: Context, pickUp: PickUp): State | null {
  const node = nodeOf(d);
  const creation = node && creationOf(d, node, ctx.cat);
  const method = creation?.rows.methods.get(id);
  if (!method) return null;
  const config = invokeConfig(creation!.className, method, creation!.link);
  if (creation!.link === null || TERMINAL_MENUS.has(d.menu!.raiz)) return pickUp({ ...d, menu: null }, INVOKE_NODE, config);
  const box = caja(node!, ctx);
  const created = crearNodo(d.g, ctx.cat, INVOKE_NODE, box.x + box.ancho + BESIDE_TERMINAL, box.y);
  return { ...d, g: fijarConfig(created.g, created.id, config), menu: null };
}

// ——— The node's own menu ———

const at = (name: string): string => `${MENU_ROOT}.${name}`;
const SELECT_METHOD = at("select-method");
const PANE = at("link-to.pane");
const CLASS_ROWS = new Map([[at("select-class.vi-server.application"), UNSET_CLASS], [at("select-class.vi-server.ovi"), OVI_CLASS]]);
const CREATE_ON_TERMINAL = ["constant", "control", "indicator", "channel-writer"];

const linkedObject = (d: DiagramState, node: DiagramNode): DiagramNode | undefined => d.g.nodos.find(({ name }) => name === node.config?.link);

/** Select Method ▸, with the lists of the node's class. By a reference, not all of them run. */
const methodsOfNode = (d: DiagramState, node: DiagramNode): MethodRows => {
  const className = String(node.config?.class);
  return methodRows(methodMenuOf(className, linkedObject(d, node)?.tipo), SELECT_METHOD, { browse: true, current: node.config?.method as string | null, runs: (method) => canRun(className, method) && (isLinkedInvoke(node) || runsByReference(method)) });
};

/** The panel objects that Link to ▸ Pane ▸ lists, by their label. */
const linkable = (d: DiagramState, cat: Catalog): DiagramNode[] =>
  d.g.nodos.filter((node) => cat.bloque(node.tipo).panel && node.label?.text !== undefined && canReinitialize(node)).sort((a, b) => a.label!.text!.localeCompare(b.label!.text!, "en"));

const isReferenceWired = (d: DiagramState, node: DiagramNode): boolean => d.g.cables.some(({ a }) => a.nodo === node.id && a.puerto === "reference");

/** The type palette's row is there only over a parameter's or a result's terminal, and Constant, Control and Indicator work only there (measured: they are not in the header's Create ▸). */
function terminalVariants(d: DiagramState, ctx: Context, node: DiagramNode, variants: Variants): void {
  const port = d.menu!.puerto;
  const row = View.rowsOf(node).findIndex((candidate) => candidate.port === port);
  const resolved = tipos(d.g, ctx.cat);
  const type = resolved.entradas.get(`${node.id}.${port}`) ?? resolved.salidas.get(`${node.id}.${port}`);
  const palette = row >= 0 || esError(type) ? typePaletteLabel(type) : null;
  if (palette) variants.rotulos.set(at("type-palette"), palette);
  else variants.ocultos.add(at("type-palette"));
  if (type !== undefined) return;
  // Off the terminals: greyed over the rest of a parameter's row and all over a linked node; elsewhere, not there.
  const isOverParameter = Number(port?.match(/^row-(\d+)$/)?.[1] ?? 0) > 0;
  if (isLinkedInvoke(node) || isOverParameter) CREATE_ON_TERMINAL.forEach((name) => variants.desactivados.add(at(`create.${name}`)));
  else {
    CREATE_ON_TERMINAL.forEach((name) => variants.ocultos.add(at(`create.${name}`)));
    variants.separadores.set(at("create.property-for-class"), false);
  }
}

/** Find ▸ and Disconnect From Control are of a linked node; Select Class ▸ is greyed, and Link to ▸ gone, once a reference is wired. */
function linkVariants(d: DiagramState, ctx: Context, node: DiagramNode, variants: Variants): void {
  if (isLinkedInvoke(node)) variants.separadores.set(at("replace"), true);
  else {
    variants.ocultos.add(at("find")).add(at("disconnect-from-control"));
    if (isReferenceWired(d, node)) {
      variants.ocultos.add(at("link-to"));
      variants.desactivados.add(at("select-class"));
    }
  }
  const objects = linkable(d, ctx.cat).map((object, index): MenuRow => ({ id: `${PANE}.${object.name}`, etiqueta: object.label!.text!, estado: "built", ...(index === 0 && { separado: true }) }));
  variants.submenus.set(PANE, [{ id: `${PANE}.pane`, etiqueta: "Pane", estado: "todo" }, ...objects]);
}

/** How the menu names the class, with OVI for VI (DT-071). */
function classLabel(d: DiagramState, node: DiagramNode): string {
  const className = String(node.config?.class);
  const object = isLinkedInvoke(node) ? linkedObject(d, node) : undefined;
  return strictMenuName(object ? classOfPanelBlock(object.tipo) ?? CONTROL_CLASS : className);
}

export function nodeVariants(d: DiagramState, ctx: Context): Variants {
  const node = nodeOf(d)!;
  const variants = noVariants();
  const method = methodOf(node);
  if (method) variants.rotulos.set(at("help-for-method"), `Help For ${method.name}`);
  else variants.ocultos.add(at("help-for-method"));
  terminalVariants(d, ctx, node, variants);
  linkVariants(d, ctx, node, variants);
  const isByReference = !isLinkedInvoke(node);
  const rows = methodsOfNode(d, node);
  for (const [id, submenu] of rows.submenus) variants.submenus.set(id, submenu);
  for (const [id, hole] of explained(rows, isByReference)) variants.redirigidos.set(id, hole);
  variants.rotulos.set(at("create.property-for-class"), `Property for ${classLabel(d, node)} Class`);
  variants.rotulos.set(at("create.method-for-class"), `Method for ${classLabel(d, node)} Class`);
  return variants;
}

/** The rows ticked: Short Names, the class, the method and what it is linked to. */
export function menuMarks(d: DiagramState): Set<string> {
  const node = nodeOf(d)!;
  const ticked = new Set([at("name-format.short-names"), ...methodsOfNode(d, node).marks]);
  if (isLinkedInvoke(node)) return ticked.add(at("visible-items.label")).add(PANE).add(`${PANE}.${node.config?.link}`);
  ticked.add(at("select-class.vi-server"));
  for (const [row, className] of CLASS_ROWS) if (className === node.config?.class) ticked.add(row);
  return ticked;
}

/** The edit that the row `id` makes of the graph, or null when it is another row's. */
function edited(d: DiagramState, id: string, ctx: Context, node: DiagramNode, placeOf: PlaceOf): Graph | null {
  const nodeId = node.id as string;
  const method = methodsOfNode(d, node).methods.get(id);
  if (method) return selectMethod(d.g, nodeId, method, placeOf);
  const className = CLASS_ROWS.get(id);
  if (className) return selectClass(d.g, nodeId, className, placeOf);
  const object = linkable(d, ctx.cat).find(({ name }) => id === `${PANE}.${name}`);
  if (!object) return null;
  // A node with no method gets the one that every panel object runs, so that the link is of use at once (LabVIEW's was not looked at).
  const linked = linkInvokeTo(d.g, nodeId, object.name!, placeOf);
  return methodOf(linked.nodos.find((candidate) => candidate.id === nodeId)!) ? linked : selectMethod(linked, nodeId, METHOD.reinitialize, placeOf);
}

/** The commands of the node's menu, each one step of undo; the node keeps its middle. The new state, or null when `id` is not one of them. */
export function nodeCommand<State extends DiagramState>(d: State, id: string, ctx: Context, placeOf: PlaceOf): State | null {
  const node = nodeOf(d)!;
  const graph = edited(d, id, ctx, node, placeOf);
  return graph && { ...d, g: View.keepCentre(d.g, graph, ctx.medir, node.id as string), menu: null };
}
