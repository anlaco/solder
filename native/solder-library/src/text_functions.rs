//! The Additional String Functions and other small ones (DT-156), on bytes, as measured in LabVIEW 2026 Q3
//! (labview-captures/reports/2026-12-25-string-rest.md §B).

use alloc::vec::Vec;

fn position(text: &[u8], sought: &[u8], from: usize) -> Option<usize> {
    if sought.is_empty() {
        return (from < text.len()).then_some(from);
    }
    text.get(from..)?.windows(sought.len()).position(|window| window == sought).map(|place| from + place)
}

/// Search/Split String: where the sought text is, from `offset` on.
pub fn split_place(text: &[u8], sought: &[u8], offset: i32) -> Option<usize> {
    position(text, sought, offset.max(0) as usize)
}

/// How many bytes the end of line at the front of `text` takes: CR LF is one.
fn end_of_line(text: &[u8]) -> usize {
    match text {
        [b'\r', b'\n', ..] => 2,
        [b'\r' | b'\n', ..] => 1,
        _ => 0,
    }
}

/// Pick Line: the line of that index, empty when there is none.
pub fn line(text: &[u8], index: i32) -> &[u8] {
    let (mut start, mut left) = (0, index);
    for at in 0..=text.len() {
        let ending = end_of_line(&text[at..]);
        if at < start || (ending == 0 && at < text.len()) {
            continue;
        }
        if left == 0 {
            return &text[start..at];
        }
        left -= 1;
        start = at + ending;
    }
    &[]
}

/// Normalize End Of Line: every one written as `ending`.
pub fn with_end_of_line(text: &[u8], ending: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(text.len());
    let mut at = 0;
    while at < text.len() {
        let taken = end_of_line(&text[at..]);
        if taken > 0 { out.extend_from_slice(ending) } else { out.push(text[at]) }
        at += taken.max(1);
    }
    out
}

/// The delimiter of the two functions between a text and an array: an empty one is a Tab.
fn delimiter_or_tab(delimiter: &[u8]) -> &[u8] {
    if delimiter.is_empty() { b"\t" } else { delimiter }
}

/// Delimited String to 1D String Array. An end of line at the end is dropped, unless it is what delimits.
pub fn split_delimited<'a>(text: &'a [u8], delimiter: &[u8]) -> Vec<&'a [u8]> {
    if text.is_empty() {
        return Vec::new();
    }
    let delimiter = delimiter_or_tab(delimiter);
    let mut rest = text;
    if !matches!(delimiter, b"\r" | b"\n" | b"\r\n") {
        rest = rest.strip_suffix(b"\r\n").or(rest.strip_suffix(b"\n")).or(rest.strip_suffix(b"\r")).unwrap_or(rest);
    }
    let mut parts = Vec::new();
    while let Some(place) = position(rest, delimiter, 0) {
        parts.push(&rest[..place]);
        rest = &rest[place + delimiter.len()..];
    }
    parts.push(rest);
    parts
}

pub fn joined<'a>(parts: impl Iterator<Item = &'a [u8]>, delimiter: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    for (index, part) in parts.enumerate() {
        if index > 0 {
            out.extend_from_slice(delimiter_or_tab(delimiter));
        }
        out.extend_from_slice(part);
    }
    out
}

/// Lexical Class: 0 for what is not ASCII, 1 for a control character, 2 a space, 3 a digit, 4 a capital, 5 a small letter, 6 the rest.
pub fn lexical_class(byte: u8) -> i32 {
    match byte {
        0x80.. => 0,
        b'\t'..=b'\r' | b' ' => 2,
        0..=0x1f | 0x7f => 1,
        b'0'..=b'9' => 3,
        b'A'..=b'Z' => 4,
        b'a'..=b'z' => 5,
        _ => 6,
    }
}

/// UTF-8 as the conversions give it: a run of bytes that say no character is a ?, and one cut short at the end is dropped.
pub fn valid_utf8(text: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(text.len());
    let mut rest = text;
    while !rest.is_empty() {
        match core::str::from_utf8(rest) {
            Ok(_) => {
                out.extend_from_slice(rest);
                break;
            }
            Err(error) => {
                out.extend_from_slice(&rest[..error.valid_up_to()]);
                let Some(wrong) = error.error_len() else { break };
                out.push(b'?');
                rest = &rest[error.valid_up_to() + wrong..];
            }
        }
    }
    out
}

// ——— Scan String For Tokens ———

/// A token: where it is, what operator it is (−1 for a text, −2 for none left) and the offset past it, −1 when it ends the text.
#[derive(Debug, PartialEq, Eq)]
pub struct Token {
    pub start: usize,
    pub end: usize,
    pub index: i32,
    pub past: i32,
}

pub struct Scanner<'a> {
    pub operators: Vec<&'a [u8]>,
    pub delimiters: Vec<&'a [u8]>,
    pub allows_empty: bool,
    pub decimal_separator: u8,
}

