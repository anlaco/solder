// The signature of an update (DT-167): what the script of a release signs is what an installed Solder takes, and nothing else.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

import { SIGNATURE_FILE, SIGNED_RELEASE_FILE, UntrustedUpdate, checkUpdateSignature } from "../../editor/electron/update-signature.ts";
import { createKeyFiles, newSigningKey, passphraseOf, readAnnouncement, signRelease } from "../../scripts/update-signing.ts";

const folder = mkdtempSync(path.join(tmpdir(), "solder-signature-"));
after(() => rmSync(folder, { recursive: true, force: true }));

const VERSION = "0.27.0-beta";
const PASSPHRASE = "a passphrase of the tests";
const [key, spareKey, strangerKey] = [1, 2, 3].map(() => newSigningKey(PASSPHRASE));
const KEYS = [key.publicKey, spareKey.publicKey];
const sha512 = (text) => createHash("sha512").update(text).digest("base64");

/** The part of electron-builder's file that names `packages`, by their contents. */
const announcement = (packages, version = VERSION) => `version: ${version}\nfiles:\n${Object.entries(packages).map(([name, text]) => `  - url: ${name}\n    sha512: ${sha512(text)}\n    size: ${text.length}\n`).join("")}path: x\nreleaseDate: '2026-12-26T00:00:00.000Z'\n`;
const PACKAGES = { "latest.yml": { "Solder-win.exe": "windows" }, "latest-linux.yml": { "Solder.AppImage": "appimage", "Solder.deb": "deb" } };

/** A release packed in a folder of its own. */
function packed() {
  const release = mkdtempSync(path.join(folder, "dist-"));
  for (const [file, packages] of Object.entries(PACKAGES)) {
    writeFileSync(path.join(release, file), announcement(packages));
    for (const [name, text] of Object.entries(packages)) writeFileSync(path.join(release, name), text);
  }
  return release;
}
const signed = (signingKey = key, keys = KEYS) => {
  const release = packed();
  signRelease(release, { version: VERSION, privateKey: signingKey.privateKey, passphrase: PASSPHRASE, keys });
  return release;
};
const announcedIn = (release) => readAnnouncement(readFileSync(path.join(release, "latest-linux.yml"), "utf8"));
/** What Solder says of `update`, with the release's files served from `release`; the addresses it asked for. */
async function check(release, update = announcedIn(release), keys = KEYS) {
  const addresses = [];
  const fetchFile = async (address) => (addresses.push(address), readFileSync(path.join(release, path.basename(address))));
  await checkUpdateSignature(update, { keys, fetchFile });
  return addresses;
}

test("a release signed with either key is taken, from the release's own address", async () => {
  const base = `https://github.com/anlaco/solder/releases/download/v${VERSION}`;
  assert.deepEqual(await check(signed()), [`${base}/${SIGNED_RELEASE_FILE}`, `${base}/${SIGNATURE_FILE}`]);
  await check(signed(spareKey));
});

test("a release that somebody else signed, or changed after it was signed, is not", async () => {
  await assert.rejects(check(signed(strangerKey, [strangerKey.publicKey])), UntrustedUpdate);
  const changed = signed();
  const file = path.join(changed, SIGNED_RELEASE_FILE);
  writeFileSync(file, readFileSync(file, "utf8").replace(sha512("deb"), sha512("another")));
  await assert.rejects(check(changed), UntrustedUpdate);
  const unsigned = signed();
  writeFileSync(path.join(unsigned, SIGNATURE_FILE), "");
  await assert.rejects(check(unsigned), UntrustedUpdate);
  await assert.rejects(check(signed(), undefined, []), UntrustedUpdate, "with no key nothing is trusted");
});

test("what is announced has to be what was signed: the version, and every package with its hash", async () => {
  const release = signed();
  const update = announcedIn(release);
  const [first, ...rest] = update.files;
  const forged = [
    { ...update, files: [{ ...first, sha512: sha512("another") }, ...rest] },
    { ...update, files: [...update.files, { url: "Other.AppImage", sha512: sha512("another") }] },
    { ...update, files: [{ url: "toString", sha512: undefined }] },
    { ...update, files: [] },
    { ...update, files: undefined, path: first.url, sha512: first.sha512 },
    { ...update, packages: { x64: { path: "https://example.com/x.7z", sha512: sha512("another") } } },
  ];
  for (const changed of forged) await assert.rejects(check(release, changed), UntrustedUpdate, JSON.stringify(changed));
});

test("an old release, well signed, is not taken for a newer one, and a version that is not one goes in no address", async () => {
  const old = signed();
  await assert.rejects(check(old, { ...announcedIn(old), version: "0.99.0" }), /it says it is 0\.99\.0/);
  await assert.rejects(checkUpdateSignature({ version: "1.0.0/../../../other", files: [] }, { keys: KEYS, fetchFile: () => assert.fail("asked for") }), UntrustedUpdate);
});

test("what no installed Solder would take is not signed", () => {
  const sign = (release, changes) => () => signRelease(release, { version: VERSION, privateKey: key.privateKey, passphrase: PASSPHRASE, keys: KEYS, ...changes });
  assert.throws(sign(packed(), { keys: [spareKey.publicKey] }), /not in editor\/electron\/update-keys\.ts/);
  assert.throws(sign(packed(), { version: "0.28.0-beta" }), /what is signed is 0\.28\.0-beta/);
  assert.throws(sign(packed(), { passphrase: "another passphrase" }));
  const rebuilt = packed();
  writeFileSync(path.join(rebuilt, "Solder.deb"), "built again");
  assert.throws(sign(rebuilt), /Solder\.deb is not the package that was signed/);
});

test("a new key is written with its passphrase, for its owner alone, signs with them, and is never written over nor in the repository", async () => {
  const file = path.join(folder, "keys", "signing.pem");
  const publicKey = createKeyFiles(file);
  const passphrase = await passphraseOf(file);
  signRelease(packed(), { version: VERSION, privateKey: readFileSync(file, "utf8"), passphrase, keys: [publicKey] });
  if (process.platform !== "win32") for (const made of [file, `${file}.passphrase`]) assert.equal(statSync(made).mode & 0o777, 0o600, made);
  assert.throws(() => createKeyFiles(file), /already there/);
  assert.throws(() => createKeyFiles(path.join(import.meta.dirname, "signing.pem")), /outside the repository/);
});
