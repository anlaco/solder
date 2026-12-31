//! The date and the time of the computer (DT-158): the clock on its wall, which its user or the network may set, apart from the clocks of a Run (clocks.rs), which never go back; the
//! time zone's distance from UTC at a moment; and the words of the system's language for a date. The JavaScript host answers the same (core/runtime/wall-clock.mjs).

use std::sync::LazyLock;
use std::time::{SystemTime, UNIX_EPOCH};

use wasmtime::{Error, SharedMemory};

use crate::memory_cells;

/// `tiempo.wall_clock`: nanoseconds since 1970-01-01 00:00:00 UTC.
pub fn nanoseconds_since_1970() -> i64 {
    match SystemTime::now().duration_since(UNIX_EPOCH) {
        Ok(after) => i64::try_from(after.as_nanos()).unwrap_or(i64::MAX),
        Err(before) => -i64::try_from(before.duration().as_nanos()).unwrap_or(i64::MAX),
    }
}

/// The distance from UTC at a moment, whether summer time is in it, and what the clock is called then.
#[derive(Clone, Debug, PartialEq)]
pub struct Zone {
    pub offset_seconds: i32,
    pub is_summer: bool,
    pub name: String,
}

/// How much of a zone's name fits where the module keeps it (native/solder-library/src/time/host.rs).
const MOST_NAME_BYTES: usize = 116;

/// `tiempo.time_zone`: writes at `place` the zone at `seconds` since 1970: the offset, whether it is summer time and the length of the name, three I32, and the name.
pub fn write_zone(memory: &SharedMemory, seconds: i64, place: i32) -> Result<(), Error> {
    let zone = system::zone_at(seconds);
    let mut length = zone.name.len().min(MOST_NAME_BYTES);
    while !zone.name.is_char_boundary(length) {
        length -= 1;
    }
    let mut bytes = Vec::with_capacity(12 + length);
    for word in [zone.offset_seconds, i32::from(zone.is_summer), length as i32] {
        bytes.extend(word.to_le_bytes());
    }
    bytes.extend(&zone.name.as_bytes()[..length]);
    memory_cells::write(memory, place as u32 as usize, &bytes)
}

/// `tiempo.locale_words`: the words of the system's language at `place`, up to `capacity` bytes, one a line: the days from Sunday, short ones, the months, short ones, before and after
/// noon, and DMY or MDY; and how many bytes they are.
pub fn write_words(memory: &SharedMemory, place: i32, capacity: i32) -> Result<i32, Error> {
    static WORDS: LazyLock<String> = LazyLock::new(|| system::words().join("\n"));
    let bytes = WORDS.as_bytes();
    if bytes.len() > capacity.max(0) as usize {
        return Err(Error::msg("the system's words for a date do not fit"));
    }
    memory_cells::write(memory, place as u32 as usize, bytes)?;
    Ok(bytes.len() as i32)
}

const BEFORE_NOON: &str = "AM";
const AFTER_NOON: &str = "PM";

/// `own` unless it is empty: some languages give no word for the halves of the day.
fn or(own: String, other: &str) -> String {
    if own.trim().is_empty() { other.to_string() } else { own }
}

/// DMY or MDY by the order of `day` and `month` in the system's short date.
fn order_of(date: &str, day: &str, month: &str) -> String {
    let is_day_first = match (date.find(day), date.find(month)) {
        (Some(day), Some(month)) => day < month,
        _ => false,
    };
    if is_day_first { "DMY" } else { "MDY" }.to_string()
}

#[cfg(unix)]
mod system {
    use std::ffi::CStr;
    use std::sync::LazyLock;

    use super::{or, order_of, Zone, AFTER_NOON, BEFORE_NOON};

    unsafe extern "C" {
        fn tzset();
    }

    pub fn zone_at(seconds: i64) -> Zone {
        unsafe {
            // It reads TZ or /etc/localtime again, so a zone changed while the program runs is seen.
            tzset();
            let mut local: libc::tm = std::mem::zeroed();
            let time = seconds as libc::time_t;
            if libc::localtime_r(&time, &mut local).is_null() {
                return Zone { offset_seconds: 0, is_summer: false, name: "UTC".to_string() };
            }
            let name = if local.tm_zone.is_null() { String::new() } else { CStr::from_ptr(local.tm_zone).to_string_lossy().into_owned() };
            Zone { offset_seconds: local.tm_gmtoff as i32, is_summer: local.tm_isdst > 0, name }
        }
    }

    /// The locale of the environment for dates; the plain C one, in English, when it is not installed.
    struct Locale(libc::locale_t);
    unsafe impl Send for Locale {}
    unsafe impl Sync for Locale {}
    static LOCALE: LazyLock<Locale> = LazyLock::new(|| unsafe {
        let own = libc::newlocale(libc::LC_ALL_MASK, c"".as_ptr(), std::ptr::null_mut());
        Locale(if own.is_null() { libc::newlocale(libc::LC_ALL_MASK, c"C".as_ptr(), std::ptr::null_mut()) } else { own })
    });

    fn word(item: libc::nl_item) -> String {
        unsafe {
            let text = libc::nl_langinfo_l(item, LOCALE.0);
            if text.is_null() { String::new() } else { CStr::from_ptr(text).to_string_lossy().into_owned() }
        }
    }

    pub fn words() -> Vec<String> {
        let run = |first: libc::nl_item, count: libc::nl_item| (first..first + count).map(word);
        let halves = [or(word(libc::AM_STR), BEFORE_NOON), or(word(libc::PM_STR), AFTER_NOON)];
        // The day in a short date is %d or %e, and %D is %m/%d/%y.
        let date = word(libc::D_FMT).replace("%e", "%d").replace("%D", "%m/%d/%y").replace("%b", "%m").replace("%B", "%m");
        run(libc::DAY_1, 7).chain(run(libc::ABDAY_1, 7)).chain(run(libc::MON_1, 12)).chain(run(libc::ABMON_1, 12)).chain(halves).chain([order_of(&date, "%d", "%m")]).collect()
    }
}

