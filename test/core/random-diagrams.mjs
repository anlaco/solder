// Random numeric diagrams for the property tests of the compiler (compiler-properties.test.mjs): a description of a
// diagram drawn from a seed, the OVI built from it in one of several placements, and what it must give by the
// reference evaluator (numeric-oracle.mjs).

import { initialPort, valuePort } from "../../core/model/shift-register.ts";
import * as Gr from "../../core/model/graph.ts";
import { TUNNEL_MODES } from "../../core/model/loop-tunnels.ts";
import { buildOVI } from "../helpers.mjs";
import { FUNCTIONS, controlValue, convert } from "./numeric-oracle.mjs";

const NUMERIC_TYPES = ["i8", "i16", "i32", "i64", "u8", "u16", "u32", "u64", "sgl", "number"];
const COMPARISONS = ["equal", "less", "greater-or-equal"];
const LOGICAL = ["and-op", "or-op", "xor-op"];
const NUMERIC_BLOCKS = Object.keys(FUNCTIONS).filter((block) => !COMPARISONS.includes(block) && block !== "select");

/** A repeatable source of random choices (the mulberry32 generator): the same seed draws the same diagram. */
export function randomSource(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
  const below = (count) => Math.floor(next() * count);
  return { below, pick: (list) => list[below(list.length)], chance: (probability) => next() < probability };
}

/**
 * A diagram of numeric functions: `controls`, each `{ name, type }`, and `nodes` in dataflow order, each
 * `{ name, block, inputs }` with `inputs` mapping a port to the output it is wired from, `{ from, port }`.
 */
export function randomDiagram(random, cat) {
  const controls = Array.from({ length: 2 + random.below(3) }, (_, index) => ({ name: `c${index}`, type: random.pick(NUMERIC_TYPES) }));
  const numbers = controls.map((control) => ({ from: control.name, port: "result" }));
  const booleans = [];
  const nodes = [];
  const nodeCount = 3 + random.below(8);
  for (let index = 0; index < nodeCount; index++) {
    const block = chooseBlock(random, booleans.length > 0);
    const ofBooleans = LOGICAL.includes(block) && booleans.length > 0 && random.chance(0.5);
    const ports = cat.puertos({ tipo: block });
    const inputs = Object.fromEntries(ports.in.map((port) => [port.name, random.pick(ofBooleans || port.type === "boolean" ? booleans : numbers)]));
    const name = `n${index}`;
    nodes.push({ name, block, inputs });
    const givesBooleans = COMPARISONS.includes(block) || ofBooleans;
    for (const port of ports.out) (givesBooleans ? booleans : numbers).push({ from: name, port: port.name });
  }
  return { controls, nodes };
}

function chooseBlock(random, hasBooleans) {
  if (random.chance(0.2)) return random.pick(COMPARISONS);
  if (hasBooleans && random.chance(0.2)) return "select";
  return random.pick(NUMERIC_BLOCKS);
}

/** Where a diagram is drawn: on the diagram itself or inside a structure that runs it once, with or without two Waits beside it. */
export const PLACEMENTS = [
  { name: "on the diagram", structure: null, waits: false },
  { name: "beside two Waits", structure: null, waits: true },
  { name: "in a For Loop", structure: "for-loop", waits: false },
  { name: "in a For Loop that is a subplan", structure: "for-loop", waits: true },
  { name: "in a For Loop of N 5 that its conditional terminal stops at once", structure: "for-loop", waits: false, conditional: true },
  { name: "in a For Loop of N 5 whose output tunnels keep only iteration 2 (Conditional Last Value)", structure: "for-loop", waits: false, takenAt: 2 },
  { name: "in a Case", structure: "case-structure", waits: false },
  { name: "in a Case that is a subplan", structure: "case-structure", waits: true },
  { name: "in an Event Structure's Timeout", structure: "event-structure", waits: false },
  { name: "in an Event Structure's Value Change, which brings its first control", structure: "event-structure", waits: false, signaled: true },
  { name: "in an Event Structure's Value Change that is a subplan", structure: "event-structure", waits: true, signaled: true },
  { name: "in a Diagram Disable's enabled frame", structure: "diagram-disable-structure", waits: false },
  { name: "in a Diagram Disable's enabled frame that is a subplan", structure: "diagram-disable-structure", waits: true },
];

