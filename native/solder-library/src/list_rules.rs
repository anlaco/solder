//! What LabVIEW refuses or corrects in a write of a list's property (DT-186), apart from the panel's memory so that it is
//! tried on any computer.

use alloc::vec::Vec;

/// The first number of a list's property: core/model/list-controls.ts `FIRST_NUMBER`.
pub const FIRST_NUMBER: u32 = 32;
/// The numbers of the properties whose value has rules, by their place in that file's table.
pub const ITEM_NAMES: u32 = FIRST_NUMBER;
pub const ITEM_SYMBOLS: u32 = FIRST_NUMBER + 1;
pub const DISABLED_ITEMS: u32 = FIRST_NUMBER + 2;
const SELECTION_MODE: u32 = FIRST_NUMBER + 3;
const TOP_ROW: u32 = FIRST_NUMBER + 4;
const NUMBER_OF_ROWS: u32 = FIRST_NUMBER + 5;
const NUMBER_OF_COLUMNS: u32 = FIRST_NUMBER + 6;

/// "LabVIEW cannot set the property": the value is out of its range (measured).
pub const VALUE_REFUSED: i32 = 1077;
/// The modes from this one on select several rows, which only a control whose value is an array can hold.
const FIRST_MODE_OF_SEVERAL: i32 = 2;
const LAST_MODE: i32 = 3;

pub const fn is_list_property(number: u32) -> bool {
    number >= FIRST_NUMBER
}

/// The number a property of one number holds; 0 for no bytes.
pub fn number_of(bytes: &[u8]) -> i32 {
    bytes.first_chunk().map_or(0, |bytes| i32::from_le_bytes(*bytes))
}

/// The number that `property` keeps for the `written` one, none when the bytes go as they come, or the error (measured).
/// `is_scalar`: the control's value is one row, not an array of them.
pub fn allowed(property: u32, written: i32, is_scalar: bool) -> Result<Option<i32>, i32> {
    match property {
        SELECTION_MODE if !(0..=LAST_MODE).contains(&written) || (is_scalar && written >= FIRST_MODE_OF_SEVERAL) => Err(VALUE_REFUSED),
        TOP_ROW if written < 0 => Err(VALUE_REFUSED),
        NUMBER_OF_ROWS | NUMBER_OF_COLUMNS => Ok(Some(written.max(1))),
        _ => Ok(None),
    }
}

const ITEM_BYTES: usize = 4;

/// The flat bytes of `Item Symbols` as LabVIEW gives them back: a symbol for each of the `items` there are, 0 for none (measured).
pub fn symbols_of(written: &[u8], items: usize) -> Vec<u8> {
    let mut symbols = numbers_in(written);
    symbols.resize(items, 0);
    flat_numbers(&symbols)
}

/// The flat bytes of `Disabled Items`, in order; an item that is not there is refused (measured).
pub fn disabled_of(written: &[u8], items: usize) -> Result<Vec<u8>, i32> {
    let mut disabled = numbers_in(written);
    if disabled.iter().any(|item| usize::try_from(*item).map_or(true, |item| item >= items)) {
        return Err(VALUE_REFUSED);
    }
    disabled.sort_unstable();
    disabled.dedup();
    Ok(flat_numbers(&disabled))
}

/// The numbers of a flat array of I32: how many, and each one.
fn numbers_in(bytes: &[u8]) -> Vec<i32> {
    bytes.get(ITEM_BYTES..).unwrap_or(&[]).chunks_exact(ITEM_BYTES).map(number_of).collect()
}

fn flat_numbers(numbers: &[i32]) -> Vec<u8> {
    core::iter::once(numbers.len() as i32).chain(numbers.iter().copied()).flat_map(i32::to_le_bytes).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_list_whose_value_is_one_row_takes_no_mode_of_several() {
        assert_eq!(allowed(SELECTION_MODE, 0, true), Ok(None));
        assert_eq!(allowed(SELECTION_MODE, 3, false), Ok(None));
        assert_eq!(allowed(SELECTION_MODE, 2, true), Err(VALUE_REFUSED));
        assert_eq!(allowed(SELECTION_MODE, 4, false), Err(VALUE_REFUSED));
    }

    #[test]
    fn there_is_a_symbol_for_each_item_and_only_an_item_is_disabled() {
        assert_eq!(symbols_of(&flat_numbers(&[1, 2]), 3), flat_numbers(&[1, 2, 0]));
        assert_eq!(symbols_of(&flat_numbers(&[1, 2, 3]), 1), flat_numbers(&[1]));
        assert_eq!(disabled_of(&flat_numbers(&[2, 0]), 3), Ok(flat_numbers(&[0, 2])));
        assert_eq!(disabled_of(&flat_numbers(&[3]), 3), Err(VALUE_REFUSED));
        assert_eq!(disabled_of(&flat_numbers(&[-1]), 3), Err(VALUE_REFUSED));
    }

    #[test]
    fn at_least_one_row_shows_and_none_is_before_the_first() {
        assert_eq!(allowed(NUMBER_OF_ROWS, 0, false), Ok(Some(1)));
        assert_eq!(allowed(TOP_ROW, 50, true), Ok(None));
        assert_eq!(allowed(TOP_ROW, -1, true), Err(VALUE_REFUSED));
    }
}
