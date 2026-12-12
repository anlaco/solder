// Reading and writing an OVI in its .qvi file (spec/02-syntax.md,
// schema/qvi.schema.json).
//
// The .qvi separates the program from its presentation: `front-panel` and
// `block-diagram` are what gets compiled; `layout` is where everything sits on
// each canvas, the labels and the wire bends, which the compiler does not read.
// The editor's graph keeps all of it in each node; here it is split on writing
// and joined again on reading.
//
// Criterion: write, read and write again gives the same text, and what is read
// looks the same as what was saved. Graph ids are not saved: on reading they are
// numbered again, in file order. A pure module, like graph.mjs.
//
// Structures (DT-041): the graph is flat, with `dentro`; the file nests each
// body inside its structure (spec/02 §5). What sits on the border is not a node
// in the file but a reference: `bucle.túnel` from both sides, `registro.left`
// and `registro.right` inside and `bucle.registro` outside, and `bucle.i`,
// `bucle.condition` and `bucle.N` for the loop's terminals.

import { CONDITION_PORT, isConditionalTunnel } from "./loop-tunnels.mjs";
import { ambitoDe, crearEstructura, crearNodo, esSuelto, marcoDe, nuevo, setConditionalTerminal } from "./graph.mjs";
import { DEFAULT_PATTERN } from "./connector-patterns.mjs";
import { FREE_LABEL, isFreeLabel } from "./free-label.mjs";
import { isContextRegion } from "./context-region.mjs";
import { joinedTo, membershipFromLayout, regionsFromFile, regionsToFile, withMembershipInLayout } from "./context-region-file.mjs";
import { storedClusterConfig, withDerivedCluster } from "./user-cluster.mjs";
import { putOviComments, separateOviComments, withOviComments } from "./ovi-comments.mjs";
import { checkScalarValue, valueFromFile, valueToFile } from "./constant-values.mjs";
import { esArray, esCluster } from "./types.mjs";
import { fileJsonText, parseFileJson } from "./file-json.mjs";
import { validateOrThrow } from "./schema-errors.mjs";
import validateQvi from "./schema/qvi.mjs";

/** A free label in the file: where it is, its text, its structure and frame, and its size once it was resized. */
const freeLabelToFile = (n, place, inside, frame, region) => limpio({ x: place.x, y: place.y, text: n.label?.text ?? "", inside, frame, width: n.tam?.ancho, height: n.tam?.alto, region });
const freeLabelSize = (label) => (label.width === undefined ? undefined : limpio({ ancho: label.width, alto: label.height }));

export const VERSION = 14;

/** Solder's own numbering of 4-2-2-4's cells in version 1: 0–3 the left column down, 4–7 the middle, 8–11 the right column down. */
const VERSION_1_PATTERN = "4-2-2-4";
const LAST_CELL_OF_4_2_2_4 = 11;

/**
 * Version 1 → 2 (DT-075): the connector names LabVIEW's pattern number and numbers its cells by LabVIEW's connector
 * index. Version 1 had only 4-2-2-4 (4815), whose LabVIEW index runs from the bottom right up each column, right to
 * left (measured): the cell Solder numbered n is LabVIEW's 11 − n.
 */
function connectorWithLabVIEWIndices(vi) {
  if (!vi.connector) return { ...vi, solder: 2 };
  const { pattern = VERSION_1_PATTERN, inputs = [], outputs = [] } = vi.connector;
  if (pattern !== VERSION_1_PATTERN) throw new ErrorQvi(`format version 1 knows no connector pattern "${pattern}"`);
  const renumbered = (entry) => (typeof entry === "string" || entry.cell === undefined ? entry : { ...entry, cell: LAST_CELL_OF_4_2_2_4 - entry.cell });
  return { ...vi, solder: 2, connector: { pattern: DEFAULT_PATTERN, inputs: inputs.map(renumbered), outputs: outputs.map(renumbered) } };
}

/**
 * Version 2 → 3 (DT-078): `layout.windows` may hold where each window of the OVI was and how far it was scrolled.
 * It is optional, so a version 2 file only changes its number.
 */
const withWindowsVersion = (vi) => ({ ...vi, solder: 3 });

/** Version 3 → 4 (DT-085): `layout.free-labels` may hold the free labels of the panel and the diagram. Optional too. */
const withFreeLabelsVersion = (vi) => ({ ...vi, solder: 4 });

/** A ring constant of version 4 or older: its items were texts whose values were their positions. */
const RING_CONSTANT = "ring-const";

/** Every node object of the file, at any depth (structures hold their frames' nodes inside them). */
function withEachNode(value, change) {
  if (Array.isArray(value)) return value.map((element) => withEachNode(element, change));
  if (!value || typeof value !== "object") return value;
  const walked = Object.fromEntries(Object.entries(value).map(([key, element]) => [key, withEachNode(element, change)]));
  return typeof walked.type === "string" && walked.name !== undefined ? change(walked) : walked;
}

/**
 * Version 4 → 5 (DT-091): a ring's items are pairs `{ text, value }`, since a ring's values are free. A ring constant of
 * version 4 had texts, sequential by position, and was a U16 (the only representation it had), so its value stays.
 */
