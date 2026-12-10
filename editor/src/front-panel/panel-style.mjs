// Which style the Front Panels show (DT-058 §5–6): the one chosen in Tools ▸ Options ▸ Front Panel, kept in the
// preferences; SOLDER_PANEL_STYLE=old-school|plain|solder|solder-night|gummy forces one for development. With neither,
// development starts in Old School, so the clone can still be compared with LabVIEW, and a release in Solder, or in the
// featured style while a joke is on.
//
// Every style is a CSS sheet over the plain HTML of html-controls.mjs, Old School included (DT-058 §5): every page
// loads panel-styles/plain.css, the mother template, and then CHOSEN_PANEL_STYLE_ROUTE, which the solder:// protocol
// serves as the chosen style's own sheet. A style with no sheet yet shows as Plain (DT-058 §3).

export const CHOSEN_PANEL_STYLE_ROUTE = "/src/panel-styles/chosen.css";

/** `label`, its name in Tools ▸ Options ▸ Front Panel; `stylesheet`, relative to editor/src/panel-styles/. */
export const PANEL_STYLES = {
  "old-school": { label: "Old School", stylesheet: "old-school.css" },
  plain: { label: "Plain", stylesheet: null },
  solder: { label: "Solder", stylesheet: "solder.css" },
  // Solder's rules with dark tokens: its sheet imports solder.css.
  "solder-night": { label: "Solder Night", stylesheet: "solder-night.css" },
  // A sample style that dresses every control as a jelly sweet: how far a sheet over Plain can go.
  gummy: { label: "Gummy", stylesheet: "gummy.css" },
};

/** Whether `name` is one of the panel styles (and not a property every object has, such as "toString"). */
export const isPanelStyle = (name) => typeof name === "string" && Object.hasOwn(PANEL_STYLES, name);

const DEVELOPMENT_PANEL_STYLE = "old-school";
/** The style of the releases when no joke is on (DT-058 §4). */
const LASTING_RELEASE_PANEL_STYLE = "solder";
/**
 * The joke of the moment (DT-058, amended on 2026-12-10): now and then a release shows a sample style to whoever has
 * not chosen one, for a release or a few, and then this goes back to null and the releases to Solder. A style chosen
 * in Tools ▸ Options is always kept.
 */
export const FEATURED_PANEL_STYLE = "gummy";

/** The style a panel shows when nobody chose one: Old School in development, the featured one or Solder in a release. */
export const defaultPanelStyle = (isPackaged) => (isPackaged ? (FEATURED_PANEL_STYLE ?? LASTING_RELEASE_PANEL_STYLE) : DEVELOPMENT_PANEL_STYLE);

/**
 * The panel style to show at start-up: SOLDER_PANEL_STYLE (`environmentValue`) first, so development can force one;
 * then the one chosen in Tools ▸ Options (`preference`); then the default. An unknown name in the environment is
 * reported; an unknown preference (a style a newer Solder had) is passed over in silence.
 */
export function panelStyleToShow({ environmentValue, preference, isPackaged, warn = console.warn }) {
  const fallback = isPanelStyle(preference) ? preference : defaultPanelStyle(isPackaged);
  if (!environmentValue || isPanelStyle(environmentValue)) return environmentValue || fallback;
  warn(`! SOLDER_PANEL_STYLE=${environmentValue} is not a panel style (${Object.keys(PANEL_STYLES).join(", ")}): using ${fallback}`);
  return fallback;
}

/** The style a window reads from its URL (`panelStyle`); an unknown or missing one is Old School. */
export const panelStyleFromQuery = (value) => (isPanelStyle(value) ? value : DEVELOPMENT_PANEL_STYLE);
