// The public keys an update may be signed with (DT-167): each the base64 of an Ed25519 SPKI in DER, as
// `scripts/update-signing.ts create-key` prints it. Any of them is enough, so that a second one, kept apart, can take the
// first one's place. With none here, Solder offers no update.

export const UPDATE_KEYS: readonly string[] = [];
