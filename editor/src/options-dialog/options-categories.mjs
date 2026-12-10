// The categories of Tools ▸ Options, in LabVIEW's order (labview-captures/reports/2026-12-10-tools-options.md): one level,
// thirteen rows. Only Front Panel works in Solder today; the rest is drawn and greyed, and says why (DT-035).

/** The lock beside Security, VI Server and Web Server in LabVIEW's list: green where it is open, red where it is shut. */
export const LOCKS = Object.freeze({ GREEN: "green", RED: "red" });

export const CATEGORIES = Object.freeze([
  { id: "front-panel", label: "Front Panel", available: true },
  { id: "block-diagram", label: "Block Diagram" },
  { id: "controls-functions-palettes", label: "Controls/Functions Palettes" },
  { id: "environment", label: "Environment" },
  { id: "paths", label: "Paths" },
  { id: "printing", label: "Printing" },
  { id: "source-control", label: "Source Control" },
  { id: "menu-shortcuts", label: "Menu Shortcuts" },
  { id: "revision-history", label: "Revision History" },
  { id: "security", label: "Security", lock: LOCKS.GREEN },
  { id: "shared-variable-engine", label: "Shared Variable Engine" },
  // LabVIEW's "VI Server": the repository says OVI wherever LabVIEW says VI (DT-071).
  { id: "ovi-server", label: "OVI Server", lock: LOCKS.RED },
  { id: "web-server", label: "Web Server", lock: LOCKS.GREEN },
]);

/**
 * The page the dialog opens on. LabVIEW opened on Environment, probably the page last used (measured once, with settings
 * that were not fresh: unverified); Solder has only one page that works, so it always opens there.
 */
export const OPENING_CATEGORY = "front-panel";

/** What the tooltip of a greyed row or option says. */
export const NOT_AVAILABLE = "Not available in Solder yet";

export const categoryById = (id) => CATEGORIES.find((category) => category.id === id);
