// The front panel of a built application as its screen needs it (DT-145 §4): the panel's objects and how their values
// are read and written, and nothing of the diagram, which is not delivered.

import type { CompiledModule } from "../../core/compiler/compiler.ts";
import type { Catalog } from "../../core/model/catalog-shapes.ts";
import type { DiagramNode, NodeId } from "../../core/model/graph-shapes.ts";
import type { Graph } from "../../core/model/graph-shapes.ts";
import type { ListClass } from "../../core/model/list-controls.ts";
import type { DataType } from "../../core/model/types.ts";
import { tipos } from "../../core/model/graph.ts";
import { MEDIDAS } from "../../editor/src/window/window-view.mjs";
import { wireTypeOf } from "../../editor/src/front-panel/graph-state.mjs";

/** The form of the document, which the page checks before it reads it. */
export const PANEL_DOCUMENT_FORMAT = 1;

export interface PanelDocument {
  format: number;
  title: string;
  /** The size of the window's inside: what the OVI's own showed of the panel. */
  window: { width: number; height: number };
  /** The panel's objects, as they are in the OVI. */
  nodes: DiagramNode[];
  /** The type each graph and chart receives, which in the OVI its wire says. */
  graphTypes: Record<NodeId, DataType>;
  /** The tables by whose places the outbox and the inbox name the objects (core/compiler/panel-registry.ts). */
  indicators: CompiledModule["indicadores"];
  controls: CompiledModule["controles"];
  linkedObjects: { nodo: NodeId; listClass?: ListClass }[];
  /** The events of the mouse and the keyboard the OVI handles, after the controls in the inbox (DT-146). */
  operatorEvents: CompiledModule["operatorEvents"];
  operatedSlots: CompiledModule["operatedSlots"];
}

const GRAPHS = new Set(["waveform-chart", "waveform-graph", "xy-graph"]);

/** What an object of the panel keeps of its node: not its place on the diagram. */
function panelNode({ x: _x, y: _y, dentro: _structure, marco: _frame, ...node }: DiagramNode & { marco?: unknown }): DiagramNode {
  return node as DiagramNode;
}

/** The bars of an editor's Front Panel around its canvas, the frame of its window left out (it is the system's). */
const EDITOR_BARS = { width: MEDIDAS.anchoCanalon, height: MEDIDAS.altoMenus + MEDIDAS.altoSurco + MEDIDAS.altoBarra + MEDIDAS.altoBordeBarra + MEDIDAS.altoEstado };
/** The canvas of an OVI that never saved its window. */
const NEW_WINDOW = { width: 640, height: 480 };

/** What the Front Panel saved with the OVI showed (DT-078). */
function windowSize(graph: Graph): { width: number; height: number } {
  const saved = (graph.windows as { "front-panel"?: { width: number; height: number } } | undefined)?.["front-panel"];
  return saved ? { width: saved.width - EDITOR_BARS.width, height: saved.height - EDITOR_BARS.height } : NEW_WINDOW;
}

/** The panel of the OVI `graph`, compiled as `compiled`, whose window is titled `title`. */
export function panelDocument({ graph, catalog, compiled, title }: { graph: Graph; catalog: Catalog; compiled: CompiledModule; title: string }): PanelDocument {
  const nodes = graph.nodos.filter((node) => node.panel || node.inside !== undefined);
  const resolved = tipos(graph, catalog);
  const typeOf = (node: DiagramNode): [NodeId, DataType][] => {
    const type = GRAPHS.has(node.tipo) ? (wireTypeOf(graph, resolved, node.id) as DataType | undefined) : undefined;
    return type === undefined ? [] : [[node.id, type]];
  };
  return {
    format: PANEL_DOCUMENT_FORMAT, title,
    window: windowSize(graph),
    nodes: nodes.map(panelNode),
    graphTypes: Object.fromEntries(nodes.flatMap(typeOf)),
    indicators: compiled.indicadores, controls: compiled.controles,
    linkedObjects: compiled.panelObjects.map(({ nodo, listClass }) => ({ nodo, ...(listClass && { listClass }) })),
    operatorEvents: compiled.operatorEvents,
    operatedSlots: compiled.operatedSlots,
  };
}