const TEXT: i32 = -1;
const NO_TOKEN: i32 = -2;

impl Scanner<'_> {
    pub fn token(&self, text: &[u8], offset: i32) -> Token {
        let at_end = |index| Token { start: text.len(), end: text.len(), index, past: -1 };
        let Ok(mut at) = usize::try_from(offset) else { return at_end(NO_TOKEN) };
        while !self.allows_empty && at < text.len() {
            let Some(taken) = self.delimiter(&text[at..]) else { break };
            at += taken;
        }
        if at >= text.len() {
            return at_end(if self.allows_empty { TEXT } else { NO_TOKEN });
        }
        let past = |end: usize| if end == text.len() { -1 } else { end as i32 };
        if self.delimiter(&text[at..]).is_none()
            && let Some((index, taken)) = self.operator(&text[at..])
        {
            // A delimiter right after an operator goes with it (measured).
            let end = at + taken;
            return Token { start: at, end, index, past: past(end + self.delimiter(&text[end..]).unwrap_or(0)) };
        }
        for end in at..text.len() {
            // What is an operator as well as a delimiter is left for the next token.
            if self.operator(&text[end..]).is_some() {
                return Token { start: at, end, index: TEXT, past: end as i32 };
            }
            if let Some(taken) = self.delimiter(&text[end..]) {
                return Token { start: at, end, index: TEXT, past: (end + taken) as i32 };
            }
        }
        Token { start: at, end: text.len(), index: TEXT, past: -1 }
    }

    /// The length of the longest delimiter at the front. One that is as long as an operator there goes first.
    fn delimiter(&self, text: &[u8]) -> Option<usize> {
        let longest = self.delimiters.iter().filter(|own| !own.is_empty() && text.starts_with(own)).map(|own| own.len()).max()?;
        let operator = self.operators.iter().filter(|own| text.starts_with(own)).map(|own| own.len()).max().unwrap_or(0);
        (longest >= operator).then_some(longest)
    }

    /// The longest operator at the front, one written as it is before those that read a number.
    fn operator(&self, text: &[u8]) -> Option<(i32, usize)> {
        let own = self.operators.iter().enumerate();
        let written = own.clone().filter(|(_, operator)| !operator.is_empty() && !operator.starts_with(b"%") && text.starts_with(operator)).map(|(index, operator)| (index, operator.len()));
        let read = own.filter_map(|(index, operator)| Some((index, self.format_length(operator, text)?)));
        // Of two as long the first counts, which max_by_key would not give.
        let longest = |found: Vec<(usize, usize)>| found.into_iter().rev().max_by_key(|&(_, length)| length);
        longest(written.collect()).or_else(|| longest(read.collect())).map(|(index, length)| (index as i32, length))
    }

    /// What an operator that is a format takes: %d, %x, %o, %b, %f, %e, %g, %s and %%.
    fn format_length(&self, operator: &[u8], text: &[u8]) -> Option<usize> {
        let digits = |text: &[u8], is_digit: fn(&u8) -> bool| text.iter().take_while(|byte| is_digit(byte)).count();
        let sign = usize::from(matches!(text.first(), Some(b'+' | b'-')));
        let length = match operator {
            b"%%" => usize::from(text.starts_with(b"%")),
            b"%s" => digits(text, |byte| !byte.is_ascii_whitespace()),
            b"%x" => digits(text, u8::is_ascii_hexdigit),
            b"%o" => digits(text, |byte| (b'0'..=b'7').contains(byte)),
            b"%b" => digits(text, |byte| matches!(byte, b'0' | b'1')),
            b"%d" => Some(digits(&text[sign..], u8::is_ascii_digit)).filter(|&count| count > 0).map_or(0, |count| sign + count),
            b"%f" | b"%e" | b"%g" => self.float_length(text, sign),
            _ => 0,
        };
        (length > 0).then_some(length)
    }

    fn float_length(&self, text: &[u8], sign: usize) -> usize {
        let count = |from: usize| text[from.min(text.len())..].iter().take_while(|byte| byte.is_ascii_digit()).count();
        let named = &text[sign..];
        if named.len() >= 3 && (named[..3].eq_ignore_ascii_case(b"nan") || named[..3].eq_ignore_ascii_case(b"inf")) {
            return sign + 3;
        }
        let whole = count(sign);
        if whole == 0 {
            return 0;
        }
        let mut end = sign + whole;
        if text.get(end) == Some(&self.decimal_separator) && count(end + 1) > 0 {
            end += 1 + count(end + 1);
        }
        if matches!(text.get(end), Some(b'e' | b'E')) {
            let exponent = end + 1 + usize::from(matches!(text.get(end + 1), Some(b'+' | b'-')));
            if count(exponent) > 0 {
                end = exponent + count(exponent);
            }
        }
        end
    }
}