function withRingPairsVersion(vi) {
  const toPairs = (node) => {
    if (node.type !== RING_CONSTANT || !Array.isArray(node.config?.items)) return node;
    const items = node.config.items.map((item, index) => (typeof item === "string" ? { text: item, value: index } : item));
    return { ...node, config: { ...node.config, items } };
  };
  return { ...withEachNode(vi, toPairs), solder: 5 };
}

/** Version 5 → 6 (DT-095): a cluster panel object or a cluster constant may hold `elements`. Optional: nothing to change. */
const withUserClustersVersion = (vi) => ({ ...vi, solder: 6 });

/** Version 6 → 7 (DT-096): a panel object or a constant may follow a type definition, `typedef`. Optional: nothing to change. */
const withTypeDefinitionsVersion = (vi) => ({ ...vi, solder: 7 });

/** Version 7 → 8 (DT-100 §6): any object may hold a `comment`. Optional: nothing to change. */
const withCommentsVersion = (vi) => ({ ...vi, solder: 8 });

/**
 * Version 8 → 9 (DT-104 stage b): a type definition link may say `"auto-update": false`, Auto-Update from Type Def.
 * unticked; without it the box is ticked, as LabVIEW's default. Optional: nothing to change.
 */
const withAutoUpdateVersion = (vi) => ({ ...vi, solder: 9 });

/**
 * Version 9 → 10 (DT-107): an `.octl` holds a list of `objects` instead of its one `object`
 * (core/model/type-definition.mjs reads both); an `.ovi` has nothing to change.
 */
const withControlObjectsVersion = (vi) => ({ ...vi, solder: 10 });

/** Version 10 → 11 (DT-110): a string object may say `"display": "codes"`, '\\' Codes Display. Optional: nothing to change. */
const withDisplayStylesVersion = (vi) => ({ ...vi, solder: 11 });

/** Version 11 → 12 (DT-116): an `.ovi` may say `"kind": "global"`, a global. Optional: nothing to change. */
const withGlobalsVersion = (vi) => ({ ...vi, solder: 12 });

/**
 * Version 12 → 13 (DT-118, DT-119): a For Loop may say `"conditional": true`, its conditional terminal, and a loop's
 * output tunnel `"concatenating": true` or `"conditional": true`. Optional: nothing to change.
 */
const withConditionalForLoopsVersion = (vi) => ({ ...vi, solder: 13 });

/** Version 13 → 14 (DT-131): `layout.context-regions` and a member's `region` may name Context Regions. Optional too. */
const withContextRegionsVersion = (vi) => ({ ...vi, solder: 14 });

/**
 * The format is frozen from 0.4.0-beta on (DT-055, spec/02 §4.1): a change to it raises VERSION and adds here the
 * function that turns a file of the version before into one of the new version, so every file a released Solder
 * saved still opens. `MIGRATIONS[n - 1]` migrates version n to n + 1.
 */
export const MIGRATIONS = [connectorWithLabVIEWIndices, withWindowsVersion, withFreeLabelsVersion, withRingPairsVersion, withUserClustersVersion, withTypeDefinitionsVersion, withCommentsVersion, withAutoUpdateVersion, withControlObjectsVersion, withDisplayStylesVersion, withGlobalsVersion, withConditionalForLoopsVersion, withContextRegionsVersion];

/** A file of an older version brought up to `version`, one migration after another. */
export function migrar(vi, migrations = MIGRATIONS, version = VERSION) {
  let migrated = vi;
  while (migrated.solder < version) migrated = { ...migrations[migrated.solder - 1](migrated) };
  return migrated;
}

/** El `default` del fichero es el `value` del grafo; el resto de la configuración se llama igual. */
const aFichero = (config) => {
  if (!config) return undefined;
  const r = {};
  for (const [k, v] of Object.entries(config)) {
    if (v === undefined) continue;
    r[k === "value" ? "default" : k] = k === "value" ? valueToFile(v, config.type) : v;
  }
  return Object.keys(r).length ? r : undefined;
};
const aGrafo = (config) => {
  if (!config) return undefined;
  const r = {};
  for (const [k, v] of Object.entries(config)) r[k === "default" ? "value" : k] = v;
  return r;
};

/** A user cluster's element in the file (DT-095): its block as `kind`, its label, its configuration and its place. */
export const elementToFile = (element) => limpio({ kind: element.tipo, label: element.label?.text, ...configToFile(element.config), x: element.x, y: element.y });

/** An element of the file, as the graph holds it. */
export function elementFromFile(item, cat) {
  const { kind, label, x, y, ...config } = item;
  if (!cat.tiene(kind)) throw new ErrorQvi(`the block "${kind}" of a cluster element is not in the catalog`);
  const read = aGrafo(config);
  typeFromFile(read.type, label ?? kind);
  if (read.value !== undefined) read.value = storedValue(label ?? kind, read.type ?? cat.bloque(kind).config?.default?.type, read.value);
  // An element that is itself a user's cluster holds its own elements (DT-095), its type and value derived from them.
  if (Array.isArray(read.elements)) read.elements = read.elements.map((inner) => elementFromFile(inner, cat));
  const element = limpio({ tipo: kind, label: label !== undefined ? { text: label } : undefined, config: Object.keys(read).length ? read : undefined, x: x ?? 0, y: y ?? 0 });
  return withDerivedCluster(cat, element);
}

