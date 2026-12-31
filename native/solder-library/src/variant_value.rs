//! A variant (DT-147, amendment of 2026-12-23 §1): one reference to a value that nobody sees change. A wire that branches counts
//! one more; a change makes a new value that shares with the old one all it did not touch.

use alloc::boxed::Box;
use alloc::vec::Vec;

use crate::counted::Counted;
use crate::ordered_tree::{Entry, Tree};

/// One attribute of a variant.
pub struct Attribute {
    pub name: Box<[u8]>,
    pub value: Variant,
}

/// The attributes of a variant, in the order of their names.
pub type Attributes = Tree<Attribute>;

impl Entry for Attribute {
    fn name(&self) -> &[u8] {
        &self.name
    }
    fn into_inner_tree(self) -> Option<Attributes> {
        self.value.into_last_attributes()
    }
}

/// A type and data as short as these together lie in the variant itself; longer, in a block of their own that is shared, so
/// that an attribute put on a large array does not copy it.
const SHORT_BYTES: usize = 14;

/// The bytes of a type (variant_type.rs) and the flat form of a value of it.
#[derive(Clone)]
enum Data {
    Short { type_length: u8, length: u8, bytes: [u8; SHORT_BYTES] },
    Long(Counted<(Box<[u8]>, Box<[u8]>)>),
}

impl Data {
    fn new(type_bytes: &[u8], flat: &[u8]) -> Self {
        let length = type_bytes.len() + flat.len();
        if length > SHORT_BYTES {
            return Data::Long(Counted::new((type_bytes.into(), flat.into())));
        }
        let mut bytes = [0; SHORT_BYTES];
        bytes[..type_bytes.len()].copy_from_slice(type_bytes);
        bytes[type_bytes.len()..length].copy_from_slice(flat);
        Data::Short { type_length: type_bytes.len() as u8, length: length as u8, bytes }
    }

    fn parts(&self) -> (&[u8], &[u8]) {
        match self {
            Data::Short { type_length, length, bytes } => bytes[..*length as usize].split_at(*type_length as usize),
            Data::Long(long) => (&long.0, &long.1),
        }
    }

    fn equals(&self, other: &Self) -> bool {
        matches!((self, other), (Data::Long(one), Data::Long(two)) if one.is(two)) || self.parts() == other.parts()
    }
}

#[derive(Clone)]
struct Body {
    data: Data,
    attributes: Attributes,
}

/// A variant; with no body, one that holds nothing and has no attributes. It lies in a cell of the Run's memory as it is: the
/// address of its body, or 0.
#[repr(transparent)]
#[derive(Clone, Default)]
pub struct Variant {
    body: Option<Counted<Body>>,
}

impl Variant {
    pub fn new(type_bytes: &[u8], flat: &[u8]) -> Self {
        Self::with_attributes(type_bytes, flat, Attributes::default())
    }

    pub fn with_attributes(type_bytes: &[u8], flat: &[u8], attributes: Attributes) -> Self {
        if type_bytes.is_empty() && attributes.is_empty() {
            return Variant::default();
        }
        Variant { body: Some(Counted::new(Body { data: Data::new(type_bytes, flat), attributes })) }
    }

    /// What it holds, with no attributes: the same variant when it has none.
    pub fn without_attributes(&self) -> Self {
        match &self.body {
            Some(body) if !body.attributes.is_empty() && !self.type_bytes().is_empty() => Variant { body: Some(Counted::new(Body { data: body.data.clone(), attributes: Attributes::default() })) },
            Some(body) if !body.attributes.is_empty() => Variant::default(),
            _ => self.clone(),
        }
    }

    /// Are the two the same value, not only equal ones?
    pub fn is(&self, other: &Self) -> bool {
        match (&self.body, &other.body) {
            (Some(one), Some(two)) => one.is(two),
            (one, two) => one.is_none() && two.is_none(),
        }
    }

    /// The bytes of its type, none when it holds nothing.
    pub fn type_bytes(&self) -> &[u8] {
        self.body.as_ref().map_or(&[], |body| body.data.parts().0)
    }

    /// The flat form of what it holds.
    pub fn data(&self) -> &[u8] {
        self.body.as_ref().map_or(&[], |body| body.data.parts().1)
    }

    pub fn attributes(&self) -> Option<&Attributes> {
        self.body.as_ref().map(|body| &body.attributes)
    }

    pub fn attribute(&self, name: &[u8]) -> Option<&Variant> {
        self.attributes()?.get(name).map(|attribute| &attribute.value)
    }

    /// Gives the attribute `name` the variant `value`; whether it replaced one.
    pub fn set_attribute(&mut self, name: &[u8], value: Variant) -> bool {
        let body = self.body.get_or_insert_with(|| Counted::new(Body { data: Data::new(&[], &[]), attributes: Attributes::default() }));
        body.to_change().attributes.put(Attribute { name: name.into(), value })
    }

    /// Takes the attribute `name` away; whether there was one.
    pub fn delete_attribute(&mut self, name: &[u8]) -> bool {
        let Some(body) = self.body.as_mut().filter(|body| body.attributes.get(name).is_some()) else { return false };
        body.to_change().attributes.delete(name);
        self.forget_empty_body();
        true
    }

    /// Takes every attribute away; whether the variant held anything, which is what LabVIEW answers, not whether it had any.
    pub fn delete_attributes(&mut self) -> bool {
        let Some(body) = &self.body else { return false };
        if !body.attributes.is_empty() {
            *self = self.without_attributes();
        }
        true
    }

    /// A variant with neither data nor attributes has no body: there is one form of the one that holds nothing.
    fn forget_empty_body(&mut self) {
        if self.type_bytes().is_empty() && self.attributes().is_none_or(Attributes::is_empty) {
            self.body = None;
        }
    }

    /// Lets it go; its attributes when nobody else keeps it.
    pub fn into_last_attributes(self) -> Option<Attributes> {
        self.body.and_then(Counted::into_last).map(|body| body.attributes)
    }
}

impl PartialEq for Variant {
    /// The same type, data and attributes, whatever the order these were set in. What two variants share is not looked at.
    fn eq(&self, other: &Self) -> bool {
        let mut waiting = Vec::from([(self, other)]);
        while let Some((one, two)) = waiting.pop() {
            let (one, two) = match (&one.body, &two.body) {
                (Some(one), Some(two)) if one.is(two) => continue,
                (Some(one), Some(two)) => (one, two),
                (None, None) => continue,
                _ => return false,
            };
            if one.attributes.len() != two.attributes.len() || !one.data.equals(&two.data) {
                return false;
            }
            if one.attributes.is(&two.attributes) {
                continue;
            }
            let (mut ours, mut theirs) = (one.attributes.walk(), two.attributes.walk());
            loop {
                ours.skip_shared(&mut theirs);
                let (Some(our), Some(their)) = (ours.next(), theirs.next()) else { break };
                if our.is(their) {
                    continue;
                }
                if our.name != their.name {
                    return false;
                }
                waiting.push((&our.value, &their.value));
            }
        }
        true
    }
}

#[cfg(test)]
#[path = "variant_value_tests.rs"]
mod tests;
