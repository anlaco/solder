//! The texts of a date: Format Date/Time String's codes and the two of Get Date/Time String, in the words of the system's language.

use alloc::vec::Vec;

use super::civil::Moment;
use super::stamp::Stamp;

/// What the texts of a date need of the system: its language's words and its order of day and month.
pub struct Locale<'a> {
    /// From Sunday.
    pub weekdays: [&'a [u8]; 7],
    pub short_weekdays: [&'a [u8]; 7],
    pub months: [&'a [u8]; 12],
    pub short_months: [&'a [u8]; 12],
    pub before_noon: &'a [u8],
    pub after_noon: &'a [u8],
    pub is_day_first: bool,
    pub decimal_separator: &'a [u8],
}

/// How far from UTC a clock is at a moment, and what it is called.
#[derive(Clone, Copy)]
pub struct Zone<'a> {
    pub offset_seconds: i64,
    pub name: &'a [u8],
}

/// The moments that have a text: LabVIEW gives the letters of a date to any other (measured).
const FIRST: i64 = -9_593_251_200;
const LAST: i64 = 255_485_030_399;

struct Writer<'a> {
    locale: &'a Locale<'a>,
    zone: Zone<'a>,
    stamp: Stamp,
    /// None out of the moments that have a text.
    moment: Option<Moment>,
    decimal_separator: &'a [u8],
    out: Vec<u8>,
}

/// One code: `%`, a # that takes the zeros at the front away, digits that only %u uses, and a letter.
struct Code {
    letter: u8,
    is_bare: bool,
    digits: usize,
}

/// `stamp` in `format`; an empty one is %c.
pub fn formatted(stamp: Stamp, format: &[u8], zone: Zone, locale: &Locale) -> Vec<u8> {
    let has_text = (FIRST..=LAST).contains(&stamp.seconds);
    let moment = has_text.then(|| Moment::from_seconds(stamp.seconds + zone.offset_seconds));
    let mut writer = Writer { locale, zone, stamp, moment, decimal_separator: locale.decimal_separator, out: Vec::new() };
    let mut rest = if format.is_empty() { b"%c" } else { format };
    while let Some((&byte, after)) = rest.split_first() {
        if byte != b'%' {
            writer.out.push(byte);
            rest = after;
            continue;
        }
        rest = writer.separator(after).unwrap_or_else(|| writer.code(after));
    }
    writer.out
}

impl Writer<'_> {
    /// %.; and %,; say how %u writes its point, and %; that of the system.
    fn separator<'b>(&mut self, after: &'b [u8]) -> Option<&'b [u8]> {
        let (separator, rest): (&[u8], &[u8]) = match after {
            [b';', rest @ ..] => (self.locale.decimal_separator, rest),
            [b'.', b';', rest @ ..] => (b".", rest),
            [b',', b';', rest @ ..] => (b",", rest),
            _ => return None,
        };
        // What it points to outlives the writer: a constant, or the locale's.
        self.decimal_separator = match separator {
            b"." => b".",
            b"," => b",",
            _ => self.locale.decimal_separator,
        };
        Some(rest)
    }

    /// Writes the code at the front of `after`, what is behind a %, and gives what is left.
    fn code<'b>(&mut self, after: &'b [u8]) -> &'b [u8] {
        let is_bare = after.first() == Some(&b'#');
        let start = usize::from(is_bare);
        let width = after[start..].iter().take_while(|byte| byte.is_ascii_digit() || **byte == b'.').count();
        let digits = after[start..start + width].iter().filter(|byte| byte.is_ascii_digit()).fold(0usize, |all, digit| all.saturating_mul(10).saturating_add(usize::from(digit - b'0')));
        let Some(&letter) = after.get(start + width) else {
            // A lone % at the end is one; with digits and no letter it is nothing (measured).
            if after.is_empty() {
                self.out.push(b'%');
            }
            return &[];
        };
        self.write(Code { letter, is_bare, digits });
        &after[start + width + 1..]
    }

    fn write(&mut self, code: Code) {
        match code.letter {
            b'u' => self.fraction(code.digits),
            b'z' => self.offset(),
            _ => match self.moment {
                Some(moment) => self.of_moment(&moment, code),
                None => self.placeholder(code.letter),
            },
        }
    }

    fn of_moment(&mut self, moment: &Moment, Code { letter, is_bare, .. }: Code) {
        let (locale, date) = (self.locale, moment.date);
        let hour_of_twelve = (moment.hour + 11) % 12 + 1;
        let number = |value: i64, width: usize| padded(value, if is_bare { 1 } else { width });
        let time = [&number(moment.hour, 2)[..], b":", &padded(moment.minute, 2), b":", &padded(moment.second, 2)].concat();
        let (month, day, year) = (number(date.month, 2), number(date.day, 2), padded(date.year.rem_euclid(100), 2));
        let text = match letter {
            b'a' => locale.short_weekdays[moment.weekday as usize].to_vec(),
            b'A' => locale.weekdays[moment.weekday as usize].to_vec(),
            b'b' => locale.short_months[date.month as usize - 1].to_vec(),
            b'B' => locale.months[date.month as usize - 1].to_vec(),
            b'c' => [&time[..], b" ", &month, b"/", &day, b"/", &padded(date.year, 4)].concat(),
            b'd' => day,
            b'H' => number(moment.hour, 2),
            b'I' => number(hour_of_twelve, 2),
            b'j' => number(moment.day_of_year, 3),
            b'm' => month,
            b'M' => number(moment.minute, 2),
            b'p' => if moment.hour < 12 { locale.before_noon } else { locale.after_noon }.to_vec(),
            b'S' => number(moment.second, 2),
            b'U' => number(moment.week(0), 2),
            b'w' => padded(moment.weekday, 1),
            b'W' => number(moment.week(1), 2),
            b'x' if locale.is_day_first => [&day[..], b"/", &month, b"/", &year].concat(),
            b'x' => [&month[..], b"/", &day, b"/", &year].concat(),
            b'X' => time,
            b'y' => number(date.year.rem_euclid(100), 2),
            b'Y' => padded(date.year, 4),
            b'Z' => self.zone.name.to_vec(),
            // %D is nothing, and any other letter itself (measured).
            b'D' => Vec::new(),
            other => alloc::vec![other],
        };
        self.out.extend(text);
    }

    /// What LabVIEW writes for a moment that has no date. Those of %A, %b, %B, %p, %U, %w and %W are not measured.
    fn placeholder(&mut self, letter: u8) {
        let text: &[u8] = match letter {
            b'Y' => b"YYYY",
            b'y' => b"YY",
            b'm' => b"MM",
            b'd' => b"DD",
            b'H' | b'I' | b'M' | b'S' | b'j' | b'U' | b'w' | b'W' => b"00",
            b'X' => b"00:00:00",
            b'x' if self.locale.is_day_first => b"DD/MM/YY",
            b'x' => b"MM/DD/YY",
            b'c' => b"00:00:00 MM/DD/YYYY",
            b'a' | b'A' => b"SWkNm",
            b'b' | b'B' => b"MMM",
            b'Z' => b"###",
            b'p' | b'D' => b"",
            other => {
                self.out.push(other);
                return;
            }
        };
        self.out.extend_from_slice(text);
    }

    /// The fraction's first `digits` digits, cut and not rounded, after the point.
    fn fraction(&mut self, digits: usize) {
        self.out.extend_from_slice(self.decimal_separator);
        let mut left = if self.moment.is_some() { self.stamp.fraction } else { 0 };
        for _ in 0..digits {
            let next = u128::from(left) * 10;
            self.out.push(b'0' + (next >> 64) as u8);
            left = next as u64;
        }
    }

    /// The distance from UTC as hours, minutes and seconds; one behind UTC has a sign (not measured).
    fn offset(&mut self) {
        let offset = self.zone.offset_seconds;
        if offset < 0 {
            self.out.push(b'-');
        }
        let size = offset.abs();
        self.out.extend([&padded(size / 3600, 2)[..], b":", &padded(size / 60 % 60, 2), b":", &padded(size % 60, 2)].concat());
    }
}

