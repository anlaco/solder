// The link of an object to the type definition it follows (DT-096), apart from the reading and writing of the files
// (type-definition.ts): the panel asks for it to draw an object, and has no files to read.

import type { ClusterElement, DiagramNode, TypedefLink } from "./graph-shapes.ts";

/** The link of an object that follows a type definition, `{ path, strict }`, or null. */
export const typeDefinitionLink = (node: DiagramNode | ClusterElement | undefined): TypedefLink | null => node?.config?.typedef ?? null;
