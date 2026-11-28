// Calls an installed Solder's own VISA addon directly, without the editor, against the bench's strict instrument: it
// checks the packaged native code itself. CommonJS, so the app's Electron can run it as Node:
//   ELECTRON_RUN_AS_NODE=1 Solder.exe probe-addon.cjs <path of solder-io-*.node> <host>
// The addon of an installed app is in resources\app.asar.unpacked\native\solder-io-node\ (issue #23).

const [addonPath, host] = process.argv.slice(2);
if (!addonPath || !host) throw new Error("usage: probe-addon.cjs <addon path> <host>");
const addon = require(addonPath);

const READ_BYTE_COUNT = 100;
const CASES = [["*IDN?\n", false], ["*IDN?\n", true], ["*IDN?", false]];
const RESOURCES = [`TCPIP0::${host}::5025::SOCKET`, `TCPIP0::${host}::inst0::INSTR`];

async function query(resource, text, termChar) {
  const started = Date.now();
  const opened = await addon.open(resource);
  if (opened.status < 0) return `${resource}: open ${opened.status}`;
  if (termChar) addon.changeAttributes(opened.session, { terminationCharacterEnabled: true });
  const written = await addon.write(opened.session, Buffer.from(text, "latin1"));
  const read = await addon.read(opened.session, READ_BYTE_COUNT);
  const closeStatus = await addon.close(opened.session);
  const reply = Buffer.from(read.data).toString("latin1");
  return `${resource.padEnd(36)} ${JSON.stringify(text).padEnd(10)} termchar=${termChar ? "on " : "off"} `
    + `${String(Date.now() - started).padStart(5)} ms  write=${written.status}/${written.count} read=${read.status} ${JSON.stringify(reply)} close=${closeStatus}`;
}

(async () => {
  for (const resource of RESOURCES) {
    for (const [text, termChar] of CASES) console.log(await query(resource, text, termChar));
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