/** The frame that runs: a Case's with a Boolean selector that TRUE chooses, an Event Structure's that handles what happens. */
const TRUE_FRAME = 1;
const hasChosenFrame = (structure) => ["case-structure", "event-structure", "diagram-disable-structure"].includes(structure);
/** The control whose Value Change brings the diagram's first control into the case (DT-146). */
const SIGNALED = "signaled";
const STRUCTURE = "structure";

/**
 * Builds the OVI of `diagram` in `placement`: a control for each of its controls and an indicator for every output of
 * every node, so that nothing it computes goes unseen. Gives `{ g, id, shown }`: `shown` lists each indicator's name
 * with the node and port it shows.
 */
export function buildDiagram(diagram, placement, cat) {
  const { structure, waits, conditional = false, takenAt = null, signaled = false } = placement;
  const inside = structure ? STRUCTURE : undefined;
  const frame = hasChosenFrame(structure) ? TRUE_FRAME : undefined;
  const isBoolean = booleanOutputs(diagram, cat);
  const shown = [];
  const outputTunnels = [];
  const vi = buildOVI(cat, (b) => {
    if (structure === "event-structure") b.node(SIGNALED, "control");
    if (structure) runOnce(b, structure, signaled ? "signaled" : conditional ? "stop" : takenAt !== null ? "five" : "once");
    if (takenAt !== null) iterationTaken(b, takenAt);
    // What a node inside reads a control from: the control's own output, or its input tunnel's.
    const controlOutput = new Map();
    for (const control of diagram.controls) {
      b.node(control.name, "control");
      controlOutput.set(control.name, structure ? `${throughInputTunnel(b, control.name)}.y` : `${control.name}.result`);
    }
    const tunnelOutput = new Map(controlOutput);
    if (signaled) controlOutput.set(diagram.controls[0].name, valueFromEvent(b, diagram.controls[0].name));
    if (waits) twoWaits(b, inside, frame, "");
    if (hasChosenFrame(structure)) unchosenFrame(b, diagram, tunnelOutput, waits);
    for (const node of diagram.nodes) {
      b.node(node.name, node.block, null, inside, frame);
      for (const [port, source] of Object.entries(node.inputs)) b.wire(controlOutput.get(source.from) ?? `${source.from}.${source.port}`, `${node.name}.${port}`);
      for (const port of cat.puertos({ tipo: node.block }).out) {
        const indicator = `show ${node.name} ${port.name}`;
        b.node(indicator, isBoolean.has(`${node.name}.${port.name}`) ? "bool-indicator" : "indicator");
        shown.push({ indicator, node: node.name, port: port.name });
        if (!structure) b.wire(`${node.name}.${port.name}`, `${indicator}.value`);
        else outputTunnels.push(throughOutputTunnel(b, node.name, port.name, indicator, frame));
        if (takenAt !== null) takenOnly(b, outputTunnels.at(-1));
      }
    }
  });
  // A Case's output tunnel is wired in the TRUE frame only: the other one gives the default value.
  if (hasChosenFrame(structure)) for (const tunnel of outputTunnels) vi.g = Gr.fijarConfig(vi.g, vi.id[tunnel], { "use-default": true });
  for (const control of diagram.controls) vi.g = Gr.fijarRepresentacion(vi.g, vi.id[control.name], control.type);
  if (vi.id[SIGNALED]) vi.g = Gr.fijarRepresentacion(vi.g, vi.id[SIGNALED], diagram.controls[0].type);
  return { ...vi, shown };
}

/** The outputs of `diagram` that are Booleans, as "node.port". */
function booleanOutputs(diagram, cat) {
  const booleans = new Set();
  for (const node of diagram.nodes) {
    const ofBooleans = LOGICAL.includes(node.block) && Object.values(node.inputs).every((source) => booleans.has(`${source.from}.${source.port}`));
    if (COMPARISONS.includes(node.block) || ofBooleans) for (const port of cat.puertos({ tipo: node.block }).out) booleans.add(`${node.name}.${port.name}`);
  }
  return booleans;
}

/**
 * Makes the structure run its body once, or the same body five times: a Case whose selector is TRUE; a For Loop of N 1
 * (`turns` "once"), of N 5 stopped at once by a conditional terminal TRUE ("stop", Stop if True, DT-118), or of N 5
 * whose iterations all give the same results ("five"); or an Event Structure whose timeout of 0 has run out, or that
 * waits for a Value Change ("signaled").
 */
