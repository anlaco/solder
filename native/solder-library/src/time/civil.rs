//! A date by the calendar: days since 1904-01-01 to year, month and day and back, in the proleptic Gregorian calendar, with whole numbers only.

const DAYS_IN_400_YEARS: i64 = 146_097;
/// From 0000-03-01, where a year that starts in March has its leap day last, to 1904-01-01.
const DAYS_TO_1904: i64 = 695_361;
pub const SECONDS_IN_A_DAY: i64 = 86_400;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Date {
    pub year: i64,
    /// From 1 to 12.
    pub month: i64,
    pub day: i64,
}

impl Date {
    pub fn from_days(days: i64) -> Self {
        let shifted = days + DAYS_TO_1904;
        let (era, day_of_era) = (shifted.div_euclid(DAYS_IN_400_YEARS), shifted.rem_euclid(DAYS_IN_400_YEARS));
        let year_of_era = (day_of_era - day_of_era / 1460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
        let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
        // March is month 0: 153 days every five months.
        let shifted_month = (5 * day_of_year + 2) / 153;
        let month = if shifted_month < 10 { shifted_month + 3 } else { shifted_month - 9 };
        Self { year: year_of_era + era * 400 + i64::from(month <= 2), month, day: day_of_year - (153 * shifted_month + 2) / 5 + 1 }
    }

    /// The day may be out of its month: the 32nd of July is the 1st of August.
    pub fn to_days(self) -> i64 {
        let year = self.year - i64::from(self.month <= 2);
        let (era, year_of_era) = (year.div_euclid(400), year.rem_euclid(400));
        let day_of_year = (153 * (if self.month > 2 { self.month - 3 } else { self.month + 9 }) + 2) / 5 + self.day - 1;
        era * DAYS_IN_400_YEARS + year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year - DAYS_TO_1904
    }
}

/// A moment by the clock of a place.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Moment {
    pub date: Date,
    pub hour: i64,
    pub minute: i64,
    pub second: i64,
    /// 0 is Sunday.
    pub weekday: i64,
    /// 1 is the 1st of January.
    pub day_of_year: i64,
}

impl Moment {
    /// `seconds` since 1904 by that clock: the offset from UTC is already in.
    pub fn from_seconds(seconds: i64) -> Self {
        /// 1904-01-01 was a Friday.
        const FIRST_WEEKDAY: i64 = 5;
        let (days, left) = (seconds.div_euclid(SECONDS_IN_A_DAY), seconds.rem_euclid(SECONDS_IN_A_DAY));
        let date = Date::from_days(days);
        let new_year = Date { year: date.year, month: 1, day: 1 }.to_days();
        Self { date, hour: left / 3600, minute: left / 60 % 60, second: left % 60, weekday: (days + FIRST_WEEKDAY).rem_euclid(7), day_of_year: days - new_year + 1 }
    }

    /// The week of the year, counted from the first `first_weekday` (0 is Sunday); the days before it are week 0.
    pub fn week(&self, first_weekday: i64) -> i64 {
        (self.day_of_year + 6 - (self.weekday - first_weekday).rem_euclid(7)) / 7
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_day_of_many_years_goes_and_comes_back() {
        let mut expected = Date { year: 1600, month: 1, day: 1 };
        let lengths = |year: i64| [31, if year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) { 29 } else { 28 }, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        let first = expected.to_days();
        for days in first..first + 2 * DAYS_IN_400_YEARS {
            assert_eq!(Date::from_days(days), expected);
            assert_eq!(expected.to_days(), days);
            expected.day += 1;
            if expected.day > lengths(expected.year)[expected.month as usize - 1] {
                expected = if expected.month == 12 { Date { year: expected.year + 1, month: 1, day: 1 } } else { Date { month: expected.month + 1, day: 1, ..expected } };
            }
        }
    }

    #[test]
    fn the_moments_measured() {
        assert_eq!(Date { year: 1904, month: 1, day: 1 }.to_days(), 0);
        let moment = Moment::from_seconds(3_865_932_309);
        assert_eq!((moment.date, moment.hour, moment.minute, moment.second, moment.weekday, moment.day_of_year), (Date { year: 2026, month: 7, day: 3 }, 14, 5, 9, 5, 184));
        for (seconds, sunday, monday) in [(3_850_070_400, 0, 0), (3_850_329_600, 1, 0), (3_850_416_000, 1, 1), (3_818_448_000, 52, 53), (3_755_376_000, 1, 0)] {
            let moment = Moment::from_seconds(seconds);
            assert_eq!((moment.week(0), moment.week(1)), (sunday, monday), "{seconds}");
        }
        assert_eq!(Date { year: 2026, month: 7, day: 32 }.to_days(), Date { year: 2026, month: 8, day: 1 }.to_days());
    }
}
