//! What the Run's process and the library host say to each other, in the messages of `solder-link`. On the host's standard
//! input the Run's process says once how to work, and then nothing: its end is the end of the Run's process. On each
//! connection the caller greets first and then asks one call at a time.

use std::ffi::{OsStr, OsString};

use solder_link::Message;

/// The version both ends say. It is raised when a message changes its meaning or its form.
pub const PROTOCOL_VERSION: u8 = 1;

/// A secret of the Run's process and its host, without which no connection is served (DT-134, 2026-12-21 §6).
pub const TOKEN_BYTES: usize = 32;
pub type Token = [u8; TOKEN_BYTES];

/// On the host's standard input.
pub mod setup {
    /// A folder where a library named with no folder is looked for first: a path, in the order they are searched.
    pub const LIBRARY_FOLDER: u8 = 1;
    /// The library that offers LabVIEW's memory functions (DT-088 §4): a path.
    pub const MEMORY_BRIDGE: u8 = 2;
    /// The token, and then where to listen: a path or a pipe's name. It is the last one.
    pub const LISTEN: u8 = 3;
}

/// On a connection, from the Run's process.
pub mod to_host {
    /// The version (1 byte) and the token.
    pub const HELLO: u8 = 1;
    /// A call's message.
    pub const CALL: u8 = 2;
}

/// On a connection, from the host.
pub mod to_run {
    /// The host's version (1 byte).
    pub const HELLO: u8 = 1;
    /// A call's answer.
    pub const ANSWER: u8 = 2;
    /// The call's message could not be read, a fault of Solder's own: why.
    pub const REFUSED: u8 = 3;
}

/// No message of either end is refused for its length: each trusts the other once it has shown the token.
pub const ANY_LENGTH: usize = u32::MAX as usize;
/// The longest greeting, read before the token is known.
pub const HELLO_LENGTH: usize = 64;

/// The first message of a connection.
pub fn hello(token: &Token) -> Message {
    Message::new(to_host::HELLO, [&[PROTOCOL_VERSION], &token[..]].concat())
}

/// Whether `message` is the greeting of this version with `token`.
pub fn greets_with(message: &Message, token: &Token) -> bool {
    let Some((&version, said)) = message.body.split_first() else { return false };
    message.kind == to_host::HELLO && version == PROTOCOL_VERSION && said.try_into().is_ok_and(|said| same_token(said, token))
}

/// Whether two tokens are the same, in a time that does not say where they differ.
fn same_token(one: &Token, other: &Token) -> bool {
    one.iter().zip(other).fold(0, |difference, (one, other)| difference | (one ^ other)) == 0
}

/// A path's bytes as they travel: what the system's own text is made of, so that no path is changed on the way.
pub fn path_bytes(path: &OsStr) -> Vec<u8> {
    path.as_encoded_bytes().to_vec()
}

/// The path of `bytes`, which the other end took with [`path_bytes`].
pub fn path_of(bytes: Vec<u8>) -> OsString {
    // SAFETY: both ends are built from the same source with the same toolchain and delivered together, and the bytes come
    // whole from `as_encoded_bytes` over a pipe only the parent process holds.
    unsafe { OsString::from_encoded_bytes_unchecked(bytes) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_greeting_is_known_by_its_token_and_nothing_else_is_one() {
        let token = [7; TOKEN_BYTES];
        let message = hello(&token);
        assert!(message.body.len() < HELLO_LENGTH);
        assert!(greets_with(&message, &token));
        assert!(!greets_with(&message, &[8; TOKEN_BYTES]));
        for length in 0..message.body.len() {
            assert!(!greets_with(&Message::new(to_host::HELLO, &message.body[..length]), &token), "cut at {length}");
        }
        assert!(!greets_with(&Message::new(to_host::CALL, message.body.clone()), &token));
        let mut other_version = message;
        other_version.body[0] = PROTOCOL_VERSION + 1;
        assert!(!greets_with(&other_version, &token));
    }

    #[test]
    fn a_token_that_differs_in_one_bit_is_another() {
        let token = [0x5a; TOKEN_BYTES];
        assert!(same_token(&token, &token));
        for position in 0..TOKEN_BYTES {
            let mut other = token;
            other[position] ^= 1;
            assert!(!same_token(&token, &other));
        }
    }
}
