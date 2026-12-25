//! What the host says of the date (DT-158, core/compiler/host-imports.ts, `tiempo`): the computer's clock, its zone at a moment and the words of its language.

use super::stamp::Stamp;
use super::texts::{Locale, Zone};
use crate::memory::system_separator;

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    #[link_name = "wall_clock"]
    fn host_wall_clock() -> i64;
    #[link_name = "time_zone"]
    fn host_time_zone(seconds_since_1970: i64, place: *mut ZonePlace);
    #[link_name = "locale_words"]
    fn host_locale_words(place: *mut u8, capacity: i32) -> i32;
}

/// From 1904-01-01 to 1970-01-01.
const SECONDS_TO_1970: i64 = 2_082_844_800;
const NAME_BYTES: usize = 116;
/// Room for 41 words, the longest that any language of Unicode's tables has.
const WORDS_BYTES: usize = 2048;
const WORD_COUNT: usize = 41;

/// Where the host writes a zone.
#[repr(C)]
pub struct ZonePlace {
    offset_seconds: i32,
    is_summer: i32,
    name_length: i32,
    name: [u8; NAME_BYTES],
}

impl ZonePlace {
    /// The zone at some seconds since 1904, by UTC.
    pub fn at(seconds: i64) -> Self {
        let mut place = Self { offset_seconds: 0, is_summer: 0, name_length: 0, name: [0; NAME_BYTES] };
        unsafe { host_time_zone(seconds.saturating_sub(SECONDS_TO_1970), &mut place) };
        place
    }

    pub fn utc() -> Self {
        let mut place = Self { offset_seconds: 0, is_summer: 0, name_length: 3, name: [0; NAME_BYTES] };
        place.name[..3].copy_from_slice(b"UTC");
        place
    }

    pub fn offset(&self) -> i64 {
        i64::from(self.offset_seconds)
    }

    pub fn is_summer(&self) -> bool {
        self.is_summer != 0
    }

    pub fn zone(&self) -> Zone<'_> {
        Zone { offset_seconds: self.offset(), name: &self.name[..(self.name_length.max(0) as usize).min(NAME_BYTES)] }
    }
}

/// Now, by the computer's clock.
pub fn now() -> Stamp {
    const NANOSECONDS: i64 = 1_000_000_000;
    let since_1970 = unsafe { host_wall_clock() };
    let fraction = (u128::from(since_1970.rem_euclid(NANOSECONDS) as u64) << 64) / NANOSECONDS as u128;
    Stamp { seconds: since_1970.div_euclid(NANOSECONDS) + SECONDS_TO_1970, fraction: fraction as u64 }
}

/// Gives `work` the words of the system's language.
pub fn with_locale<T>(work: impl FnOnce(&Locale) -> T) -> T {
    let mut bytes = alloc::vec![0u8; WORDS_BYTES];
    let length = unsafe { host_locale_words(bytes.as_mut_ptr(), WORDS_BYTES as i32) }.max(0) as usize;
    let mut words: [&[u8]; WORD_COUNT] = [b""; WORD_COUNT];
    for (word, line) in words.iter_mut().zip(bytes[..length.min(WORDS_BYTES)].split(|&byte| byte == b'\n')) {
        *word = line;
    }
    let mut separator = [0; 4];
    work(&Locale {
        weekdays: core::array::from_fn(|day| words[day]),
        short_weekdays: core::array::from_fn(|day| words[7 + day]),
        months: core::array::from_fn(|month| words[14 + month]),
        short_months: core::array::from_fn(|month| words[26 + month]),
        before_noon: words[38],
        after_noon: words[39],
        is_day_first: words[40] == b"DMY",
        decimal_separator: system_separator().encode_utf8(&mut separator).as_bytes(),
    })
}
