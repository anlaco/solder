// What a key's event says of its key (DT-146), from what a browser says of it: VKey, the name LabVIEW gives it, Char, its
// character's number, and ScanCode, the number of its place on the keyboard. Measured in LabVIEW for Linux, whose
// ScanCode is X11's keycode (labview-captures/reports/2026-12-22-event-structure-mouse-key.md §10).

import { VIRTUAL_KEYS } from "../../../core/model/operator-events.ts";

/** The browser's names of the keys whose VKey has another name; F1, Escape, Delete, Home… are called the same in both. */
const VIRTUAL_KEY_OF = {
  Control: "Ctrl", Meta: "Cmd", CapsLock: "Caps", Cancel: "Break", ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right",
  MediaPlayPause: "Play", MediaPlay: "Play", AudioVolumeUp: "VolumeUp", AudioVolumeDown: "VolumeDown", AudioVolumeMute: "Mute",
};
const CHARACTER_OF = { Backspace: 8, Tab: 9 };
const LARGEST_CHAR = 0x7fff;
const ASCII = VIRTUAL_KEYS.indexOf("ASCII");

/** The number of VKey for a key event: ASCII for the ones that write, and for what LabVIEW has no name of. */
export function virtualKeyOf({ key, code }) {
  // The main Enter is Return, and the keypad's, Enter (measured).
  if (key === "Enter") return VIRTUAL_KEYS.indexOf(code === "NumpadEnter" ? "Enter" : "Return");
  const place = key.length === 1 ? ASCII : VIRTUAL_KEYS.indexOf(VIRTUAL_KEY_OF[key] ?? key);
  return Math.max(place, ASCII);
}

/** Char: the character's code, 0 for a key that writes none and for a character past an I16. */
export function characterOf({ key }) {
  if (CHARACTER_OF[key]) return CHARACTER_OF[key];
  const code = [...key].length === 1 ? key.codePointAt(0) : 0;
  return code <= LARGEST_CHAR ? code : 0;
}

/** The keycodes of X11, by rows of keys that follow each other: the first one's number and their names in the browser. */
const KEYCODE_ROWS = [
  [9, "Escape Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace Tab"],
  [24, "KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Enter ControlLeft"],
  [38, "KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Backquote ShiftLeft Backslash"],
  [52, "KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight NumpadMultiply AltLeft Space CapsLock"],
  [67, "F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 NumLock ScrollLock"],
  [79, "Numpad7 Numpad8 Numpad9 NumpadSubtract Numpad4 Numpad5 Numpad6 NumpadAdd Numpad1 Numpad2 Numpad3 Numpad0 NumpadDecimal"],
  [94, "IntlBackslash F11 F12"],
  [104, "NumpadEnter ControlRight NumpadDivide PrintScreen AltRight"],
  [110, "Home ArrowUp PageUp ArrowLeft ArrowRight End ArrowDown PageDown Insert Delete"],
  [121, "AudioVolumeMute AudioVolumeDown AudioVolumeUp"],
  [127, "Pause"],
  [133, "MetaLeft MetaRight ContextMenu"],
];
const KEYCODES = new Map(KEYCODE_ROWS.flatMap(([first, names]) => names.split(" ").map((name, index) => [name, first + index])));

/** ScanCode for the browser's `code`, the key's place on the keyboard; 0 for one not listed. */
export const scanCodeOf = ({ code }) => KEYCODES.get(code) ?? 0;
