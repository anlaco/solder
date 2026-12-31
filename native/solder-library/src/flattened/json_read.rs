//! Unflatten From JSON: the values of the text into the flat form of the type asked for. The text is checked whole first; then a wrong value leaves the elements before it as
//! read and the rest as the defaults (measured).

use alloc::vec::Vec;

use super::json_tape::{tape, unescaped, Entry, Kind};
use super::json_write::NOT_JSON;
use super::{boolean, default_element, sizes};
use crate::variant_convert::{boolean_bytes, number_of, range, read_number, write_number, Lay, Value};
use crate::variant_type::{push_count, push_text, Number, Reader, Type};

mod codes {
    pub const SYNTAX: i32 = -375_003;
    pub const PATH_NOT_FOUND: i32 = -375_004;
    pub const WRONG_TYPE: i32 = -375_005;
    pub const MISSING: i32 = -375_006;
    pub const EXTRA: i32 = -375_007;
    pub const DIMENSIONS: i32 = -375_008;
    pub const OUT_OF_RANGE: i32 = -375_012;
}

#[derive(Clone, Copy)]
pub struct Options {
    /// A null is the default instead of an error.
    pub null_is_default: bool,
    /// NaN, Infinity and -Infinity are numbers.
    pub extensions: bool,
    /// An object may hold only what the cluster has.
    pub strict: bool,
}

struct Json<'a> {
    text: &'a [u8],
    entries: Vec<Entry>,
    options: Options,
}

/// The value that `path` leads to in `text`, as the flat form of `of`; `defaults` is the flat form of what is given when the text does not say.
pub fn read(text: &[u8], of: &Type, defaults: &[u8], path: &[&[u8]], options: Options) -> (Vec<u8>, Result<(), i32>) {
    let mut into = Vec::new();
    let found = tape(text).ok_or(codes::SYNTAX).and_then(|entries| {
        let json = Json { text, entries, options };
        let place = json.place(path)?;
        Ok((json, place))
    });
    let read = found.and_then(|(json, place)| json.value(of, place, &mut Reader::new(defaults), Lay::Wide, &mut into));
    if into.is_empty() {
        into.extend_from_slice(defaults);
    }
    (into, read)
}

/// The bytes of the next value of `defaults`.
fn copy_default(of: &Type, defaults: &mut Reader, lay: Lay, into: &mut Vec<u8>) {
    let before = defaults.rest();
    skip(of, defaults, lay);
    into.extend_from_slice(&before[..before.len() - defaults.rest().len()]);
}

fn skip(of: &Type, value: &mut Reader, lay: Lay) {
    match of {
        Type::Number(_) | Type::Enum(_) => drop(read_number(number_of(of), value, lay)),
        Type::Boolean => drop(boolean(value, lay)),
        Type::Text | Type::Path => drop(value.text()),
        // The compiler lets none of these in (DT-179 §8).
        Type::Variant | Type::Set(_) | Type::Map(..) => drop(value.text()),
        Type::Array(dimensions, element) => {
            let count: usize = sizes(*dimensions, value).iter().product();
            (0..count).for_each(|_| skip(element, value, Lay::Packed));
        }
        Type::Cluster(fields) => fields.iter().for_each(|(_, field)| skip(field, value, Lay::Wide)),
        Type::Other(_, layout) => skip(layout, value, lay),
    }
}

