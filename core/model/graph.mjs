// An OVI's diagram as data: nodes, wires and the types they carry.
//
// Implements the rules of spec/03-static-semantics.md that the editor needs to
// drag and wire: ports come from the catalog (rules 1 and 3), a valid wire and
// the reason a wire is broken (rule 5 and spec/05-editor.md rule 31), an input
// that already has a wire gets it replaced (spec/05 rule 32), types are resolved
// forward (rule 2c) and cycles are returned as data (rule 9). Controls and
// indicators are nodes with a place on both canvases and a label (spec/05 §7).
// It lives in the core (`core/`) and is shared by the editor and the compiler
// (DT-039).
//
// A pure module with no mutation: every operation returns a new diagram.

import { conditionPort } from "./loop-tunnels.mjs";
import { bundlePorts, rowsClusterType, unbundlePorts } from "./cluster-node-ports.mjs";
import { connectorPattern, connectorTerminals } from "./connector.mjs";
import { LINKED_CONTROL_TYPE, PROPERTY_NODE, isImplicit, loadProperties } from "./property-node.mjs";
import { LOCAL_VARIABLE, linkedObject, localVariablePorts } from "./local-variable.mjs";
import { GLOBAL_VARIABLE, globalVariablePorts, itemObject } from "./global-variable.mjs";
import { callLibraryPorts } from "./call-library.mjs";
import { isDaqTask } from "./daq-name.mjs";
import { FEEDBACK_STORE, feedbackTypeHints, withFeedbackHalves, withNodeTerminals, wiredTerminals } from "./feedback-node.mjs";
import { DIFFERENT_TYPES_MESSAGE, automaticChoice, isAutomatic, noInstanceFitsDetail, renamedByCell, selectedInstance } from "./polymorphic.mjs";

/** The type of every frame's side of a Case output tunnel and of its outside: one type for all, of any class. */
const CASE_TUNNEL_TYPE = Object.freeze({ escalar: "C", anyType: true });
import { DBL, ERROR, FILE_REFNUM, NUMERICOS, PATH, arrayOf, comun, convertirValor, conversion, dimensionsOf, esArray, esCluster, esEntero, esNumerico, graphAccepts, carriesUndefinedArray, isUndefinedArray, nombre, esRefnum, strictRefnum, withoutOneDimension, isQueueRefnum, queueRefnum, representacion } from "./types.mjs";

/**
 * The catalog of blocks, `docs/schema/blocks.json`, and of the Property Node's properties,
 * `docs/schema/properties.json` (DT-072); without the latter a Property Node has only its error terminals.
 */
export function cargarCatalogo(datos, propertiesData) {
  const bloques = datos.blocks;
  const properties = propertiesData ? loadProperties(propertiesData) : null;
  // The catalog is a plain object, so a lookup goes to the own properties only: a name of Object.prototype
  // ("toString", "constructor") is a block that does not exist, never the inherited one (issue #12).
  function bloque(tipo) {
    const b = Object.hasOwn(bloques, tipo) ? bloques[tipo] : undefined;
    if (!b) throw new Error(`the block "${tipo}" is not in the catalog`);
    return b;
  }
  /**
   * Los puertos de un nodo, con su dirección; regla 1: el que no existe es un
   * error. Los dinámicos se resuelven aquí y sólo aquí (spec/03 regla 4).
   */
  function puertos(nodo) {
    const b = bloque(nodo.tipo);
    const lista = (dir) => {
      // The Property Node: its reference, error and one terminal per row (DT-072).
      if (b[dir] === "dynamic:property-rows") return (properties?.ports(nodo) ?? { in: [{ name: "error-in", label: "error in (no error)", type: "error", default: 0 }], out: [{ name: "error-out", label: "error out", type: "error" }] })[dir].map((p) => ({ ...p, dir }));
      // The Call Library Function Node: path, error, the return value and a row per parameter (DT-080).
      if (b[dir] === "dynamic:call-library") return callLibraryPorts(nodo)[dir].map((p) => ({ ...p, dir }));
      // A Local Variable: its one terminal, an input when it writes and an output when it reads (DT-111).
      if (b[dir] === "dynamic:local-variable") return localVariablePorts(nodo, dir).map((p) => ({ ...p, dir }));
      // A Global Variable: the same, its type the item's in its global (DT-116).
      if (b[dir] === "dynamic:global-variable") return globalVariablePorts(nodo, dir).map((p) => ({ ...p, dir }));
      // Bundle and Unbundle: one row per element of the wired cluster's copied type (DT-098, cluster-node-ports.mjs).
      if (b[dir] === "dynamic:bundle-rows") return bundlePorts(nodo, dir).map((p) => ({ ...p, dir }));
      if (b[dir] === "dynamic:unbundle-rows") return unbundlePorts(nodo, dir).map((p) => ({ ...p, dir }));
      // Unbundle By Name: one output per named row; a row not named yet has no terminal (DT-050).
      if (b[dir] === "dynamic:named-fields") {
        const rows = nodo.config?.items ?? b.config.items.value;
        return rows.flatMap((field, row) => (field === null ? [] : [{ name: `element-${row}`, label: field, type: { fieldOf: "C", field }, dir }]));
      }
      // Bundle By Name: input cluster, then one input per named row; a row not named yet has no terminal (DT-083).
      if (b[dir] === "dynamic:named-field-inputs") {
        const rows = nodo.config?.items ?? b.config.items.value;
        const cluster = { name: "cluster", label: "input cluster", type: { clusterOf: "C" }, dir };
        return [cluster, ...rows.flatMap((field, row) => (field === null ? [] : [{ name: `element-${row}`, label: field, type: { fieldOf: "C", field }, dir }]))];
      }
      // El túnel de salida de un Case: una entrada por marco, de ese marco (DT-041).
      if (b[dir] === "dynamic:case-frames") {
        const n = nodo.config?.marcos ?? b.config.marcos.value;
        const conDefecto = nodo.config?.["use-default"] ? { default: 0 } : {};
        return Array.from({ length: n }, (_, i) => ({ name: `x-${i}`, label: "", type: CASE_TUNNEL_TYPE, lado: "dentro", marco: i, dir, ...conDefecto }));
      }
      if (b[dir] === "dynamic:compound-inputs") {
        const { prefijo, label, type } = b.entradas;
        const n = nodo.config?.inputs ?? b.config.inputs.value;
        // Las de Merge Errors se rotulan «error in 0», «error in 1»… y se pueden dejar sin cablear.
        const extra = b.entradas.default !== undefined ? { default: b.entradas.default } : {};
        const rotulo = (i) => (prefijo === "error-in-" ? `${label} ${i}` : label);
        return Array.from({ length: n }, (_, i) => ({ name: `${prefijo}${i}`, label: rotulo(i), type, dir, ...extra }));
      }
      // Format Into String and Scan From String: fixed terminals and one row per argument, each
      // row with a type of its own (a number, a Boolean or a string); an output row has the type of
      // its default (spec/04 Rule 21j).
      if (b[dir] === "dynamic:format-rows") {
        const rows = nodo.config?.inputs ?? b.config.inputs.value;
        const { filas } = b;
        // An unwired row keeps the type it has in `config.rowTypes` (a stretched row copies the one
        // above it, labview-captures/format-scan/16-node-stretched.png); DBL when it has none.
        const rowType = (k) => ({ escalar: `R${k}`, ...(nodo.config?.rowTypes?.[k] !== undefined ? { defecto: nodo.config.rowTypes[k] } : {}) });
        if (dir === "in") {
          const row = (k) => ({ name: `${filas.prefijo}${k}`, label: `${filas.label} ${k + 1}`, type: rowType(k), dir, ...(filas.obligatoria && k === 0 ? {} : { default: 0 }) });
          return [...filas.fijas.map((p) => ({ ...p, dir })), ...Array.from({ length: rows }, (_, k) => row(k))];
        }
        const row = (k) => ({ name: `${filas.prefijoSalida}${k}`, label: `${filas.labelSalida} ${k + 1}`, type: rowType(k), dir });
        return [...filas.salidasFijas.map((p) => ({ ...p, dir })), ...Array.from({ length: rows }, (_, k) => row(k))];
      }
      // Index Array: the array and one index per dimension, as LabVIEW grows it when an array is wired (DT-044).
      if (b[dir] === "dynamic:array-indices") {
        const dims = nodo.config?.dims ?? b.config.dims.value;
        const array = { name: "array", label: "n-dimension array", type: { array: { var: "E" }, dims: "any" }, dir };
        // The first index keeps the name it has always had in the `.qvi`; in 1D it defaults to 0.
        const index = (k) => ({ name: k === 0 ? "index" : `index-${k}`, label: `index ${k}`, type: "i32", dir, ...(dims === 1 ? { default: 0 } : { optional: true }) });
        return [array, ...Array.from({ length: dims }, (_, k) => index(k))];
      }
      // Initialize Array: the element and one size per dimension, as many as the node is stretched to (DT-044).
      if (b[dir] === "dynamic:dimension-sizes") {
        const dims = nodo.config?.dims ?? b.config.dims.value;
        const size = (k) => ({ name: k === 0 ? "size" : `size-${k}`, label: `dimension size ${k}`, type: "i32", dir });
        return [{ name: "element", label: "element", type: { var: "E" }, dir }, ...Array.from({ length: dims }, (_, k) => size(k))];
      }
      return (Array.isArray(b[dir]) ? b[dir] : []).map((p) => ({ ...withTypeOfConfig(p, nodo), dir }));
    };
    // Un puerto de tipo "error" es el cluster de error (DT-043).
    const conError = (l) => l.map((p) => (p.type === "error" ? { ...p, type: ERROR } : p));
    // Un túnel indexado (autoindexado): fuera, un array de lo que hay dentro.
    // With `dims: "any"`, a 2D array outside is a 1D row inside, as in LabVIEW.
    const indexado = (l, lado) => (nodo.config?.indexado ? l.map((p) => (p.lado === lado ? { ...p, type: { array: p.type, dims: "any" } } : p)) : l);
    // A conditional output tunnel takes its condition inside the loop (DT-119).
    // A concatenating output tunnel takes an array inside and gives one of as many dimensions (DT-119); a scalar inside
    // breaks its wires (look report L4).
    const concatenating = (l) => (nodo.tipo === "tunnel-out" && nodo.config?.concatenating ? l.map((p) => ({ ...p, type: { array: p.type, dims: "any" } })) : l);
    const withCondition = (l) => (nodo.tipo === "tunnel-out" && nodo.config?.conditional ? [...l, conditionPort("in")] : l);
    const ins = withCondition(concatenating(indexado(conError(lista("in")), nodo.tipo === "tunnel-in" ? "fuera" : null)));
    const outs = concatenating(indexado(conError(lista("out")), nodo.tipo === "tunnel-out" ? "fuera" : null));
    return { in: ins, out: outs };
  }
  function puerto(nodo, nombrePuerto, dir) {
    const p = puertos(nodo)[dir].find((q) => q.name === nombrePuerto);
    if (!p) throw new Error(`"${nodo.tipo}" has no ${dir === "in" ? "input" : "output"} port "${nombrePuerto}"`);
    return p;
  }
  return { datos, bloque, puertos, puerto, tiene: (tipo) => Object.hasOwn(bloques, tipo), properties };
}

