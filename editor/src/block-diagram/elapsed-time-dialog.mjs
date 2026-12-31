// The inside of Elapsed Time's configuration dialog (DT-158): the target in seconds and whether it starts again when it is reached. The frame around it (title, OK, Cancel, Help) is
// express-dialog.mjs, and the numeric field is Time Delay's.
//
// Measured in LabVIEW 2026 Q3 for Linux (labview-captures/time-and-compare/elapsed-time-dialog.png at 100 %, without its title bar).

import * as TimeDelay from "./time-delay-dialog.mjs";

export const SIZE = { width: 302, height: 180 };

/** The parts of the dialog's body in px from its top left corner, the title's height included. */
const LAYOUT = { prompt: { x: 16, y: 46, text: "Elapsed time (seconds)" }, check: { x: 13, y: 104, text: "Automatically reset after time target" } };
const AUTO_RESET = "auto-reset";
const px = (n) => `${Number(n.toFixed(2))}px`;

export function open(node, block) {
  const { target = block.config.target.value, [AUTO_RESET]: resets = block.config[AUTO_RESET].value } = node.config ?? {};
  return { seconds: { original: target, text: String(target), typed: false, todo: true }, resets };
}

export const key = (state, pressed) => ({ ...state, seconds: TimeDelay.key(state.seconds, pressed) });

/** A click on the box ticks or unticks it; one on a spin arrow changes the seconds. */
export function click(state, part) {
  if (part === AUTO_RESET) return { body: { ...state, resets: !state.resets } };
  const stepped = TimeDelay.click(state.seconds, part);
  return stepped && { body: { ...state, seconds: { ...stepped.body, text: String(Number(stepped.body.text)) } } };
}

/** What an OK sets in the node's configuration. */
export const changes = (state) => ({ target: TimeDelay.delay(state.seconds), [AUTO_RESET]: state.resets });

export function view(state) {
  const { prompt, check } = LAYOUT;
  return TimeDelay.field(state.seconds, prompt) +
    `<div class="pv-check${state.resets ? " marcada" : ""}" data-id="dialog.express-vi.${AUTO_RESET}" style="left:${px(check.x)};top:${px(check.y)}"><span class="pv-casilla"></span><span class="pv-texto">${check.text}</span></div>`;
}