function runOnce(b, structure, turns) {
  b.loop(STRUCTURE, structure);
  if (structure === "for-loop") {
    b.node("one turn", "num-const", { value: turns === "once" ? 1 : 5 });
    b.wire("one turn.result", `${STRUCTURE}:N.count`);
    if (turns !== "stop") return;
    b.conditional(STRUCTURE);
    b.node("stop at once", "bool-const", { value: true });
    b.wire("stop at once.result", `${STRUCTURE}:stop.stop`);
  } else if (structure === "event-structure") {
    const cases = [{ event: "value-change", source: b.nodeName(SIGNALED) }, { event: "timeout" }];
    b.frames(STRUCTURE, (turns === "signaled" ? cases.reverse() : cases).map((event) => ({ eventos: [event] })));
    if (turns === "signaled") return;
    b.node("no wait", "num-const", { value: 0 });
    b.wire("no wait.result", `${STRUCTURE}:timeout.timeout`);
  } else if (structure !== "diagram-disable-structure") {
    // A Diagram Disable is born with its second frame, TRUE_FRAME, enabled: it asks for nothing.
    b.node("chosen", "bool-const", { value: true });
    b.wire("chosen.result", `${STRUCTURE}:sel.selector`);
  }
}

/** Signals the value of `control` on SIGNALED and gives the output of the case that has it: the event's NewVal. */
function valueFromEvent(b, control) {
  b.node("signal", "property-node", { class: "Numeric", link: b.nodeName(SIGNALED), rows: [{ property: "Value (Signaling)", write: true }] });
  b.wire(`${control}.result`, "signal.row-0");
  b.node("event", "event-data-node", { items: ["NewVal"] }, STRUCTURE, TRUE_FRAME);
  return "event.row-0";
}

/** "taken": whether the loop's iteration is `iteration`, the condition of every conditional output tunnel (DT-119). */
function iterationTaken(b, iteration) {
  b.node("taken iteration", "num-const", { value: iteration }, STRUCTURE);
  b.node("taken", "equal", null, STRUCTURE);
  b.wire(`${STRUCTURE}:i.i`, "taken.x");
  b.wire("taken iteration.result", "taken.y");
}

/** Makes the output tunnel `tunnel` a Conditional Last Value one that takes only the "taken" iteration. */
function takenOnly(b, tunnel) {
  b.tunnelMode(tunnel, TUNNEL_MODES.lastValue, true);
  b.wire("taken.result", `${tunnel}.condition`);
}

function throughInputTunnel(b, control) {
  const tunnel = `in ${control}`;
  b.tunnel(tunnel, STRUCTURE, "in");
  b.wire(`${control}.result`, `${tunnel}.x`);
  return tunnel;
}

function throughOutputTunnel(b, node, port, indicator, frame) {
  const tunnel = `out ${node} ${port}`;
  b.tunnel(tunnel, STRUCTURE, "out");
  b.wire(`${node}.${port}`, `${tunnel}.${frame === undefined ? "x" : `x-${frame}`}`);
  b.wire(`${tunnel}.y`, `${indicator}.value`);
  return tunnel;
}

/**
 * Two Wait (ms) of 0 ms: two nodes that take time make the scope they are in run as clumps of its own (DT-040, DT-041).
 * `suffix` tells the pairs of two scopes apart.
 */
function twoWaits(b, inside, frame, suffix) {
  b.node(`no time${suffix}`, "num-const", { value: 0 }, inside, frame);
  for (const wait of [`first wait${suffix}`, `second wait${suffix}`]) {
    b.node(wait, "wait-ms", null, inside, frame);
    b.wire(`no time${suffix}.result`, `${wait}.ms`);
  }
}

/**
 * The frame of the Case or the Event Structure that does not run: it reads every input tunnel too, as the chosen one does, so that what the
 * compiler emits for one frame's readers cannot be what the other frame's rely on.
 */
function unchosenFrame(b, diagram, controlOutput, waits) {
  const frame = 1 - TRUE_FRAME;
  if (waits) twoWaits(b, STRUCTURE, frame, " unchosen");
  for (const control of diagram.controls) {
    b.node(`unchosen ${control.name}`, "increment", null, STRUCTURE, frame);
    b.wire(controlOutput.get(control.name), `unchosen ${control.name}.x`);
  }
}

/**
 * Gives every indicator the representation of the output it shows and returns the resolved types, or null when the
 * diagram has a broken wire (two types that no function of the catalog takes together).
 */