/// A whole number, not negative, with zeros at the front up to `width` digits.
fn padded(value: i64, width: usize) -> Vec<u8> {
    let digits = crate::decimal::decimal(value.unsigned_abs());
    let mut text = alloc::vec![b'0'; width.saturating_sub(digits.len())];
    text.extend(digits);
    text
}

/// Get Date/Time String's forms of a date.
const SHORT: i32 = 0;
const LONG: i32 = 1;

/// The date and the time of Get Date/Time String, whose seconds go round as a U32's do (measured).
pub fn date_and_time(stamp: Stamp, form: i32, with_seconds: bool, zone_at: impl Fn(i64) -> i64, locale: &Locale) -> (Vec<u8>, Vec<u8>) {
    let seconds = i64::from(stamp.seconds as u32);
    let of = |format: &[u8]| {
        let zone = Zone { offset_seconds: zone_at(seconds), name: b"" };
        formatted(Stamp { seconds, fraction: 0 }, format, zone, locale)
    };
    let date: &[u8] = match form {
        SHORT => b"%m/%d/%y",
        LONG => b"%A, %B %d, %Y",
        _ => b"%a, %b %d, %Y",
    };
    (of(date), of(if with_seconds { b"%I:%M:%S %p" } else { b"%I:%M %p" }))
}

