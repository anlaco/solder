//! Time stamps and dates as the compiled code calls them (core/compiler/nodes/time.ts, DT-097, DT-158). A time stamp goes by the address of its 16 bytes.

use crate::memory::{block_bytes, write_block};
use crate::time::civil::{Date, Moment, SECONDS_IN_A_DAY};
use crate::time::host::{now, with_locale, ZonePlace};
use crate::time::stamp::Stamp;
use crate::time::texts::{date_and_time, formatted};

unsafe fn stamp(at: u32) -> Stamp {
    unsafe { core::ptr::read_unaligned(at as usize as *const Stamp) }
}

unsafe fn write_stamp(out: u32, stamp: Stamp) {
    unsafe { core::ptr::write_unaligned(out as usize as *mut Stamp, stamp) };
}

/// Get Date/Time In Seconds.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn stamp_now(out: u32) {
    unsafe { write_stamp(out, now()) };
}

/// To Time Stamp of a number that a DBL holds.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn stamp_from_seconds(out: u32, seconds: f64) {
    unsafe { write_stamp(out, Stamp::from_seconds(seconds)) };
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn stamp_to_seconds(at: u32) -> f64 {
    unsafe { stamp(at) }.to_seconds()
}

/// The time stamp `at` with `seconds` more, or less when they are negative.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn stamp_plus(out: u32, at: u32, seconds: f64) {
    unsafe { write_stamp(out, stamp(at).plus(seconds)) };
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn stamp_since(one: u32, other: u32) -> f64 {
    unsafe { stamp(one).since(stamp(other)) }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn stamp_rounded(out: u32, at: u32) {
    unsafe { write_stamp(out, stamp(at).rounded()) };
}

/// -1, 0 or 1.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn stamp_order(one: u32, other: u32) -> i32 {
    unsafe { stamp(one).cmp(&stamp(other)) as i32 }
}

fn zone_of(seconds: i64, is_utc: i32) -> ZonePlace {
    if is_utc != 0 { ZonePlace::utc() } else { ZonePlace::at(seconds) }
}

/// Format Date/Time String.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn format_stamp(out: u32, at: u32, format: u32, is_utc: i32) {
    unsafe {
        let stamp = stamp(at);
        let zone = zone_of(stamp.seconds, is_utc);
        write_block(out, &with_locale(|locale| formatted(stamp, block_bytes(format), zone.zone(), locale)));
    }
}

/// Get Date/Time String.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn stamp_texts(date_out: u32, time_out: u32, at: u32, form: i32, with_seconds: i32) {
    unsafe {
        let stamp = stamp(at);
        let (date, time) = with_locale(|locale| date_and_time(stamp, form, with_seconds != 0, |seconds| ZonePlace::at(seconds).offset(), locale));
        write_block(date_out, &date);
        write_block(time_out, &time);
    }
}

/// The cluster of a date: the fraction, then second, minute, hour, day, month, year, day of the week, day of the year and DST.
#[repr(C)]
pub struct DateRecord {
    fraction: f64,
    second: i32,
    minute: i32,
    hour: i32,
    day: i32,
    month: i32,
    year: i32,
    weekday: i32,
    day_of_year: i32,
    is_summer: i32,
}

/// Seconds To Date/Time. LabVIEW's days go up to the year 33592, where every later moment stays (measured).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn stamp_to_record(out: *mut DateRecord, at: u32, is_utc: i32) {
    const LAST: i64 = 1_000_000_000_000;
    let stamp = unsafe { stamp(at) };
    let seconds = stamp.seconds.clamp(-LAST, LAST);
    let zone = zone_of(seconds, is_utc);
    let moment = Moment::from_seconds(seconds + zone.offset());
    let record = DateRecord {
        fraction: if seconds == stamp.seconds { Stamp { seconds: 0, ..stamp }.to_seconds() } else { 0.0 },
        second: moment.second as i32,
        minute: moment.minute as i32,
        hour: moment.hour as i32,
        day: moment.date.day as i32,
        month: moment.date.month as i32,
        year: moment.date.year as i32,
        weekday: moment.weekday as i32 + 1,
        day_of_year: moment.day_of_year as i32,
        is_summer: i32::from(zone.is_summer()),
    };
    unsafe { out.write_unaligned(record) };
}

