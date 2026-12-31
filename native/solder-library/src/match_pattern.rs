//! Match Pattern's expressions (DT-156): LabVIEW's own small language, on bytes, whose exact rules were found with 48,000 measured cases
//! (labview-captures/reports/2026-12-25-string-rest.md §B, test/fixtures/string-functions/).

use alloc::vec::Vec;

/// What an atom takes: a byte of these 256.
#[derive(Clone, Copy)]
struct Class([u64; 4]);

impl Class {
    const NONE: Self = Self([0; 4]);
    const ANY: Self = Self([u64::MAX; 4]);

    fn add(&mut self, byte: u8) {
        self.0[usize::from(byte >> 6)] |= 1 << (byte & 63);
    }

    fn has(&self, byte: u8) -> bool {
        self.0[usize::from(byte >> 6)] >> (byte & 63) & 1 == 1
    }

    fn inverted(self) -> Self {
        Self(self.0.map(|bits| !bits))
    }
}

/// A byte of the expression, and whether it came from an escape, which takes its meaning away.
#[derive(Clone, Copy, PartialEq)]
struct Unit {
    byte: u8,
    is_escaped: bool,
}

impl Unit {
    fn is(self, meta: u8) -> bool {
        self.byte == meta && !self.is_escaped
    }

    fn is_quantifier(self) -> bool {
        !self.is_escaped && matches!(self.byte, b'*' | b'+' | b'?')
    }
}

struct Atom {
    class: Class,
    least: usize,
    most: usize,
}

pub struct Pattern {
    atoms: Vec<Atom>,
    starts_at_offset: bool,
    ends_at_end: bool,
    /// A quantifier right after the first ^: it matches nothing (measured).
    is_void: bool,
}

/// Only capital letters are hexadecimal digits here.
fn hexadecimal(byte: Option<&u8>) -> Option<u8> {
    match byte? {
        digit @ b'0'..=b'9' => Some(digit - b'0'),
        letter @ b'A'..=b'F' => Some(letter - b'A' + 10),
        _ => None,
    }
}

fn units(expression: &[u8]) -> Vec<Unit> {
    let mut units = Vec::new();
    let mut at = 0;
    while at < expression.len() {
        let (byte, next) = (expression[at], expression.get(at + 1));
        let Some(&escaped) = next.filter(|_| byte == b'\\') else {
            units.push(Unit { byte, is_escaped: false });
            at += 1;
            continue;
        };
        let (value, taken) = match (hexadecimal(next), hexadecimal(expression.get(at + 2))) {
            (Some(high), Some(low)) => (high << 4 | low, 3),
            (Some(digit), None) => (digit, 2),
            _ => (named_escape(escaped), 2),
        };
        units.push(Unit { byte: value, is_escaped: true });
        at += taken;
    }
    units
}

fn named_escape(letter: u8) -> u8 {
    match letter {
        b'b' => 8,
        b'f' => 12,
        b'n' => b'\n',
        b'r' => b'\r',
        b's' => b' ',
        b't' => b'\t',
        other => other,
    }
}

/// A range goes between two digits, two small letters or two capitals, upwards; anything else is three bytes as they are.
fn is_range(first: u8, last: u8) -> bool {
    first <= last && (first.is_ascii_digit() && last.is_ascii_digit() || first.is_ascii_lowercase() && last.is_ascii_lowercase() || first.is_ascii_uppercase() && last.is_ascii_uppercase())
}

/// What is between the brackets. A first ~ takes every other byte, and a ^ those of them that are not control characters.
fn class_of(body: &[Unit]) -> Class {
    const CONTROLS: Class = Class([0xffff_ffff, 0, 0, 0]);
    let (negation, body) = match body.first() {
        Some(unit) if matches!(unit.byte, b'^' | b'~') => (Some(unit.byte), &body[1..]),
        _ => (None, body),
    };
    let mut class = Class::NONE;
    let mut at = 0;
    while at < body.len() {
        match body[at..] {
            [first, dash, last, ..] if dash.byte == b'-' && is_range(first.byte, last.byte) => {
                (first.byte..=last.byte).for_each(|byte| class.add(byte));
                at += 3;
            }
            [unit, ..] => {
                class.add(unit.byte);
                at += 1;
            }
            [] => break,
        }
    }
    match negation {
        None => class,
        Some(b'~') => class.inverted(),
        Some(_) => Class(core::array::from_fn(|word| class.inverted().0[word] & !CONTROLS.0[word])),
    }
}

