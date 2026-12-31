//! Flatten To String and Unflatten From String: a scalar as its bytes, most significant first unless told otherwise; a string and an array after their sizes, I32s; a
//! cluster as its elements, one after the other.

use alloc::vec::Vec;

use super::{boolean, number, sizes, text};
use crate::paths;
use crate::variant_convert::{number_of, push_default, write_number, Lay, Value};
use crate::variant_type::{push_count, push_text, Number, Reader, Type};

/// The data ends before what the type needs.
pub const TOO_SHORT: i32 = 74;
/// A size that no data can have.
pub const BAD_SIZE: i32 = 116;

/// How the bytes of a number go. "native" is little-endian everywhere Solder runs.
#[derive(Clone, Copy, PartialEq)]
pub enum Order {
    BigEndian,
    LittleEndian,
}

impl Order {
    /// The enum of the terminal byte order: big-endian, native, little-endian.
    pub fn from_item(item: i32) -> Self {
        if item == 0 { Self::BigEndian } else { Self::LittleEndian }
    }

    fn push(self, little_endian: &[u8], into: &mut Vec<u8>) {
        match self {
            Self::BigEndian => into.extend(little_endian.iter().rev()),
            Self::LittleEndian => into.extend_from_slice(little_endian),
        }
    }

    fn push_size(self, size: usize, into: &mut Vec<u8>) {
        self.push(&(size as u32).to_le_bytes(), into);
    }

    fn read(self, bytes: &[u8]) -> u64 {
        let mut word = [0; 8];
        word[..bytes.len()].copy_from_slice(bytes);
        if self == Self::BigEndian {
            word[..bytes.len()].reverse();
        }
        u64::from_le_bytes(word)
    }
}

/// Appends the bytes of the flat `value` of type `of`. `with_size` says whether it goes after its size, which only the outermost can go without.
pub fn flatten(of: &Type, value: &mut Reader, lay: Lay, order: Order, with_size: bool, into: &mut Vec<u8>) {
    match of {
        Type::Number(_) | Type::Enum(_) => {
            let own = number_of(of);
            let mut packed = Vec::new();
            write_number(number(own, value, lay), own, Lay::Packed, &mut packed);
            order.push(&packed, into);
        }
        Type::Boolean => into.push(u8::from(boolean(value, lay))),
        Type::Text => {
            let bytes = text(value);
            if with_size {
                order.push_size(bytes.len(), into);
            }
            into.extend_from_slice(bytes);
        }
        Type::Path => flatten_path(text(value), order, into),
        Type::Array(dimensions, element) => {
            let sizes = sizes(*dimensions, value);
            if with_size {
                sizes.iter().for_each(|&size| order.push_size(size, into));
            }
            (0..sizes.iter().product()).for_each(|_| flatten(element, value, Lay::Packed, order, true, into));
        }
        Type::Cluster(fields) => fields.iter().for_each(|(_, field)| flatten(field, value, Lay::Wide, order, true, into)),
        Type::Other(_, layout) => flatten(layout, value, lay, order, true, into),
        // The compiler lets none of these in (DT-179 §8).
        Type::Variant | Type::Set(_) | Type::Map(..) => {}
    }
}

const PATH_MARK: &[u8] = b"PTH0";
const MOST_NAME_BYTES: usize = 255;

/// PTH0, how many bytes follow, the kind, how many names and each after its length in one byte. A relative path and Not A Path have the kinds 1 and 2 of Path Type
/// (unverified in LabVIEW).
fn flatten_path(block: &[u8], order: Order, into: &mut Vec<u8>) {
    let path = paths::decode(block);
    let mut names = Vec::new();
    for name in &path.components {
        let name = &name[..name.len().min(MOST_NAME_BYTES)];
        names.push(name.len() as u8);
        names.extend_from_slice(name);
    }
    into.extend_from_slice(PATH_MARK);
    order.push_size(2 * size_of::<u16>() + names.len(), into);
    order.push(&u16::from(path.kind).to_le_bytes(), into);
    order.push(&(path.components.len() as u16).to_le_bytes(), into);
    into.extend(names);
}

/// The next `count` bytes, or that they are not there.
fn take<'a>(data: &mut Reader<'a>, count: usize) -> Result<&'a [u8], i32> {
    data.take(count).ok_or(TOO_SHORT)
}

fn size(data: &mut Reader, order: Order) -> Result<usize, i32> {
    let size = order.read(take(data, size_of::<u32>())?) as u32 as i32;
    usize::try_from(size).map_err(|_| BAD_SIZE)
}

/// Reads one value of type `of` and appends its flat form. After a fault, what was read of a cluster stays and the rest is the default (measured).
pub fn unflatten(of: &Type, data: &mut Reader, lay: Lay, order: Order, with_size: bool, into: &mut Vec<u8>) -> Result<(), i32> {
    if let Type::Cluster(fields) = of {
        let mut read = Ok(());
        for (_, field) in fields {
            if read.is_ok() {
                read = unflatten(field, data, Lay::Wide, order, true, into);
            } else {
                push_default(field, Lay::Wide, into);
            }
        }
        return read;
    }
    let start = into.len();
    let read = unflatten_whole(of, data, lay, order, with_size, into);
    if read.is_err() {
        into.truncate(start);
        push_default(of, lay, into);
    }
    read
}

