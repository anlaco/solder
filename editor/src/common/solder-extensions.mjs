// Solder's own extensions to LabVIEW's interface (DT-131 §1): behind the Experimental switch, which today is the docked
// view's switch (DT-101). They are not LabVIEW's, so they are not in the LabVIEW inventory (`inventario-labview.json`):
// the window adds them to the inventory it loaded while the switch is on, marked `experimental` so that the palette
// can say so. An extension that already exists in a file is always drawn and edited; only creating one needs the switch.

import { LAYOUT_DOCKED } from "../project-explorer/layout-switch.mjs";

/** Is the Experimental switch on, given the layout the window reports ("floating" or "docked")? */
export const isExperimentalOn = (layout) => layout === LAYOUT_DOCKED;

/** Where the Context Region sits in the palette: the last of Functions ▸ Programming ▸ Structures, after LabVIEW's own. */
export const CONTEXT_REGION_PALETTE_ID = "palette.functions.programming.structures.context-region";

/** The row of the Block Diagram's View menu that shows or hides the Context Region index (DT-131 §6). */
export const CONTEXT_REGION_INDEX_ID = "window.block-diagram.menu.view.context-region-index";

/** The row of the Block Diagram's Edit menu that wraps the selection in a region (DT-164 §2), under Create SubOVI: the two things that can be made of a selection. */
export const CREATE_CONTEXT_REGION_ID = "window.block-diagram.menu.edit.create-context-region";
const CREATE_SUBOVI_ID = "window.block-diagram.menu.edit.create-subvi";

/** The entries of Solder's own extensions. `prueba` names what fails if the entry stops working. */
const EXPERIMENTAL_ENTRIES = [
  {
    id: CONTEXT_REGION_PALETTE_ID,
    etiqueta: "Context Region",
    estado: "built",
    prueba: "test/editor/context-regions.test.mjs::the_palette_offers_the_context_region_only_with_experimental_on",
    bloque: "context-region",
    experimental: true,
  },
  {
    id: CONTEXT_REGION_INDEX_ID,
    etiqueta: "Context Region Index",
    estado: "built",
    prueba: "test/editor/context-region-index.test.mjs::the_View_menu_offers_the_index_only_with_experimental_on",
    experimental: true,
  },
  {
    id: CREATE_CONTEXT_REGION_ID,
    after: CREATE_SUBOVI_ID,
    etiqueta: "Create Context Region",
    estado: "built",
    prueba: "test/editor/region-from-selection.test.mjs::Create Context Region is offered only with Experimental on, under Create SubOVI, and greyed with nothing selected",
    experimental: true,
  },
];

/** `entries` with each of Solder's own after the one it names, or at the end. */
const withOwnEntries = (entries) => {
  const placed = EXPERIMENTAL_ENTRIES.filter(({ after }) => after);
  return [...entries.flatMap((entry) => [entry, ...placed.filter(({ after }) => after === entry.id)]), ...EXPERIMENTAL_ENTRIES.filter(({ after }) => !after)];
};

/** What a menu shows for its Solder-own rows: their name followed by "(Experimental)", for the menu `menuId`. */
export const experimentalLabels = (inventory, menuId) =>
  new Map(inventory.hijos(menuId).filter((entry) => entry.experimental).map((entry) => [entry.id, `${entry.etiqueta} (Experimental)`]));

/** The inventory data the window loads: LabVIEW's, plus Solder's own entries when the switch is on. The data given is not changed. */
export const inventoryWithExtensions = (data, experimentalOn) => (experimentalOn ? { ...data, entradas: withOwnEntries(data.entradas) } : data);
