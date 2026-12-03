//! How a Solder string's bytes become a path component's (core/model/string-bytes.mjs): the runtime read a string as
//! text, each byte that is not part of valid UTF-8 escaped on its own, and wrote a path with TextEncoder, which turns
//! each escaped byte into U+FFFD. So valid UTF-8 stays, and every byte outside it becomes one U+FFFD of its own (not one
//! for a whole cut sequence, as Rust's `from_utf8_lossy` does).

use alloc::vec::Vec;

/// U+FFFD in UTF-8.
const REPLACEMENT: [u8; 3] = [0xef, 0xbf, 0xbd];

/// The length of the valid UTF-8 sequence at the start of `bytes`, or None (readSequence of string-bytes.mjs).
fn valid_sequence_length(bytes: &[u8]) -> Option<usize> {
    let lead = *bytes.first()?;
    let length = match lead {
        0x00..=0x7f => return Some(1),
        0xc2..=0xdf => 2,
        0xe0..=0xef => 3,
        0xf0..=0xf4 => 4,
        _ => return None,
    };
    // The standard's validity (no overlong form, no surrogate, nothing past U+10FFFF) is readSequence's.
    core::str::from_utf8(bytes.get(..length)?).ok().map(|_| length)
}

/// A string's bytes as a path writes them: valid UTF-8 as it is, each other byte as U+FFFD.
pub fn as_path_text(bytes: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(bytes.len());
    let mut at = 0;
    while at < bytes.len() {
        match valid_sequence_length(&bytes[at..]) {
            Some(length) => {
                out.extend_from_slice(&bytes[at..at + length]);
                at += length;
            }
            None => {
                out.extend_from_slice(&REPLACEMENT);
                at += 1;
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_byte_outside_utf8_becomes_one_replacement() {
        assert_eq!(as_path_text(b"a\xffb"), b"a\xef\xbf\xbdb");
        // A cut three-byte sequence: two bytes, two replacements (readSequence takes them one by one).
        assert_eq!(as_path_text(b"\xe2\x82A"), b"\xef\xbf\xbd\xef\xbf\xbdA");
        assert_eq!(as_path_text("año€".as_bytes()), "año€".as_bytes());
        // An encoded surrogate is not valid UTF-8.
        assert_eq!(as_path_text(b"\xed\xa0\x80").len(), 9);
    }
}
