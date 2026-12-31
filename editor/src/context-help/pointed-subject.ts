// What is under the pointer that Context Help speaks of (DT-162), from the element there. What has no help of its own (an empty spot, a free label, a toolbar's button) is nothing, and the window
// goes on showing what it did (measured).

export type HelpSubject =
  | { kind: "node"; id: string; port?: string }
  | { kind: "wire"; id: string }
  /** `field`: the element of an error cluster of the palette, which is one object. */
  | { kind: "panel-object"; id: string; field?: string }
  | { kind: "palette-item"; id: string }
  | { kind: "this-ovi" };

/** The subject of `element`, or null. `isPanel`: whether the page is a Front Panel, whose objects have no terminals nor wires. */
export function pointedSubject(element: Element | null, isPanel: boolean): HelpSubject | null {
  if (!element) return null;
  const item = element.closest<HTMLElement>(".icono-funcion, .carpeta");
  if (item?.dataset.id?.startsWith("palette.")) return { kind: "palette-item", id: item.dataset.id };
  if (element.closest(".icono-vi")) return { kind: "this-ovi" };
  if (!element.closest(".lienzo") || element.closest(".menu-contextual")) return null;
  if (isPanel) {
    const object = element.closest<HTMLElement>(".objeto-panel")?.dataset.nodo ?? element.closest<HTMLElement>(".etiqueta")?.dataset.etiqueta;
    const field = element.closest<HTMLElement>("[data-campo]")?.dataset.campo;
    return object ? { kind: "panel-object", id: object, ...(field !== undefined && { field }) } : null;
  }
  const wire = element.closest<HTMLElement>("[data-cable]")?.dataset.cable;
  if (wire) return { kind: "wire", id: wire };
  const part = element.closest<HTMLElement>("[data-nodo]");
  if (!part) return null;
  return { kind: "node", id: part.dataset.nodo!, ...(part.dataset.puerto !== undefined && { port: part.dataset.puerto }) };
}

/** Two subjects that say the same are one: a repainted page has other elements. */
export const subjectKey = (subject: HelpSubject | null): string => (subject ? JSON.stringify(subject) : "");
