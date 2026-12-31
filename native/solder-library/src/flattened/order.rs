//! Two values compared whole (Compare Aggregates, DT-155), from their flat forms: the first pair of different values decides, and then the sizes; a table goes row by row, as an array of
//! arrays. Numbers of two kinds are compared as numbers.

use core::cmp::Ordering;

use super::{boolean, number, sizes, text};
use crate::value_order::{order_of, take_value};
use crate::variant_convert::{number_of, Lay, Value};
use crate::variant_type::{Reader, Type};

/// `None` when a NaN decides.
fn numbers(one: Value, other: Value) -> Option<Ordering> {
    match (one, other) {
        (Value::Integer(one), Value::Integer(other)) => Some(one.cmp(&other)),
        (Value::Float(one), Value::Float(other)) => one.partial_cmp(&other),
        (Value::Integer(one), Value::Float(other)) => (one as f64).partial_cmp(&other),
        (Value::Float(one), Value::Integer(other)) => one.partial_cmp(&(other as f64)),
    }
}

/// The order of the next value of each side; what differs decides, and nothing after it is read.
pub fn order(one: &Type, first: &mut Reader, other: &Type, second: &mut Reader, lay: Lay) -> Option<Ordering> {
    match (one, other) {
        (Type::Number(_) | Type::Enum(_), Type::Number(_) | Type::Enum(_)) => numbers(number(number_of(one), first, lay), number(number_of(other), second, lay)),
        (Type::Boolean, Type::Boolean) => Some(boolean(first, lay).cmp(&boolean(second, lay))),
        (Type::Array(dimensions, element), Type::Array(_, other_element)) => arrays(*dimensions, element, first, other_element, second),
        (Type::Cluster(fields), Type::Cluster(others)) => {
            for ((_, field), (_, other)) in fields.iter().zip(others) {
                match order(field, first, other, second, Lay::Wide) {
                    Some(Ordering::Equal) => {}
                    decided => return decided,
                }
            }
            Some(Ordering::Equal)
        }
        (Type::Set(_) | Type::Map(..), Type::Set(_) | Type::Map(..)) => {
            let place = |of: &Type, side: &mut Reader| take_value(of, side, Lay::Wide).and_then(|flat| order_of(of, flat));
            Some(place(one, first).cmp(&place(other, second)))
        }
        (Type::Other(_, layout), Type::Other(_, other)) => order(layout, first, other, second, lay),
        _ => Some(text(first).cmp(text(second))),
    }
}

fn arrays(dimensions: usize, element: &Type, first: &mut Reader, other: &Type, second: &mut Reader) -> Option<Ordering> {
    let (own, others) = (sizes(dimensions, first), sizes(dimensions, second));
    let table = |sizes: &[usize]| if sizes.len() > 1 { (sizes[0], sizes[1..].iter().product()) } else { (1, sizes.first().copied().unwrap_or(0)) };
    let ((rows, columns), (other_rows, other_columns)): ((usize, usize), (usize, usize)) = (table(&own), table(&others));
    for row in 0..rows.min(other_rows) {
        for _ in 0..columns.min(other_columns) {
            match order(element, first, other, second, Lay::Packed) {
                Some(Ordering::Equal) => {}
                decided => return decided,
            }
        }
        // Rows of other sizes decide, unless both sides have none.
        if columns != other_columns && row < rows {
            return Some(columns.cmp(&other_columns));
        }
    }
    Some(rows.cmp(&other_rows))
}