export function resolveTypes(built, cat) {
  const before = Gr.tipos(built.g, cat);
  for (const { indicator, node, port } of built.shown) {
    const type = before.salidas.get(`${built.id[node]}.${port}`);
    if (typeof type !== "string") return null;
    if (type !== "boolean") built.g = Gr.fijarRepresentacion(built.g, built.id[indicator], type);
  }
  const types = Gr.tipos(built.g, cat);
  return [...types.cables.values()].some((wire) => wire.roto) ? null : types;
}

/** Every output of `diagram` for the control values `controlValues` (by control name, already in each control's type), as "node.port" → value, with its types. */
function evaluate(diagram, built, types, controlValues, cat) {
  const values = new Map();
  const typeOf = new Map();
  for (const control of diagram.controls) {
    values.set(`${control.name}.result`, controlValues[control.name]);
    typeOf.set(`${control.name}.result`, control.type);
  }
  for (const node of diagram.nodes) {
    const ports = cat.puertos({ tipo: node.block });
    const inputTypes = Object.fromEntries(ports.in.map((port) => [port.name, types.entradas.get(`${built.id[node.name]}.${port.name}`)]));
    const outputTypes = Object.fromEntries(ports.out.map((port) => [port.name, types.salidas.get(`${built.id[node.name]}.${port.name}`)]));
    const inputs = Object.fromEntries(Object.entries(node.inputs).map(([port, source]) => {
      const wired = `${source.from}.${source.port}`;
      return [port, convert(values.get(wired), typeOf.get(wired), inputTypes[port])];
    }));
    const outputs = FUNCTIONS[node.block](inputs, inputTypes, outputTypes);
    for (const port of ports.out) {
      values.set(`${node.name}.${port.name}`, outputs[port.name]);
      typeOf.set(`${node.name}.${port.name}`, outputTypes[port.name]);
    }
  }
  return { values, typeOf };
}

const inControlTypes = (diagram, panel) => Object.fromEntries(diagram.controls.map((control) => [control.name, controlValue(control.type, panel[control.name])]));

/** What `diagram` must show for the panel values `panel` (by control name), by indicator name: the reference evaluator's answer. */
export function expectedValues(diagram, built, types, panel, cat) {
  const { values } = evaluate(diagram, built, types, inControlTypes(diagram, panel), cat);
  return Object.fromEntries(built.shown.map(({ indicator, node, port }) => [indicator, values.get(`${node}.${port}`)]));
}

// ——— A diagram run turn after turn, its first control fed back through a shift register or a Feedback Node ———

const CONVERSION_TO = { i8: "to-byte-integer", i16: "to-word-integer", i32: "to-long-integer", i64: "to-quad-integer", u8: "to-unsigned-byte-integer", u16: "to-unsigned-word-integer", u32: "to-unsigned-long-integer", u64: "to-unsigned-quad-integer", sgl: "to-single-precision-float", number: "to-double-precision-float" };
export const FINAL = "final";

/** The numeric output of `diagram` that is fed back: its last one, or its first control when every node gives Booleans. */
function fedBack(diagram, cat) {
  const booleans = booleanOutputs(diagram, cat);
  const numeric = diagram.nodes.flatMap((node) => cat.puertos({ tipo: node.block }).out.map((port) => `${node.name}.${port.name}`)).filter((output) => !booleans.has(output));
  return numeric.at(-1) ?? `${diagram.controls[0].name}.result`;
}

/**
 * The memory that carries a value from one turn to the next, started by the control `first`: a shift register or, with
 * `feedbackDelay`, a Feedback Node of that delay (DT-109). Returns the output the nodes read in the control's place,
 * the input that takes the next turn's value, and the output the indicator FINAL shows when the loop ends: the
 * register's, or for a Feedback Node what was stored last, through an output tunnel. A register of `stackedElements`
 * is read by its oldest one, so it carries the value as many turns (DT-149).
 */
function turnMemory(b, first, { feedbackDelay, stackedElements }) {
  if (!feedbackDelay) {
    b.shiftRegister("register", STRUCTURE, stackedElements);
    for (let element = 0; element < stackedElements; element++) b.wire(`${first.name}.result`, `register.left.${initialPort(element)}`);
    return { read: `register.left.${valuePort(stackedElements - 1)}`, store: "register.right.value", final: "register.right.result" };
  }
  b.node("feedback", "feedback-node", { delay: feedbackDelay }, STRUCTURE);
  b.wire(`${throughInputTunnel(b, first.name)}.y`, "feedback.initializer");
  b.tunnel("stored last", STRUCTURE, "out");
  return { read: "feedback.output", store: "feedback.input", final: "stored last.y", storedLast: "stored last.x" };
}

