//! Unflatten From XML: what Flatten To XML writes, back into the flat form of the type asked for. Names are not looked at; the tags have to be those of the type, in its order. A
//! fault anywhere gives the whole type's default (measured).

use alloc::vec::Vec;

use super::xml_write::tag_of;
use crate::paths;
use crate::variant_convert::{boolean_bytes, number_of, range, write_number, Lay, Value};
use crate::variant_type::{push_count, push_text, Number, Type};

mod codes {
    pub const EMPTY: i32 = 1102;
    pub const NOT_ENOUGH: i32 = 1103;
    pub const UNFINISHED: i32 = 1104;
    pub const NOT_XML: i32 = 1105;
    pub const OTHER_TAG: i32 = 1106;
    pub const OTHER_ITEMS: i32 = 1107;
    pub const BAD_VALUE: i32 = 1108;
}

struct Xml<'a> {
    rest: &'a [u8],
    rules: paths::Rules,
}

/// The flat form of the first value of type `of` in `text`; what follows it is not looked at.
pub fn read(text: &[u8], of: &Type, rules: paths::Rules) -> Result<Vec<u8>, i32> {
    let mut xml = Xml { rest: text, rules };
    if xml.skip_blank().is_empty() {
        return Err(codes::EMPTY);
    }
    let mut into = Vec::new();
    xml.value(of, Lay::Wide, &mut into)?;
    Ok(into)
}

fn find(text: &[u8], sought: &[u8]) -> Option<usize> {
    text.windows(sought.len()).position(|window| window == sought)
}

impl<'a> Xml<'a> {
    /// Past the blanks and the comments.
    fn skip_blank(&mut self) -> &'a [u8] {
        loop {
            self.rest = self.rest.trim_ascii_start();
            let Some(end) = self.rest.strip_prefix(b"<!--").and_then(|inside| find(inside, b"-->")) else { return self.rest };
            self.rest = &self.rest[end + 7..];
        }
    }

    /// Takes the tag that starts here and gives its name.
    fn tag(&mut self) -> Result<&'a [u8], i32> {
        let rest = self.skip_blank();
        if rest.is_empty() {
            return Err(codes::UNFINISHED);
        }
        if rest.starts_with(b"<?") {
            return Err(codes::NOT_ENOUGH);
        }
        let inside = rest.strip_prefix(b"<").ok_or(codes::NOT_XML)?;
        let end = find(inside, b">").ok_or(codes::UNFINISHED)?;
        self.rest = &inside[end + 1..];
        Ok(&inside[..end])
    }

    fn next_is(&mut self, tag: &[u8]) -> bool {
        let rest = self.skip_blank();
        rest.strip_prefix(b"<").and_then(|inside| inside.strip_prefix(tag)).is_some_and(|after| after.starts_with(b">"))
    }

    /// What <tag> holds, up to its </tag>.
    fn field(&mut self, tag: &[u8]) -> Result<&'a [u8], i32> {
        if !self.next_is(tag) {
            return Err(if self.rest.is_empty() { codes::UNFINISHED } else { codes::NOT_XML });
        }
        let inside = &self.rest[tag.len() + 2..];
        let close = [b"</", tag, b">"].concat();
        let end = find(inside, &close).ok_or(codes::UNFINISHED)?;
        self.rest = &inside[end + close.len()..];
        Ok(&inside[..end])
    }

    /// `None` tells an array's element with nothing in it, which stands for none.
    fn value(&mut self, of: &Type, lay: Lay, into: &mut Vec<u8>) -> Result<(), i32> {
        let tag = tag_of(of);
        let found = self.tag()?;
        if found != tag {
            return Err(codes::OTHER_TAG);
        }
        self.field(b"Name")?;
        match of {
            Type::Array(dimensions, element) => self.array(*dimensions, element, into)?,
            Type::Cluster(fields) => {
                if self.count(b"NumElts")? != fields.len() {
                    return Err(codes::BAD_VALUE);
                }
                fields.iter().try_for_each(|(_, field)| self.value(field, Lay::Wide, into))?;
            }
            Type::Enum(items) => self.item(items, lay, into)?,
            _ => {
                let written = self.field(b"Val")?;
                self.scalar(of, &unescaped(written), lay, into)?;
            }
        }
        let close = self.tag()?;
        if close.strip_prefix(b"/") == Some(tag) { Ok(()) } else { Err(codes::NOT_XML) }
    }

    fn count(&mut self, tag: &[u8]) -> Result<usize, i32> {
        core::str::from_utf8(self.field(tag)?).ok().and_then(|text| text.trim().parse().ok()).ok_or(codes::BAD_VALUE)
    }

    fn array(&mut self, dimensions: usize, element: &Type, into: &mut Vec<u8>) -> Result<(), i32> {
        const MOST_ELEMENTS: usize = 1 << 30;
        let sizes = (0..dimensions).map(|_| self.count(b"Dimsize")).collect::<Result<Vec<usize>, i32>>()?;
        let count = sizes.iter().try_fold(1usize, |count, &size| count.checked_mul(size)).filter(|&count| count <= MOST_ELEMENTS).ok_or(codes::BAD_VALUE)?;
        sizes.iter().for_each(|&size| push_count(if count == 0 { 0 } else { size }, into));
        if count == 0 {
            // The element an empty array shows.
            let end = find(self.rest, b"</Array>").ok_or(codes::UNFINISHED)?;
            self.rest = &self.rest[end..];
            return Ok(());
        }
        for _ in 0..count {
            if self.skip_blank().starts_with(b"</Array>") {
                return Err(codes::NOT_ENOUGH);
            }
            self.value(element, Lay::Packed, into)?;
        }
        Ok(())
    }

    fn item(&mut self, items: &[&[u8]], lay: Lay, into: &mut Vec<u8>) -> Result<(), i32> {
        let mut choices = Vec::new();
        while self.next_is(b"Choice") {
            choices.push(unescaped(self.field(b"Choice")?));
        }
        if choices.is_empty() {
            return Err(codes::NOT_XML);
        }
        if choices != items {
            return Err(codes::OTHER_ITEMS);
        }
        let written = self.field(b"Val")?;
        self.scalar(&Type::Number(Number::U16), written, lay, into)
    }

    fn scalar(&self, of: &Type, written: &[u8], lay: Lay, into: &mut Vec<u8>) -> Result<(), i32> {
        match of {
            Type::Number(_) => write_number(number(number_of(of), written)?, number_of(of), lay, into),
            Type::Boolean => {
                let is_true = !matches!(number(Number::I32, written)?, Value::Integer(0));
                into.push(u8::from(is_true));
                into.resize(into.len() + boolean_bytes(lay) - 1, 0);
            }
            Type::Path => push_text(&paths::encode(&paths::from_string_bytes(written, self.rules)), into),
            Type::Other(_, layout) => return self.scalar(layout, written, lay, into),
            _ => push_text(written, into),
        }
        Ok(())
    }
}