/**
 * A port whose type a node's menu or configuration changes, as Read Lines makes Read from Text File's text an
 * array of strings (measured): `"type-if-config": { "<config key>": <type when it is on> }`, and
 * `"label-if-config"` the same for its label.
 */
function withTypeOfConfig(port, nodo) {
  const byConfig = port["type-if-config"];
  if (!byConfig) return port;
  const [key, type] = Object.entries(byConfig).find(([configKey]) => nodo.config?.[configKey]) ?? [];
  if (key === undefined) return port;
  // And its label, as File Dialog's "selected path" becomes "selected paths" (measured).
  const label = port["label-if-config"]?.[key];
  return label === undefined ? { ...port, type } : { ...port, type, label };
}

/**
 * The catalog seen from one OVI of a hierarchy (DT-045): the same blocks, and
 * the ports of each `subvi` node taken from the connector of the OVI it calls.
 * `findSubOVI(relativePath)` gives that OVI as `{ g, cat }`, or `null`; without
 * it, a `subvi` node has no ports. `findGlobal(relativePath)` gives a global a Global Variable links (DT-116) the same
 * way, without counting a missing one as a missing subOVI.
 */
export function conSubOVIs(cat, findSubOVI, findGlobal = findSubOVI) {
  /** The OVI a `subvi` node calls: the OVI, or for a polymorphic OVI the instance it calls now (DT-074); null if not loaded. */
  const calleeOf = (nodo) => {
    const callee = findSubOVI(nodo.config?.vi);
    if (!callee?.polymorphic) return callee ?? null;
    return callee.instances[selectedInstance(nodo, callee.polymorphic)] ?? null;
  };
  /** The polymorphic OVI a node calls, as `{ key, polymorphic, instances }`, or null when it calls a plain OVI. */
  const polymorphicOf = (nodo) => {
    const callee = nodo.tipo === "subvi" ? findSubOVI(nodo.config?.vi) : null;
    return callee?.polymorphic ? callee : null;
  };
  const puertos = (nodo) => {
    if (nodo.tipo !== "subvi") return cat.puertos(nodo);
    const callee = calleeOf(nodo);
    if (!callee) return { in: [], out: [] };
    return polymorphicOf(nodo) ? renamedByCell(connectorPorts(callee)) : connectorPorts(callee);
  };
  const puerto = (nodo, nombrePuerto, dir) => {
    const p = puertos(nodo)[dir].find((q) => q.name === nombrePuerto);
    if (!p) throw new Error(`"${nodo.tipo}" has no ${dir === "in" ? "input" : "output"} port "${nombrePuerto}"`);
    return p;
  };
  return { ...cat, puertos, puerto, findSubOVI, findGlobal, calleeOf, polymorphicOf };
}

const connectorPortsCache = new WeakMap();

/**
 * The ports of a call to an OVI: one input for each control on its connector and
 * one output for each indicator, named after the panel element, labelled with its
 * label and of its type. An input that is not Required may stay unwired: the subOVI then uses
 * its control's default value (DT-045). A terminal is the name of a panel
 * element or `{ name, cell, connection }`; Recommended when not said.
 */
export function connectorPorts({ g, cat }) {
  if (connectorPortsCache.has(g)) return connectorPortsCache.get(g);
  const resolved = tipos(g, cat);
  const panelNode = (name) => g.nodos.find((n) => n.name === name && cat.bloque(n.tipo).panel);
  const port = ({ name, dir, cell, connection }) => {
    const required = dir === "in" && connection === "required";
    const node = panelNode(name);
    if (!node) return null;
    const own = cat.puertos(node)[dir === "in" ? "out" : "in"][0];
    const type = dir === "in" ? resolved.salidas.get(`${node.id}.${own.name}`) : resolved.entradas.get(`${node.id}.${own.name}`);
    const defaultValue = dir === "in" ? node.config?.value : undefined;
    // A control with no label shows no name on the caller's node, as LabVIEW shows none for an empty label (measured:
    // reports/2026-11-19-subvi-checks-0.14-labview.md §2); its internal name is never the user's.
    return { name, label: node.label?.text ?? "", type, dir, cell, pattern, connection, nodo: node.id, defaultValue, ...(dir === "in" && !required ? { optional: true } : {}) };
  };
  const pattern = connectorPattern(g.vi?.connector);
  const terminals = connectorTerminals(g.vi?.connector);
  const ports = {
    in: terminals.filter((t) => t.dir === "in").map(port).filter(Boolean),
    out: terminals.filter((t) => t.dir === "out").map(port).filter(Boolean),
  };
  connectorPortsCache.set(g, ports);
  return ports;
}

export const nuevo = () => ({ nodos: [], cables: [], siguiente: 1 });

// ——— Broken wires with a loose end (DT-046) ———
//
// One end of a wire may be a point of the diagram instead of a terminal:
// `{ suelto: [x, y] }`, where the terminal was. Such a wire is broken: the OVI
// does not run until it is removed (Ctrl+B) or wired again.

/**
 * Why a wire with a loose end is broken. LabVIEW tells apart a wire that lost
 * its source and one that has a source but goes nowhere at the other end
 * (labview-captures/broken-wires/REPORT.md §6); the wording here is our own.
 */
export const LOOSE_WIRE_REASONS = {
  noSource: "This wire has no source: nothing feeds it data. Wire a source to it or remove it (Ctrl+B).",
  looseEnd: "This wire has a loose end: it does not reach any terminal. Wire it to one or remove it (Ctrl+B).",
};

/** Is this end of a wire a loose point rather than a terminal? */
export const esSuelto = (extremo) => Array.isArray(extremo?.suelto);

/** Does the wire join two terminals? */
export const conectado = (c) => !esSuelto(c.de) && !esSuelto(c.a);

/**
 * Deletes the nodes `ids` but keeps their wires to the rest, broken, with a
 * loose end where each node was: what LabVIEW does when a control is deleted
 * on the front panel (DT-046). `placeOf(node)` gives that point (the editor
 * knows where each terminal is drawn); by default, the node's position.
 */
export function borrarDejandoCables(g, ids, placeOf = (n) => [n.x ?? 0, n.y ?? 0]) {
  const fuera = conContenido(g, ids);
  const loosen = (extremo) => (fuera.has(extremo.nodo) ? { suelto: placeOf(nodoDe(g, extremo.nodo), extremo.puerto) } : extremo);
  // An input tunnel's wire to a node that goes disappears with it; the tunnel stays, unwired (measured in
  // LabVIEW 2026 Q3, 2026-11-15-delete-replace.md §B). The wire from a node to an output tunnel stays broken.
  const feedsDeletedNode = (c) => fuera.has(c.a.nodo) && !fuera.has(c.de.nodo) && nodoDe(g, c.de.nodo)?.tipo === "tunnel-in";
  const cables = g.cables
    .filter((c) => !(fuera.has(c.de.nodo) && fuera.has(c.a.nodo)) && !feedsDeletedNode(c))
    .map((c) => ({ ...c, de: loosen(c.de), a: loosen(c.a) }))
    .filter((c) => !(esSuelto(c.de) && esSuelto(c.a)));
  return { ...g, nodos: g.nodos.filter((n) => !fuera.has(n.id)), cables };
}

/**
 * The wires whose terminal no longer exists —a subOVI that lost a connector
 * terminal— become broken, with a loose end at that node, instead of making
 * the OVI impossible to open (DT-046).
 */
export function aflojarCablesHuerfanos(g, cat, placeOf = (n) => [n.x ?? 0, n.y ?? 0]) {
  const existe = (extremo, dir) => {
    if (esSuelto(extremo)) return true;
    const n = nodoDe(g, extremo.nodo);
    return !!n && cat.puertos(n)[dir].some((p) => p.name === extremo.puerto);
  };
  const loosen = (extremo, dir) => (existe(extremo, dir) ? extremo : { suelto: placeOf(nodoDe(g, extremo.nodo) ?? {}, extremo.puerto) });
  const cables = g.cables.map((c) => ({ ...c, de: loosen(c.de, "out"), a: loosen(c.a, "in") })).filter((c) => !(esSuelto(c.de) && esSuelto(c.a)));
  return { ...g, cables };
}

/**
 * Edit ▸ Remove Broken Wires (Ctrl+B): removes every broken wire —loose ends,
 * mismatched types, two sources— or, with a selection, only the broken wires in
 * `ids` (selecting a node does not take its wires; measured,
 * labview-captures/broken-wires/REPORT.md §4).
 */
export function quitarCablesRotos(g, cat, ids) {
  const resolved = tipos(g, cat);
  const elegidos = ids ? new Set(ids) : null;
  return { ...g, cables: g.cables.filter((c) => !resolved.cables.get(c.id)?.roto || (elegidos && !elegidos.has(c.id))) };
}

/**
 * Pone un bloque en el diagrama. El `name` es `tipo_N`, único en el OVI (regla
 * 6); la etiqueta, libre, empieza vacía.
 */
export function crearNodo(g, cat, tipo, x, y) {
  const b = cat.bloque(tipo);
  const id = `n${g.siguiente}`;
  const usados = new Set(g.nodos.map((n) => n.name));
  let k = 1;
  while (usados.has(`${tipo}_${k}`)) k++;
  const nodo = { id, tipo, name: `${tipo}_${k}`, x, y };
  if (b.config) {
    nodo.config = {};
    for (const [clave, c] of Object.entries(b.config)) {
      if (clave === "default") nodo.config.value = c.value;
      else if (clave === "type") nodo.config.type = b.config.default?.type ?? c.value;
      else nodo.config[clave] = c.value;
    }
  }
  return { g: { ...g, nodos: [...g.nodos, nodo], siguiente: g.siguiente + 1 }, id };
}

/**
 * La etiqueta que LabVIEW da a un control nuevo: la de su clase («Numeric») y,
 * si ya hay una igual en el OVI, con un número detrás («Numeric 2»).
 */
export function etiquetaLibre(g, base) {
  const usadas = new Set(g.nodos.map((n) => n.label?.text));
  if (!usadas.has(base)) return base;
  let k = 2;
  while (usadas.has(`${base} ${k}`)) k++;
  return `${base} ${k}`;
}

/**
 * Pone un control o un indicador: el objeto en el panel, en (px, py), y su
 * terminal en el diagrama, en el mismo sitio (spec/05 regla 38). Son un solo
 * nodo con una posición en cada lienzo y una sola etiqueta, que es la de los
 * dos.
 */
export function crearEnPanel(g, cat, tipo, px, py, etiqueta, config) {
  if (!cat.bloque(tipo).panel) throw new Error(`"${tipo}" is neither a control nor an indicator`);
  const r = crearNodo(g, cat, tipo, px, py);
  const texto = etiquetaLibre(g, etiqueta);
  // `config`: con la que lo pone el elemento de la paleta (el Stop Button es un
  // bool-control con otro estilo). Lo que depende del estilo —la acción mecánica
  // de fábrica: Latch When Released en Stop, OK y Cancel— se toma del suyo.
  const porEstilo = (c) => {
    const r2 = { ...c };
    for (const [clave, d] of Object.entries(cat.bloque(tipo).config ?? {})) {
      if (d["by-style"] && !(config && clave in config)) r2[clave] = d["by-style"][c.style] ?? d.value;
    }
    return r2;
  };
  return { g: cambiarNodo(r.g, r.id, (n) => ({ ...n, config: config ? porEstilo({ ...n.config, ...config }) : n.config, label: { text: texto }, panel: { x: px, y: py } })), id: r.id };
}

