// The `subvi` nodes of a diagram: what the editor needs besides what any node
// has (DT-045). Pure, over the graph and the catalog view of the OVI.

import { cellAnchor } from "../../../core/model/connector.ts";
import { isLinkedStaticReference } from "./ovi-reference-nodes.ts";
import { resolveRelative } from "../common/ovi-paths.mjs";
import { isPolymorphicPath, polymorphicNodeConfig, readPolymorphic } from "../../../core/model/polymorphic.ts";

export const isSubOVI = (node) => node?.tipo === "subvi";

/** The nodes that name an OVI's file (`config.vi`), which is read with the OVI they are in: a call, and a linked static reference (DT-181). */
export const namesOVI = (node) => isSubOVI(node) || isLinkedStaticReference(node);

/**
 * The keys of the OVIs that nodes of `g` name, whose texts are held (`texts`, by key), and that are not among `knownKeys`: a node placed since the
 * hierarchy was last built. Until it is built again, this OVI does not know that it calls them, nor follows their changes.
 */
export function unlistedCalleeKeys(g, { knownKeys, texts, oviKey, oviLibRoot }) {
  const known = new Set([...knownKeys, oviKey]);
  const keys = g.nodos.filter((node) => namesOVI(node) && node.config?.vi).map((node) => resolveRelative(oviKey, node.config.vi, oviLibRoot));
  return [...new Set(keys.filter((key) => !known.has(key) && key in texts))];
}

/** The node as it is placed from Select an OVI...: `storedPath` is what the caller stores (see common/ovi-paths.mjs). */
export const subOVIConfig = (storedPath) => ({ vi: storedPath });

/**
 * The config of a node placed from Select an OVI... `textOfFile` is the text of the chosen file: a `.sdp` gives a
 * polymorphic node (Automatic, the first instance, the selector as the file says: DT-074), anything else a plain subOVI.
 * Throws `PolymorphicFileError` when the `.sdp` cannot be read.
 */
export const placedConfig = (storedPath, textOfFile) =>
  isPolymorphicPath(storedPath) ? polymorphicNodeConfig(storedPath, readPolymorphic(textOfFile)) : subOVIConfig(storedPath);

/**
 * The ports of a subOVI node with the place of each on the 32 × 32 icon, from its connector cell; on a polymorphic node on Automatic, also the inputs
 * another instance offers, which a wire picks it by.
 */
export const portsWithAnchors = (node, cat) => {
  const { in: inputs, out: outputs } = cat.puertos(node);
  return [...inputs, ...(cat.offeredInputs?.(node) ?? []), ...outputs].map((port) => ({ ...port, anchor: cellAnchor(port.cell, port.pattern) }));
};

/**
 * The file that double-clicking a subOVI node, or Open Front Panel on it or on a static reference, opens: the OVI it stores, resolved against its
 * caller; for a polymorphic node the instance it calls now, not the `.sdp` (DT-074, measured). Null for a node with no OVI.
 */
export function fileToOpen(node, cat, callerKey, oviLibRoot = "") {
  if (!node?.config?.vi) return null;
  const instance = isPolymorphicPath(node.config.vi) ? cat.calleeOf?.(node) : null;
  return instance?.key ?? resolveRelative(callerKey, node.config.vi, oviLibRoot);
}
