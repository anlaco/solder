// The variant functions as nodes of the Block Diagram (DT-147): To Variant, Variant To Data and Set, Get and Delete Variant
// Attribute, and the Variant Constant. Pure geometry, like queue-nodes.mjs: no DOM.
//
// Measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-24-variant-look-diagram.md Q2, Q3, Q5): To Variant is a flag of
// 26 x 11 and the other four are 32 x 32, none of them stretched; their terminals sit in rows 8 px apart, 4 px in from the top,
// and Variant To Data's `type` is on its top edge.

export const VARIANT_NODE_SIZE = { ancho: 32, alto: 32 };
export const TO_VARIANT_SIZE = { ancho: 26, alto: 11 };
/** LabVIEW's constant can be stretched, down to 12 x 20; ours keeps the size it is placed with. */
export const VARIANT_CONSTANT_SIZE = { ancho: 15, alto: 20 };

const ROW_HEIGHT = 8;
/** How far a terminal's hot rectangle reaches into a 32 x 32 node: half of it, but a quarter in Variant To Data, which has one on top. */
const HALF = 16;
const QUARTER = 8;

/** A terminal on a side, by its row from the top. */
const left = (row, depth = HALF) => ({ side: "left", row, depth });
const right = (row, depth = HALF) => ({ side: "right", row, depth });
/** One on the top edge, `x` px from the left. */
const top = (x) => ({ side: "top", x });

/** Where each terminal is, by the port's name in the catalog. */
const PLACES = {
  "variant-to-data": { variant: left(0, QUARTER), type: top(12), "error-in": left(3, QUARTER), data: right(0, QUARTER), "error-out": right(3, QUARTER) },
  "set-variant-attribute": { variant: left(0), name: left(1), value: left(2), "error-in": left(3), "variant-out": right(0), replaced: right(1), "error-out": right(3) },
  "get-variant-attribute": { variant: left(0), name: left(1), "default-value": left(2), "error-in": left(3), "duplicate-variant": right(0), names: right(1), values: right(2), "error-out": right(3) },
  "delete-variant-attribute": { variant: left(0), name: left(1), "error-in": left(3), "variant-out": right(0), found: right(1), "error-out": right(3) },
};

/** What two outputs of Get Variant Attribute are called while `name` is wired: they then give one attribute (measured). */
const LABELS_WITH_NAME = { names: "found", values: "value" };

export const VARIANT_FUNCTION_BLOCKS = ["to-variant", ...Object.keys(PLACES)];

export const isVariantNode = (node) => VARIANT_FUNCTION_BLOCKS.includes(node?.tipo);

export const variantNodeSize = (node) => (node.tipo === "to-variant" ? TO_VARIANT_SIZE : VARIANT_NODE_SIZE);

/** The hot rectangle of the terminal at `place` of the 32 x 32 node at `box`, and the point where its wire ends. */
function placed(place, box) {
  if (place.side === "top") return { x: box.x + place.x, y: box.y, zona: { x: box.x + place.x - QUARTER / 2, y: box.y, ancho: QUARTER, alto: QUARTER } };
  const y = box.y + place.row * ROW_HEIGHT;
  const isLeft = place.side === "left";
  return {
    x: isLeft ? box.x : box.x + box.ancho - 1,
    y: y + ROW_HEIGHT / 2,
    zona: { x: isLeft ? box.x : box.x + box.ancho - place.depth, y, ancho: place.depth, alto: ROW_HEIGHT },
  };
}

/** The one input or the one output of To Variant, each half of the flag. */
const flagHalf = (dir, box) => ({
  x: dir === "in" ? box.x : box.x + box.ancho - 1,
  y: box.y + box.alto / 2,
  zona: { x: dir === "in" ? box.x : box.x + box.ancho / 2, y: box.y, ancho: box.ancho / 2, alto: box.alto },
});

/** The terminals of the node as the editor wants them (see `terminales` in diagram-view.mjs), in the order of the catalog. `g` is its graph, if known. */
export function variantNodeTerminals(node, box, cat, g) {
  const isNamed = node.tipo === "get-variant-attribute" && !!g?.cables.some((wire) => wire.a.nodo === node.id && wire.a.puerto === "name");
  const { in: inputs, out: outputs } = cat.puertos(node);
  return [...inputs.map((port) => [port, "in"]), ...outputs.map((port) => [port, "out"])].map(([port, dir]) => {
    const place = node.tipo === "to-variant" ? flagHalf(dir, box) : placed(PLACES[node.tipo][port.name], box);
    const label = (isNamed && LABELS_WITH_NAME[port.name]) || (port.label ?? port.name);
    return { puerto: port.name, etiqueta: label, dir, ...place, centro: { x: place.x, y: place.y } };
  });
}