/** Mueve objetos del panel: su terminal en el diagrama no se mueve. */
export function moverEnPanel(g, ids, dx, dy) {
  const mueve = new Set(ids);
  return { ...g, nodos: g.nodos.map((n) => (mueve.has(n.id) && n.panel ? { ...n, panel: { ...n.panel, x: n.panel.x + dx, y: n.panel.y + dy } } : n)) };
}

/** Cambia el texto de la etiqueta de un nodo: se ve igual en los dos lienzos. */
export const fijarEtiqueta = (g, id, text) => cambiarNodo(g, id, (n) => ({ ...n, label: { ...n.label, text } }));

/**
 * Fija dónde va la etiqueta respecto a su objeto en un lienzo, `"panel"` o
 * `"diagrama"`: en cada uno se mueve por separado, como en el vídeo.
 */
export const fijarSitioEtiqueta = (g, id, lienzo, dx, dy) =>
  cambiarNodo(g, id, (n) => (lienzo === "panel" ? { ...n, panel: { ...n.panel, etiqueta: [dx, dy] } } : { ...n, etiqueta: [dx, dy] }));

/** View As Icon: el terminal de un control se ve con el icono del control o como una caja compacta. */
export const alternarIcono = (g, id) => cambiarNodo(g, id, (n) => ({ ...n, vista: { ...n.vista, compacto: !n.vista?.compacto } }));

/** Mueve nodos: sólo cambia la presentación (spec/05 regla 25). Una estructura se lleva lo que tiene dentro. */
export function mover(g, ids, dx, dy) {
  const mueve = conContenido(g, ids);
  return { ...g, nodos: g.nodos.map((n) => (mueve.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n)) };
}

/**
 * Borra nodos y cables; los cables de un nodo borrado se van con él (spec/05
 * regla 28). Una estructura se va con todo lo suyo, como Delete en LabVIEW.
 */
export function borrar(g, ids) {
  const fuera = conContenido(g, ids);
  const nodos = g.nodos.filter((n) => !fuera.has(n.id));
  const cables = g.cables.filter((c) => !fuera.has(c.id) && !fuera.has(c.de.nodo) && !fuera.has(c.a.nodo));
  return { ...g, nodos, cables };
}

const nodoDe = (g, id) => g.nodos.find((n) => n.id === id);

// ——— Estructuras (DT-041) ———
//
// Una estructura es un nodo con tamaño (`tam`); lo de su cuerpo lleva `dentro`
// = su id, y también lo de su borde: terminales, túneles y shift registers,
// nodos con un puerto que mira fuera y otro dentro (el `lado` del catálogo).

/**
 * The ids asked for and everything they hold, at any depth: what is inside each structure among them, and the members
 * of each Context Region among them (DT-131 §4).
 */
export const conContenido = (g, ids) => closure(g, ids, (node, taken) => (node.dentro && taken.has(node.dentro)) || (node.region && taken.has(node.region)));

/** The ids asked for and the members of each Context Region among them, at any depth, but not what structures hold. */
export const withRegionMembers = (g, ids) => closure(g, ids, (node, taken) => node.region && taken.has(node.region));

/** `ids` and every node that `belongs` to one already taken, until nothing more is added. */
function closure(g, ids, belongs) {
  const taken = new Set(ids);
  for (let grew = true; grew; ) {
    grew = false;
    for (const node of g.nodos) {
      if (taken.has(node.id) || !belongs(node, taken)) continue;
      taken.add(node.id);
      grew = true;
    }
  }
  return taken;
}

/**
 * El ámbito de un puerto: la estructura en cuyo cuerpo está, o `undefined` en
 * el diagrama del OVI. Un puerto que mira fuera del borde está en el ámbito de
 * la estructura misma.
 */
export function ambitoDe(g, cat, nodo, puerto, dir) {
  const n = nodoDe(g, nodo);
  const p = cat.puertos(n)[dir].find((q) => q.name === puerto);
  if (p?.lado === "fuera") return nodoDe(g, n.dentro)?.dentro;
  return n.dentro;
}

/** ¿Es una Flat o una Stacked Sequence? */
export const esSecuencia = (n) => n?.tipo === "flat-sequence" || n?.tipo === "stacked-sequence";

/** El marco de un Case en que está un puerto, o `undefined` si no es de ningún marco (DT-041). */
export function marcoDe(g, cat, nodo, puerto, dir) {
  const n = nodoDe(g, nodo);
  if (n.marco !== undefined) return n.marco;
  return cat.puertos(n)[dir].find((q) => q.name === puerto)?.marco;
}

/**
 * Pone una estructura en (x, y) con su tamaño, y dentro sus terminales: el de
 * iteración abajo a la izquierda, el de condición abajo a la derecha y el de
 * cuenta arriba a la izquierda, como en LabVIEW. El sitio exacto lo afina el
 * editor.
 */
export function crearEstructura(g, cat, tipo, x, y, ancho, alto) {
  const b = cat.bloque(tipo);
  if (!b.estructura) throw new Error(`"${tipo}" is not a structure`);
  let r = crearNodo(g, cat, tipo, x, y);
  const id = r.id;
  r = { g: cambiarNodo(r.g, id, (n) => ({ ...n, tam: { ancho, alto } })), id };
  const sitio = { "loop-iteration": [x + 8, y + alto - 24], "loop-condition": [x + ancho - CONDITION_INSET, y + alto - CONDITION_INSET], "loop-count": [x + 8, y + 8], "case-selector": [x, y + alto / 2] };
  let g2 = r.g;
  for (const t of b.terminales ?? []) {
    const k = crearNodo(g2, cat, t, ...sitio[t]);
    g2 = cambiarNodo(k.g, k.id, (n) => ({ ...n, dentro: id }));
  }
  return { g: g2, id };
}

/** The conditional terminal of the loop `loopId`, or undefined: a While Loop always has one, a For Loop when added. */
export const conditionalTerminalOf = (g, loopId) => g.nodos.find((node) => node.dentro === loopId && node.tipo === "loop-condition");

/**
 * The For Loop `forId` with its conditional terminal (`on`) or without it, as its border's Conditional Terminal row
 * toggles it in LabVIEW (reports/2026-12-03-for-loop-conditional-run.md). Added, it sits at the bottom right inside
 * the loop, Stop if True, unwired; removed, its wires go with it.
 */
export function setConditionalTerminal(g, cat, forId, on) {
  const terminal = conditionalTerminalOf(g, forId);
  if (!on) return terminal ? borrar(g, [terminal.id]) : g;
  if (terminal) return g;
  const loop = nodoDe(g, forId);
  const { ancho, alto } = loop.tam;
  const created = crearNodo(g, cat, "loop-condition", loop.x + ancho - CONDITION_INSET, loop.y + alto - CONDITION_INSET);
  return cambiarNodo(created.g, created.id, (node) => ({ ...node, dentro: forId }));
}

/** How far a new conditional terminal sits from a loop's bottom right corner, as crearEstructura places a While's. */
const CONDITION_INSET = 24;

/**
 * Mete nodos en el cuerpo de una estructura, o los saca al diagrama con
 * `undefined`. En un Case, en el marco `marco` (de fábrica, el que se ve). Lo
 * del borde no se mueve de la suya.
 */
export function meter(g, cat, ids, estructura, marco) {
  // A Context Region's members live in its scope, so they go wherever it goes (DT-131 §3).
  const mete = withRegionMembers(g, ids);
  const s = estructura && nodoDe(g, estructura);
  const conMarcos = s?.tipo === "case-structure" || esSecuencia(s);
  const k = conMarcos ? (marco ?? s.config?.activo ?? 0) : undefined;
  return {
    ...g,
    nodos: g.nodos.map((n) => {
      if (!mete.has(n.id) || cat.bloque(n.tipo).borde || n.id === estructura) return n;
      const { dentro, marco: _, ...resto } = n;
      // A node that leaves its region's scope without the region leaves the region.
      if (resto.region && !mete.has(resto.region)) delete resto.region;
      if (!estructura) return resto;
      return k === undefined ? { ...resto, dentro: estructura } : { ...resto, dentro: estructura, marco: k };
    }),
  };
}

/**
 * Cambia los marcos de un Case (`marcos`: la lista nueva, cada uno con su
 * índice anterior en `de`, o sin él si es nuevo). Lo de un marco quitado se
 * borra; los túneles de salida ganan o pierden sus entradas, que siguen a su
 * marco.
 */
export function fijarMarcos(g, cat, caso, marcos) {
  const antes = new Map(marcos.map((m, i) => [m.de, i]).filter(([d]) => d !== undefined));
  const quitar = g.nodos.filter((n) => n.dentro === caso && n.marco !== undefined && !antes.has(n.marco)).map((n) => n.id);
  g = borrar(g, quitar);
  const limpios = marcos.map(({ de, ...m }) => m);
  const tuneles = new Set(g.nodos.filter((n) => n.dentro === caso && n.tipo === "case-tunnel-out").map((n) => n.id));
  return {
    ...g,
    nodos: g.nodos.map((n) => {
      if (n.id === caso) return { ...n, config: { ...n.config, marcos: limpios, activo: Math.min(n.config?.activo ?? 0, limpios.length - 1) } };
      if (n.dentro === caso && n.marco !== undefined) return { ...n, marco: antes.get(n.marco) };
      if (tuneles.has(n.id)) return { ...n, config: { ...n.config, marcos: limpios.length } };
      return n;
    }),
    cables: g.cables
      .filter((c) => !tuneles.has(c.a.nodo) || antes.has(Number(c.a.puerto.slice(2))))
      .map((c) => (tuneles.has(c.a.nodo) ? { ...c, a: { ...c.a, puerto: `x-${antes.get(Number(c.a.puerto.slice(2)))}` } } : c)),
  };
}

/**
 * Whether the value that comes out of `nodoId` can come from the node `id`: the
 * node itself, or a border node that only passes a value through (tunnels, shift
 * registers, Case output tunnels). The trace stops at anything that computes — a
 * function, a subOVI — so a rename never travels through it.
 */
function llegaDe(g, id, nodoId, vistos = new Set()) {
  if (nodoId === id) return true;
  if (vistos.has(nodoId)) return false;
  vistos.add(nodoId);
  const n = nodoDe(g, nodoId);
  const vieneDe = (puerto) => {
    const cable = g.cables.find((c) => c.a.nodo === nodoId && c.a.puerto === puerto);
    return cable ? llegaDe(g, id, cable.de.nodo, vistos) : false;
  };
  // The wire into the other side of a plain tunnel.
  if (n.tipo === "tunnel-in" || n.tipo === "tunnel-out") return vieneDe("x");
  // A Case output tunnel: the value of the frame that ran, whichever it was.
  if (n.tipo === "case-tunnel-out") return Array.from({ length: n.config?.marcos ?? 0 }, (_, i) => i).some((i) => vieneDe(`x-${i}`));
  // A shift register: the first iteration carries the initial value, the rest what the
  // pair received; the outer output of the right one may give either.
  if (n.tipo === "shift-register-left") return vieneDe("init") || vieneDelPar(g, id, n.config?.par, "value", vistos);
  if (n.tipo === "shift-register-right") return vieneDe("value") || vieneDelPar(g, id, n.config?.par, "init", vistos);
  return false;
}