/** A node's configuration in the file: a user cluster's elements written as elements, its derived type and value left out. */
const configToFile = (config) => {
  const stored = storedClusterConfig(config);
  return aFichero(stored?.elements ? { ...stored, elements: stored.elements.map(elementToFile) } : stored);
};

/**
 * The settings of a Waveform Chart, Waveform Graph or XY Graph that are saved with its panel item, as `graph`
 * (presentation: autoscale, Loose Fit, the range kept when an axis does not autoscale, the history length of a
 * chart and the items hidden by Visible Items). The history of a chart is not saved: it belongs to the window.
 */
const GRAPH_SETTINGS = { autoscaleX: "autoscale-x", autoscaleY: "autoscale-y", looseFitX: "loose-fit-x", looseFitY: "loose-fit-y", scaleX: "scale-x", scaleY: "scale-y", historyLength: "history-length", hidden: "hidden" };
const graphToFile = (config) => {
  const settings = {};
  for (const [key, fileKey] of Object.entries(GRAPH_SETTINGS)) if (config?.[key] !== undefined && !(key === "hidden" && !config[key].length)) settings[fileKey] = config[key];
  return Object.keys(settings).length ? settings : undefined;
};
const graphFromFile = (graph) => Object.fromEntries(Object.entries(GRAPH_SETTINGS).filter(([, fileKey]) => graph?.[fileKey] !== undefined).map(([key, fileKey]) => [key, graph[fileKey]]));

/** A value of the file for an object named `name` of `type`, checked (issue #22) and read back (DT-108). */
function storedValue(name, type, value) {
  checkScalarValue({ name, type, value, ErrorType: ErrorQvi });
  return valueFromFile(value, type);
}

/**
 * A type of the file, checked: an array's element is never an array, not even inside a cluster's field
 * (spec/03 §3.3 — LabVIEW has no arrays of arrays, and wherever one would appear a multidimensional array
 * appears instead). Before, such a type reached the compiler, which treats it as an array of references
 * and gives wrong results (issue #12), so it is refused here, naming the object, as issue #5's messages do.
 */
function typeFromFile(type, name) {
  if (esArray(type)) {
    if (esArray(type.array)) throw new ErrorQvi(`the type of "${name}" is an array of arrays: an array's element is never an array (spec/03 §3.3)`);
    typeFromFile(type.array, name);
  } else if (esCluster(type)) {
    for (const field of type.cluster) typeFromFile(field.type, name);
  }
  return type;
}

/** Quita las claves sin valor, para que el fichero no lleve `undefined` ni objetos vacíos. */
function limpio(o) {
  const r = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) r[k] = v;
  return r;
}

/**
 * The OVI as an object conforming to qvi.schema.json. `cat` is the block
 * catalog (graph.mjs): it tells whether a panel item is a control or an
 * indicator.
 */