impl Json<'_> {
    fn bytes(&self, entry: Entry) -> &[u8] {
        &self.text[entry.start..entry.end]
    }

    /// The places of what an array holds, or of the names of an object: `step` is how many entries of the tape one takes besides its value.
    fn inside(&self, place: usize) -> Vec<usize> {
        let whole = self.entries[place];
        let is_object = usize::from(whole.kind == Kind::Object);
        let mut places = Vec::new();
        let mut at = place + 1;
        while at < whole.after {
            places.push(at);
            at = self.entries[at + is_object].after;
        }
        places
    }

    /// The value of the first name like this one.
    fn member(&self, place: usize, name: &[u8]) -> Option<usize> {
        self.inside(place).into_iter().find(|&at| unescaped(self.bytes(self.entries[at])) == name).map(|at| at + 1)
    }

    fn place(&self, path: &[&[u8]]) -> Result<usize, i32> {
        path.iter().try_fold(0, |place, name| match self.entries[place].kind {
            Kind::Object => self.member(place, name).ok_or(codes::PATH_NOT_FOUND),
            Kind::Array => Err(codes::WRONG_TYPE),
            _ => Err(codes::PATH_NOT_FOUND),
        })
    }

    /// Appends the value at `place` as one of type `of`. Whatever happens it appends one whole value and takes its default from `defaults`.
    fn value(&self, of: &Type, place: usize, defaults: &mut Reader, lay: Lay, into: &mut Vec<u8>) -> Result<(), i32> {
        let entry = self.entries[place];
        if entry.kind == Kind::Null && self.options.null_is_default {
            copy_default(of, defaults, lay, into);
            return Ok(());
        }
        match (of, entry.kind) {
            (Type::Cluster(fields), Kind::Object) => return self.cluster(fields, place, defaults, into),
            (Type::Other(_, layout), _) => return self.value(layout, place, defaults, lay, into),
            (Type::Array(dimensions, element), Kind::Array) => {
                if let Ok(sizes) = self.array_sizes(place, *dimensions) {
                    skip(of, defaults, lay);
                    return self.array(&sizes, element, place, into);
                }
                copy_default(of, defaults, lay, into);
                return Err(codes::DIMENSIONS);
            }
            _ => {}
        }
        let start = into.len();
        let read = self.scalar(of, entry, lay, into);
        if read.is_err() {
            into.truncate(start);
            copy_default(of, defaults, lay, into);
        } else {
            skip(of, defaults, lay);
        }
        read
    }

    fn scalar(&self, of: &Type, entry: Entry, lay: Lay, into: &mut Vec<u8>) -> Result<(), i32> {
        match (of, entry.kind) {
            (Type::Number(own), Kind::Number) => write_number(self.number(*own, self.bytes(entry))?, *own, lay, into),
            (Type::Boolean, Kind::Boolean(value)) => {
                into.push(u8::from(value));
                into.resize(into.len() + boolean_bytes(lay) - 1, 0);
            }
            (Type::Text, Kind::Text) => push_text(&unescaped(self.bytes(entry)), into),
            _ => return Err(codes::WRONG_TYPE),
        }
        Ok(())
    }

    /// An integer drops what is after the point; one that does not fit is an error, and so is a number no DBL is near.
    fn number(&self, own: Number, written: &[u8]) -> Result<Value, i32> {
        let is_integer = !matches!(own, Number::Dbl | Number::Sgl);
        if matches!(written, b"NaN" | b"Infinity" | b"-Infinity") {
            return match written {
                _ if !self.options.extensions => Err(NOT_JSON),
                b"NaN" if is_integer => Err(codes::WRONG_TYPE),
                _ if is_integer => Err(codes::OUT_OF_RANGE),
                b"NaN" => Ok(Value::Float(f64::NAN)),
                b"Infinity" => Ok(Value::Float(f64::INFINITY)),
                _ => Ok(Value::Float(f64::NEG_INFINITY)),
            };
        }
        let written = core::str::from_utf8(written).map_err(|_| codes::SYNTAX)?;
        let fits = |integer: &i128| (range(own).0..=range(own).1).contains(integer);
        if is_integer && let Ok(integer) = written.parse::<i128>() {
            return Some(integer).filter(fits).map(Value::Integer).ok_or(codes::OUT_OF_RANGE);
        }
        let float: f64 = written.parse().map_err(|_| codes::OUT_OF_RANGE)?;
        let is_zero_written = written.bytes().take_while(|byte| !matches!(byte, b'e' | b'E')).all(|byte| matches!(byte, b'0' | b'.' | b'-'));
        if !float.is_finite() || (float == 0.0 && !is_zero_written) {
            return Err(codes::OUT_OF_RANGE);
        }
        if is_integer { Some(libm::trunc(float) as i128).filter(fits).map(Value::Integer).ok_or(codes::OUT_OF_RANGE) } else { Ok(Value::Float(float)) }
    }

    fn cluster(&self, fields: &[(&[u8], Type)], place: usize, defaults: &mut Reader, into: &mut Vec<u8>) -> Result<(), i32> {
        let mut read = Ok(());
        for (name, field) in fields {
            let member = if read.is_ok() { self.member(place, name).ok_or(codes::MISSING) } else { Err(codes::MISSING) };
            match member {
                Ok(member) => read = self.value(field, member, defaults, Lay::Wide, into),
                Err(code) => {
                    read = read.and(Err(code));
                    copy_default(field, defaults, Lay::Wide, into);
                }
            }
        }
        let has_extra = || self.inside(place).iter().any(|&at| fields.iter().all(|(name, _)| unescaped(self.bytes(self.entries[at])) != *name));
        if read.is_ok() && self.options.strict && has_extra() { Err(codes::EXTRA) } else { read }
    }

    /// The size of each dimension, that of the longest row; an array in what is an element, or one missing, is of other dimensions.
    fn array_sizes(&self, place: usize, dimensions: usize) -> Result<Vec<usize>, i32> {
        let mut sizes = Vec::new();
        let mut level = alloc::vec![place];
        for dimension in 0..dimensions {
            let rows: Vec<Vec<usize>> = level.iter().map(|&place| self.inside(place)).collect();
            sizes.push(rows.iter().map(Vec::len).max().unwrap_or(0));
            level = rows.concat();
            let is_last = dimension + 1 == dimensions;
            if level.iter().any(|&place| (self.entries[place].kind == Kind::Array) == is_last) {
                return Err(codes::DIMENSIONS);
            }
        }
        Ok(sizes)
    }

    /// The elements one after the other. From a wrong one on they are their type's default, and so is what a short row lacks.
    fn array(&self, sizes: &[usize], element: &Type, place: usize, into: &mut Vec<u8>) -> Result<(), i32> {
        let count: usize = sizes.iter().product();
        sizes.iter().for_each(|&size| push_count(if count == 0 { 0 } else { size }, into));
        if count == 0 {
            return Ok(());
        }
        let default = default_element(element);
        let mut read = Ok(());
        self.elements(sizes, place, &mut |member| match member {
            Some(member) if read.is_ok() => read = self.value(element, member, &mut Reader::new(&default), Lay::Packed, into),
            _ => into.extend_from_slice(&default),
        });
        read
    }

    /// Calls `each` with the place of every element, or none where a row is short.
    fn elements(&self, sizes: &[usize], place: usize, each: &mut impl FnMut(Option<usize>)) {
        let places = self.inside(place);
        let below: usize = sizes[1..].iter().product();
        for index in 0..sizes[0] {
            match places.get(index) {
                Some(&member) if sizes.len() > 1 => self.elements(&sizes[1..], member, each),
                Some(&member) => each(Some(member)),
                None => (0..below).for_each(|_| each(None)),
            }
        }
    }
}