/// One value that is read whole or not at all.
fn unflatten_whole(of: &Type, data: &mut Reader, lay: Lay, order: Order, with_size: bool, into: &mut Vec<u8>) -> Result<(), i32> {
    match of {
        Type::Number(_) | Type::Enum(_) => {
            let own = number_of(of);
            let bits = order.read(take(data, own.packed_bytes())?);
            let value = match own {
                Number::Dbl => Value::Float(f64::from_bits(bits)),
                Number::Sgl => Value::Float(f64::from(f32::from_bits(bits as u32))),
                _ => Value::Integer(i128::from(bits)),
            };
            write_number(value, own, lay, into);
        }
        Type::Boolean => {
            into.push(u8::from(take(data, 1)?[0] != 0));
            into.resize(into.len() + crate::variant_convert::boolean_bytes(lay) - 1, 0);
        }
        Type::Text => {
            let count = if with_size { size(data, order)? } else { data.rest().len() };
            push_text(take(data, count)?, into);
        }
        Type::Path => push_text(&unflatten_path(data, order)?, into),
        Type::Array(dimensions, element) => unflatten_array(*dimensions, element, data, order, with_size, into)?,
        Type::Other(_, layout) => unflatten_whole(layout, data, lay, order, true, into)?,
        Type::Cluster(_) => unflatten(of, data, lay, order, true, into)?,
        Type::Variant | Type::Set(_) | Type::Map(..) => {}
    }
    Ok(())
}

/// The least bytes a value of this type takes in the data, for telling a size that the data cannot have.
fn least_bytes(of: &Type) -> usize {
    match of {
        Type::Number(_) | Type::Enum(_) => number_of(of).packed_bytes(),
        Type::Boolean => 1,
        Type::Text | Type::Variant | Type::Set(_) | Type::Map(..) => 4,
        Type::Path => 12,
        Type::Array(dimensions, _) => 4 * dimensions,
        Type::Cluster(fields) => fields.iter().map(|(_, field)| least_bytes(field)).sum(),
        Type::Other(_, layout) => least_bytes(layout),
    }
}

fn unflatten_array(dimensions: usize, element: &Type, data: &mut Reader, order: Order, with_size: bool, into: &mut Vec<u8>) -> Result<(), i32> {
    // LabVIEW takes a size over this for a wrong one, and one that only asks for more than there is for short data (measured: 7FFFFFFF is error 116 and 2 is 74).
    const MOST_ELEMENTS: usize = 1 << 30;
    let sizes = if with_size { (0..dimensions).map(|_| size(data, order)).collect::<Result<Vec<usize>, i32>>()? } else { sizes_that_fit(dimensions, element, data) };
    let count = sizes.iter().try_fold(1usize, |count, &size| count.checked_mul(size)).filter(|&count| count <= MOST_ELEMENTS).ok_or(BAD_SIZE)?;
    if count.saturating_mul(least_bytes(element)) > data.rest().len() {
        return Err(TOO_SHORT);
    }
    let is_empty = count == 0;
    sizes.iter().for_each(|&size| push_count(if is_empty { 0 } else { size }, into));
    (0..count).try_for_each(|_| unflatten(element, data, Lay::Packed, order, true, into))
}

/// Data that says no size: as many elements of a fixed size as fit, or one of any other (measured), in one row.
fn sizes_that_fit(dimensions: usize, element: &Type, data: &Reader) -> Vec<usize> {
    let is_fixed = matches!(element, Type::Number(_) | Type::Enum(_) | Type::Boolean);
    let fitting = data.rest().len() / least_bytes(element).max(1);
    let mut sizes = alloc::vec![1; dimensions];
    if let Some(last) = sizes.last_mut() {
        *last = if is_fixed { fitting } else { fitting.min(1) };
    }
    sizes
}

fn unflatten_path(data: &mut Reader, order: Order) -> Result<Vec<u8>, i32> {
    if take(data, PATH_MARK.len())? != PATH_MARK {
        return Err(BAD_SIZE);
    }
    let count = size(data, order)?;
    let mut inside = Reader::new(take(data, count)?);
    let kind = order.read(take(&mut inside, size_of::<u16>())?) as u8;
    let names = order.read(take(&mut inside, size_of::<u16>())?);
    let mut path = paths::Path { kind: kind.min(paths::NOT_A_PATH), components: Vec::new() };
    for _ in 0..names {
        let length = take(&mut inside, 1)?[0];
        path.components.push(crate::text::as_path_text(take(&mut inside, usize::from(length))?));
    }
    Ok(paths::encode(&path))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_integer_comes_back_in_either_order() {
        for (order, bytes) in [(Order::BigEndian, [0, 0, 0, 5]), (Order::LittleEndian, [5, 0, 0, 0])] {
            let mut flat = Vec::new();
            unflatten(&Type::Number(Number::I32), &mut Reader::new(&bytes), Lay::Wide, order, true, &mut flat).unwrap();
            assert_eq!(flat, [5, 0, 0, 0]);
        }
    }
}
