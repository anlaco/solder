// Lo que comparten los tests: la raíz del repositorio, el inventario real y el
// catálogo de bloques real.

import { setConditionalTunnel, setTunnelMode } from "../core/model/loop-tunnels.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withRegisterElements } from "../core/model/shift-register.ts";
import * as Gr from "../core/model/graph.ts";
import { withRegistrationTerminal } from "../core/model/event-structure-edits.ts";
import { cargarCatalogo as cargarCatalogo_ } from "../core/model/graph.ts";
import { cargarInventario } from "../editor/src/common/labview-inventory.mjs";

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const leer = (ruta) => JSON.parse(readFileSync(path.join(RAIZ, ruta), "utf8"));
export const DATOS = leer("docs/schema/inventario-labview.json");
export const INV = cargarInventario(DATOS);
export const CAT = cargarCatalogo_(leer("docs/schema/blocks.json"), leer("docs/schema/properties.json"));

/**
 * An OVI that adds two numbers, built as the editor does: controls `x` and `y`
 * and an indicator `sum` on the panel, wired through an Add. Without a
 * connector: the tests give it one. Returns the graph and the id of each element.
 */
export function buildAdder() {
  let g = Gr.nuevo();
  const place = (block, label, x, y) => {
    const placed = Gr.crearEnPanel(g, CAT, block, x, y, label);
    g = placed.g;
    return placed.id;
  };
  const x = place("control", "x", 20, 20);
  const y = place("control", "y", 20, 80);
  const sum = place("indicator", "sum", 300, 40);
  const created = Gr.crearNodo(g, CAT, "add", 160, 40);
  g = created.g;
  const add = created.id;
  const wire = (from, fromPort, to, toPort) => {
    g = Gr.conectar(g, CAT, { nodo: from, puerto: fromPort, dir: "out" }, { nodo: to, puerto: toPort, dir: "in" }).g;
  };
  wire(x, "result", add, "a");
  wire(y, "result", add, "b");
  wire(add, "result", sum, "value");
  return { g, ids: { x, y, sum, add } };
}

/** Builds an OVI with the catalog `cat`; `steps` receives an API that names each node. */
export function buildOVI(cat, steps) {
  const vi = { g: Gr.nuevo(), id: {} };
  const api = {
    /** A node, inside the structure `inside` when given, in its frame `frame` for a Case or a sequence. */
    node(name, block, config, inside, frame) {
      const r = Gr.crearNodo(vi.g, cat, block, 0, 0);
      vi.g = config ? Gr.fijarConfig(r.g, r.id, config) : r.g;
      vi.id[name] = r.id;
      if (inside) vi.g = Gr.meter(vi.g, cat, [r.id], vi.id[inside], frame);
    },
    /** A structure (a loop, a Case, a sequence); its own terminals are named "name:i", "name:stop", "name:N", "name:sel" and "name:timeout". */
    loop(name, block) {
      const r = Gr.crearEstructura(vi.g, cat, block, 0, 0, 200, 150);
      vi.g = r.g;
      vi.id[name] = r.id;
      for (const n of vi.g.nodos.filter((k) => k.dentro === r.id)) vi.id[`${name}:${{ "loop-iteration": "i", "loop-condition": "stop", "loop-count": "N", "case-selector": "sel", "event-timeout": "timeout" }[n.tipo]}`] = n.id;
    },
    /** Shows the dynamic event terminal of the Event Structure `structure` (DT-185), named "structure:registration". */
    registration(structure) {
      vi.g = withRegistrationTerminal(vi.g, cat, vi.id[structure]);
      vi.id[`${structure}:registration`] = Gr.registrationTerminalOf(vi.g, vi.id[structure]).id;
    },
    /** The text of the label of the node `name`, which its value carries along its wire. */
    label(name, text) {
      vi.g = { ...vi.g, nodos: vi.g.nodos.map((node) => (node.id === vi.id[name] ? { ...node, label: { text } } : node)) };
    },
    /** Adds the conditional terminal of the For Loop `loop` (DT-118), named "loop:stop" as a While Loop's. */
    conditional(loop) {
      vi.g = Gr.setConditionalTerminal(vi.g, cat, vi.id[loop], true);
      vi.id[`${loop}:stop`] = Gr.conditionalTerminalOf(vi.g, vi.id[loop]).id;
    },
    /** The frames of a Case or a sequence, as Gr.fijarMarcos takes them (a sequence: `[{ de: 0 }, {}, {}]`, three frames). */
    frames(structure, frames) {
      vi.g = Gr.fijarMarcos(vi.g, cat, vi.id[structure], frames);
    },
    /** The node name the graph gave the node built as `name`, which a Property Node or a Local Variable links. */
    nodeName(name) {
      return vi.g.nodos.find((node) => node.id === vi.id[name]).name;
    },
    /** Moves the node or structure `name` into the structure `structure`. */
    inside(name, structure) {
      vi.g = Gr.meter(vi.g, cat, [vi.id[name]], vi.id[structure]);
    },
    /** A tunnel on the border of `structure`, "in" or "out", to wire by name. */
    tunnel(name, structure, direction) {
      const r = Gr.crearTunel(vi.g, cat, vi.id[structure], direction, 0);
      vi.g = r.g;
      vi.id[name] = r.id;
    },
    /** Sets the output tunnel `name`'s mode (DT-119) and, with `conditional`, gives it the conditional terminal "name.condition". */
    tunnelMode(name, mode, conditional = false) {
      vi.g = setConditionalTunnel(setTunnelMode(vi.g, vi.id[name], mode), cat, vi.id[name], conditional);
    },
    /** A shift register, its left terminal with `elements` stacked elements: "name.left" and "name.right". */
    shiftRegister(name, loop, elements = 1) {
      const r = Gr.crearRegistro(vi.g, cat, vi.id[loop], 0);
      vi.g = { ...r.g, nodos: r.g.nodos.map((node) => (node.id === r.izquierdo ? withRegisterElements(node, elements) : node)) };
      vi.id[`${name}.left`] = r.izquierdo;
      vi.id[`${name}.right`] = r.derecho;
    },
    wire(from, to) {
      const split = (end) => [end.slice(0, end.lastIndexOf(".")), end.slice(end.lastIndexOf(".") + 1)];
      const [[n1, p1], [n2, p2]] = [split(from), split(to)];
      const r = Gr.conectarCruzando(vi.g, cat, { nodo: vi.id[n1], puerto: p1, dir: "out" }, { nodo: vi.id[n2], puerto: p2, dir: "in" });
      assert.ok(!r.motivo, `${from} → ${to}: ${r.motivo}`);
      vi.g = r.g;
    },
    connector(inputs, outputs) {
      const name = (n) => (typeof n === "string" ? vi.g.nodos.find((k) => k.id === vi.id[n]).name : { ...n, name: vi.g.nodos.find((k) => k.id === vi.id[n.name]).name });
      vi.g = { ...vi.g, vi: { ...vi.g.vi, connector: { inputs: inputs.map(name), outputs: outputs.map(name) } } };
    },
    execution(execution) {
      vi.g = { ...vi.g, vi: { ...vi.g.vi, execution } };
    },
  };
  steps(api);
  return vi;
}

/** The catalog of a caller whose subOVIs are `library` (relative path → OVI built with buildOVI). */
export function callerCatalog(library) {
  const entries = new Map(Object.entries(library).map(([path, vi]) => [path, { key: path, g: vi.g, cat: CAT }]));
  return Gr.conSubOVIs(CAT, (path) => entries.get(path) ?? null);
}
