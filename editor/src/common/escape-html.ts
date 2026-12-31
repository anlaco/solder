const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** `text` as it is written in HTML, in an element or in an attribute between double quotes. */
export const escapeHtml = (text: unknown): string => String(text).replace(/[&<>"]/g, (character) => ENTITIES[character]!);
