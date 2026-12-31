// The signature of a release (DT-167), made on the developer's computer with a key that never goes to GitHub:
//
//   node scripts/update-signing.ts create-key <file>   a new key in <file>, its passphrase in <file>.passphrase; prints its public half
//   node scripts/update-signing.ts sign <file>         signs the packages of dist/, after `npm run dist`

import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";

import { UPDATE_KEYS } from "../editor/electron/update-keys.ts";
import { SIGNATURE_FILE, SIGNED_RELEASE_FILE, SIGNED_RELEASE_FORMAT, checkAgainstRelease, readSignedRelease } from "../editor/electron/update-signature.ts";
import { isRunDirectly } from "./entry-point.mjs";
import type { AnnouncedUpdate } from "../editor/electron/update-signature.ts";

const REPOSITORY_ROOT = fileURLToPath(new URL("..", import.meta.url));
/** What electron-updater reads of a release, for Windows and for Linux. */
const ANNOUNCEMENTS = ["latest.yml", "latest-linux.yml"];
const PASSPHRASE_BYTES = 24;
const ONLY_ITS_OWNER_READS = 0o600;
const ONLY_ITS_OWNER_ENTERS = 0o700;
/** Where the passphrase of the key in `file` is kept; with the file taken elsewhere, it is asked for. */
const passphraseFileOf = (file: string): string => `${file}.passphrase`;

/** A new private key, encrypted with `passphrase`, and its public half as update-keys.ts has it. */
export function newSigningKey(passphrase: string): { privateKey: string; publicKey: string } {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return {
    privateKey: privateKey.export({ type: "pkcs8", format: "pem", cipher: "aes-256-cbc", passphrase }).toString(),
    publicKey: publicKey.export({ type: "spki", format: "der" }).toString("base64"),
  };
}

/** The version and the packages in one of electron-builder's files; of its YAML, only the lines it writes them in. */
export function readAnnouncement(text: string): AnnouncedUpdate & { files: { url: string; sha512: string }[] } {
  const version = text.match(/^version: (\S+)$/m)?.[1];
  const files = [...text.matchAll(/^ {2}- url: (.+)\n {4}sha512: (\S+)$/gm)].map(([, url, sha512]) => ({ url, sha512 }));
  if (!version || !files.length) throw new Error("the file of the update names no version or no package");
  return { version, files };
}

/** Signs the release in `folder`, and reads what it wrote as an installed Solder with `keys` will. */
export function signRelease(folder: string, { version, privateKey, passphrase, keys }: { version: string; privateKey: string; passphrase: string; keys: readonly string[] }): string[] {
  const key = createPrivateKey({ key: privateKey, passphrase });
  const publicKey = createPublicKey(key).export({ type: "spki", format: "der" }).toString("base64");
  if (!keys.includes(publicKey)) throw new Error("this key is not in editor/electron/update-keys.ts: no installed Solder would take the release");
  const announced = ANNOUNCEMENTS.map((name) => readAnnouncement(readFileSync(path.join(folder, name), "utf8")));
  const names = announced.flatMap(({ files }) => files.map(({ url }) => url));
  const hashOf = (name: string) => createHash("sha512").update(readFileSync(path.join(folder, name))).digest("base64");
  const files = Object.fromEntries(names.map((name) => [name, hashOf(name)]));
  const bytes = Buffer.from(`${JSON.stringify({ format: SIGNED_RELEASE_FORMAT, version, files }, null, 2)}\n`);
  const signature = sign(null, bytes, key).toString("base64");
  // A package built again after its announcement, or an announcement of another version, is found here and not by the users.
  const release = readSignedRelease(bytes, signature, keys);
  for (const update of announced) checkAgainstRelease(update, release);
  writeFileSync(path.join(folder, SIGNED_RELEASE_FILE), bytes);
  writeFileSync(path.join(folder, SIGNATURE_FILE), `${signature}\n`);
  return names;
}

/** Asks for a passphrase without showing it. */
function askPassphrase(question: string): Promise<string> {
  if (!process.stdin.isTTY) throw new Error("the passphrase is typed in a terminal");
  process.stdout.write(question);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const terminal = createInterface({ input: process.stdin, output: silent, terminal: true });
  return new Promise((resolve) => terminal.question("", (answer) => {
    terminal.close();
    process.stdout.write("\n");
    resolve(answer);
  }));
}

/** Makes a key in `file`, with a passphrase nobody has to think of nor type; its public half. */
export function createKeyFiles(file: string): string {
  if (!path.relative(REPOSITORY_ROOT, path.resolve(file)).startsWith("..")) throw new Error("the key is kept outside the repository");
  if (existsSync(file) || existsSync(passphraseFileOf(file))) throw new Error(`${file} is already there`);
  const passphrase = randomBytes(PASSPHRASE_BYTES).toString("base64url");
  const { privateKey, publicKey } = newSigningKey(passphrase);
  mkdirSync(path.dirname(file), { recursive: true, mode: ONLY_ITS_OWNER_ENTERS });
  writeFileSync(passphraseFileOf(file), `${passphrase}\n`, { mode: ONLY_ITS_OWNER_READS, flag: "wx" });
  writeFileSync(file, privateKey, { mode: ONLY_ITS_OWNER_READS, flag: "wx" });
  return publicKey;
}

async function createKey(file: string): Promise<void> {
  const publicKey = createKeyFiles(file);
  console.log(`The key is in ${file} and its passphrase in ${passphraseFileOf(file)}: keep a copy of both on another device. Its public half, for editor/electron/update-keys.ts:\n${publicKey}`);
}

/** The passphrase kept beside the key, or typed. */
export async function passphraseOf(file: string): Promise<string> {
  const kept = passphraseFileOf(file);
  return existsSync(kept) ? readFileSync(kept, "utf8").trim() : askPassphrase("The key's passphrase: ");
}

async function signDist(file: string): Promise<void> {
  const { version } = JSON.parse(readFileSync(path.join(REPOSITORY_ROOT, "package.json"), "utf8"));
  const options = { version, privateKey: readFileSync(file, "utf8"), passphrase: await passphraseOf(file), keys: UPDATE_KEYS };
  const names = signRelease(path.join(REPOSITORY_ROOT, "dist"), options);
  console.log(`Signed ${version}: ${names.join(", ")}. Publish ${SIGNED_RELEASE_FILE} and ${SIGNATURE_FILE} with them.`);
}

const COMMANDS: Record<string, (file: string) => Promise<void>> = { "create-key": createKey, sign: signDist };

if (isRunDirectly(import.meta.url)) {
  const [command, file] = process.argv.slice(2);
  try {
    if (!file || !Object.hasOwn(COMMANDS, command)) throw new Error("usage: node scripts/update-signing.ts create-key|sign <key file>");
    await COMMANDS[command](file);
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