export function escribir(g, cat) {
  const porId = new Map(g.nodos.map((n) => [n.id, n]));
  const panel = [];
  const diagram = {};
  const placPanel = {};
  const BORDE = new Set(["tunnel-in", "tunnel-out", "case-tunnel-out", "shift-register-left", "shift-register-right", "loop-iteration", "loop-condition", "loop-count", "case-selector"]);
  // Un ámbito por estructura (por marco, en un Case) y otro para el diagrama del OVI (clave "").
  const ambitos = new Map([["", { nodes: [], wires: [], structures: [] }]]);
  const ambito = (id, marco) => {
    const clave = id === undefined ? "" : marco === undefined ? id : `${id}#${marco}`;
    if (!ambitos.has(clave)) ambitos.set(clave, { nodes: [], wires: [], structures: [] });
    return ambitos.get(clave);
  };
  const TERMINAL = { "loop-iteration": "i", "loop-condition": "condition", "loop-count": "N", "case-selector": "selector" };
  const freeLabels = { diagram: [], panel: [] };
  for (const n of g.nodos) {
    if (isFreeLabel(n)) {
      if (n.panel) freeLabels.panel.push(freeLabelToFile(n, n.panel));
      else freeLabels.diagram.push(freeLabelToFile(n, n, porId.get(n.dentro)?.name, n.marco, porId.get(n.region)?.name));
      continue;
    }
    if (isContextRegion(n)) continue;
    const b = cat.bloque(n.tipo);
    const etiqueta = n.label ? { text: n.label.text } : undefined;
    if (BORDE.has(n.tipo)) {
      const s = porId.get(n.dentro);
      // Los terminales se guardan con el nombre de su bucle; un shift register, con el de su lado izquierdo.
      const clave = TERMINAL[n.tipo] ? `${s.name}.${TERMINAL[n.tipo]}` : n.tipo === "shift-register-right" ? `${porId.get(n.config.par).name}.right` : n.name;
      diagram[clave] = limpio({ x: n.x, y: n.y });
      continue;
    }
    if (b.estructura) {
      const hijos = g.nodos.filter((k) => k.dentro === n.id);
      const tunnels = hijos
        .filter((k) => ["tunnel-in", "tunnel-out", "case-tunnel-out"].includes(k.tipo))
        .map((k) => limpio({ name: k.name, dir: k.tipo === "tunnel-in" ? "in" : "out", indexed: k.config?.indexado || undefined, concatenating: k.config?.concatenating || undefined, conditional: k.config?.conditional || undefined, "use-default": k.config?.["use-default"] || undefined }));
      const registros = hijos.filter((k) => k.tipo === "shift-register-left").map((k) => ({ name: k.name }));
      const modo = hijos.find((k) => k.tipo === "loop-condition")?.config?.mode;
      // A For Loop's conditional terminal is optional, so the file says when it has one (DT-118).
      const conditional = n.tipo === "for-loop" && hijos.some((k) => k.tipo === "loop-condition");
      const caso = n.tipo === "case-structure";
      const secuencia = n.tipo === "flat-sequence" || n.tipo === "stacked-sequence";
      ambito(n.dentro, n.marco).structures.push(
        limpio({
          name: n.name,
          kind: n.tipo,
          conditional: conditional || undefined,
          "condition-mode": modo && modo !== "stop-if-true" ? modo : undefined,
          "case-insensitive": (caso && n.config?.caseInsensitive) || undefined,
          tunnels: tunnels.length ? tunnels : undefined,
          "shift-registers": registros.length ? registros : undefined,
          body: caso || secuencia ? undefined : ambito(n.id),
          frames: caso || secuencia ? n.config.marcos.map((m, k) => limpio({ match: m.valores?.length ? m.valores : undefined, default: m.default || undefined, body: ambito(n.id, k) })) : undefined,
        }),
      );
      const activo = (caso || n.tipo === "stacked-sequence") && n.config?.activo ? n.config.activo : undefined;
      const anchos = n.tipo === "flat-sequence" && n.config.marcos.every((m) => m.ancho !== undefined) ? n.config.marcos.map((m) => m.ancho) : undefined;
      diagram[n.name] = limpio({ x: n.x, y: n.y, w: n.tam.ancho, h: n.tam.alto, label: etiqueta, "label-offset": n.etiqueta, "active-frame": activo, "frame-widths": anchos });
      continue;
    }
    const esPanel = !!b.panel;
    const config = esPanel ? undefined : configToFile(n.config);
    ambito(n.dentro, n.marco).nodes.push(limpio({ name: n.name, type: n.tipo, config }));
    diagram[n.name] = limpio({
      x: n.x,
      y: n.y,
      // A Cluster Constant that was resized keeps its size (DT-095 stage c), as a structure does.
      w: n.tam?.ancho,
      h: n.tam?.alto,
      label: etiqueta,
      "label-offset": n.etiqueta,
      "show-terminals": n.vista?.terminales || undefined,
      // A terminal is an icon by default, so its file says `false` when it is not; an Express OVI is a box by default, so its file
      // says `true` when it is an icon (DT-069).
      "view-as-icon": n.vista?.compacto ? Boolean(b.express) : undefined,
      rows: n.vista?.rows || undefined,
    });
    if (esPanel) {
      const salida = cat.puertos(n).out.length > 0;
      const tipoBase = b.config?.default?.type ?? "number";
      const elements = n.config?.elements?.map(elementToFile);
      panel.push(limpio({ name: n.name, role: salida ? "control" : "indicator", type: elements ? undefined : n.config?.type ?? tipoBase, default: elements ? undefined : valueToFile(n.config?.value, n.config?.type ?? tipoBase), elements, style: n.config?.style, "ring-items": n.config?.items, "allow-undefined": n.config?.["allow-undefined"], "visible-elements": n.config?.visibles, index: n.config?.indice || undefined, "mechanical-action": n.config?.mechanical, display: n.config?.display, graph: graphToFile(n.config), typedef: n.config?.typedef }));
      if (n.panel) placPanel[n.name] = limpio({ x: n.panel.x, y: n.panel.y, w: n.panel.w, h: n.panel.h, label: etiqueta, "label-offset": n.panel.etiqueta });
    }
  }
  withMembershipInLayout(g, diagram, (id) => porId.get(id).name);
  /** La referencia de un puerto en el fichero (spec/02 §5.1). */
  const referencia = (id, puerto) => {
    const n = porId.get(id);
    const s = porId.get(n.dentro);
    if (TERMINAL[n.tipo]) return `${s.name}.${TERMINAL[n.tipo]}`;
    // A conditional output tunnel's condition is a third part of its name (DT-119).
    if (puerto === CONDITION_PORT && n.tipo === "tunnel-out") return `${s.name}.${n.name}.${CONDITION_PORT}`;
    if (n.tipo === "tunnel-in" || n.tipo === "tunnel-out" || n.tipo === "case-tunnel-out") return `${s.name}.${n.name}`;
    if (n.tipo === "shift-register-left") return puerto === "init" ? `${s.name}.${n.name}` : `${n.name}.left`;
    if (n.tipo === "shift-register-right") {
      const izq = porId.get(n.config.par).name;
      return puerto === "result" ? `${s.name}.${izq}` : `${izq}.right`;
    }
    return `${n.name}.${puerto}`;
  };
  const recorridos = {};
  for (const c of g.cables) {
    // A loose end (DT-046) is saved as the point where the terminal was.
    const from = esSuelto(c.de) ? { loose: c.de.suelto } : referencia(c.de.nodo, c.de.puerto);
    const to = esSuelto(c.a) ? { loose: c.a.suelto } : referencia(c.a.nodo, c.a.puerto);
    const [anchor, dir] = esSuelto(c.de) ? [c.a, "in"] : [c.de, "out"];
    const marco = marcoDe(g, cat, anchor.nodo, anchor.puerto, dir) ?? (esSuelto(c.a) || esSuelto(c.de) ? undefined : marcoDe(g, cat, c.a.nodo, c.a.puerto, "in"));
    ambito(ambitoDe(g, cat, anchor.nodo, anchor.puerto, dir), marco).wires.push({ from, to });
    if (typeof to === "string" && c.codos) recorridos[to] = { bends: c.codos };
  }
  // Un ámbito sin nada no lleva listas vacías.
  for (const a of ambitos.values()) {
    for (const k of ["nodes", "wires", "structures"]) if (!a[k].length) delete a[k];
  }
  // El sitio de cada cosa, en el orden en que sale en el fichero: así lo abierto
  // y vuelto a guardar da el mismo texto aunque el grafo se haya creado en otro orden.
  const ordenado = {};
  const poner = (clave) => {
    if (clave in diagram) ordenado[clave] = diagram[clave];
  };
  const recorrer = (a) => {
    for (const n of a.nodes ?? []) poner(n.name);
    for (const e of a.structures ?? []) {
      poner(e.name);
      for (const t of ["N", "i", "condition", "selector"]) poner(`${e.name}.${t}`);
      for (const t of e.tunnels ?? []) poner(t.name);
      for (const r of e["shift-registers"] ?? []) {
        poner(r.name);
        poner(`${r.name}.right`);
      }
      recorrer(e.body ?? {});
      for (const f of e.frames ?? []) recorrer(f.body ?? {});
    }
  };
  recorrer(ambitos.get(""));
  const layout = limpio({
    diagram: ordenado,
    panel: Object.keys(placPanel).length ? placPanel : undefined,
    wires: Object.keys(recorridos).length ? recorridos : undefined,
    "context-regions": regionsToFile(g, (id) => porId.get(id).name),
    "free-labels": freeLabels.diagram.length || freeLabels.panel.length ? limpio({ diagram: freeLabels.diagram.length ? freeLabels.diagram : undefined, panel: freeLabels.panel.length ? freeLabels.panel : undefined }) : undefined,
    windows: g.windows,
  });
  const raiz = ambitos.get("");
  const file = limpio({
    solder: VERSION,
    ...(g.vi ?? {}),
    "front-panel": panel.length ? panel : undefined,
    "block-diagram": limpio({ nodes: raiz.nodes ?? [], wires: raiz.wires, structures: raiz.structures }),
    layout,
  });
  return putOviComments(file, g);
}