const vieneDelPar = (g, id, parId, puerto, vistos) => {
  const cable = parId && g.cables.find((c) => c.a.nodo === parId && c.a.puerto === puerto);
  return cable ? llegaDe(g, id, cable.de.nodo, vistos) : false;
};

/**
 * Edits the items of an enum — its type (DT-049) — on the constant, control or
 * indicator `id`: it keeps `{ enum: items }`. The value stays; it only falls back
 * into range when it no longer names an item (measured in LabVIEW: a value out of
 * range after deleting the last item shows item 0). `renombres` (old name → new
 * name, from the rows the dialog saw being edited) is applied to the frames of the
 * Case structures whose selector this enum feeds. A deleted item is not renamed:
 * its frames keep the stale name, are drawn in red and break the Case, as in
 * LabVIEW; the wire stays whole (measured).
 */
export function editarItemsEnum(g, id, items, renombres = {}) {
  g = cambiarNodo(g, id, (n) => {
    const intoRange = (index) => (index === undefined || !items.length ? index : Math.max(0, Math.min(index, items.length - 1)));
    const value = intoRange(n.config?.value);
    const currentValue = intoRange(n.currentValue);
    return { ...n, config: { ...n.config, type: { enum: items }, ...(value !== undefined && { value }) }, ...(currentValue !== undefined && { currentValue }) };
  });
  if (!Object.keys(renombres).length) return g;
  const renombrado = (v) =>
    typeof v === "string"
      ? renombres[v] ?? v
      : v && typeof v === "object"
        ? { ...v, ...(v.min !== undefined && { min: renombres[v.min] ?? v.min }), ...(v.max !== undefined && { max: renombres[v.max] ?? v.max }) }
        : v;
  return {
    ...g,
    nodos: g.nodos.map((n) => {
      if (n.tipo !== "case-structure") return n;
      const selector = g.nodos.find((m) => m.dentro === n.id && m.tipo === "case-selector");
      const cable = selector && g.cables.find((c) => c.a.nodo === selector.id);
      if (!cable || !llegaDe(g, id, cable.de.nodo)) return n;
      return { ...n, config: { ...n.config, marcos: (n.config?.marcos ?? []).map((m) => ({ ...m, ...(m.valores && { valores: m.valores.map(renombrado) }) })) } };
    }),
  };
}

/** Un túnel en el borde de una estructura: de entrada en el izquierdo, de salida en el derecho, a la altura `y`. */
export function crearTunel(g, cat, estructura, dir, y) {
  const s = nodoDe(g, estructura);
  const caso = s.tipo === "case-structure";
  const r = crearNodo(g, cat, dir === "in" ? "tunnel-in" : caso ? "case-tunnel-out" : "tunnel-out", dir === "in" ? s.x : s.x + s.tam.ancho, y);
  return { g: cambiarNodo(r.g, r.id, (n) => ({ ...n, dentro: estructura, ...(caso && dir !== "in" ? { config: { ...n.config, marcos: s.config.marcos.length } } : {}) })), id: r.id };
}

/** Un shift register: su par de nodos en los bordes izquierdo y derecho, a la altura `y`. */
export function crearRegistro(g, cat, estructura, y) {
  const s = nodoDe(g, estructura);
  const izq = crearNodo(g, cat, "shift-register-left", s.x, y);
  const der = crearNodo(izq.g, cat, "shift-register-right", s.x + s.tam.ancho, y);
  let g2 = cambiarNodo(der.g, izq.id, (n) => ({ ...n, dentro: estructura, config: { ...n.config, par: der.id } }));
  g2 = cambiarNodo(g2, der.id, (n) => ({ ...n, dentro: estructura, config: { ...n.config, par: izq.id } }));
  return { g: g2, izquierdo: izq.id, derecho: der.id };
}

/** Las estructuras que hay entre el diagrama del OVI y un ámbito, de fuera a dentro. */
function cadena(g, ambito) {
  const r = [];
  for (let a = ambito; a; a = nodoDe(g, a)?.dentro) r.unshift(a);
  return r;
}

/**
 * Une dos terminales de ámbitos distintos como LabVIEW: el cable pasa por un
 * túnel en el borde de cada estructura que cruza, de salida al subir y de
 * entrada al bajar. Devuelve el diagrama y los ids de los cables, o el motivo.
 */
export function conectarCruzando(g, cat, t1, t2) {
  const [de, a] = t1.dir === "out" ? [t1, t2] : [t2, t1];
  const desde = cadena(g, ambitoDe(g, cat, de.nodo, de.puerto, "out"));
  const hasta = cadena(g, ambitoDe(g, cat, a.nodo, a.puerto, "in"));
  let comun = 0;
  while (comun < desde.length && comun < hasta.length && desde[comun] === hasta[comun]) comun++;
  const yDe = nodoDe(g, de.nodo).y;
  const ids = [];
  let actual = de;
  // Subir: un túnel de salida en cada estructura que se deja.
  // Como LabVIEW: en un For, un túnel de salida nace indexado y uno de entrada
  // también si lo que entra es un array; en un While, no (sin comprobar en la VM).
  const esFor = (s) => nodoDe(g, s)?.tipo === "for-loop";
  const tipoDe = (t) => tipos(g, cat).salidas.get(`${t.nodo}.${t.puerto}`);
  for (const s of desde.slice(comun).reverse()) {
    let t = crearTunel(g, cat, s, "out", yDe);
    if (esFor(s)) t = { g: cambiarNodo(t.g, t.id, (n) => ({ ...n, config: { ...n.config, indexado: true } })), id: t.id };
    // En un Case, el cable entra por la entrada del marco de donde sale.
    const k = marcoDe(t.g, cat, actual.nodo, actual.puerto, "out");
    const puerto = nodoDe(t.g, t.id).tipo === "case-tunnel-out" ? `x-${k ?? 0}` : "x";
    const c = conectar(t.g, cat, actual, { nodo: t.id, puerto, dir: "in" });
    if (c.motivo) return c;
    g = c.g;
    ids.push(c.id);
    actual = { nodo: t.id, puerto: "y", dir: "out" };
  }
  // Bajar: uno de entrada en cada estructura en la que se entra.
  for (const s of hasta.slice(comun)) {
    let t = crearTunel(g, cat, s, "in", nodoDe(g, a.nodo).y);
    if (esFor(s) && esArray(tipoDe(actual))) t = { g: cambiarNodo(t.g, t.id, (n) => ({ ...n, config: { ...n.config, indexado: true } })), id: t.id };
    const c = conectar(t.g, cat, actual, { nodo: t.id, puerto: "x", dir: "in" });
    if (c.motivo) return c;
    g = c.g;
    ids.push(c.id);
    actual = { nodo: t.id, puerto: "y", dir: "out" };
  }
  const c = conectar(g, cat, actual, a);
  if (c.motivo) return c;
  return { g: c.g, ids: [...ids, c.id] };
}

/** The graph with the node `id` replaced by `change(node)`. */
export const cambiarNodo = (g, id, f) => ({ ...g, nodos: g.nodos.map((n) => (n.id === id ? f(n) : n)) });

/**
 * Los codos de un cable: dónde gira, en la capa de presentación. Una lista que
 * alterna x e y y empieza y acaba en x: el cable sale en horizontal, gira en
 * cada x hacia la y siguiente y entra en horizontal. Moverlos no cambia el
 * programa (spec/05 regla 25).
 */
export const fijarCodos = (g, id, codos) => ({ ...g, cables: g.cables.map((c) => (c.id === id ? { ...c, codos } : c)) });

/** El valor de una constante y, si cambia, su tipo (una I32 que recibe un decimal pasa a DBL). */
export const fijarValor = (g, id, value, type) =>
  cambiarNodo(g, id, (n) => ({ ...n, config: { ...n.config, value, ...(type !== undefined ? { type } : {}) } }));

/**
 * Representation: changes the numeric type of a constant, a control or an
 * indicator and converts its values (the default and the current one) to it.
 * The palette's DBL constant is the general numeric one with the representation
 * set, so changing it makes it one. Wires are kept: whatever no longer fits
 * breaks or gets a coercion dot when the types are resolved.
 */
export const fijarRepresentacion = (g, id, tipo) =>
  cambiarNodo(g, id, (n) => {
    if (n.tipo === "const" && tipo === DBL) return n;
    return {
      ...n,
      tipo: n.tipo === "const" ? "num-const" : n.tipo,
      config: { ...n.config, type: tipo, value: convertirValor(n.config?.value ?? 0, tipo) },
      ...(n.currentValue !== undefined && { currentValue: convertirValor(n.currentValue, tipo) }),
    };
  });

/** Cambia campos de la configuración de un nodo: el modo de Compound Arithmetic, sus entradas invertidas… */
export const fijarConfig = (g, id, cambios) => cambiarNodo(g, id, (n) => ({ ...n, config: { ...n.config, ...cambios } }));

const indice = (puerto) => Number(puerto.slice(puerto.lastIndexOf("-") + 1));
const conIndice = (puerto, i) => `${puerto.slice(0, puerto.lastIndexOf("-") + 1)}${i}`;

/**
 * Renumera las entradas de un nodo con entradas variables: `f` da el índice
 * nuevo de cada una, o -1 si desaparece. Sus cables y sus marcas de invertida
 * la siguen; los de las que desaparecen se borran (spec/05 regla 30).
 */
function renumerar(g, id, n, f) {
  const cables = [];
  for (const c of g.cables) {
    if (c.a.nodo !== id || !/-\d+$/.test(c.a.puerto)) {
      cables.push(c);
      continue;
    }
    const nuevo = f(indice(c.a.puerto));
    if (nuevo >= 0) cables.push({ ...c, a: { ...c.a, puerto: conIndice(c.a.puerto, nuevo) } });
  }
  const g2 = cambiarNodo({ ...g, cables }, id, (nodo) => ({
    ...nodo,
    config: {
      ...nodo.config,
      inputs: n,
      inverted: (nodo.config?.inverted ?? []).flatMap((p) => (p === "result" ? [p] : f(indice(p)) >= 0 ? [conIndice(p, f(indice(p)))] : [])),
    },
  }));
  return g2;
}

/** Fija cuántas entradas tiene el nodo: se añaden o se quitan por abajo, como al estirarlo. */
export function fijarEntradas(g, cat, id, n) {
  const nodo = g.nodos.find((k) => k.id === id);
  const n2 = Math.max(cat.bloque(nodo.tipo).entradas.minimo, n);
  return renumerar(g, id, n2, (i) => (i < n2 ? i : -1));
}

