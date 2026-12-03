// The link between a global's open front panel and the store of globals in the I/O process (DT-116 §6): a port to the
// process, a client of the store over it (global-panel-store.mjs), and a look at the display's pace. When the I/O
// process ends, the next look connects again, and the new process's store is given the panel's values.

import { createIoClient } from "../../../core/runtime/io-protocol.mjs";
import { panelObjectsOf } from "../../../core/model/global-variable.mjs";
import { panelObjectType } from "../../../core/model/graph.mjs";
import { currentValue, defaultValue } from "../../../core/model/control-values.mjs";
import { isFlattenable } from "../../../core/compiler/flat-values.mjs";
import { isUnfoldedElement } from "../front-panel/cluster-unfolding.mjs";
import { LOOK_PERIOD_MS, createGlobalPanelStore } from "./global-panel-store.mjs";

/**
 * The items of a global's panel `g` (with its catalog `cat`) that the store can hold, each `{ id, label, type, value }`.
 * A chart holds a history, not a value, and an element of a cluster unfolded for editing is its cluster's.
 */
export function globalPanelItems(g, cat) {
  return panelObjectsOf({ g, cat })
    .filter((node) => !isUnfoldedElement(node) && node.tipo !== "waveform-chart")
    .map((node) => ({ id: node.id, label: node.label.text, type: panelObjectType(cat, node), value: currentValue(node) ?? defaultValue(node) }))
    .filter((item) => item.type !== undefined && isFlattenable(item.type));
}

/**
 * Starts looking at the store for the panel: `connectPort()` gives a port to the I/O process (or null where there is
 * none); `globalKey`, `itemsOf` and `show` are global-panel-store.mjs's. Gives `{ panelChanged(), ioExited(), stop() }`:
 * `ioExited()` drops the client whose requests the ended process will never answer.
 */
export function startGlobalPanelLink({ connectPort, globalKey, itemsOf, show }) {
  let client = null;
  let connecting = null;

  const connect = async () => {
    const port = await connectPort();
    if (!port) return null;
    return createGlobalPanelStore({ store: createIoClient(port), globalKey, itemsOf, show });
  };
  const clientNow = async () => {
    connecting ??= connect().finally(() => (connecting = null));
    client ??= await connecting;
    return client;
  };
  // A failed request means the I/O process ended: the next look connects to its successor.
  const withClient = async (action) => {
    try {
      const current = await clientNow();
      if (current) await action(current);
    } catch {
      client = null;
    }
  };

  const timer = setInterval(() => withClient((current) => current.look()), LOOK_PERIOD_MS);
  return {
    panelChanged: () => withClient((current) => current.panelChanged()),
    ioExited: () => (client = null),
    stop: () => clearInterval(timer),
  };
}