/** The file's text: JSON with two-space indent, always the same for the same OVI, every number exact (DT-122). */
export const aTexto = (g, cat) => fileJsonText(escribir(g, cat));

/** Un fichero que no se puede leer, con el motivo. */
export class ErrorQvi extends Error {}

/**
 * Lee un OVI. `datos` es el objeto del fichero (o su texto). Las estructuras se
 * reconstruyen planas, con `dentro` (DT-041).
 */
/** Does node `n` have port `port` facing `direction` in the catalog? */
function hasPort(cat, n, port, direction) {
  try {
    cat.puerto(n, port, direction);
    return true;
  } catch {
    return false;
  }
}

/**
 * The connector's own rules, which JSON Schema cannot say (DT-132 §5, issue #14, spec/02 §4.5): every terminal
 * names a front-panel element, no element is named twice, one terminal per cell of the pattern, and no output is
 * Required (an output is Recommended or Optional, measured in LabVIEW 2026 Q3, DT-045).
 */
function checkConnector(vi) {
  const connector = vi.connector;
  if (!connector) return;
  const panel = new Set((vi["front-panel"] ?? []).map((item) => item.name));
  const named = new Set();
  const cells = new Map();
  for (const side of ["inputs", "outputs"]) {
    for (const terminal of connector[side] ?? []) {
      const name = typeof terminal === "string" ? terminal : terminal.name;
      if (!panel.has(name)) throw new ErrorQvi(`the connector terminal "${name}" names no front-panel item of the OVI (spec/02 §4.5)`);
      if (named.has(name)) throw new ErrorQvi(`the connector names the front-panel item "${name}" twice (spec/02 §4.5)`);
      named.add(name);
      if (typeof terminal === "object" && terminal.cell !== undefined) {
        const other = cells.get(terminal.cell);
        if (other !== undefined) throw new ErrorQvi(`the connector terminals "${other}" and "${name}" share the cell ${terminal.cell} of the pattern (spec/02 §4.5)`);
        cells.set(terminal.cell, name);
      }
      if (side === "outputs" && typeof terminal === "object" && terminal.connection === "required") throw new ErrorQvi(`the connector output "${name}" cannot be required: an output is recommended or optional (spec/02 §4.5)`);
    }
  }
}

