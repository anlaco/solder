//! An element of an array in the module's memory, of any type (core/compiler/value-layout.ts): how many bytes it takes, and how one is copied, compared and
//! given the default value. What it is made of comes from the bytes of its type, those a variant has (variant_type.rs).

use alloc::vec::Vec;
use core::cmp::Ordering;

use crate::collection_exports::{collection_clear, collection_copy, collection_order};
use crate::memory::{array_elements, block_bytes, new_array, write_block};
use crate::variant_exports::{variant_clear, variant_copy, variant_equal};
use crate::variant_type::{parse, push_type, Number, Type};

const CELL_BYTES: usize = 4;
const CLUSTER_ALIGNMENT: usize = 8;

pub struct Element {
    pub(super) form: Form,
    pub bytes: usize,
}

pub(super) enum Form {
    Number(Number),
    Boolean,
    /// The cell of a string or a path.
    Text,
    Variant,
    /// The bytes of its type, which its order is told by.
    Collection(Vec<u8>),
    Array { dimensions: usize, element: alloc::boxed::Box<Element> },
    Cluster(Vec<Field>),
}

pub(super) struct Field {
    offset: usize,
    element: Element,
}

fn align(offset: usize, alignment: usize) -> usize {
    (offset + alignment - 1) & !(alignment - 1)
}

impl Element {
    /// The element of an array of `of`.
    pub fn of(of: &Type) -> Self {
        Self::laid_out(of, false)
    }

    /// A value of `of` on its own, as a node hands it: as in a cluster.
    pub fn alone(of: &Type) -> Self {
        Self::laid_out(of, true)
    }

    /// A number or a Boolean takes in a cluster its WebAssembly type's bytes, and in an array only its own: `wide` says which.
    fn laid_out(of: &Type, wide: bool) -> Self {
        let number = |number: Number| Self { form: Form::Number(number), bytes: if wide { number.wide_bytes() } else { number.packed_bytes() } };
        let cell = |form: Form| Self { form, bytes: CELL_BYTES };
        match of {
            Type::Number(kind) => number(*kind),
            Type::Enum(_) => number(Number::U16),
            Type::Boolean => Self { form: Form::Boolean, bytes: if wide { 4 } else { 1 } },
            Type::Text | Type::Path => cell(Form::Text),
            Type::Variant => cell(Form::Variant),
            Type::Set(_) | Type::Map(..) => {
                let mut type_bytes = Vec::new();
                push_type(of, &mut type_bytes);
                cell(Form::Collection(type_bytes))
            }
            Type::Array(dimensions, element) => cell(Form::Array { dimensions: *dimensions, element: alloc::boxed::Box::new(Self::of(element)) }),
            Type::Cluster(fields) => Self::cluster(fields.iter().map(|(_, field)| field)),
            Type::Other(_, layout) => Self::laid_out(layout, wide),
        }
    }

