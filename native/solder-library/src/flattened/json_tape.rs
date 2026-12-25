//! JSON's text as a list of its values, checked whole before any is used: each array or object says where it ends, so one is skipped without reading it. Nothing here
//! calls itself, so no text is too deep.

use alloc::vec::Vec;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind {
    Null,
    Boolean(bool),
    /// NaN and the infinities included.
    Number,
    Text,
    Array,
    Object,
}

/// One value: where it is in the text, and the place in the list after it and all that is in it.
#[derive(Clone, Copy, Debug)]
pub struct Entry {
    pub kind: Kind,
    pub start: usize,
    pub end: usize,
    pub after: usize,
}

/// What may come next.
#[derive(Clone, Copy, PartialEq)]
enum Expects {
    Value,
    ValueOrClose,
    NameOrClose,
    Name,
    CommaOrClose,
}

/// The values of `text` in order, an object's names before their values, or `None` when it is not JSON.
pub fn tape(text: &[u8]) -> Option<Vec<Entry>> {
    core::str::from_utf8(text).ok()?;
    let mut entries: Vec<Entry> = Vec::new();
    let mut open: Vec<usize> = Vec::new();
    let mut expects = Expects::Value;
    let mut at = blank(text, 0);
    while at < text.len() {
        let byte = text[at];
        let closes = open.last().map(|&index| if entries[index].kind == Kind::Array { b']' } else { b'}' });
        if Some(byte) == closes && expects != Expects::Value && expects != Expects::Name {
            let index = open.pop()?;
            entries[index].end = at + 1;
            entries[index].after = entries.len();
            at += 1;
        } else if expects == Expects::CommaOrClose {
            if byte != b',' || open.is_empty() {
                return None;
            }
            at += 1;
        } else {
            let entry = value_at(text, at, entries.len() + 1)?;
            entries.push(entry);
            at = entry.end;
            if matches!(expects, Expects::Name | Expects::NameOrClose) {
                at = blank(text, at);
                if entry.kind != Kind::Text || text.get(at) != Some(&b':') {
                    return None;
                }
                at = blank(text, at + 1);
                expects = Expects::Value;
                continue;
            }
            if let Kind::Array | Kind::Object = entry.kind {
                open.push(entries.len() - 1);
                expects = if entry.kind == Kind::Array { Expects::ValueOrClose } else { Expects::NameOrClose };
                at = blank(text, at);
                continue;
            }
        }
        let was_comma = expects == Expects::CommaOrClose && byte == b',';
        expects = match open.last() {
            Some(&index) if was_comma => if entries[index].kind == Kind::Array { Expects::Value } else { Expects::Name },
            _ => Expects::CommaOrClose,
        };
        at = blank(text, at);
    }
    (open.is_empty() && !entries.is_empty()).then_some(entries)
}

fn blank(text: &[u8], at: usize) -> usize {
    at + text[at..].iter().take_while(|byte| matches!(byte, b' ' | b'\t' | b'\r' | b'\n')).count()
}

/// The value that starts at `at`; an array or an object, only its bracket.
fn value_at(text: &[u8], at: usize, after: usize) -> Option<Entry> {
    const WORDS: [(&[u8], Kind); 6] = [
        (b"null", Kind::Null), (b"true", Kind::Boolean(true)), (b"false", Kind::Boolean(false)), (b"NaN", Kind::Number), (b"Infinity", Kind::Number), (b"-Infinity", Kind::Number),
    ];
    let rest = &text[at..];
    let entry = |kind, length| Some(Entry { kind, start: at, end: at + length, after });
    match rest[0] {
        b'[' => return entry(Kind::Array, 1),
        b'{' => return entry(Kind::Object, 1),
        b'"' => return entry(Kind::Text, text_length(rest)?),
        _ => {}
    }
    match WORDS.iter().find(|(word, _)| rest.starts_with(word)) {
        Some(&(word, kind)) => entry(kind, word.len()),
        None => entry(Kind::Number, number_length(rest)?),
    }
}

/// How long the string in quotes at the front is; none when it does not close, has a control character or an escape that is none.
fn text_length(text: &[u8]) -> Option<usize> {
    let mut at = 1;
    loop {
        match *text.get(at)? {
            b'"' => return Some(at + 1),
            b'\\' => match text.get(at + 1)? {
                b'u' if text.get(at + 2..at + 6)?.iter().all(u8::is_ascii_hexdigit) => at += 6,
                b'"' | b'\\' | b'/' | b'b' | b'f' | b'n' | b'r' | b't' => at += 2,
                _ => return None,
            },
            0..=0x1f => return None,
            _ => at += 1,
        }
    }
}

fn number_length(text: &[u8]) -> Option<usize> {
    let digits = |from: usize| text.get(from..).map_or(0, |rest| rest.iter().take_while(|byte| byte.is_ascii_digit()).count());
    let mut at = usize::from(text[0] == b'-');
    let whole = digits(at);
    if whole == 0 || (whole > 1 && text[at] == b'0') {
        return None;
    }
    at += whole;
    if text.get(at) == Some(&b'.') {
        let fraction = digits(at + 1);
        if fraction == 0 {
            return None;
        }
        at += 1 + fraction;
    }
    if matches!(text.get(at), Some(b'e' | b'E')) {
        at += 1 + usize::from(matches!(text.get(at + 1), Some(b'+' | b'-')));
        let exponent = digits(at);
        if exponent == 0 {
            return None;
        }
        at += exponent;
    }
    Some(at)
}

/// The bytes a string in quotes says. Half of a pair of \u escapes that has no other half is a ?.
pub fn unescaped(quoted: &[u8]) -> Vec<u8> {
    let inside = &quoted[1..quoted.len() - 1];
    let unit = |at: usize| inside.get(at..at + 6).filter(|escape| escape.starts_with(b"\\u")).and_then(|escape| u32::from_str_radix(core::str::from_utf8(&escape[2..]).ok()?, 16).ok());
    let mut out = Vec::with_capacity(inside.len());
    let mut at = 0;
    while at < inside.len() {
        if inside[at] != b'\\' {
            out.push(inside[at]);
            at += 1;
        } else if let Some(first) = unit(at) {
            let pair = unit(at + 6).filter(|second| (0xd800..0xdc00).contains(&first) && (0xdc00..0xe000).contains(second));
            let code = pair.map_or(first, |second| 0x10000 + ((first - 0xd800) << 10) + (second - 0xdc00));
            let mut buffer = [0; 4];
            out.extend_from_slice(char::from_u32(code).unwrap_or('?').encode_utf8(&mut buffer).as_bytes());
            at += if pair.is_some() { 12 } else { 6 };
        } else {
            out.push(match inside[at + 1] {
                b'b' => 8,
                b'f' => 12,
                b'n' => b'\n',
                b'r' => b'\r',
                b't' => b'\t',
                other => other,
            });
            at += 2;
        }
    }
    out
}