/// Date/Time To Seconds. A month, a day or a year that is none gives 0, where LabVIEW leaves what there was.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn record_to_stamp(out: u32, record: *const DateRecord, is_utc: i32) {
    const AN_HOUR: i64 = 3600;
    let record = unsafe { record.read_unaligned() };
    let is_date = (1..=12).contains(&record.month) && record.day != 0 && record.year != 0;
    if !is_date {
        unsafe { write_stamp(out, Stamp { seconds: 0, fraction: 0 }) };
        return;
    }
    let date = Date { year: i64::from(record.year), month: i64::from(record.month), day: i64::from(record.day) };
    let by_that_clock = date.to_days() * SECONDS_IN_A_DAY + i64::from(record.hour) * AN_HOUR + i64::from(record.minute) * 60 + i64::from(record.second);
    let seconds = if is_utc != 0 { by_that_clock } else { by_that_clock - offset_by_clock(by_that_clock, record.is_summer) };
    let fraction = if record.fraction.is_finite() { Stamp { seconds: 0, ..Stamp::from_seconds(record.fraction) } } else { Stamp { seconds: 0, fraction: 0 } };
    unsafe { write_stamp(out, Stamp { seconds, ..fraction }) };
}

/// The offset from UTC when a clock of the zone shows `shown`. DST tells the hour that a clock shows twice, and 0 or less leaves it to the zone; 1 is an hour of summer time even where
/// there is none (measured).
fn offset_by_clock(shown: i64, summer: i32) -> i64 {
    const AN_HOUR: i64 = 3600;
    let guess = ZonePlace::at(shown);
    let zone = ZonePlace::at(shown - guess.offset());
    match summer {
        1.. if !zone.is_summer() => zone.offset() + AN_HOUR,
        _ => zone.offset(),
    }
}

/// Elapsed Time's state between calls of one Run, zeros before the first.
#[repr(C)]
pub struct ElapsedState {
    start: Stamp,
    is_started: u64,
}

#[repr(C)]
pub struct ElapsedOutputs {
    present: f64,
    elapsed: f64,
    start: f64,
    has_elapsed: i32,
}

/// Elapsed Time (measured, labview-captures/reports/2026-12-25-time-and-compare.md): it starts at its first call of a Run and at each Reset, now or at `set_start` when that is not 0. The call that says
/// that the target is reached starts it again, from then, when `resets_itself`. With an error in it works all the same (unverified) and hands it on.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn elapsed_time(
    state: *mut ElapsedState, outputs: *mut ElapsedOutputs, present_text: u32, elapsed_text: u32, start_text: u32, target: f64, reset: i32, resets_itself: i32, set_start: f64, incoming: u32, outgoing: u32,
) {
    unsafe {
        let state = &mut *state;
        let present = now();
        if state.is_started == 0 || reset != 0 {
            state.start = if set_start == 0.0 { present } else { Stamp::from_seconds(set_start) };
            state.is_started = 1;
        }
        let start = state.start;
        let elapsed = if reset != 0 && set_start == 0.0 { 0.0 } else { present.since(start) };
        let has_elapsed = elapsed >= target;
        if has_elapsed && resets_itself != 0 {
            state.start = present;
        }
        outputs.write_unaligned(ElapsedOutputs { present: present.to_seconds(), elapsed, start: start.to_seconds(), has_elapsed: i32::from(has_elapsed) });
        let text_of = |stamp: Stamp| with_locale(|locale| formatted(stamp, b"%c", ZonePlace::at(stamp.seconds).zone(), locale));
        write_block(present_text, &text_of(present));
        write_block(elapsed_text, &span_text(elapsed));
        write_block(start_text, &text_of(start));
        crate::error_out::pass_on(outgoing, incoming);
    }
}

/// A time as days, two spaces and hours, minutes and seconds: "0  00:00:00".
fn span_text(seconds: f64) -> alloc::vec::Vec<u8> {
    let whole = if seconds.is_finite() { libm::floor(seconds.max(0.0)) as i64 } else { 0 };
    let moment = Moment::from_seconds(whole);
    let two = |value: i64| [b'0' + (value / 10) as u8, b'0' + (value % 10) as u8];
    let mut text = crate::decimal::decimal((whole / SECONDS_IN_A_DAY) as u64);
    text.extend_from_slice(b"  ");
    text.extend([&two(moment.hour)[..], b":", &two(moment.minute), b":", &two(moment.second)].concat());
    text
}
