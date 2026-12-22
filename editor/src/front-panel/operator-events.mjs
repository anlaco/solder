// The mouse and the keyboard as events of an Event Structure (DT-146): what the operator does over a panel that runs, told
// as LabVIEW tells it: who gets it, in which order and with which fields. Measured in
// labview-captures/reports/2026-12-22-event-structure-mouse-key.md. Used by the editor's window and by the screen of a built
// application, which send what this gives in the order given, before what the same press or key does to a control.
//
// `handled` is the module's table of the events some structure handles; nothing else is ever made, so a panel without
// them costs nothing.

import { WHEEL_ORIENTATIONS } from "../../../core/model/operator-events.ts";
import { characterOf, scanCodeOf, virtualKeyOf } from "./key-codes.mjs";

const PANE = { scope: "pane" };
const THIS_OVI = { scope: "this-ovi" };
const onControl = (nodo) => ({ scope: "control", nodo });

/** Button's numbers, by the browser's (measured: left 1, right 2, middle 3). */
const BUTTON_NUMBERS = [1, 3, 2];
const RIGHT = 2;
/** Clicks that follow each other quickly are counted by the browser. */
const isDoubleClick = ({ detail }) => detail > 0 && detail % 2 === 0;
const NUMPAD_LOCATION = 3;
/** What a wheel's notch is in a browser's `wheelDelta`, on every system. */
const NOTCH = 120;

/** Menu Key is Ctrl on every system (LabVIEW for Linux also sets it with Alt, and Opt with both: not followed). */
const platformMods = ({ shiftKey, ctrlKey, altKey, metaKey }) => ({ Shift: !!shiftKey, Ctrl: !!ctrlKey, Alt: !!altKey, Cmd: !!metaKey, Opt: false });
const clickFields = (event, point) => ({ Coords: coords(point), Button: BUTTON_NUMBERS[event.button] ?? event.button + 1, Mods: [isDoubleClick(event), !!event.ctrlKey], PlatMods: platformMods(event) });
const coords = ({ x, y }) => ({ Horizontal: Math.round(x), Vertical: Math.round(y) });
const pressedButtons = ({ buttons }) => [!!(buttons & 1), !!(buttons & 4), !!(buttons & 2)];

/**
 * Where the pointer is, from the panelTarget under it (null outside the canvas) and the object of a cluster it may be
 * in: `{ inPane, object }`, `object` being the one on the panel itself, whatever part of it, its label too, is under it.
 */
export function pointerPlace(target, nodes) {
  if (!target) return { inPane: false, object: null };
  let node = nodes.find(({ id }) => id === target.id);
  while (node?.inside !== undefined) {
    const { inside } = node;
    node = nodes.find(({ id }) => id === inside);
  }
  return { inPane: true, object: node?.id ?? null };
}

/**
 * Turns what the operator does into the events the module handles, as panel-inbox-writer.mjs takes them. Each function gives the
 * list of them, in order. `place` is a pointerPlace, `point` where in the panel, and `event` the browser's.
 */
export function createOperatorEvents(handled = []) {
  const entryOf = (event, { scope, nodo }) => handled.find((entry) => entry.event === event && entry.scope === scope && entry.nodo === nodo);
  const make = (event, origins, fields = {}) => origins.filter((origin) => entryOf(event, origin)).map((origin) => ({ event, ...origin, fields }));
  let inWindow = false;
  let over = { inPane: false, object: null };
  let wheelRest = { x: 0, y: 0 };

  /** The pane gets what happens over a control too, and before it. */
  const paneAndObject = ({ inPane, object }) => (inPane ? [PANE, ...(object === null ? [] : [onControl(object)])] : []);

  /** The pointer went into, out of or across the window, the pane and its objects. */
  function crossed(place, isInside) {
    const [before, wasInside] = [over, inWindow];
    [over, inWindow] = [place, isInside];
    const leavesObject = before.object !== null && before.object !== place.object;
    return {
      before: [
        ...(leavesObject ? make("mouse-leave", [onControl(before.object)]) : []),
        ...(before.inPane && !place.inPane ? make("mouse-leave", [PANE]) : []),
        ...(wasInside && !isInside ? make("mouse-leave", [THIS_OVI]) : []),
        ...(!wasInside && isInside ? make("mouse-enter", [THIS_OVI]) : []),
        ...(!before.inPane && place.inPane ? make("mouse-enter", [PANE]) : []),
      ],
      entersObject: place.object !== null && place.object !== before.object ? make("mouse-enter", [onControl(place.object)]) : [],
    };
  }

  return {
    /** Whether anything of the mouse or the keyboard is handled at all. */
    isWanted: handled.length > 0,
    /** Whether a Mouse Move locks the panel: of those made meanwhile only the newest stays (measured). */
    moveLocks: handled.some(({ event, locksPanel }) => event === "mouse-move" && locksPanel),
    /** Whether one of `events` locks the panel. */
    lock: (events) => events.some((event) => entryOf(event.event, event)?.locksPanel),

    move(place, point) {
      const { before, entersObject } = crossed(place, true);
      const fields = { Coords: coords(point) };
      const [pane, ...object] = paneAndObject(place);
      return [...before, ...(pane ? make("mouse-move", [pane], fields) : []), ...entersObject, ...make("mouse-move", object, fields)];
    },
    /** The pointer left the window. */
    leave: () => crossed({ inPane: false, object: null }, false).before,
    press: (place, point, event) => make("mouse-down", paneAndObject(place), clickFields(event, point)),
    /** Goes to who is under the pointer now, not to who was pressed; a right click on a control has none, since its menu takes it. */
    release: (place, point, event) => (event.button === RIGHT && place.object !== null ? [] : make("mouse-up", paneAndObject(place), clickFields(event, point))),
    /** One event a notch, up and right being positive; here the control goes before the pane. */
    wheel(place, point, event) {
      const origins = paneAndObject(place).reverse();
      const turned = { x: wheelRest.x - (event.wheelDeltaX ?? 0), y: wheelRest.y + (event.wheelDeltaY ?? 0) };
      const notches = { x: Math.trunc(turned.x / NOTCH), y: Math.trunc(turned.y / NOTCH) };
      wheelRest = { x: turned.x % NOTCH, y: turned.y % NOTCH };
      const common = { Coords: coords(point), ButtonMods: pressedButtons(event), Mods: [!!event.ctrlKey, false], PlatMods: platformMods(event) };
      const ofAxis = (count, orientation) => Array.from({ length: Math.abs(count) }, () => make("mouse-wheel", origins, { ...common, Delta: Math.sign(count), Orientation: WHEEL_ORIENTATIONS.indexOf(orientation) })).flat();
      return [...ofAxis(notches.x, "Horizontal"), ...ofAxis(notches.y, "Vertical")];
    },
    /** A key pressed, held (`event.repeat`) or released: the OVI's first, then that of `focus`, the control being typed into, or null. */
    key(event, focus) {
      const name = event.type === "keyup" ? "key-up" : event.repeat ? "key-repeat" : "key-down";
      const writes = name === "key-up" ? {} : { Char: characterOf(event), VKey: virtualKeyOf(event) };
      const fields = { ...writes, ScanCode: scanCodeOf(event), Mods: [event.location === NUMPAD_LOCATION, !!event.ctrlKey], PlatMods: platformMods(event) };
      return make(name, [THIS_OVI, ...(focus === null ? [] : [onControl(focus)])], fields);
    },
  };
}
