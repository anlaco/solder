// Whether an update is the developer's (DT-167). Whoever takes over the GitHub account can publish a release, but not sign
// it: the key is not there. What is signed is a small file of the release that names its version and the SHA-512 of every
// package; electron-updater then checks the package it downloads against the hash compared here. Pure, but for `fetchFile`.

import { createPublicKey, verify } from "node:crypto";

export const SIGNED_RELEASE_FORMAT = 1;
export const SIGNED_RELEASE_FILE = "solder-update.json";
export const SIGNATURE_FILE = `${SIGNED_RELEASE_FILE}.sig`;

/** What a signature covers. */
export interface SignedRelease {
  format: number;
  version: string;
  /** The SHA-512 of each package, in base64 as electron-builder writes it, by its file name. */
  files: Record<string, string>;
}

/** What electron-updater read in the release, all of it unproven. */
export interface AnnouncedUpdate {
  version: string;
  files?: { url: string; sha512?: string }[];
  /** A package that an installer downloads apart; Solder publishes none. */
  packages?: unknown;
}

/** An update that is not what the developer signed, unlike one whose signature could not be read. */
export class UntrustedUpdate extends Error {}

const RELEASES = "https://github.com/anlaco/solder/releases/download";
/** It goes in an address, so it is looked at before anything is known of who wrote it. */
const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

const isSignedBy = (bytes: Uint8Array, signature: Uint8Array) => (key: string): boolean =>
  verify(null, bytes, createPublicKey({ key: Buffer.from(key, "base64"), format: "der", type: "spki" }), signature);

/** The release that `bytes` says, once one of `keys` is known to have signed them. */
export function readSignedRelease(bytes: Uint8Array, signature: string, keys: readonly string[]): SignedRelease {
  if (!keys.some(isSignedBy(bytes, Buffer.from(signature.trim(), "base64")))) throw new UntrustedUpdate("its signature is not the developer's");
  const release = JSON.parse(new TextDecoder().decode(bytes));
  if (release.format !== SIGNED_RELEASE_FORMAT) throw new UntrustedUpdate(`its signed file has form ${release.format}, which this Solder does not read`);
  return release;
}

/** Fails unless everything that would be downloaded of `update` is in the signed `release`. */
export function checkAgainstRelease(update: AnnouncedUpdate, release: SignedRelease): void {
  if (update.version !== release.version) throw new UntrustedUpdate(`it says it is ${update.version}, and what is signed is ${release.version}`);
  if (update.packages !== undefined || !update.files?.length) throw new UntrustedUpdate("it names its packages in a way Solder's releases do not");
  const changed = update.files.find(({ url, sha512 }) => !Object.hasOwn(release.files, url) || release.files[url] !== sha512);
  if (changed) throw new UntrustedUpdate(`${changed.url} is not the package that was signed`);
}

/** Fails unless `update` is signed; `fetchFile` gives the bytes at an address or fails. */
export async function checkUpdateSignature(update: AnnouncedUpdate, { keys, fetchFile }: { keys: readonly string[]; fetchFile(address: string): Promise<Uint8Array> }): Promise<void> {
  if (!VERSION.test(update.version)) throw new UntrustedUpdate("its version is not one");
  const [release, signature] = await Promise.all([SIGNED_RELEASE_FILE, SIGNATURE_FILE].map((name) => fetchFile(`${RELEASES}/v${update.version}/${name}`)));
  checkAgainstRelease(update, readSignedRelease(release, new TextDecoder().decode(signature), keys));
}
