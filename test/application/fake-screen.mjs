// A screen with no window, for the tests of the program that runs an application (native/solder-runtime): it speaks the
// screen's side of the protocol over its pipes and does what `fake-screen.json`, in the application's folder, says. What
// it saw goes, a line of JSON each, to `fake-screen.log`.
//
// With `cannotOpen` it only says that, and ends. The script, one per life of the screen (the last one repeats): `{ steps: [{ when, do }] }`, where `when` is the values
// an indicator has to show (`{ [id]: value }`), `{ question: number }`, "ended" or nothing, and `do` is `{ write }`, `{ answer }`,
// "crash", "close" or "abort".

import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { createPanelReports } from "../../core/runtime/panel-reports.ts";
import { valuesBlock } from "../../core/runtime/panel-inbox-writer.mjs";
import { PROTOCOL_VERSION, TO_RUN, TO_SCREEN, jsonBody, messageBytes, readMessage } from "../../core/runtime/panel-link.ts";

/** `to_run::CANNOT_OPEN` (native/solder-link), which only the window's process says, never the page. */
const CANNOT_OPEN = 7;

export function runFakeScreen(folder) {
  const read = (name) => JSON.parse(readFileSync(path.join(folder, name), "utf8"));
  const logFile = path.join(folder, "fake-screen.log");
  const life = existsSync(logFile) ? readFileSync(logFile, "utf8").split("\n").filter((line) => line.includes('"opened"')).length : 0;
  const log = (entry) => appendFileSync(logFile, `${JSON.stringify(entry)}\n`);
  const { lives, hello, cannotOpen } = read("fake-screen.json");
  const steps = [...lives[Math.min(life, lives.length - 1)].steps];
  const panel = read("panel/panel.json");
  const [controls, shown, charts] = [{}, {}, {}];
  let question = null;
  let ended = null;
  const say = (kind, body) => {
    const message = messageBytes(kind, body);
    const length = Buffer.alloc(4);
    length.writeUInt32LE(message.length);
    process.stdout.write(Buffer.concat([length, message]));
  };
  const readPanel = createPanelReports({ indicadores: panel.indicators, controles: panel.controls, panelObjects: panel.linkedObjects }, controls, shown, {
    // Every point a chart was given, in order.
    alEscribir: (id, point) => panel.indicators.find(({ nodo }) => nodo === id).historyLength && (charts[id] ??= []).push(point),
    alCambiarPanel: (change) => log({ property: change }),
  });
  const holds = (when) => {
    if (when === undefined) return true;
    if (when.question) return question?.question === when.question;
    if (when === "ended") return ended !== null;
    return Object.entries(when).every(([id, value]) => (shown[id] ?? controls[id]) >= value);
  };
  const act = (what) => {
    log({ did: what, shown, controls, charts, question, ended });
    if (what === "crash") process.kill(process.pid, "SIGKILL");
    else if (what === "close") say(TO_RUN.CLOSED);
    else if (what === "abort") say(TO_RUN.ABORT);
    else if (what.raw) process.stdout.write(Buffer.from(what.raw));
    else if (what.write) say(TO_RUN.WRITE, valuesBlock(panel.controls.filter(({ nodo }) => nodo in what.write), what.write, panel.controls));
    else if (what.answer) say(TO_RUN.ANSWER, { question: question.question, ...what.answer });
  };
  const attend = ({ kind, body }) => {
    if (kind === TO_SCREEN.PANEL) readPanel(body);
    else if (kind === TO_SCREEN.QUESTION) question = jsonBody(body);
    else if (kind === TO_SCREEN.ENDED) ended = jsonBody(body);
    while (steps.length && holds(steps[0].when)) act(steps.shift().do);
    if (kind === TO_SCREEN.PANEL) say(TO_RUN.WANT, new Uint8Array([0]));
  };
  log({ opened: process.pid });
  if (cannotOpen) return say(CANNOT_OPEN, new TextEncoder().encode(cannotOpen));
  say(TO_RUN.HELLO, hello ?? { protocol: PROTOCOL_VERSION, decimalSeparator: "." });
  say(TO_RUN.WANT, new Uint8Array([1]));
  let pending = Buffer.alloc(0);
  process.stdin.on("data", (data) => {
    pending = Buffer.concat([pending, data]);
    while (pending.length >= 4 && pending.length >= 4 + pending.readUInt32LE()) {
      const length = pending.readUInt32LE();
      attend(readMessage(new Uint8Array(pending.subarray(4, 4 + length))));
      pending = pending.subarray(4 + length);
    }
  });
  process.stdin.on("end", () => process.exit(0));
}