#[cfg(windows)]
mod system {
    use std::ffi::c_void;
    use std::ptr::null;

    use super::{or, order_of, Zone, AFTER_NOON, BEFORE_NOON};

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    struct SystemTime {
        year: u16,
        month: u16,
        day_of_week: u16,
        day: u16,
        hour: u16,
        minute: u16,
        second: u16,
        milliseconds: u16,
    }

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    struct FileTime {
        low: u32,
        high: u32,
    }

    /// TIME_ZONE_INFORMATION.
    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    struct ZoneInformation {
        bias: i32,
        standard_name: [u16; 32],
        standard_date: SystemTime,
        standard_bias: i32,
        daylight_name: [u16; 32],
        daylight_date: SystemTime,
        daylight_bias: i32,
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn FileTimeToSystemTime(file: *const FileTime, system: *mut SystemTime) -> i32;
        fn SystemTimeToFileTime(system: *const SystemTime, file: *mut FileTime) -> i32;
        fn SystemTimeToTzSpecificLocalTime(zone: *const c_void, universal: *const SystemTime, local: *mut SystemTime) -> i32;
        fn GetTimeZoneInformationForYear(year: u16, dynamic: *const c_void, zone: *mut ZoneInformation) -> i32;
        fn GetLocaleInfoEx(locale: *const u16, kind: u32, data: *mut u16, count: i32) -> i32;
    }

    const TICKS_IN_A_SECOND: i64 = 10_000_000;
    /// From 1601-01-01, where Windows counts from, to 1970.
    const SECONDS_TO_1970: i64 = 11_644_473_600;

    /// What Windows cannot say is UTC: a moment before 1601 or too far.
    pub fn zone_at(seconds: i64) -> Zone {
        zone_of(seconds).unwrap_or(Zone { offset_seconds: 0, is_summer: false, name: "UTC".to_string() })
    }

    fn zone_of(seconds: i64) -> Option<Zone> {
        let ticks = seconds.checked_add(SECONDS_TO_1970)?.checked_mul(TICKS_IN_A_SECOND).filter(|&ticks| ticks >= 0)?;
        let (mut universal, mut local, mut back, mut zone) = (SystemTime::default(), SystemTime::default(), FileTime::default(), ZoneInformation::default());
        let file = FileTime { low: ticks as u32, high: (ticks >> 32) as u32 };
        unsafe {
            let is_told = FileTimeToSystemTime(&file, &mut universal) != 0
                && SystemTimeToTzSpecificLocalTime(null(), &universal, &mut local) != 0
                && SystemTimeToFileTime(&local, &mut back) != 0
                && GetTimeZoneInformationForYear(local.year, null(), &mut zone) != 0;
            if !is_told {
                return None;
            }
        }
        let local_ticks = i64::from(back.high) << 32 | i64::from(back.low);
        let offset_seconds = ((local_ticks - ticks) / TICKS_IN_A_SECOND) as i32;
        let is_summer = zone.daylight_date.month != 0 && offset_seconds == -60 * (zone.bias + zone.daylight_bias);
        Some(Zone { offset_seconds, is_summer, name: text_of(if is_summer { &zone.daylight_name } else { &zone.standard_name }) })
    }

    fn text_of(units: &[u16]) -> String {
        String::from_utf16_lossy(units.split(|&unit| unit == 0).next().unwrap_or(&[]))
    }

    /// The user's own locale, LOCALE_NAME_USER_DEFAULT.
    fn word(kind: u32) -> String {
        let mut units = [0u16; 128];
        let count = unsafe { GetLocaleInfoEx(null(), kind, units.as_mut_ptr(), units.len() as i32) };
        if count > 0 { text_of(&units) } else { String::new() }
    }

    pub fn words() -> Vec<String> {
        // winnls.h: the days are from Monday.
        const DAY: u32 = 0x2a;
        const SHORT_DAY: u32 = 0x31;
        const MONTH: u32 = 0x38;
        const SHORT_MONTH: u32 = 0x44;
        const AM: u32 = 0x28;
        const PM: u32 = 0x29;
        const SHORT_DATE: u32 = 0x1f;
        let days = |first: u32| (0..7).map(move |day| word(first + (day + 6) % 7));
        let months = |first: u32| (0..12).map(move |month| word(first + month));
        let halves = [or(word(AM), BEFORE_NOON), or(word(PM), AFTER_NOON)];
        days(DAY).chain(days(SHORT_DAY)).chain(months(MONTH)).chain(months(SHORT_MONTH)).chain(halves).chain([order_of(&word(SHORT_DATE), "d", "M")]).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_wall_clock_is_the_systems() {
        const SECOND: i64 = 1_000_000_000;
        let expected = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos() as i64;
        assert!((nanoseconds_since_1970() - expected).abs() < SECOND);
    }

    #[test]
    fn the_words_are_41_lines_and_none_is_empty() {
        let words = system::words();
        assert_eq!(words.len(), 41);
        assert!(words.iter().all(|word| !word.is_empty() && !word.contains('\n')), "{words:?}");
        assert!(["DMY", "MDY"].contains(&words[40].as_str()));
    }

    #[test]
    fn a_zone_is_within_a_day_and_has_a_name() {
        for seconds in [0, 1_783_087_509, -86_400 * 365 * 100, 1 << 40] {
            let zone = system::zone_at(seconds);
            assert!(zone.offset_seconds.abs() < 86_400 && !zone.name.is_empty(), "{zone:?}");
        }
    }
}
