// The picture of a Tab Control (DT-188), in the Controls palette and on its terminal: a page with its tabs and two arrows below.
// Drawn anew after what LabVIEW's show (labview-captures/reports/2026-12-31-tab-control.md).

const PAPER = "#ffffff";
const EDGE = "#6a6a6a";
const PAGE = "#a6e6ff";

/** The picture inside the box `width` by `height` at (x, y). */
function drawing(x: number, y: number, width: number, height: number, withArrows: boolean): string {
  const [tabHeight, bottom] = [height / 4, withArrows ? height / 4 : 0];
  const box = (left: number, top: number, wide: number, high: number, fill: string) => `<rect x="${left}" y="${top}" width="${wide}" height="${high}" fill="${fill}" stroke="${EDGE}" stroke-width="0.8"/>`;
  const [middle, foot] = [x + width / 2, y + height - bottom / 2 + 1];
  const arrow = (side: number) => `<path d="M${middle + side * 2} ${foot - 2.5}l${side * 4} 2.5l${side * -4} 2.5z" fill="${EDGE}"/>`;
  return box(x, y, width / 3, tabHeight, PAGE) + box(x + width / 3, y + 1, width / 3, tabHeight - 1, PAPER) + box(x, y + tabHeight, width, height - tabHeight - bottom, PAGE) + (withArrows ? arrow(-1) + arrow(1) : "");
}

/** On a tile of the palette, 48 pixels wide. */
export const tabDrawing = (): string => drawing(8, 10, 32, 28, false);

/** On a terminal's icon, where `terminalPanelIcono` puts its drawings. */
export const tabTerminalDrawing = (): string => drawing(6, 5, 22, 20, true);
