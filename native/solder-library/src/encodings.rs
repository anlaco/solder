//! The encodings of a system's text that Solder converts (DT-156), by the number Windows gives each: UTF-8, and the two of western Europe.

use alloc::vec::Vec;

#[derive(Clone, Copy, PartialEq)]
pub enum Encoding {
    Utf8,
    Latin1,
    Windows1252,
}

/// What Windows-1252 has from 0x80 to 0x9F, where Latin-1 has control characters; five are not assigned and stay as they are.
const WINDOWS_1252: [u16; 32] = [
    0x20ac, 0x81, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x8d, 0x017d, 0x8f, 0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014,
    0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x9d, 0x017e, 0x0178,
];
const FIRST: u8 = 0x80;

impl Encoding {
    /// 0 and any negative number are the system's own (measured).
    pub fn numbered(number: i32) -> Option<Self> {
        match number {
            ..=0 | 65001 => Some(Self::Utf8),
            1252 => Some(Self::Windows1252),
            28591 => Some(Self::Latin1),
            _ => None,
        }
    }

    fn character(self, byte: u8) -> char {
        let special = WINDOWS_1252.get(usize::from(byte.wrapping_sub(FIRST))).filter(|_| self == Self::Windows1252 && byte >= FIRST);
        special.and_then(|&code| char::from_u32(u32::from(code))).unwrap_or(char::from(byte))
    }

    pub fn decode(self, text: &[u8]) -> Vec<u8> {
        let mut out = Vec::with_capacity(text.len());
        for &byte in text {
            out.extend_from_slice(self.character(byte).encode_utf8(&mut [0; 4]).as_bytes());
        }
        out
    }

    /// `None` when a character of `text`, which is UTF-8, is not in this encoding.
    pub fn encode(self, text: &[u8]) -> Option<Vec<u8>> {
        let text = core::str::from_utf8(text).ok()?;
        text.chars().map(|character| (0..=u8::MAX).find(|&byte| self.character(byte) == character)).collect()
    }
}