/// Only the three that Flatten To XML writes are undone (measured).
fn unescaped(text: &[u8]) -> Vec<u8> {
    const ESCAPES: [(&[u8], u8); 3] = [(b"&lt;", b'<'), (b"&gt;", b'>'), (b"&amp;", b'&')];
    let mut out = Vec::with_capacity(text.len());
    let mut rest = text;
    while let Some(&first) = rest.first() {
        let (byte, length) = ESCAPES.iter().find(|(escape, _)| rest.starts_with(escape)).map_or((first, 1), |&(escape, byte)| (byte, escape.len()));
        out.push(byte);
        rest = &rest[length..];
    }
    out
}

/// An integer goes to the nearest its type holds, but a negative one is no value of a type with no sign (measured).
fn number(own: Number, written: &[u8]) -> Result<Value, i32> {
    let written = core::str::from_utf8(written).map_err(|_| codes::BAD_VALUE)?.trim();
    if matches!(own, Number::Dbl | Number::Sgl) {
        let float = match written {
            "NaN" => f64::NAN,
            "Inf" => f64::INFINITY,
            "-Inf" => f64::NEG_INFINITY,
            // Rust reads "nan", "infinity" and the like too.
            _ if written.bytes().any(|byte| byte.is_ascii_alphabetic() && !matches!(byte, b'e' | b'E')) => return Err(codes::BAD_VALUE),
            _ => written.parse().map_err(|_| codes::BAD_VALUE)?,
        };
        return Ok(Value::Float(float));
    }
    let (least, most) = range(own);
    let integer: i128 = written.parse().map_err(|_| codes::BAD_VALUE)?;
    if least == 0 && integer < 0 { Err(codes::BAD_VALUE) } else { Ok(Value::Integer(integer.clamp(least, most))) }
}