export function leer(datos, cat) {
  const read = typeof datos === "string" ? parseFileJson(datos) : datos;
  // A newer file is refused rather than read halfway; an older one is migrated first.
  if (!Number.isInteger(read.solder) || read.solder < 1 || read.solder > VERSION) throw new ErrorQvi(`format version ${read.solder}: this Solder reads versions 1 to ${VERSION}`);
  // The file is validated against its schema once it is in the current version (DT-132): what the schema cannot
  // say is checked beside it, below.
  const migrated = migrar(read);
  validateOrThrow(migrated, validateQvi, ErrorQvi);
  checkConnector(migrated);
  // The comments are the user's (DT-100 §6): taken out here, so that nothing read below sees them, and put on the graph at the end.
  const { file: vi, ...comments } = separateOviComments(migrated);
  const bd = vi["block-diagram"] ?? {};
  const lay = vi.layout ?? {};
  // spec/02 §3.1: the namespace is flat, so a name is unique across the whole OVI.
  const fp = new Map();
  for (const item of vi["front-panel"] ?? []) {
    if (fp.has(item.name)) throw new ErrorQvi(`the front-panel item "${item.name}" is repeated: every name must be unique in the OVI (spec/02 §3.1)`);
    typeFromFile(item.type, item.name);
    fp.set(item.name, item);
  }
  let g = nuevo();
  const porNombre = new Map();
  // Lo que se escribe en el último nodo creado.
  const retocar = (f) => {
    const n = f({ ...g.nodos.at(-1) });
    g = { ...g, nodos: [...g.nodos.slice(0, -1), n] };
    return n;
  };
  const cambiar = (id, f) => (g = { ...g, nodos: g.nodos.map((n) => (n.id === id ? f(n) : n)) });
  // Las estructuras por nombre: su id, el de sus terminales, túneles y shift registers.
  const estructuras = new Map();
  const registros = new Map(); // nombre del registro → { izq, der }
  const cablesPendientes = [];

  function leerAmbito(a, dentro, marco) {
    for (const nodo of a.nodes ?? []) {
      if (!cat.tiene(nodo.type)) throw new ErrorQvi(`the block "${nodo.type}" of the node "${nodo.name}" is not in the catalog`);
      const d = lay.diagram?.[nodo.name] ?? {};
      g = crearNodo(g, cat, nodo.type, d.x ?? 0, d.y ?? 0).g;
      const n = retocar((n) => {
        n.name = nodo.name;
        if (dentro) n.dentro = dentro;
        if (marco !== undefined) n.marco = marco;
        if (cat.bloque(nodo.type).panel) {
          // Un control guarda su tipo y su valor por defecto en el panel, que es donde son programa.
          const item = fp.get(nodo.name);
          const tipoBase = cat.bloque(nodo.type).config?.default?.type ?? "number";
          // Lo que no es de fábrica del bloque se conserva; lo demás lo pone el bloque al crearse.
          const config = limpio({ type: item && item.type !== tipoBase ? item.type : undefined, value: storedValue(nodo.name, item?.type ?? tipoBase, item?.default), style: item?.style, items: item?.["ring-items"], "allow-undefined": item?.["allow-undefined"], visibles: item?.["visible-elements"], indice: item?.index, mechanical: item?.["mechanical-action"], display: item?.display, typedef: item?.typedef, ...graphFromFile(item?.graph) });
          const elements = item?.elements?.map((element) => elementFromFile(element, cat));
          n.config = { ...n.config, ...config, ...(elements && { elements }) };
          if (!Object.keys(n.config).length) delete n.config;
        } else if (nodo.config) {
          const read = aGrafo(nodo.config);
          typeFromFile(read.type, nodo.name);
          if (read.value !== undefined) read.value = storedValue(nodo.name, read.type ?? cat.bloque(nodo.type).config?.default?.type, read.value);
          if (Array.isArray(read.elements)) read.elements = read.elements.map((element) => elementFromFile(element, cat));
          n.config = { ...n.config, ...read };
        }
        Object.assign(n, withDerivedCluster(cat, n));
        if (d.w && d.h && nodo.type === "cluster-constant") n.tam = { ancho: d.w, alto: d.h };
        const p = lay.panel?.[nodo.name];
        const texto = d.label?.text ?? p?.label?.text;
        if (texto !== undefined) n.label = { text: texto };
        if (d["label-offset"]) n.etiqueta = d["label-offset"];
        if (d["show-terminals"] || d["view-as-icon"] !== undefined || d.rows) {
          n.vista = limpio({ terminales: d["show-terminals"] || undefined, compacto: d["view-as-icon"] === Boolean(cat.bloque(nodo.type).express) || undefined, rows: d.rows || undefined });
        }
        if (p) n.panel = limpio({ x: p.x, y: p.y, w: p.w, h: p.h, etiqueta: p["label-offset"] });
        return n;
      });
      porNombre.set(nodo.name, n);
    }
    for (const e of a.structures ?? []) {
      if (!cat.tiene(e.kind) || !cat.bloque(e.kind).estructura) throw new ErrorQvi(`the structure "${e.kind}" of ${e.name} cannot be read yet`);
      const d = lay.diagram?.[e.name] ?? {};
      const r = crearEstructura(g, cat, e.kind, d.x ?? 0, d.y ?? 0, d.w ?? 200, d.h ?? 150);
      g = r.g;
      cambiar(r.id, (n) => limpio({ ...n, name: e.name, dentro, marco, label: d.label ? { text: d.label.text } : undefined, etiqueta: d["label-offset"] }));
      if (e.conditional && e.kind === "for-loop") g = setConditionalTerminal(g, cat, r.id, true);
      const caso = e.kind === "case-structure";
      const conMarcos = caso || e.kind === "flat-sequence" || e.kind === "stacked-sequence";
      if (conMarcos) {
        const anchos = e.kind === "flat-sequence" ? d["frame-widths"] : undefined;
        const marcos = (e.frames ?? []).map((f, k) => (caso ? limpio({ valores: f.match ?? [], default: f.default || undefined }) : anchos?.length === e.frames.length ? { ancho: anchos[k] } : {}));
        const activo = e.kind === "flat-sequence" ? {} : { activo: d["active-frame"] ?? 0 };
        const caseInsensitive = caso && e["case-insensitive"] ? { caseInsensitive: true } : {};
        cambiar(r.id, (n) => ({ ...n, config: { ...n.config, marcos, ...activo, ...caseInsensitive } }));
      }
      const info = { id: r.id, miembros: new Map() };
      estructuras.set(e.name, info);
      // Sus terminales, con su sitio guardado y el modo de la condición.
      for (const n of g.nodos.filter((k) => k.dentro === r.id)) {
        const t = { "loop-iteration": "i", "loop-condition": "condition", "loop-count": "N", "case-selector": "selector" }[n.tipo];
        info.miembros.set(t, n.id);
        const p = lay.diagram?.[`${e.name}.${t}`];
        cambiar(n.id, (k) => ({ ...k, ...(p ? { x: p.x, y: p.y } : {}), ...(t === "condition" && e["condition-mode"] ? { config: { ...k.config, mode: e["condition-mode"] } } : {}) }));
      }
      const enBorde = (tipo, nombre, clave) => {
        const p = lay.diagram?.[clave ?? nombre] ?? {};
        g = crearNodo(g, cat, tipo, p.x ?? 0, p.y ?? 0).g;
        return retocar((n) => ({ ...n, name: nombre, dentro: r.id }));
      };
      for (const t of e.tunnels ?? []) {
        const tipo = t.dir === "in" ? "tunnel-in" : caso ? "case-tunnel-out" : "tunnel-out";
        const n = enBorde(tipo, t.name);
        if (t.indexed) cambiar(n.id, (k) => ({ ...k, config: { ...k.config, indexado: true } }));
        // An output tunnel's Concatenating and Conditional modes (DT-119).
        if (t.concatenating || t.conditional) cambiar(n.id, (k) => ({ ...k, config: { ...k.config, ...(t.concatenating ? { concatenating: true } : {}), ...(t.conditional ? { conditional: true } : {}) } }));
        if (tipo === "case-tunnel-out") cambiar(n.id, (k) => ({ ...k, config: { ...k.config, marcos: (e.frames ?? []).length, "use-default": !!t["use-default"] } }));
        info.miembros.set(t.name, n.id);
      }
      for (const sr of e["shift-registers"] ?? []) {
        const izq = enBorde("shift-register-left", sr.name);
        const der = enBorde("shift-register-right", `${sr.name}-right`, `${sr.name}.right`);
        cambiar(izq.id, (n) => ({ ...n, config: { ...n.config, par: der.id } }));
        cambiar(der.id, (n) => ({ ...n, config: { ...n.config, par: izq.id } }));
        registros.set(sr.name, { izq: izq.id, der: der.id });
        info.miembros.set(sr.name, { izq: izq.id, der: der.id });
      }
      if (conMarcos) (e.frames ?? []).forEach((f, k) => leerAmbito(f.body ?? {}, r.id, k));
      else leerAmbito(e.body ?? {}, r.id);
    }
    for (const w of a.wires ?? []) cablesPendientes.push({ ...w, marco });
  }
  leerAmbito(bd, undefined);
  const failing = (message) => {
    throw new ErrorQvi(message);
  };
  const regions = regionsFromFile(g, cat, lay["context-regions"], (name) => estructuras.get(name)?.id, failing);
  g = membershipFromLayout(regions.g, lay.diagram, regions.idByName, failing);
  for (const label of lay["free-labels"]?.diagram ?? []) {
    const inside = label.inside === undefined ? undefined : estructuras.get(label.inside);
    if (label.inside !== undefined && !inside) throw new ErrorQvi(`a free label is inside "${label.inside}", which is not in the diagram`);
    g = crearNodo(g, cat, FREE_LABEL, label.x, label.y).g;
    retocar((n) => limpio({ ...n, name: undefined, label: { text: label.text }, dentro: inside?.id, marco: label.frame, tam: freeLabelSize(label) }));
    if (label.region !== undefined) g = joinedTo(g, regions.idByName, g.nodos.at(-1).id, label.region, failing);
  }
  for (const label of lay["free-labels"]?.panel ?? []) {
    g = crearNodo(g, cat, FREE_LABEL, undefined, undefined).g;
    retocar((n) => limpio({ ...n, name: undefined, x: undefined, y: undefined, label: { text: label.text }, panel: { x: label.x, y: label.y }, tam: freeLabelSize(label) }));
  }

  const porId = new Map(g.nodos.map((n) => [n.id, n]));
  /** De una referencia del fichero al puerto del grafo, según vaya de salida (`from`) o de entrada (`to`). */
  const extremo = (ref, dir, marco) => {
    if (ref && typeof ref === "object" && Array.isArray(ref.loose)) return { suelto: ref.loose };
    const [nombre, puerto, tunnelPort] = ref.split(".");
    const e = estructuras.get(nombre);
    if (e) {
      const m = e.miembros.get(puerto);
      if (m === undefined) throw new ErrorQvi(`"${ref}": the structure ${nombre} has no "${puerto}"`);
      if (tunnelPort !== undefined) return conditionEnd(ref, m);
      if (typeof m === "object") return dir === "in" ? { nodo: m.izq, puerto: "init" } : { nodo: m.der, puerto: "result" };
      const n = porId.get(m);
      const p = { "loop-iteration": "i", "loop-condition": "stop", "loop-count": "count", "case-selector": "selector" }[n.tipo];
      if (p) return { nodo: m, puerto: p };
      // La entrada de un túnel de salida de Case es la del marco de donde viene el cable.
      if (n.tipo === "case-tunnel-out" && dir === "in") return { nodo: m, puerto: `x-${marco ?? 0}` };
      return { nodo: m, puerto: dir === "in" ? "x" : "y" };
    }
    const sr = registros.get(nombre);
    if (sr && (puerto === "left" || puerto === "right")) return puerto === "left" ? { nodo: sr.izq, puerto: "value" } : { nodo: sr.der, puerto: "value" };
    const n = porNombre.get(nombre);
    if (!n) throw new ErrorQvi(`the wire goes to "${nombre}", which is not in the diagram`);
    try {
      cat.puerto(n, puerto, dir);
    } catch (err) {
      // A subOVI that lost this connector terminal: the OVI still opens, with this wire broken (DT-046).
      if (n.tipo === "subvi") return { suelto: [n.x ?? 0, n.y ?? 0] };
      // A terminal flipped after it was wired (Change to Indicator or to Control): the wire was saved broken, facing
      // the wrong way, and opens as it was saved.
      if (hasPort(cat, n, puerto, dir === "out" ? "in" : "out")) return { nodo: n.id, puerto };
      throw new ErrorQvi(err.message);
    }
    return { nodo: n.id, puerto };
  };
  /** `structure.tunnel.condition`: the conditional terminal of an output tunnel (DT-119). */
  const conditionEnd = (ref, memberId) => {
    const tunnel = porId.get(memberId);
    if (!tunnel || !isConditionalTunnel(tunnel) || !ref.endsWith(`.${CONDITION_PORT}`)) throw new ErrorQvi(`"${ref}": not the condition of a conditional output tunnel`);
    return { nodo: memberId, puerto: CONDITION_PORT };
  };
  const cables = cablesPendientes.map((w, i) => {
    const c = { id: `c${g.siguiente + i}`, de: extremo(w.from, "out", w.marco), a: extremo(w.to, "in", w.marco) };
    // A `junction` saved before DT-068 is not read: the dot is where the branches part.
    const codos = typeof w.to === "string" ? lay.wires?.[w.to]?.bends : undefined;
    if (codos) c.codos = codos;
    return c;
  });
  const extra = limpio({ kind: vi.kind, meta: vi.meta, capabilities: vi.capabilities, connector: vi.connector, execution: vi.execution });
  g = { ...g, cables, siguiente: g.siguiente + cables.length };
  if (Object.keys(extra).length) g.vi = extra;
  // The windows are the main process's (editor/electron/window-layout.mjs); the graph only carries them to the next save.
  if (lay.windows) g.windows = lay.windows;
  // A port on the border of a structure says which side it faces (`lado`, blocks.json); a wire that reaches it
  // from the other side crosses the boundary the wrong way (spec/03 Rule 5c) and used to reach the compiler, which
  // died in a nameless "Stackless: a sequence ends with values left on the stack." (issue #12). The tunnel names
  // the fault, as the reader's other messages do (issue #5). A wire with a loose end is broken already (DT-046)
  // and opens as it was saved, so only two terminals are checked. A node of a structure nested inside another is
  // inside both: what crosses the inner one goes through its own tunnels.
  const insideOf = (node, structureId) => {
    for (let id = node?.dentro; id; id = porId.get(id)?.dentro) if (id === structureId) return true;
    return false;
  };
  const borderPort = (extremo, dir) => {
    if (esSuelto(extremo)) return null;
    const node = porId.get(extremo.nodo);
    const port = node && cat.puertos(node)[dir].find((p) => p.name === extremo.puerto);
    return port?.lado ? { node, port } : null;
  };
  const checkSide = (end, dir, other) => {
    const border = borderPort(end, dir);
    if (!border || esSuelto(other)) return;
    if ((border.port.lado === "dentro") !== insideOf(porId.get(other.nodo), border.node.dentro)) {
      const structure = porId.get(border.node.dentro);
      throw new ErrorQvi(`"${border.node.name}" of "${structure?.name}" is wired from the wrong side: its terminal "${border.port.name}" is ${border.port.lado === "dentro" ? "inside" : "outside"} the structure (spec/03 Rule 5c)`);
    }
  };
  for (const c of cables) {
    checkSide(c.de, "out", c.a);
    checkSide(c.a, "in", c.de);
  }
  // The same flat namespace over everything the graph ended with: nodes, structures, tunnels, shift registers and
  // context regions all carry a name, and a repeated one would have silently won in the maps above (issue #5).
  const vistos = new Set();
  for (const n of g.nodos) {
    if (n.name === undefined) continue; // a free label carries no name
    if (vistos.has(n.name)) throw new ErrorQvi(`the name "${n.name}" is repeated: every name must be unique in the OVI (spec/02 §3.1)`);
    vistos.add(n.name);
  }
  return withOviComments(g, comments);
}
