//! The rows Read Delimited Spreadsheet reads from a file's text (labview-captures/reports/2026-10-28-delimited-spreadsheet.md
//! Q4), as core/runtime/spreadsheet.mjs read them, now on bytes, as a LabVIEW string is: a mark and a maximum count
//! bytes where JavaScript counted UTF-16 units (the same on ASCII; unverified in LabVIEW on other text).

use alloc::vec::Vec;

const CARRIAGE_RETURN: u8 = b'\r';
const LINE_FEED: u8 = b'\n';

/// What a read of rows gives: the rows' text, the mark after the read and whether the end of the file was reached.
#[derive(Debug, PartialEq)]
pub struct RowsRead {
    pub rows: Vec<Vec<u8>>,
    pub mark: usize,
    pub end_of_file: bool,
}

/// The length of the end of line `text` starts with: CR LF is one, as are a lone CR and a lone LF; 0 for none.
fn end_of_line_length(text: &[u8]) -> usize {
    match text {
        [CARRIAGE_RETURN, LINE_FEED, ..] => 2,
        [CARRIAGE_RETURN, ..] | [LINE_FEED, ..] => 1,
        _ => 0,
    }
}

/// The bytes up to the first end of line of `text`, or all of it.
fn line_length(text: &[u8]) -> usize {
    text.iter().position(|&byte| byte == CARRIAGE_RETURN || byte == LINE_FEED).unwrap_or(text.len())
}

/// The lines of `text`, an end of line it ends with dropped first; none for an empty text.
fn all_lines(text: &[u8]) -> Vec<Vec<u8>> {
    if text.is_empty() {
        return Vec::new();
    }
    let mut lines = Vec::new();
    let mut rest = text;
    loop {
        let length = line_length(rest);
        lines.push(rest[..length].to_vec());
        let ending = end_of_line_length(&rest[length..]);
        if ending == 0 {
            return lines;
        }
        rest = &rest[length + ending..];
        if rest.is_empty() {
            return lines;
        }
    }
}

/// The rows from `offset`: all of them when `rows` is negative (`max_characters` is then ignored); otherwise `rows`
/// steps, each reading a whole line, or with `max_characters` up to that many bytes. A step stopped by an end of line
/// consumes it and ends the row; one stopped by the limit leaves the row open for the next step. A step with nothing
/// left to read, or a line the file ends without an end of line, is the end of the file (all measured).
pub fn read_delimited_rows(text: &[u8], rows: i32, offset: i32, max_characters: i32) -> RowsRead {
    let mut position = (offset.max(0) as usize).min(text.len());
    if rows < 0 {
        return RowsRead { rows: all_lines(&text[position..]), mark: text.len(), end_of_file: false };
    }
    let limit = usize::try_from(max_characters).ok().filter(|&limit| limit > 0);
    let mut read = Vec::new();
    let mut open: Option<Vec<u8>> = None;
    let mut end_of_file = false;
    for _ in 0..rows {
        if position >= text.len() {
            end_of_file = true;
            break;
        }
        let until_end = line_length(&text[position..]);
        let length = limit.map_or(until_end, |limit| limit.min(until_end));
        open.get_or_insert_with(Vec::new).extend_from_slice(&text[position..position + length]);
        position += length;
        // A step that fills the limit leaves even an end of line right after it for the next step (measured: rows 1
        // with max 5 on `1,2.5\r\n` marks 5, rows 2 marks 7).
        if limit == Some(length) {
            continue;
        }
        let ending = end_of_line_length(&text[position..]);
        position += ending;
        end_of_file = ending == 0;
        read.push(open.take().unwrap_or_default());
        if end_of_file {
            break;
        }
    }
    read.extend(open);
    RowsRead { rows: read, mark: position, end_of_file }
}

#[cfg(test)]
mod tests {
    use super::*;

    use alloc::string::String;

    fn steps(text: &str, rows: i32, offset: i32, max_characters: i32) -> (Vec<String>, usize, bool) {
        let read = read_delimited_rows(text.as_bytes(), rows, offset, max_characters);
        (read.rows.into_iter().map(|row| String::from_utf8(row).unwrap()).collect(), read.mark, read.end_of_file)
    }