/**
 * Estirar por arriba: `extra` entradas nuevas encima (negativo: se quitan las
 * de arriba), y las que había bajan de índice con sus cables.
 */
export function desplazarEntradas(g, cat, id, extra) {
  const nodo = g.nodos.find((k) => k.id === id);
  const n = cat.puertos(nodo).in.length;
  return renumerar(g, id, n + extra, (k) => (k + extra >= 0 ? k + extra : -1));
}

/** Add Input sobre una entrada: la nueva va justo debajo. */
export function anadirEntrada(g, cat, id, puerto) {
  const nodo = g.nodos.find((k) => k.id === id);
  const n = cat.puertos(nodo).in.length;
  const i = indice(puerto);
  return renumerar(g, id, n + 1, (k) => (k > i ? k + 1 : k));
}

/** Remove Input sobre una entrada: se va ella, con su cable, y las de debajo suben. */
export function quitarEntrada(g, cat, id, puerto) {
  const nodo = g.nodos.find((k) => k.id === id);
  const n = cat.puertos(nodo).in.length;
  if (n <= cat.bloque(nodo.tipo).entradas.minimo) return g;
  const i = indice(puerto);
  return renumerar(g, id, n - 1, (k) => (k === i ? -1 : k > i ? k - 1 : k));
}

/** Invert: la entrada o la salida se invierte; en el diagrama lleva un circulito. */
export const alternarInvertida = (g, id, puerto) =>
  cambiarNodo(g, id, (n) => {
    const inv = n.config?.inverted ?? [];
    return { ...n, config: { ...n.config, inverted: inv.includes(puerto) ? inv.filter((p) => p !== puerto) : [...inv, puerto] } };
  });

/** Visible Items ▸ Terminals: el nodo enseña sus terminales en vez de su icono. */
export const alternarTerminales = (g, id) =>
  cambiarNodo(g, id, (n) => ({ ...n, vista: { ...n.vista, terminales: !n.vista?.terminales } }));

/**
 * Une dos terminales, en el orden en que se pulsaron. Devuelve el diagrama y,
 * si no se pudo, el motivo (spec/05 regla 31). Un cable entre tipos que no
 * convierten sí se crea, roto, como en LabVIEW (spec/06-visual.md §5.1): lo
 * dice `tipos()`. Lo que no se crea es lo que no tiene sentido como cable.
 */
export function conectar(g, cat, t1, t2, codos) {
  if (t1.dir === t2.dir) {
    const motivo = t1.dir === "out" ? "Both terminals are outputs: a wire goes from an output to an input." : "Both terminals are inputs: a wire needs an output to feed it.";
    return { g, motivo };
  }
  const [de, a] = t1.dir === "out" ? [t1, t2] : [t2, t1];
  cat.puerto(nodoDe(g, de.nodo), de.puerto, "out");
  cat.puerto(nodoDe(g, a.nodo), a.puerto, "in");
  // DT-041: un cable no cruza el borde de una estructura; para eso están los túneles (conectarCruzando).
  if (ambitoDe(g, cat, de.nodo, de.puerto, "out") !== ambitoDe(g, cat, a.nodo, a.puerto, "in"))
    return { g, motivo: "The two terminals are on different sides of a structure's border: the wire has to go through a tunnel." };
  const [m1, m2] = [marcoDe(g, cat, de.nodo, de.puerto, "out"), marcoDe(g, cat, a.nodo, a.puerto, "in")];
  // En una secuencia, un marco pasa datos a uno posterior; nunca a uno anterior.
  const secuencia = esSecuencia(nodoDe(g, ambitoDe(g, cat, de.nodo, de.puerto, "out")));
  if (secuencia && m1 !== undefined && m2 !== undefined && m1 > m2) return { g, motivo: "A sequence frame only passes data to the frames after it." };
  if (!secuencia && m1 !== undefined && m2 !== undefined && m1 !== m2) return { g, motivo: "The two terminals are in different frames of the Case." };
  const ya = g.cables.find((c) => c.de.nodo === de.nodo && c.de.puerto === de.puerto && c.a.nodo === a.nodo && c.a.puerto === a.puerto);
  if (ya) return { g, id: ya.id };
  // Regla 32: la entrada ocupada se queda con el cable nuevo.
  const cables = g.cables.filter((c) => !(c.a.nodo === a.nodo && c.a.puerto === a.puerto));
  const id = `c${g.siguiente}`;
  const cable = { id, de: { nodo: de.nodo, puerto: de.puerto }, a: { nodo: a.nodo, puerto: a.puerto } };
  if (codos) cable.codos = codos;
  const conCable = { ...g, cables: [...cables, cable], siguiente: g.siguiente + 1 };
  return { g: nameUnbundleRows(ajustarIndices(conCable, cat, a), cat, a), id };
}

/** The nodes whose rows name elements of the cluster wired in: Unbundle By Name (DT-050) and Bundle By Name (DT-083). */
const NAMED_ROW_BLOCKS = new Set(["unbundle-by-name", "bundle-by-name"]);
export const hasNamedRows = (node) => NAMED_ROW_BLOCKS.has(node?.tipo);

/** A row's terminal: an output of Unbundle By Name, an input of Bundle By Name. */
const rowWireEnd = (node) => (node.tipo === "bundle-by-name" ? "a" : "de");

/**
 * Unbundle By Name and Bundle By Name give each row that has no name yet the
 * element after the row above it (the first row, the first element; past the
 * last element, the last again), as LabVIEW does when a cluster is wired or the
 * node grows (labview-captures/reports/2026-10-15-unbundle-by-name.md, Q1 and Q2;
 * 2026-11-06-bundle-by-name.md, Q2). Rows that already have a name keep it (DT-050).
 */
function nameUnbundleRows(g, cat, destino) {
  const node = nodoDe(g, destino.nodo);
  if (!hasNamedRows(node)) return g;
  const fields = unbundleInput(g, cat, node.id)?.cluster.map((f) => f.name);
  if (!fields?.length) return g;
  const rows = node.config?.items ?? cat.bloque(node.tipo).config.items.value;
  if (!rows.includes(null)) return g;
  const named = [];
  for (const field of rows) {
    const previous = named.length ? fields.indexOf(named[named.length - 1]) : -1;
    named.push(field ?? fields[Math.min(previous + 1, fields.length - 1)]);
  }
  return cambiarNodo(g, node.id, (n) => ({ ...n, config: { ...n.config, items: named } }));
}

/** The cluster wired into an Unbundle By Name or a Bundle By Name, or undefined when nothing is wired. */
function unbundleInput(g, cat, nodeId) {
  const wire = g.cables.find((c) => c.a.nodo === nodeId && c.a.puerto === "cluster" && conectado(c));
  const type = wire && tipos(g, cat).salidas.get(`${wire.de.nodo}.${wire.de.puerto}`);
  return esCluster(type) ? type : undefined;
}

/**
 * Grows or shrinks an Unbundle By Name or a Bundle By Name to `count` rows, as dragging its bottom
 * handle does: new rows are named after the row above them (measured), and the
 * wires of the rows that go away are deleted (shrinking is unverified in LabVIEW).
 */
export function resizeUnbundleRows(g, cat, nodeId, count) {
  const node = nodoDe(g, nodeId);
  const rows = node.config?.items ?? cat.bloque(node.tipo).config.items.value;
  const items = count > rows.length ? [...rows, ...Array(count - rows.length).fill(null)] : rows.slice(0, Math.max(1, count));
  const resized = cambiarNodo(g, nodeId, (n) => ({ ...n, config: { ...n.config, items } }));
  const end = rowWireEnd(node);
  const ports = cat.puertos(nodoDe(resized, nodeId));
  const kept = new Set((end === "a" ? ports.in : ports.out).map((p) => p.name));
  const pruned = { ...resized, cables: resized.cables.filter((c) => c[end].nodo !== nodeId || kept.has(c[end].puerto)) };
  return nameUnbundleRows(pruned, cat, { nodo: nodeId });
}

/** Select Item: the row shows another element; its wire stays and takes the new type (measured). */
export function selectUnbundleItem(g, nodeId, row, field) {
  return cambiarNodo(g, nodeId, (n) => ({ ...n, config: { ...n.config, items: n.config.items.map((f, k) => (k === row ? field : f)) } }));
}

/**
 * Remove Element: the row goes with its wire, and the rows below move up with
 * theirs (measured on the last row; on another row, unverified). The last row
 * left is never removed.
 */
export function removeUnbundleRow(g, cat, nodeId, row) {
  const node = nodoDe(g, nodeId);
  const rows = node.config?.items ?? cat.bloque(node.tipo).config.items.value;
  if (rows.length <= 1) return g;
  const port = (k) => `element-${k}`;
  const end = rowWireEnd(node);
  const rowOf = (c) => (c[end].nodo === nodeId && c[end].puerto.startsWith("element-") ? Number(c[end].puerto.slice("element-".length)) : -1);
  const cables = g.cables
    .filter((c) => rowOf(c) !== row)
    .map((c) => (rowOf(c) > row ? { ...c, [end]: { ...c[end], puerto: port(rowOf(c) - 1) } } : c));
  return cambiarNodo({ ...g, cables }, nodeId, (n) => ({ ...n, config: { ...n.config, items: rows.filter((_, k) => k !== row) } }));
}

/**
 * Index Array shows one index per dimension of the array wired to it, as
 * LabVIEW does by itself (DT-044); the wires of indices that disappear go away.
 */
function ajustarIndices(g, cat, destino) {
  const nodo = nodoDe(g, destino.nodo);
  if (nodo.tipo !== "index-array" || destino.puerto !== "array") return g;
  const cable = g.cables.find((c) => c.a.nodo === nodo.id && c.a.puerto === "array");
  const dims = dimensionsOf(tipos(g, cat).salidas.get(`${cable.de.nodo}.${cable.de.puerto}`));
  if (!dims || dims === (nodo.config?.dims ?? 1)) return g;
  const conDims = cambiarNodo(g, nodo.id, (n) => ({ ...n, config: { ...n.config, dims } }));
  const quedan = new Set(cat.puertos(nodoDe(conDims, nodo.id)).in.map((p) => p.name));
  return { ...conDims, cables: conDims.cables.filter((c) => c.a.nodo !== nodo.id || quedan.has(c.a.puerto)) };
}

/**
 * Orden topológico (Kahn). Lo que queda fuera está en un ciclo: se devuelve
 * como dato, con los nodos implicados (regla 9).
 */
export function orden(g) {
  const entran = new Map(g.nodos.map((n) => [n.id, 0]));
  const salen = new Map(g.nodos.map((n) => [n.id, []]));
  for (const c of g.cables.filter(conectado)) {
    entran.set(c.a.nodo, entran.get(c.a.nodo) + 1);
    salen.get(c.de.nodo).push(c.a.nodo);
  }
  const listos = g.nodos.filter((n) => entran.get(n.id) === 0).map((n) => n.id);
  const orden = [];
  while (listos.length) {
    const id = listos.shift();
    orden.push(id);
    for (const d of salen.get(id)) {
      entran.set(d, entran.get(d) - 1);
      if (entran.get(d) === 0) listos.push(d);
    }
  }
  const ciclo = g.nodos.map((n) => n.id).filter((id) => !orden.includes(id));
  return { orden, ciclo };
}