/// Whether the units end inside a bracket that nothing closes.
fn ends_in_class(units: &[Unit]) -> bool {
    units.iter().fold(false, |is_open, unit| unit.is(b'[') || (is_open && !unit.is(b']')))
}

impl Pattern {
    pub fn new(expression: &[u8]) -> Self {
        let units = units(expression);
        let mut units = units.as_slice();
        let starts_at_offset = units.first().is_some_and(|unit| unit.is(b'^'));
        if starts_at_offset {
            units = &units[1..];
        }
        let ends_at_end = units.split_last().is_some_and(|(last, before)| last.is(b'$') && !ends_in_class(before));
        if ends_at_end {
            units = &units[..units.len() - 1];
        }
        let is_void = starts_at_offset && units.first().is_some_and(|unit| unit.is_quantifier());
        Self { atoms: atoms_of(units), starts_at_offset, ends_at_end, is_void }
    }

    /// The first match from `offset`, a negative one as 0: where it starts and ends. With no anchor none starts at the very end.
    pub fn find(&self, text: &[u8], offset: i64) -> Option<(usize, usize)> {
        let offset = usize::try_from(offset.max(0)).ok().filter(|&offset| offset <= text.len() && !self.is_void)?;
        if self.starts_at_offset {
            return Some((offset, self.end_from(0, text, offset)?));
        }
        (offset..text.len()).find_map(|start| Some((start, self.end_from(0, text, start)?)))
    }

    /// Where the atoms from `atom` on end when they start at `at`: each takes as many as it can, and gives back one at a time.
    fn end_from(&self, atom: usize, text: &[u8], at: usize) -> Option<usize> {
        let mut at = at;
        for (index, own) in self.atoms.iter().enumerate().skip(atom) {
            let taken = text[at..].iter().take(own.most).take_while(|&&byte| own.class.has(byte)).count();
            if taken < own.least {
                return None;
            }
            if own.most == 1 && own.least == 1 {
                at += 1;
                continue;
            }
            return (own.least..=taken).rev().find_map(|count| self.end_from(index + 1, text, at + count));
        }
        (!self.ends_at_end || at == text.len()).then_some(at)
    }
}

fn atoms_of(units: &[Unit]) -> Vec<Atom> {
    let mut atoms = Vec::new();
    let mut at = 0;
    while at < units.len() {
        let unit = units[at];
        let class = if unit.is(b'[') {
            let close = units[at + 1..].iter().position(|unit| unit.is(b']')).map_or(units.len(), |place| at + 1 + place);
            let class = class_of(&units[at + 1..close]);
            at = close;
            class
        } else if unit.is(b'.') {
            Class::ANY
        } else {
            let mut class = Class::NONE;
            class.add(unit.byte);
            class
        };
        at += 1;
        // A quantifier taken as a byte, being first or after another, takes none itself.
        let quantifier = units.get(at).filter(|next| next.is_quantifier() && !unit.is_quantifier()).map(|next| next.byte);
        at += usize::from(quantifier.is_some());
        let (least, most) = match quantifier {
            Some(b'*') => (0, usize::MAX),
            Some(b'+') => (1, usize::MAX),
            Some(_) => (0, 1),
            None => (1, 1),
        };
        atoms.push(Atom { class, least, most });
    }
    atoms
}

/// Search and Replace Pattern: the text with the first match, or every one, replaced, and where the last ended in it; an empty match changes nothing.
pub fn replaced(text: &[u8], expression: &[u8], replacement: &[u8], offset: i64, every: bool) -> (Vec<u8>, i64) {
    let pattern = Pattern::new(expression);
    let (mut out, mut last) = (Vec::new(), -1);
    let mut at = usize::try_from(offset.max(0)).unwrap_or(usize::MAX).min(text.len());
    if offset > text.len() as i64 {
        return (text.to_vec(), last);
    }
    out.extend_from_slice(&text[..at]);
    while let Some((start, end)) = pattern.find(text, at as i64) {
        out.extend_from_slice(&text[at..start]);
        at = end;
        if end > start {
            out.extend_from_slice(replacement);
        }
        last = out.len() as i64;
        if end == start {
            if end == text.len() {
                break;
            }
            out.push(text[end]);
            at += 1;
        }
        if !every {
            break;
        }
    }
    out.extend_from_slice(&text[at..]);
    (out, last)
}