    fn lines(texts: &[&str]) -> Vec<String> {
        texts.iter().map(|&text| String::from(text)).collect()
    }

    // Measured in LabVIEW 2026 Q3 (the report's Q4), as test/core/spreadsheet.test.mjs pinned them in JavaScript.
    #[test]
    fn rows_offset_and_max_characters_give_labviews_rows_and_mark() {
        let small = "1,2.5\r\n3,4\r\n";
        assert_eq!(steps(small, -1, 3, 0), (lines(&[".5", "3,4"]), 12, false));
        assert_eq!(steps(small, 1, 3, 0), (lines(&[".5"]), 7, false));
        assert_eq!(steps(small, -1, 6, 0), (lines(&["", "3,4"]), 12, false));
        assert_eq!(steps(small, 1, 6, 0), (lines(&[""]), 7, false));
        assert_eq!(steps(small, -1, 0, 3), (lines(&["1,2.5", "3,4"]), 12, false), "max is ignored with all rows");
        assert_eq!(steps(small, 1, 0, 3), (lines(&["1,2"]), 3, false));
        assert_eq!(steps(small, 1, 0, 5), (lines(&["1,2.5"]), 5, false));
        assert_eq!(steps(small, 1, 7, 0), (lines(&["3,4"]), 12, false));
        assert_eq!(steps(small, 1, 7, 2), (lines(&["3,"]), 9, false));
        assert_eq!(steps(small, 3, 0, 3), (lines(&["1,2.5", "3,4"]), 10, false));
        assert_eq!(steps(small, 2, 0, 3), (lines(&["1,2.5"]), 7, false));
        assert_eq!(steps(small, 2, 0, 5), (lines(&["1,2.5"]), 7, false));
        assert_eq!(steps(small, 3, 0, 0), (lines(&["1,2.5", "3,4"]), 12, true), "more rows than there are");
        assert_eq!(steps(small, 0, 0, 0), (lines(&[]), 0, false));
        assert_eq!(steps("1,2", 1, 0, 0), (lines(&["1,2"]), 3, true), "a last line with no end of line");
    }

    #[test]
    fn a_long_file_read_by_steps_of_a_limit() {
        let long = "1,2,3,4,5\r\n6,7,8,9,10\r\n11,12\r\n";
        let measured: [(i32, i32, &[&str], usize); 12] = [
            (1, 3, &["1,2"], 3), (1, 5, &["1,2,3"], 5), (1, 8, &["1,2,3,4,"], 8), (1, 20, &["1,2,3,4,5"], 11),
            (2, 3, &["1,2,3,"], 6), (2, 5, &["1,2,3,4,5"], 11), (3, 3, &["1,2,3,4,5"], 9), (3, 5, &["1,2,3,4,5", "6,7,8"], 16),
            (3, 8, &["1,2,3,4,5", "6,7,8,9,"], 19), (4, 5, &["1,2,3,4,5", "6,7,8,9,10"], 21), (4, 8, &["1,2,3,4,5", "6,7,8,9,10"], 23),
            (4, 3, &["1,2,3,4,5"], 11),
        ];
        for (rows, max_characters, expected, mark) in measured {
            assert_eq!(steps(long, rows, 0, max_characters), (lines(expected), mark, false), "{rows} rows, max {max_characters}");
        }
        assert_eq!(steps(long, 4, 0, 0), (lines(&["1,2,3,4,5", "6,7,8,9,10", "11,12"]), 30, true));
        assert_eq!(steps(long, 4, 0, 20), (lines(&["1,2,3,4,5", "6,7,8,9,10", "11,12"]), 30, true));
    }

    #[test]
    fn a_lone_carriage_return_or_line_feed_ends_a_line_too() {
        assert_eq!(steps("a\rb\nc", -1, 0, 0), (lines(&["a", "b", "c"]), 5, false));
        assert_eq!(steps("a\r\n\r\nb", -1, 0, 0), (lines(&["a", "", "b"]), 6, false));
    }
}