    /// A cluster of these types, laid out as `clusterLayout` of value-layout.ts does.
    pub fn cluster<'a>(types: impl Iterator<Item = &'a Type<'a>>) -> Self {
        let mut offset = 0;
        let mut fields = Vec::new();
        for of in types {
            let element = Self::laid_out(of, true);
            let alignment = if matches!(element.form, Form::Cluster(_)) { CLUSTER_ALIGNMENT } else { element.bytes };
            offset = align(offset, alignment);
            let next = offset + element.bytes;
            fields.push(Field { offset, element });
            offset = next;
        }
        Self { form: Form::Cluster(fields), bytes: align(offset, CLUSTER_ALIGNMENT) }
    }

    /// Whether its bytes are all of it, with no block of its own.
    pub fn is_plain(&self) -> bool {
        match &self.form {
            Form::Number(_) | Form::Boolean => true,
            Form::Cluster(fields) => fields.iter().all(|field| field.element.is_plain()),
            _ => false,
        }
    }

    /// Whether `order` puts those alike together: a variant has no order.
    pub fn is_ordered(&self) -> bool {
        match &self.form {
            Form::Variant => false,
            Form::Array { element, .. } => element.is_ordered(),
            Form::Cluster(fields) => fields.iter().all(|field| field.element.is_ordered()),
            _ => true,
        }
    }

    /// Whether an array of these is made with its cells cleared (`nuevo_array`'s by reference).
    pub fn by_reference(&self) -> bool {
        !matches!(self.form, Form::Number(_) | Form::Boolean)
    }

    /// Copies the element at `from` over the one at `to`, which has a value already.
    ///
    /// # Safety
    /// Both are addresses of elements of this type in the Run's memory.
    pub unsafe fn copy(&self, from: usize, to: usize) {
        if from == to {
            return;
        }
        match &self.form {
            Form::Text => unsafe { write_block(to as u32, block_bytes(from as u32)) },
            Form::Variant => variant_copy(from as u32, to as u32),
            Form::Collection(_) => collection_copy(from as u32, to as u32),
            Form::Array { dimensions, element } => unsafe {
                let (source, sizes) = array_elements(from as u32, *dimensions);
                let target = new_array(to as u32, &sizes, element.bytes as u32, element.by_reference());
                element.copy_many(source, target, sizes.iter().product());
            },
            Form::Cluster(fields) if !self.is_plain() => fields.iter().for_each(|field| unsafe { field.element.copy(from + field.offset, to + field.offset) }),
            _ => unsafe { core::ptr::copy_nonoverlapping(from as *const u8, to as *mut u8, self.bytes) },
        }
    }

    /// Copies `count` elements one after the other.
    ///
    /// # Safety
    /// As `copy`, for each.
    pub unsafe fn copy_many(&self, from: usize, to: usize, count: usize) {
        if self.is_plain() {
            return unsafe { core::ptr::copy_nonoverlapping(from as *const u8, to as *mut u8, self.bytes * count) };
        }
        for index in 0..count {
            unsafe { self.copy(from + index * self.bytes, to + index * self.bytes) };
        }
    }

    /// The default value of its type: 0, FALSE, empty.
    ///
    /// # Safety
    /// `at` is the address of an element of this type in the Run's memory.
    pub unsafe fn clear(&self, at: usize) {
        match &self.form {
            Form::Text => unsafe { write_block(at as u32, &[]) },
            Form::Variant => variant_clear(at as u32),
            Form::Collection(_) => collection_clear(at as u32),
            Form::Array { dimensions, element } => {
                unsafe { new_array(at as u32, &alloc::vec![0; *dimensions], element.bytes as u32, element.by_reference()) };
            }
            Form::Cluster(fields) if !self.is_plain() => fields.iter().for_each(|field| unsafe { field.element.clear(at + field.offset) }),
            _ => unsafe { core::ptr::write_bytes(at as *mut u8, 0, self.bytes) },
        }
    }

    /// Copies a number or a Boolean between an array, where it is packed, and a cluster, where it is wide; anything else as `copy`.
    ///
    /// # Safety
    /// `from` is an element of this type and `to` one of `other`, the same type in the other place.
    pub unsafe fn copy_as(&self, from: usize, other: &Element, to: usize) {
        let integer = match &self.form {
            Form::Number(Number::Sgl | Number::Dbl | Number::I64 | Number::U64) => None,
            Form::Number(number) => Some(unsafe { self.integer(*number, from) }),
            Form::Boolean => Some(i64::from(unsafe { *(from as *const u8) })),
            _ => None,
        };
        match integer {
            Some(value) => unsafe { core::ptr::copy_nonoverlapping(value.to_le_bytes().as_ptr(), to as *mut u8, other.bytes) },
            None => unsafe { self.copy(from, to) },
        }
    }

    /// The integer at `at`, its sign or zeros in the rest of the I64. A U64 keeps its bits.
    unsafe fn integer(&self, number: Number, at: usize) -> i64 {
        unsafe {
            match number {
                Number::I8 => i64::from(*(at as *const i8)),
                Number::U8 => i64::from(*(at as *const u8)),
                Number::I16 => i64::from((at as *const i16).read_unaligned()),
                Number::U16 => i64::from((at as *const u16).read_unaligned()),
                Number::I32 => i64::from((at as *const i32).read_unaligned()),
                Number::U32 => i64::from((at as *const u32).read_unaligned()),
                _ => (at as *const i64).read_unaligned(),
            }
        }
    }

    /// The number at `at` as a DBL; 0 for what is not a number.
    ///
    /// # Safety
    /// `at` is the address of an element of this type.
    pub unsafe fn as_double(&self, at: usize) -> f64 {
        let Form::Number(number) = &self.form else { return 0.0 };
        match number {
            Number::Dbl => unsafe { (at as *const f64).read_unaligned() },
            Number::Sgl => f64::from(unsafe { (at as *const f32).read_unaligned() }),
            Number::U64 => unsafe { (at as *const u64).read_unaligned() as f64 },
            other => unsafe { self.integer(*other, at) as f64 },
        }
    }

    /// The offsets and elements of a cluster's fields; none for any other type.
    pub fn fields(&self) -> impl Iterator<Item = (usize, &Element)> {
        let fields = if let Form::Cluster(fields) = &self.form { fields.as_slice() } else { &[] };
        fields.iter().map(|field| (field.offset, &field.element))
    }

    /// Whether the element at `one` goes before the one at `other`, by LabVIEW's Less?: a NaN goes neither before nor after anything, a string by its
    /// bytes, a cluster and an array by the first of their elements that tells them apart (measured, 2026-12-25-array-rest.md).
    ///
    /// # Safety
    /// Both are addresses of elements of this type.
    pub unsafe fn is_less(&self, one: usize, other: usize) -> bool {
        unsafe { self.compare(one, other) == Some(Ordering::Less) }
    }

    /// The order of two elements, or none when a NaN keeps them from having one.
    unsafe fn compare(&self, one: usize, other: usize) -> Option<Ordering> {
        unsafe {
            match &self.form {
                Form::Number(Number::Dbl | Number::Sgl) => self.as_double(one).partial_cmp(&self.as_double(other)),
                Form::Number(Number::U64) => Some((one as *const u64).read_unaligned().cmp(&(other as *const u64).read_unaligned())),
                Form::Number(number) => Some(self.integer(*number, one).cmp(&self.integer(*number, other))),
                Form::Boolean => Some((*(one as *const u8)).cmp(&*(other as *const u8))),
                Form::Text => Some(block_bytes(one as u32).cmp(block_bytes(other as u32))),
                Form::Variant => (variant_equal(one as u32, other as u32) != 0).then_some(Ordering::Equal),
                Form::Collection(type_bytes) => parse(type_bytes).map(|of| collection_order(one as u32, other as u32, &of)),
                Form::Array { dimensions, element } => Self::compare_arrays(*dimensions, element, one, other, |first, second| element.compare(first, second)),
                Form::Cluster(fields) => first_difference(fields.iter().map(|field| field.element.compare(one + field.offset, other + field.offset))),
            }
        }
    }

    /// The order a sort uses: as `is_less`, but a NaN goes after every number and equals another (Sort 1D Array, measured). It orders everything.
    ///
    /// # Safety
    /// Both are addresses of elements of this type.
    pub unsafe fn order(&self, one: usize, other: usize) -> Ordering {
        unsafe {
            match &self.form {
                Form::Number(Number::Dbl | Number::Sgl) => {
                    let (first, second) = (self.as_double(one), self.as_double(other));
                    first.partial_cmp(&second).unwrap_or_else(|| first.is_nan().cmp(&second.is_nan()))
                }
                Form::Array { dimensions, element } => {
                    Self::compare_arrays(*dimensions, element, one, other, |first, second| Some(element.order(first, second))).unwrap_or(Ordering::Equal)
                }
                Form::Cluster(fields) => first_difference(fields.iter().map(|field| Some(field.element.order(one + field.offset, other + field.offset)))).unwrap_or(Ordering::Equal),
                _ => self.compare(one, other).unwrap_or(Ordering::Equal),
            }
        }
    }

    /// Whether two elements are the same: a NaN is another NaN and −0 is 0 (measured in Remove Duplicates and Search Unsorted).
    ///
    /// # Safety
    /// Both are addresses of elements of this type.
    pub unsafe fn is_same(&self, one: usize, other: usize) -> bool {
        unsafe {
            match &self.form {
                Form::Variant => variant_equal(one as u32, other as u32) != 0,
                Form::Cluster(fields) => fields.iter().all(|field| field.element.is_same(one + field.offset, other + field.offset)),
                Form::Array { dimensions, element } => {
                    let ((first, sizes), (second, other_sizes)) = (array_elements(one as u32, *dimensions), array_elements(other as u32, *dimensions));
                    sizes == other_sizes && (0..sizes.iter().product()).all(|index| element.is_same(first + index * element.bytes, second + index * element.bytes))
                }
                _ => self.order(one, other) == Ordering::Equal,
            }
        }
    }

    /// Element by element and, with all alike, the one with fewer first.
    unsafe fn compare_arrays(dimensions: usize, element: &Element, one: usize, other: usize, compare: impl Fn(usize, usize) -> Option<Ordering>) -> Option<Ordering> {
        let ((first, sizes), (second, other_sizes)) = unsafe { (array_elements(one as u32, dimensions), array_elements(other as u32, dimensions)) };
        let (count, other_count): (usize, usize) = (sizes.iter().product(), other_sizes.iter().product());
        let common = (0..count.min(other_count)).map(|index| compare(first + index * element.bytes, second + index * element.bytes));
        first_difference(common.chain(core::iter::once(Some(count.cmp(&other_count)))))
    }
}

/// The first of these orders that is not Equal; Equal when they all are.
fn first_difference(orders: impl Iterator<Item = Option<Ordering>>) -> Option<Ordering> {
    orders.into_iter().find(|order| *order != Some(Ordering::Equal)).unwrap_or(Some(Ordering::Equal))
}
