// Run Continuously (DT-160): what each round of it starts from. A round is a whole Run, as in LabVIEW (First Call? is TRUE in each one,
// measured, labview-captures/reports/2026-12-25-errors-and-run.md, "Run Continuously"), so it starts from what the one before left: the
// controls as they were operated or written, the indicators the diagram reads as they were shown, and the panel as its Property Nodes left it.
// The run service keeps it from the messages of the engine, so no window has to be there for the next round to start.

import type { NodeId } from "../model/graph-shapes.ts";
import type { PanelStart } from "./run-start.ts";

/** A Run's request (DT-113 §1), as far as a round changes it. */
export interface RunRequest {
  valores?: Record<NodeId, unknown>;
  estadoPanel?: PanelStart;
  compilado: { panelObjects?: { nodo: NodeId; label: string; position: { Left: number; Top: number } }[] };
  depuracion?: { stepFirst?: boolean } | null;
}

interface PropertyChange {
  nodo: NodeId;
  property: string;
  value: unknown;
}

/** The messages of the engine that say what the panel holds now (run-worker.mjs). */
interface PanelMessage {
  escritos?: Record<NodeId, unknown>;
  controlesEscritos?: Record<NodeId, unknown>;
  propiedades?: PropertyChange[];
  soltar?: NodeId;
}

/** The rounds of `request`: `note` takes in each message, `controlWritten` what the operator changes, and `next()` gives the request of the next round. */
export function createRounds<Request extends RunRequest>(request: Request) {
  let current = request;
  /** The value of an object that the Run starts from: the rest are only shown. */
  const setValue = (nodo: NodeId, value: unknown): void => {
    if (nodo in (current.valores ?? {})) current = { ...current, valores: { ...current.valores, [nodo]: value } };
  };
  const setValues = (values: Record<NodeId, unknown> = {}): void => Object.entries(values).forEach(([nodo, value]) => setValue(nodo, value));
  return {
    note({ escritos, controlesEscritos, propiedades, soltar }: PanelMessage): void {
      setValues(escritos);
      setValues(controlesEscritos);
      if (soltar) setValue(soltar, false);
      for (const change of propiedades ?? []) current = withProperty(current, change);
    },
    controlWritten: setValue,
    next(): Request {
      // Only the first round starts stopped at its first node.
      if (current.depuracion?.stepFirst) current = { ...current, depuracion: { ...current.depuracion, stepFirst: false } };
      return current;
    },
  };
}

/** The request with one property that a Property Node changed: Visible, Disabled and Key Focus are of the panel's state, the label and the place of the compiled panel. */
function withProperty<Request extends RunRequest>(request: Request, { nodo, property, value }: PropertyChange): Request {
  const panel = request.estadoPanel ?? {};
  const withState = (state: object): Request => ({ ...request, estadoPanel: { ...panel, objects: { ...panel.objects, [nodo]: { ...panel.objects?.[nodo], ...state } } } });
  const withObject = (changes: object): Request => {
    const panelObjects = request.compilado.panelObjects?.map((object) => (object.nodo === nodo ? { ...object, ...changes } : object));
    return { ...request, compilado: { ...request.compilado, panelObjects } };
  };
  switch (property) {
    case "Visible": return withState({ visible: !!value });
    case "Disabled": return withState({ disabled: Number(value) });
    case "Key Focus": return { ...request, estadoPanel: { ...panel, keyFocus: value ? nodo : panel.keyFocus === nodo ? null : (panel.keyFocus ?? null) } };
    case "Label:Text": return withObject({ label: String(value) });
    case "Position": return withObject({ position: value });
    default: return request;
  }
}