/**
 * Builds `diagram` inside a For Loop of `turns` turns. Its first control starts the turn memory (turnMemory), which the
 * nodes read in its place; each turn leaves in it one of the diagram's outputs, converted to the control's type. The
 * indicator FINAL shows the memory when the loop ends, and one indicator per output shows its last turn's value.
 */
export function buildIteratedDiagram(diagram, turns, waits, cat, { feedbackDelay = 0, stackedElements = 1 } = {}) {
  const [first, ...others] = diagram.controls;
  const isBoolean = booleanOutputs(diagram, cat);
  const shown = [];
  const vi = buildOVI(cat, (b) => {
    b.loop(STRUCTURE, "for-loop");
    b.node("turns", "num-const", { value: turns });
    b.wire("turns.result", `${STRUCTURE}:N.count`);
    b.node(first.name, "control");
    const memory = turnMemory(b, first, { feedbackDelay, stackedElements });
    const controlOutput = new Map([[first.name, memory.read]]);
    for (const control of others) {
      b.node(control.name, "control");
      controlOutput.set(control.name, `${throughInputTunnel(b, control.name)}.y`);
    }
    if (waits) twoWaits(b, STRUCTURE, undefined, "");
    for (const node of diagram.nodes) {
      b.node(node.name, node.block, null, STRUCTURE);
      for (const [port, source] of Object.entries(node.inputs)) b.wire(controlOutput.get(source.from) ?? `${source.from}.${source.port}`, `${node.name}.${port}`);
      for (const port of cat.puertos({ tipo: node.block }).out) {
        const indicator = `show ${node.name} ${port.name}`;
        b.node(indicator, isBoolean.has(`${node.name}.${port.name}`) ? "bool-indicator" : "indicator");
        shown.push({ indicator, node: node.name, port: port.name });
        throughOutputTunnel(b, node.name, port.name, indicator, undefined);
      }
    }
    b.node("to the register", CONVERSION_TO[first.type], null, STRUCTURE);
    b.wire(controlOutput.get(fedBack(diagram, cat).split(".")[0]) ?? fedBack(diagram, cat), "to the register.number");
    b.wire("to the register.result", memory.store);
    if (memory.storedLast) b.wire("to the register.result", memory.storedLast);
    b.node(FINAL, "indicator");
    b.wire(memory.final, `${FINAL}.value`);
  });
  for (const control of diagram.controls) vi.g = Gr.fijarRepresentacion(vi.g, vi.id[control.name], control.type);
  vi.g = Gr.fijarRepresentacion(vi.g, vi.id[FINAL], first.type);
  return { ...vi, shown };
}

/** The default value of `type`: what an output tunnel gives when its loop runs no turn. */
const defaultOf = (type) => (type === "boolean" ? false : NUMERIC_TYPES.includes(type) && type !== "sgl" && type !== "number" ? 0n : 0);

/**
 * What the OVI of buildIteratedDiagram must show after `turns` turns, by indicator name. The turn memory is a ring of
 * `feedbackDelay` slots, or of a shift register's `stackedElements`, all holding the first control's value at the start: each turn reads
 * the slot at the ring's position and stores its new value there (DT-109).
 */
export function expectedAfterTurns(diagram, built, types, panel, turns, cat, { feedbackDelay = 0, stackedElements = 1 } = {}) {
  const controlValues = inControlTypes(diagram, panel);
  const first = diagram.controls[0];
  const output = fedBack(diagram, cat);
  const ring = Array(feedbackDelay || stackedElements).fill(controlValues[first.name]);
  let last = null;
  let stored = feedbackDelay ? defaultOf(first.type) : controlValues[first.name];
  for (let turn = 0; turn < turns; turn++) {
    controlValues[first.name] = ring[turn % ring.length];
    last = evaluate(diagram, built, types, controlValues, cat);
    stored = ring[turn % ring.length] = convert(last.values.get(output), last.typeOf.get(output), first.type);
  }
  const shownValue = ({ node, port }) => (last ? last.values.get(`${node}.${port}`) : defaultOf(types.salidas.get(`${built.id[node]}.${port}`)));
  return { [FINAL]: stored, ...Object.fromEntries(built.shown.map((output_) => [output_.indicator, shownValue(output_)])) };
}
