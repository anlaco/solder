// An Electron app whose main process starts from this .ts file (DT-135 step 4.1). It loads TypeScript in each kind
// of process Solder has: a .ts imported here, a Node worker thread, a utility process, and a window served by a
// scheme that strips types with the editor's own code, that window importing a .ts and starting a Web Worker from
// one. It prints one line, `REPORT {...}`, and quits. test/end-to-end/typescript-processes.test.mjs reads it.

import { app, BrowserWindow, protocol, utilityProcess } from "electron";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";

import { isTypeScript, javascriptOfTypeScriptFile } from "../../../../editor/electron/typescript-source.mjs";
import { area } from "./shapes.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WINDOW_FILES = path.join(HERE, "..", "window");
const SCHEME = "solder-test";
const MEDIA_TYPES: Record<string, string> = { ".html": "text/html", ".ts": "text/javascript" };

protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true } }]);

function threadAnswer(): Promise<number> {
  const worker = new Worker(new URL("./thread-probe.ts", import.meta.url));
  return new Promise((resolve, reject) => {
    worker.once("message", resolve);
    worker.once("error", reject);
  });
}

function utilityAnswer(): Promise<number> {
  const child = utilityProcess.fork(path.join(HERE, "utility-probe.ts"));
  return new Promise((resolve) => child.once("message", (answer: number) => {
    child.kill();
    resolve(answer);
  }));
}

async function servedFile(request: Request): Promise<Response> {
  const file = path.join(WINDOW_FILES, decodeURIComponent(new URL(request.url).pathname));
  const body = isTypeScript(file) ? await javascriptOfTypeScriptFile(file) : await readFile(file);
  return new Response(body, { headers: { "content-type": MEDIA_TYPES[path.extname(file)] ?? "application/octet-stream" } });
}

function windowReport(): Promise<unknown> {
  protocol.handle(SCHEME, servedFile);
  const window = new BrowserWindow({ show: false });
  return new Promise((resolve) => {
    window.webContents.on("page-title-updated", (_event, title) => {
      if (title.startsWith("REPORT ")) resolve(JSON.parse(title.slice("REPORT ".length)));
    });
    window.loadURL(`${SCHEME}://fixture/page.html`);
  });
}

async function check(): Promise<void> {
  const report = {
    main: area({ kind: "square", side: 2 }),
    thread: await threadAnswer(),
    utility: await utilityAnswer(),
    window: await windowReport(),
  };
  console.log(`REPORT ${JSON.stringify(report)}`);
}

app.whenReady().then(check).catch((error: unknown) => console.log(`REPORT ${JSON.stringify({ error: String(error) })}`)).finally(() => app.exit(0));