/** Sustituye las variables de un tipo declarado. */
function sustituir(t, vars) {
  if (t && typeof t === "object") {
    if ("num" in t) {
      const v = vars[t.num] ?? DBL;
      return t.flotante && esEntero(v) ? DBL : v;
    }
    // The functions that split or join numbers: half or double the bits, unsigned. An enum counts as its U16.
    if ("mitad" in t || "doble" in t) {
      const v = vars[t.mitad ?? t.doble];
      if (!esNumerico(v)) return undefined;
      return `u${Math.min(64, Math.max(8, NUMERICOS[representacion(v)].bits * ("mitad" in t ? 0.5 : 2)))}`;
    }
    if ("elemOArray" in t) return vars[t.elemOArray] ?? DBL;
    if ("logico" in t) {
      // Sin nada cableado, booleano; con coma flotante, el entero de sus mismos bits.
      const v = vars[t.logico] ?? "boolean";
      return esNumerico(v) && !esEntero(v) ? (v === "sgl" ? "i32" : "i64") : v;
    }
    // Comparison: un booleano, un número o una cadena; sin nada cableado, DBL.
    if ("escalar" in t) return vars[t.escalar] ?? t.defecto ?? DBL;
    // Las funciones de carácter (Decimal Digit?…): una cadena o un número; sin nada cableado, una cadena.
    if ("texto" in t) return vars[t.texto] ?? "string";
    // A path or a string: Build Path's name, which with nothing wired is a path (as since LabVIEW 2020),
    // and Empty String/Path?, which is a string.
    if ("pathOrString" in t) return vars[t.pathOrString] ?? t.defecto ?? PATH;
    // A file function's `file`: a path or a file refnum; with nothing wired, a path (the dialog).
    if ("pathOrRefnum" in t) return vars[t.pathOrRefnum] ?? PATH;
    // A Call Library Function Node's pointer-sized integer: a number, or the DAQ task wired to it.
    if ("numberOrTask" in t) return vars[t.numberOrTask] ?? t.number;
    // Write to Text File's text: a string, or a 1D array of strings written as lines; a string unwired.
    if ("textOrLines" in t) return vars[t.textOrLines] ?? "string";
    // The spreadsheet functions' array: one or two dimensions of numbers or strings; unwired, its default (DT-067).
    if ("spreadsheetArray" in t) return vars[t.spreadsheetArray] ?? t.defecto;
    // An input that says whether it is wired, and an output whose type follows it: Read Lines gives an
    // array of strings with count wired and a string, the next line, without it (measured).
    if ("marksWired" in t) return t.is;
    if ("ifWired" in t) return sustituir(vars[t.ifWired] ? t.then : t.else, vars);
    if ("var" in t) return vars[t.var];
    // A queue's refnum, of the element type its variable holds (DT-130).
    if ("queueOf" in t) return vars[t.queueOf] === undefined ? undefined : queueRefnum(vars[t.queueOf]);
    if ("clusterOf" in t) return vars[t.clusterOf];
    // An unwired Bundle's output: the cluster of its rows' types (DT-098).
    if ("rowsCluster" in t) return rowsClusterType(t.rowsCluster, vars);
    // An element looked up by name in the cluster wired in; none of that name, no type (DT-050).
    if ("fieldOf" in t) return vars[t.fieldOf]?.cluster.find((f) => f.name === t.field)?.type;
    if ("array" in t) {
      const e = sustituir(t.array, vars);
      // A dimension count written as a number stays: a Call Library parameter of a 2D array is a 2D array, not a 1D one.
      // Blocks also write `dims` as a word ("any", "config") that other code reads; those are left to it.
      return e === undefined ? undefined : arrayOf(e, Number.isInteger(t.dims) ? t.dims : 1);
    }
  }
  return t;
}

/**
 * The dimensions of Build Array (DT-044, measured in LabVIEW 2026 Q3): inputs
 * that all have the same dimensions are stacked into one more (two 1D give a
 * 2D, two 2D a 3D); otherwise the largest ones are appended to (a 2D and a 1D
 * give a 2D with one more row, an element and a 1D a longer 1D). With
 * Concatenate Inputs, arrays are joined without adding a dimension. An input
 * with fewer than one dimension less breaks its wire. `null` if the node is
 * not a Build Array.
 */
function dimensionesDeBuildArray(n, ins, tipoQueLlega) {
  if (n.tipo !== "build-array") return null;
  const entradas = ins.filter((p) => p.type && typeof p.type === "object" && "elemOArray" in p.type);
  const dims = entradas.map((p) => tipoQueLlega(p.name)).filter((t) => t !== undefined).map(dimensionsOf);
  const mayor = Math.max(0, ...dims);
  const todasIguales = dims.length > 0 && dims.every((d) => d === mayor);
  const salida = n.config?.concatenate ? Math.max(mayor, 1) : todasIguales ? mayor + 1 : mayor;
  return {
    salida,
    entrada: (nombrePuerto, elemento) => {
      if (elemento === undefined || !entradas.some((p) => p.name === nombrePuerto)) return elemento;
      const llega = dimensionsOf(tipoQueLlega(nombrePuerto));
      const esperado = llega >= salida - 1 ? llega : salida - 1;
      return esperado === 0 ? elemento : arrayOf(elemento, esperado);
    },
  };
}

/** The element of each instance of Read Delimited Spreadsheet: Double, Integer (I64), System String and UTF-8 String (measured). */
export const DELIMITED_INSTANCE_ELEMENTS = Object.freeze({ double: DBL, integer: "i64", string: "string", "utf-8-string": "string" });

/**
 * The type of an output that depends on what is wired, not only on the
 * variables (DT-044, measured in LabVIEW 2026 Q3):
 * - `sizesOf`: Array Size gives an I32 for a 1D array and a 1D array of I32,
 *   one size per dimension, for more.
 * - `indexedFrom`: Index Array takes one dimension away for each wired index; in
 *   1D the index defaults to 0 and gives the element.
 */
function tipoDeSalida(declarado, vars, nodo, ins, tipoEntrada, cableada) {
  if (declarado && typeof declarado === "object" && "sizesOf" in declarado) {
    const array = tipoEntrada(declarado.sizesOf);
    return esArray(array) && dimensionsOf(array) > 1 ? { array: "i32" } : "i32";
  }
  if (declarado && typeof declarado === "object" && "indexedFrom" in declarado) {
    const array = tipoEntrada(declarado.indexedFrom);
    if (!esArray(array)) return undefined;
    const dims = dimensionsOf(array);
    if (dims === 1) return array.array;
    const indices = ins.filter((p) => p.name.startsWith("index"));
    const unwired = indices.filter((p) => !cableada(p.name)).length;
    return unwired === 0 ? array.array : arrayOf(array.array, unwired);
  }
  // Read Delimited Spreadsheet: its instance, chosen on the node, gives the element of its arrays (DT-067 §9).
  if (declarado && typeof declarado === "object" && "delimitedInstance" in declarado) {
    const element = DELIMITED_INSTANCE_ELEMENTS[nodo.config?.instance ?? "double"];
    return declarado.dims === 1 ? { array: element } : arrayOf(element, declarado.dims);
  }
  // Initialize Array: as many dimensions as size inputs.
  if (declarado && typeof declarado === "object" && declarado.dims === "config") {
    const e = sustituir(declarado.array, vars);
    return e === undefined ? undefined : arrayOf(e, nodo.config?.dims ?? 1);
  }
  return sustituir(declarado, vars);
}

/**
 * Lleva un tipo a lo que admite la variable que lo declara: `entero` (la coma
 * flotante pasa al entero de sus mismos bits, como en los modos bit a bit),
 * `min` y `max` (los bits, para Split Number y Join Numbers).
 */
function restringir(t, decl) {
  if (!esNumerico(t)) return t;
  if (decl.entero && !esEntero(t)) t = t === "sgl" ? "i32" : "i64";
  const { bits, signo } = NUMERICOS[typeof t === "string" ? t : "u16"];
  const con = (n) => `${signo ? "i" : "u"}${n}`;
  if (decl.min && bits < decl.min) return con(decl.min);
  if (decl.max && bits > decl.max) return con(decl.max);
  return t;
}

/** Liga las variables de un tipo declarado con el tipo que le llega por el cable. */
function ligar(declarado, llega, vars) {
  if (!declarado || typeof declarado !== "object" || llega === undefined) return;
  if ("num" in declarado) {
    // Not A Number/Path/Refnum? takes a path, a file refnum or a control reference as well as a number (DT-067, DT-072).
    if (declarado.orPath && (llega === PATH || llega === FILE_REFNUM || esRefnum(llega))) {
      vars[declarado.num] ??= llega;
      return;
    }
    if (!esNumerico(llega)) return;
    vars[declarado.num] = restringir(vars[declarado.num] === undefined ? llega : comun(vars[declarado.num], llega), declarado);
  } else if ("logico" in declarado) {
    // Booleano o numérico: lo que llega primero decide; lo otro, después, rompe el cable.
    if (llega !== "boolean" && !esNumerico(llega)) return;
    const v = vars[declarado.logico];
    vars[declarado.logico] = v === undefined ? llega : v === "boolean" || llega === "boolean" ? v : comun(v, llega);
  } else if ("escalar" in declarado) {
    // Booleano, cadena, cluster o número: lo que llega primero decide; mezclar clases rompe el cable.
    // Comprobado en LabVIEW 2026 Q3 (docs/reference/labview-errors.md §8): un túnel
    // de Case y Select aceptan clusters y cadenas; I32 con DBL da DBL; cadena con número rompe el cable.
    // A path is compared too (DT-067), never mixed with a string: the second wire breaks.
    // A Case tunnel takes any type (`anyType`): a VISA resource name or a DAQ task passes through it as in LabVIEW.
    if (!declarado.anyType && llega !== "boolean" && llega !== "string" && llega !== PATH && !esNumerico(llega) && !esCluster(llega)) return;
    const v = vars[declarado.escalar];
    vars[declarado.escalar] = v === undefined ? llega : !esNumerico(v) || !esNumerico(llega) ? v : comun(v, llega);
  } else if ("texto" in declarado) {
    if (llega !== "string" && !esNumerico(llega)) return;
    if (vars[declarado.texto] === undefined) vars[declarado.texto] = llega;
  } else if ("pathOrString" in declarado) {
    if ((llega === PATH || llega === "string") && vars[declarado.pathOrString] === undefined) vars[declarado.pathOrString] = llega;
  } else if ("numberOrTask" in declarado) {
    if (isDaqTask(llega) && vars[declarado.numberOrTask] === undefined) vars[declarado.numberOrTask] = llega;
  } else if ("pathOrRefnum" in declarado) {
    if ((llega === PATH || llega === FILE_REFNUM) && vars[declarado.pathOrRefnum] === undefined) vars[declarado.pathOrRefnum] = llega;
  } else if ("marksWired" in declarado) {
    vars[declarado.marksWired] = true;
  } else if ("textOrLines" in declarado) {
    const isLines = esArray(llega) && dimensionsOf(llega) === 1 && llega.array === "string";
    if ((llega === "string" || isLines) && vars[declarado.textOrLines] === undefined) vars[declarado.textOrLines] = llega;
  } else if ("spreadsheetArray" in declarado) {
    // A Boolean, cluster or path array, or one of more than two dimensions, breaks the wire (measured on Boolean).
    const element = esArray(llega) ? llega.array : undefined;
    const dimensionsFit = declarado.dims === undefined ? dimensionsOf(llega) <= 2 : dimensionsOf(llega) === declarado.dims;
    const fits = dimensionsFit && (element === "string" || esNumerico(element));
    if (fits && vars[declarado.spreadsheetArray] === undefined) vars[declarado.spreadsheetArray] = llega;
  } else if ("var" in declarado) {
    if (vars[declarado.var] === undefined) vars[declarado.var] = llega;
  } else if ("queueOf" in declarado) {
    if (isQueueRefnum(llega) && vars[declarado.queueOf] === undefined) vars[declarado.queueOf] = llega.of;
  } else if ("clusterOf" in declarado) {
    if (esCluster(llega) && vars[declarado.clusterOf] === undefined) vars[declarado.clusterOf] = llega;
  } else if ("array" in declarado && esArray(llega)) {
    // A port declared with `dims: "any"` takes an array of any dimensions and its
    // variable the rest (DT-044); any other array port, only one dimension.
    if (declarado.dims === "any") ligar(declarado.array, withoutOneDimension(llega), vars);
    else if (dimensionsOf(llega) === 1) ligar(declarado.array, llega.array, vars);
  }
  // Una entrada de Build Array: un elemento o un array de elementos; E es el elemento.
  else if ("elemOArray" in declarado) {
    const e = esArray(llega) ? llega.array : llega;
    if (vars[declarado.elemOArray] === undefined) vars[declarado.elemOArray] = e;
    else if (esNumerico(e) && esNumerico(vars[declarado.elemOArray])) vars[declarado.elemOArray] = comun(vars[declarado.elemOArray], e);
  }
}