#[cfg(test)]
mod tests {
    use super::*;

    const SPANISH: Locale = Locale {
        weekdays: [b"domingo", b"lunes", b"martes", "mi\u{e9}rcoles".as_bytes(), b"jueves", b"viernes", "s\u{e1}bado".as_bytes()],
        short_weekdays: [b"dom", b"lun", b"mar", "mi\u{e9}".as_bytes(), b"jue", b"vie", "s\u{e1}b".as_bytes()],
        months: [b"enero", b"febrero", b"marzo", b"abril", b"mayo", b"junio", b"julio", b"agosto", b"septiembre", b"octubre", b"noviembre", b"diciembre"],
        short_months: [b"ene", b"feb", b"mar", b"abr", b"may", b"jun", b"jul", b"ago", b"sep", b"oct", b"nov", b"dic"],
        before_noon: "a.\u{202f}m.".as_bytes(),
        after_noon: "p.\u{202f}m.".as_bytes(),
        is_day_first: true,
        decimal_separator: b",",
    };
    const UTC: Zone = Zone { offset_seconds: 0, name: b"UTC" };

    /// The cases measured, one a line: the seconds, the format and the text, apart by tabulators (scripts of the report).
    const MEASURED: &str = include_str!("../../../../test/fixtures/date-time-texts.tsv");

    #[test]
    fn every_format_gives_what_labview_gives() {
        let wrong: Vec<_> = MEASURED
            .lines()
            .filter_map(|line| {
                let mut parts = line.split('\t');
                let (seconds, format, expected) = (parts.next()?.parse().ok()?, parts.next()?, parts.next()?);
                let text = alloc::string::String::from_utf8(formatted(Stamp::from_seconds(seconds), format.as_bytes(), UTC, &SPANISH)).ok()?;
                (text != expected).then(|| alloc::format!("{seconds} {format}: {text} and not {expected}"))
            })
            .collect();
        assert!(MEASURED.lines().count() > 150 && wrong.is_empty(), "{}", wrong.join("\n"));
    }

    #[test]
    fn the_two_texts_of_get_date_time_string() {
        let of = |seconds: f64, form, with_seconds| date_and_time(Stamp::from_seconds(seconds), form, with_seconds, |_| 0, &SPANISH);
        assert_eq!(of(3_865_932_309.6789, 0, true), (b"07/03/26".to_vec(), "02:05:09 p.\u{202f}m.".as_bytes().to_vec()));
        assert_eq!(of(0.0, 1, false), (b"viernes, enero 01, 1904".to_vec(), "12:00 a.\u{202f}m.".as_bytes().to_vec()));
        assert_eq!(of(-1.0, 2, true), (b"lun, feb 06, 2040".to_vec(), "06:28:15 a.\u{202f}m.".as_bytes().to_vec()));
    }
}
