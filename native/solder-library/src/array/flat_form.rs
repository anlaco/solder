//! A value of any type in the module's memory, turned into its flat form (core/compiler/flat-values.ts) and back: what a map or a set keeps (DT-179).

use alloc::borrow::Cow;
use alloc::vec::Vec;

use super::element::{Element, Form};
use crate::collection_exports::{collection_in, keep};
use crate::collection::Collection;
use crate::memory::{array_elements, block_bytes, memory_full, new_array, write_block};
use crate::variant_codec;
use crate::variant_convert::Lay;
use crate::variant_exports::{keep_variant, variant_in};
use crate::variant_type::{parse, push_count, push_text, Reader};

impl Element {
    /// The flat form of the value at `at`: its own bytes when they are all of it.
    ///
    /// # Safety
    /// `at` is the address of a value of this type in the Run's memory, which nobody writes meanwhile.
    pub unsafe fn flat<'a>(&self, at: usize) -> Cow<'a, [u8]> {
        if matches!(self.form, Form::Number(_) | Form::Boolean) {
            return Cow::Borrowed(unsafe { core::slice::from_raw_parts(at as *const u8, self.bytes) });
        }
        let mut flat = Vec::new();
        unsafe { self.push_flat(at, &mut flat) };
        Cow::Owned(flat)
    }

    /// Appends the flat form of the value at `at`.
    unsafe fn push_flat(&self, at: usize, into: &mut Vec<u8>) {
        let written = match &self.form {
            Form::Text => Some(push_text(unsafe { block_bytes(at as u32) }, into)),
            Form::Variant => variant_codec::write(unsafe { variant_in(at as u32) }).map(|bytes| push_text(&bytes, into)),
            Form::Collection(_) => unsafe { collection_in(at as u32) }.write(into),
            Form::Array { dimensions, element } => {
                let (first, sizes) = unsafe { array_elements(at as u32, *dimensions) };
                sizes.iter().for_each(|size| push_count(*size, into));
                (0..sizes.iter().product()).for_each(|index: usize| unsafe { element.push_flat(first + index * element.bytes, into) });
                Some(())
            }
            Form::Cluster(_) => {
                self.fields().for_each(|(offset, field)| unsafe { field.push_flat(at + offset, into) });
                Some(())
            }
            Form::Number(_) | Form::Boolean => Some(into.extend_from_slice(unsafe { core::slice::from_raw_parts(at as *const u8, self.bytes) })),
        };
        if written.is_none() {
            memory_full();
        }
    }

    /// Writes at `at` the next value of `flat`, whose numbers lie as `lay` says; `None` for bytes that are not one of this type.
    ///
    /// # Safety
    /// `at` is the address of a place for a value of this type in the Run's memory, which nobody else uses meanwhile.
    pub unsafe fn fill(&self, at: usize, flat: &mut Reader, lay: Lay) -> Option<()> {
        const WIDE_BYTES: usize = 4;
        match &self.form {
            // Little-endian: the first bytes of a wide integer are the packed one.
            Form::Number(_) | Form::Boolean => {
                let bytes = flat.take(if lay == Lay::Wide { self.bytes.max(WIDE_BYTES) } else { self.bytes })?;
                unsafe { core::ptr::copy_nonoverlapping(bytes.as_ptr(), at as *mut u8, self.bytes) };
            }
            Form::Text => unsafe { write_block(at as u32, flat.text()?) },
            Form::Variant => unsafe { keep_variant(at as u32, variant_codec::read(flat.text()?)?) },
            Form::Collection(type_bytes) => unsafe { keep(at as u32, Collection::read(&parse(type_bytes)?, flat)?) },
            Form::Array { dimensions, element } => {
                let sizes = (0..*dimensions).map(|_| flat.count()).collect::<Option<Vec<usize>>>()?;
                let first = unsafe { new_array(at as u32, &sizes, element.bytes as u32, element.by_reference()) };
                return (0..sizes.iter().product()).try_for_each(|index: usize| unsafe { element.fill(first + index * element.bytes, flat, Lay::Packed) });
            }
            Form::Cluster(_) => return self.fields().try_for_each(|(offset, field)| unsafe { field.fill(at + offset, flat, Lay::Wide) }),
        }
        Some(())
    }
}