/**
 * Los tipos del diagrama, resueltos hacia delante en orden topológico (regla
 * 2c): el tipo de cada terminal de cada nodo, y de cada cable su tipo, si
 * lleva un punto de coerción en su entrada y, si está roto, por qué.
 *
 * Una variable numérica sin nada cableado queda en DBL, que es lo que enseña
 * LabVIEW en una función sin cablear.
 */
/**
 * The type of the panel object a Property Node is linked to, by its node name, or that the control reference wired
 * into it points at (DT-072 §2); undefined when there is none.
 */
export function linkedControlType(g, cat, node) {
  const linked = g.nodos.find((candidate) => candidate.name === (node.config?.link ?? referencedControlName(g, node)));
  return linked && panelObjectType(cat, linked);
}

/**
 * The type a Local Variable carries: its object's (DT-111). A Waveform Chart's local carries one point, a DBL (measured,
 * reports/2026-11-28-local-variable-behavior.md Q8); a chart of arrays or clusters through a local is not measured.
 */
export function localVariableType(g, cat, node) {
  const object = linkedObject(g, node);
  if (!object) return undefined;
  return object.tipo === "waveform-chart" ? DBL : panelObjectType(cat, object);
}

/**
 * The type a node linked to a panel object carries: a local's object, a global's item, a Property Node's control or,
 * with a reference wired, the data type `dataTypeOfReference(node)` gives.
 */
function linkedType(g, cat, node, dataTypeOfReference) {
  if (node.tipo === LOCAL_VARIABLE) return localVariableType(g, cat, node);
  if (node.tipo === GLOBAL_VARIABLE) return globalVariableType(cat, node);
  return linkedControlType(g, cat, node) ?? dataTypeOfReference(node);
}

/** The type a Global Variable carries: its item's, in the global it links (DT-116); undefined while either is missing. */
export function globalVariableType(cat, node) {
  const global = cat.findGlobal?.(node.config?.global);
  const object = global && itemObject(global, node.config?.item);
  return object && panelObjectType(global.cat, object);
}

/** The type of the value a panel control or indicator holds. */
export function panelObjectType(cat, panelObject) {
  const block = cat.bloque(panelObject.tipo);
  if (block["type-from"] === "config") return panelObject.config?.type ?? block.config?.default?.type;
  const { in: inputs, out: outputs } = cat.puertos(panelObject);
  return [...outputs, ...inputs][0]?.type;
}

/** The node name of the control a control reference wired into `node`'s reference terminal points at, if any. */
function referencedControlName(g, node) {
  const wire = g.cables.find((candidate) => candidate.a.nodo === node.id && candidate.a.puerto === "reference");
  const source = wire && g.nodos.find((candidate) => candidate.id === wire.de.nodo);
  return source?.tipo === "control-reference" ? source.config?.link ?? undefined : undefined;
}

/**
 * Why a wire into a polymorphic node is broken (DT-074 §5): LabVIEW's message, and what Solder adds to it. On
 * Automatic, no instance takes what is wired: what came in and which instances there are. With an instance picked
 * by hand, what that instance expects there. Null when the wire does not end on a polymorphic node.
 */
function polymorphicWireReason(g, cat, wire, outputTypes, expected) {
  const node = nodoDe(g, wire.a.nodo);
  const callee = cat.polymorphicOf?.(node);
  if (!callee) return null;
  const inputs = cat.puertos(node).in;
  // Solder's own words (DT-074 §5): a terminal with no label is named by the instance's terminal, so the reason still says where.
  const labelOf = (portName) => {
    const port = inputs.find((candidate) => candidate.name === portName);
    return port?.label || port?.calleeName || portName;
  };
  if (!isAutomatic(node, callee.polymorphic)) {
    const instance = callee.polymorphic.instances[selectedInstance(node, callee.polymorphic)];
    return `${DIFFERENT_TYPES_MESSAGE} The instance "${instance.menuName}" expects ${nombre(expected)} at "${labelOf(wire.a.puerto)}" and the wire carries ${nombre(outputTypes.get(`${wire.de.nodo}.${wire.de.puerto}`))}.`;
  }
  const wired = g.cables.filter((other) => other.a.nodo === node.id && conectado(other));
  const descriptions = wired.map((other) => `${nombre(outputTypes.get(`${other.de.nodo}.${other.de.puerto}`))} at "${labelOf(other.a.puerto)}"`);
  return noInstanceFitsDetail(callee.polymorphic, descriptions);
}

/**
 * Automatic (DT-074 §3): each polymorphic node on Automatic calls the instance that what is wired into it picks
 * (core/model/polymorphic.mjs `automaticChoice`), written in its config as `selected`, as LabVIEW keeps Selected Type
 * while Automatic is on. A node's choice changes the types it gives downstream, so it is repeated until nothing
 * changes. Returns `g` itself when every node already calls its instance.
 */
export function adaptPolymorphicNodes(g, cat) {
  const automaticNodes = g.nodos.filter((node) => {
    const callee = cat.polymorphicOf?.(node);
    return callee && isAutomatic(node, callee.polymorphic);
  });
  // Most diagrams call no polymorphic OVI: resolving every type for nothing would slow each edit.
  if (!automaticNodes.length) return g;
  let adapted = g;
  for (let pass = 0; pass <= automaticNodes.length; pass++) {
    const resolved = tipos(adapted, cat);
    let changed = false;
    for (const { id } of automaticNodes) {
      const node = nodoDe(adapted, id);
      const callee = cat.polymorphicOf(node);
      const instancePorts = callee.instances.map((instance) => (instance ? renamedByCell(connectorPorts(instance)) : null));
      const wiredTypes = new Map(adapted.cables.filter((wire) => wire.a.nodo === id && conectado(wire)).map((wire) => [wire.a.puerto, resolved.salidas.get(`${wire.de.nodo}.${wire.de.puerto}`)]));
      const choice = automaticChoice(instancePorts, wiredTypes);
      if (choice === selectedInstance(node, callee.polymorphic)) continue;
      adapted = fijarConfig(adapted, id, { selected: choice });
      changed = true;
    }
    if (!changed) break;
  }
  return adapted;
}

export function tipos(original, cat) {
  // A Feedback Node is resolved as its two halves (DT-109); its terminals get their types back below.
  const g = withFeedbackHalves(original);
  const r = resolverTipos(g, cat, new Map());
  // Un shift register sin valor inicial cableado toma el tipo de lo que le entra
  // por la derecha, que se resuelve después que él: segunda pasada (DT-041).
  const pistas = new Map();
  for (const n of g.nodos) {
    if (n.tipo !== "shift-register-left" || g.cables.some((c) => c.a.nodo === n.id)) continue;
    const c = g.cables.find((k) => k.a.nodo === n.config?.par && k.a.puerto === "value");
    const t = c && r.salidas.get(`${c.de.nodo}.${c.de.puerto}`);
    if (t !== undefined) pistas.set(n.id, t);
  }
  for (const [id, hint] of feedbackTypeHints(g, r)) pistas.set(id, hint);
  const resolved = pistas.size ? resolverTipos(g, cat, pistas) : r;
  return g === original ? resolved : withNodeTerminals(g, resolved);
}

function resolverTipos(g, cat, pistas) {
  const { orden: ord, ciclo } = orden(g);
  const enCiclo = new Set(ciclo);
  const salidas = new Map(); // `${nodo}.${puerto}` → tipo
  const entradas = new Map();
  const llegaA = new Map(g.cables.filter(conectado).map((c) => [`${c.a.nodo}.${c.a.puerto}`, c]));

  /** The data type the strict refnum wired into an explicit Property Node's reference carries, if any. */
  const referencedDataType = (n) => {
    const c = llegaA.get(`${n.id}.reference`);
    const incoming = c && salidas.get(`${c.de.nodo}.${c.de.puerto}`);
    return esRefnum(incoming) ? incoming.of : undefined;
  };
  const resolverNodo = (n) => {
    const b = cat.bloque(n.tipo);
    const { in: ins, out: outs } = cat.puertos(n);
    const vars = {};
    // A Feedback Node's store half takes its node's type before its wire's, which is coerced or broken there (DT-109).
    if (n.tipo === FEEDBACK_STORE && pistas.has(n.id)) vars.T = pistas.get(n.id);
    // El tipo de un nodo que lo toma de su configuración: el suyo o, si no lo
    // tiene escrito, el que declara el catálogo (un control sin tocar es DBL).
    const configured = b["type-from"] === "config" ? (n.config?.type ?? b.config?.default?.type) : undefined;
    // A control reference is strict: its refnum carries the data type of the control it points at.
    const tipoConfig = n.tipo === "control-reference" && esRefnum(configured) ? strictRefnum(configured.refnum, linkedControlType(g, cat, n)) : configured;
    if (tipoConfig) {
      for (const p of [...outs, ...ins]) if (p.type?.var) vars[p.type.var] = tipoConfig;
    }
    // A Property Node linked to a control: its Value rows carry the control's type (DT-072).
    if (b["type-from"] === "link") vars[LINKED_CONTROL_TYPE] = linkedType(g, cat, n, referencedDataType);
    for (const p of ins) {
      const c = llegaA.get(`${n.id}.${p.name}`);
      if (c && !enCiclo.has(c.de.nodo)) ligar(p.type, salidas.get(`${c.de.nodo}.${c.de.puerto}`), vars);
    }
    if (pistas.has(n.id) && vars.T === undefined) vars.T = pistas.get(n.id);
    // Sin nada cableado, una variable con `defecto` toma ese tipo (Split Number es U32).
    for (const p of ins) {
      const d = p.type;
      if (d && typeof d === "object" && "num" in d && d.defecto && vars[d.num] === undefined) vars[d.num] = d.defecto;
    }
    // En los modos bit a bit (AND, OR, XOR de Compound Arithmetic) la operación
    // es entera: la coma flotante pasa al entero de sus mismos bits.
    // Con booleanos (como sale de la paleta Boolean) opera sobre booleanos.
    if (b["modos-bit-a-bit"]?.includes(n.config?.mode ?? b.config?.mode?.value)) {
      const llegaBooleano = ins.some((p) => {
        const c = llegaA.get(`${n.id}.${p.name}`);
        return c && salidas.get(`${c.de.nodo}.${c.de.puerto}`) === "boolean";
      });
      if (llegaBooleano) for (const p of [...ins, ...outs]) if (p.type?.num && !vars[p.type.num]) vars[p.type.num] = "boolean";
      for (const p of [...ins, ...outs]) if (p.type?.num && !vars[p.type.num]) vars[p.type.num] = DBL;
      for (const [k, v] of Object.entries(vars)) if (esNumerico(v) && !esEntero(v)) vars[k] = v === "sgl" ? "i32" : "i64";
    }
    // Compound Arithmetic in Multiply mode with an inverted input divides: integers are taken as DBL and so is the
    // result (measured in LabVIEW 2026 Q3, labview-captures/reports/2026-11-16-numeric-edges.md Q2: I32 6 × 1/4 is
    // 1.5 and 6 × 1/0 is Inf). An inverted output alone is not measured, and keeps the type of the inputs.
    if (n.tipo === "compound-arithmetic" && (n.config?.mode ?? b.config?.mode?.value) === "multiply" && (n.config?.inverted ?? []).some((inverted) => inverted !== "result")) {
      for (const [variable, bound] of Object.entries(vars)) if (esNumerico(bound) && esEntero(bound)) vars[variable] = DBL;
    }
    const construido = dimensionesDeBuildArray(n, ins, (puerto) => {
      const c = llegaA.get(`${n.id}.${puerto}`);
      return c ? salidas.get(`${c.de.nodo}.${c.de.puerto}`) : undefined;
    });
    for (const p of ins) {
      let t = sustituir(p.type, vars);
      if (construido) t = construido.entrada(p.name, t);
      // Replace and Insert: an input wired with an array is an array of E.
      else if (p.type && typeof p.type === "object" && "elemOArray" in p.type) {
        const c = llegaA.get(`${n.id}.${p.name}`);
        if (c && esArray(salidas.get(`${c.de.nodo}.${c.de.puerto}`))) t = arrayOf(t);
      }
      entradas.set(`${n.id}.${p.name}`, t);
    }
    if (construido) {
      const e = sustituir(outs[0].type.array, vars);
      salidas.set(`${n.id}.${outs[0].name}`, e === undefined ? undefined : arrayOf(e, construido.salida));
      return;
    }
    // An explicit Property Node of a control's class takes the strict refnum it is wired and hands it on.
    if (n.tipo === PROPERTY_NODE && !isImplicit(n) && n.config?.class !== "Instr") {
      const strict = strictRefnum(n.config?.class, vars[LINKED_CONTROL_TYPE]);
      entradas.set(`${n.id}.reference`, strict);
      salidas.set(`${n.id}.reference-out`, strict);
    }
    for (const p of outs) if (!salidas.has(`${n.id}.${p.name}`)) salidas.set(`${n.id}.${p.name}`, tipoDeSalida(p.type, vars, n, ins, (puerto) => entradas.get(`${n.id}.${puerto}`), (puerto) => llegaA.has(`${n.id}.${puerto}`)));
  };
  for (const id of ord) resolverNodo(nodoDe(g, id));
  for (const id of ciclo) resolverNodo(nodoDe(g, id));

  const cables = new Map();
  /** The port a wire ends on, to see what it accepts (a chart or a graph). */
  const puertoDestino = (c) => cat.puertos(nodoDe(g, c.a.nodo)).in.find((p) => p.name === c.a.puerto);
  for (const c of g.cables) {
    if (!conectado(c)) {
      const extremo = c.de.suelto ? salidas.get(`${c.a.nodo}.${c.a.puerto}`) ?? entradas.get(`${c.a.nodo}.${c.a.puerto}`) : salidas.get(`${c.de.nodo}.${c.de.puerto}`);
      cables.set(c.id, { tipo: extremo, coercion: false, roto: c.de.suelto ? LOOSE_WIRE_REASONS.noSource : LOOSE_WIRE_REASONS.looseEnd, suelto: true });
      continue;
    }
    const desde = salidas.get(`${c.de.nodo}.${c.de.puerto}`);
    const hacia = entradas.get(`${c.a.nodo}.${c.a.puerto}`);
    let roto = null;
    let coercion = false;
    if (enCiclo.has(c.de.nodo) && enCiclo.has(c.a.nodo)) roto = "This wire closes a cycle: a node cannot depend on its own output.";
    else if (desde === undefined || hacia === undefined) roto = "The type of one of the ends cannot be determined.";
    else if (puertoDestino(c)?.acepta && !graphAccepts(puertoDestino(c).acepta, desde)) roto = `This ${puertoDestino(c).acepta.replace("-", " ")} does not accept ${nombre(desde)}.`;
    else {
      const conv = conversion(desde, hacia);
      if (!conv) roto = polymorphicWireReason(g, cat, c, salidas, hacia) ?? `Incompatible types: the terminal expects ${nombre(hacia)} and the wire carries ${nombre(desde)}.`;
      coercion = conv === "coercion";
    }
    cables.set(c.id, { tipo: desde, coercion, roto });
  }
  // A cycle through a structure (a loop's output wired back to its own input,
  // directly or through other nodes) is not seen node by node: it is looked for
  // with each structure as one node of the scope around it.
  for (const id of cablesEnCicloDeEstructura(g, cat)) {
    if (!cables.get(id)?.roto) cables.set(id, { ...cables.get(id), roto: STRUCTURE_CYCLE_REASON });
  }
  return { entradas, salidas, cables, ciclo };
}

export const STRUCTURE_CYCLE_REASON = "This wire closes a cycle through a structure: what comes out of it cannot go back into it. Remove the wire or rewire it.";

/**
 * The wires that close a cycle through a structure. In each scope, every node
 * stands for itself and every structure for everything inside it and on its
 * border; a wire joins the two representatives of its ends. A wire whose two
 * ends stand for the same structure, or that belongs to a cycle of
 * representatives, is part of a cycle.
 */
function cablesEnCicloDeEstructura(g, cat) {
  const porId = new Map(g.nodos.map((n) => [n.id, n]));
  const representante = (id, ambito) => {
    let n = porId.get(id);
    while (n && n.dentro !== ambito) n = porId.get(n.dentro);
    return n?.id;
  };
  const porAmbito = new Map(); // scope → [{ id, de, a }]
  for (const c of g.cables.filter(conectado)) {
    const ambito = ambitoDe(g, cat, c.de.nodo, c.de.puerto, "out");
    const [de, a] = [representante(c.de.nodo, ambito), representante(c.a.nodo, ambito)];
    if (de === undefined || a === undefined) continue;
    if (!porAmbito.has(ambito)) porAmbito.set(ambito, []);
    porAmbito.get(ambito).push({ id: c.id, de, a });
  }
  const enCiclo = new Set();
  for (const aristas of porAmbito.values()) {
    for (const arista of aristas) if (arista.de === arista.a && porId.get(arista.de)?.tam) enCiclo.add(arista.id);
    // Kahn over the representatives of this scope: what never becomes free is in a cycle.
    const entran = new Map();
    const salen = new Map();
    for (const { de, a } of aristas.filter((x) => x.de !== x.a)) {
      entran.set(a, (entran.get(a) ?? 0) + 1);
      if (!entran.has(de)) entran.set(de, 0);
      salen.set(de, [...(salen.get(de) ?? []), a]);
    }
    const libres = [...entran].filter(([, n]) => n === 0).map(([id]) => id);
    while (libres.length) {
      const id = libres.pop();
      for (const siguiente of salen.get(id) ?? []) if (entran.set(siguiente, entran.get(siguiente) - 1).get(siguiente) === 0) libres.push(siguiente);
    }
    for (const arista of aristas) if (arista.de !== arista.a && entran.get(arista.de) > 0 && entran.get(arista.a) > 0) enCiclo.add(arista.id);
  }
  return enCiclo;
}

/**
 * ¿Se puede ejecutar el OVI? No, si hay un cable roto o una entrada sin cable ni
 * valor por defecto (spec/03 regla 10). Es lo que pone la flecha de Run rota.
 * El terminal de un indicador no cuenta: sin cable, conserva su valor, como en
 * LabVIEW.
 */
export function ejecutable(g, cat, resueltos) {
  if ([...resueltos.cables.values()].some((c) => c.roto)) return false;
  if (undefinedArrayNodes(g).length || nodesWithUndefinedInput(g, resueltos).size) return false;
  const llegan = wiredTerminals(g);
  return g.nodos.every((n) => cat.bloque(n.tipo).panel || cat.puertos(n).in.every((p) => !requerido(g, n, p) || llegan.has(`${n.id}.${p.name}`)));
}

/** The blocks whose own type is an array that can be born empty (DT-060). */
const ARRAY_SHELL_BLOCKS = new Set(["arr-const", "arr-control", "arr-indicator"]);

/** The arrays with no element yet: each breaks the OVI until an element is dropped inside (DT-060). */
export const undefinedArrayNodes = (g) => g.nodos.filter((n) => ARRAY_SHELL_BLOCKS.has(n.tipo) && isUndefinedArray(n.config?.type));

/**
 * The nodes that receive an undefined array through a wire that is not broken, such as Array Size,
 * which takes any array: LabVIEW lists them with a bad terminal. An empty array wired to another one
 * is not listed again: it already has its own error.
 */
export function nodesWithUndefinedInput(g, resueltos) {
  const shells = new Set(undefinedArrayNodes(g).map((n) => n.id));
  const nodes = new Set();
  for (const c of g.cables) {
    const wire = resueltos.cables.get(c.id);
    if (wire && !wire.roto && carriesUndefinedArray(wire.tipo) && !shells.has(c.a.nodo)) nodes.add(c.a.nodo);
  }
  return nodes;
}

/**
 * ¿Hace falta cablear esta entrada? Sí, si no tiene valor por defecto; salvo la
 * cuenta de un For que tiene un túnel de entrada indexado: da tantas vueltas
 * como elementos tenga (DT-041, autoindexado).
 */
export function requerido(g, n, p) {
  if (p.default !== undefined || p.optional) return false;
  if (n.tipo === "loop-count") return !g.nodos.some((k) => k.dentro === n.dentro && k.tipo === "tunnel-in" && k.config?.indexado);
  return true;
}
