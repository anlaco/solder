//! The Additional String Functions, the two that search by an expression and the other small ones, as the compiled code calls them (core/compiler/nodes/text-functions.ts, DT-156).
//! The cells of the outputs go first.

use alloc::vec::Vec;

use crate::encodings::Encoding;
use crate::error_out::{has_error, pass_on, pass_warning, raise, source_of, write};
use crate::format_into::codes;
use crate::format::{format_one, parse, Arg, Piece, DEFAULT_REAL};
use crate::match_pattern::{replaced, Pattern};
use crate::memory::{array_elements, block_bytes, new_array, string_array_cells, system_separator, windows_rules, write_block, write_string_array};
use crate::regex::{Regex, CASELESS, MULTILINE, UTF};
use crate::scan::{scan_from_string, Output};
use crate::flattened::holds_nan;
use crate::variant_convert::Lay;
use crate::variant_equal::are_equal;
use crate::variant_type::{parse as parse_type, Reader};
use crate::variant_value::Variant;
use crate::text_functions::{joined, lexical_class, line, split_delimited, split_place, valid_utf8, with_end_of_line, Scanner};

const NOT_FOUND: i32 = -1;

/// Match Pattern: gives offset past match.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn match_pattern(before: u32, matched: u32, after: u32, string: u32, expression: u32, offset: i32) -> i32 {
    let text = unsafe { block_bytes(string) };
    let found = Pattern::new(unsafe { block_bytes(expression) }).find(text, i64::from(offset));
    let (start, end) = found.unwrap_or((text.len(), text.len()));
    unsafe {
        write_block(before, &text[..start]);
        write_block(matched, &text[start..end]);
        write_block(after, &text[end..]);
    }
    if found.is_some() { end as i32 } else { NOT_FOUND }
}

/// Search and Replace Pattern: gives offset past match, in the result.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn replace_pattern(out: u32, string: u32, expression: u32, replacement: u32, offset: i32, every: i32) -> i32 {
    let (result, past) = unsafe { replaced(block_bytes(string), block_bytes(expression), block_bytes(replacement), i64::from(offset), every != 0) };
    unsafe { write_block(out, &result) };
    past as i32
}

/// LabVIEW's error of a PCRE2 fault, as measured: -4600 less the number of a fault of the expression, but for a few that have no number of their own there.
fn regex_error(code: i32) -> i32 {
    const OUT_OF_ORDER: i32 = -4600;
    const FIRST_COMPILE_ERROR: i32 = 100;
    const MATCH_LIMIT: i32 = -47;
    const LAST_WITH_ITS_NUMBER: i32 = 137;
    const UNKNOWN_VERB: i32 = 160;
    match code {
        MATCH_LIMIT => -4701,
        UNKNOWN_VERB => -4643,
        FIRST_COMPILE_ERROR..=LAST_WITH_ITS_NUMBER => OUT_OF_ORDER - (code - FIRST_COMPILE_ERROR),
        _ => OUT_OF_ORDER,
    }
}

/// Match Regular Expression's flags.
const IGNORE_CASE: i32 = 1;
const EACH_LINE: i32 = 2;

/// Match Regular Expression: the `count` submatches go into the cells whose addresses are at `submatches`. Gives offset past match, 0 with an error in (measured).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn match_regex(outputs: *const u32, count: i32, input: u32, expression: u32, offset: i32, flags: i32, incoming: u32, outgoing: u32, function: u32, chain: i32) -> i32 {
    let cells: Vec<u32> = (0..count as usize).map(|index| unsafe { *outputs.add(index) }).collect();
    unsafe {
        cells.iter().for_each(|&cell| write_block(cell, b""));
        if has_error(incoming) {
            pass_on(outgoing, incoming);
            return 0;
        }
        pass_warning(outgoing, incoming);
        // No expression matches nothing, and gives nothing: not even the string (measured).
        if block_bytes(expression).is_empty() {
            return 0;
        }
        let text = block_bytes(input);
        let spans = regex_spans(text, block_bytes(expression), offset, flags);
        if let Err(code) = spans {
            raise(outgoing, code, function, None, chain);
        }
        let Ok(Some(spans)) = spans else {
            write_block(cells[0], text);
            return NOT_FOUND;
        };
        let (start, end) = spans[0].unwrap_or((0, 0));
        let pieces = [Some((0, start)), Some((start, end)), Some((end, text.len()))].into_iter().chain(spans[1..].iter().copied());
        for (&cell, piece) in cells.iter().zip(pieces) {
            write_block(cell, piece.map_or(&[][..], |(start, end)| &text[start..end]));
        }
        end as i32
    }
}

/// The match and its groups. The text is taken as UTF-8 when both it and the expression are, and as bytes otherwise (measured).
fn regex_spans(text: &[u8], expression: &[u8], offset: i32, flags: i32) -> Result<Option<Vec<crate::regex::Span>>, i32> {
    const BAD_OFFSET: i32 = -4600;
    let start = usize::try_from(offset).ok().filter(|&start| start <= text.len());
    let is_utf8 = core::str::from_utf8(text).is_ok_and(|text| text.is_char_boundary(start.unwrap_or(0))) && core::str::from_utf8(expression).is_ok();
    let options = [(flags & IGNORE_CASE != 0, CASELESS), (flags & EACH_LINE != 0, MULTILINE), (is_utf8, UTF)];
    let options = options.iter().filter(|(is_set, _)| *is_set).fold(0, |all, (_, option)| all | option);
    let regex = Regex::new(expression, options).map_err(|fault| regex_error(fault.code))?;
    regex.find(text, start.ok_or(BAD_OFFSET)?).map_err(|fault| regex_error(fault.code))
}

/// Search/Split String: gives offset of match.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn split_string(before: u32, rest: u32, string: u32, sought: u32, offset: i32) -> i32 {
    let text = unsafe { block_bytes(string) };
    let place = split_place(text, unsafe { block_bytes(sought) }, offset);
    let at = place.unwrap_or(text.len());
    unsafe {
        write_block(before, &text[..at]);
        write_block(rest, &text[at..]);
    }
    place.map_or(NOT_FOUND, |place| place as i32)
}

unsafe fn write_joined(out: u32, string: u32, added: &[u8]) {
    unsafe { write_block(out, &[block_bytes(string), added].concat()) };
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn pick_line(out: u32, string: u32, lines: u32, index: i32) {
    unsafe { write_joined(out, string, line(block_bytes(lines), index)) };
}

/// Index String Array: a wrong index adds nothing.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn index_string_array(out: u32, string: u32, strings: u32, index: i32) {
    unsafe {
        let chosen = usize::try_from(index).ok().and_then(|index| string_array_cells(strings).nth(index));
        write_joined(out, string, chosen.map_or(&[], |cell| block_bytes(cell)));
    }
}

/// Match First String: gives the place of the first element the string starts with.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn match_first_string(out: u32, string: u32, strings: u32) -> i32 {
    let text = unsafe { block_bytes(string) };
    let found = unsafe { string_array_cells(strings) }.enumerate().find_map(|(index, cell)| Some((index as i32, text.strip_prefix(unsafe { block_bytes(cell) })?)));
    let (index, rest) = found.unwrap_or((NOT_FOUND, text));
    unsafe { write_block(out, rest) };
    index
}

/// Match True/False String: whether it starts with the true string; the false string is tried after it.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn match_true_false(out: u32, string: u32, yes: u32, no: u32) -> i32 {
    unsafe {
        let text = block_bytes(string);
        let after_yes = text.strip_prefix(block_bytes(yes));
        write_block(out, after_yes.or(text.strip_prefix(block_bytes(no))).unwrap_or(text));
        i32::from(after_yes.is_some())
    }
}

/// The separator as the numbers of a text have it, in one byte.
fn separator_byte() -> u8 {
    u8::try_from(system_separator()).unwrap_or(b'.')
}

/// Scan String For Tokens: gives offset past token, and its index into `index`. No `delimiters` cell (0) is the usual ones.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn scan_token(token: u32, index: *mut i32, string: u32, offset: i32, operators: u32, delimiters: u32, allows_empty: i32) -> i32 {
    // The two that LabVIEW does not name, the vertical tabulator and the form feed, are too (measured).
    const USUAL: [&[u8]; 6] = [b" ", b"\t", b"\r", b"\n", b"\x0b", b"\x0c"];
    unsafe {
        let list = |cell: u32| string_array_cells(cell).map(|cell| block_bytes(cell)).collect::<Vec<&[u8]>>();
        let scanner = Scanner {
            operators: list(operators),
            delimiters: if delimiters == 0 { USUAL.to_vec() } else { list(delimiters) },
            allows_empty: allows_empty != 0,
            decimal_separator: separator_byte(),
        };
        let text = block_bytes(string);
        let found = scanner.token(text, offset);
        write_block(token, &text[found.start..found.end]);
        *index = found.index;
        found.past
    }
}

/// Delimited String to 1D String Array.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn split_delimited_string(out: u32, string: u32, delimiter: u32) {
    unsafe { write_string_array(out, split_delimited(block_bytes(string), block_bytes(delimiter)).into_iter()) };
}

/// 1D String Array to Delimited String.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn join_delimited_string(out: u32, strings: u32, delimiter: u32) {
    unsafe { write_block(out, &joined(string_array_cells(strings).map(|cell| block_bytes(cell)), block_bytes(delimiter))) };
}

/// Normalize End Of Line: to the ending of the item, that of the system for the first two.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn normalize_end_of_line(out: u32, string: u32, ending: i32) {
    const UNIX: i32 = 2;
    const MACINTOSH: i32 = 3;
    let ending: &[u8] = match ending {
        UNIX => b"\n",
        MACINTOSH => b"\r",
        native if native < UNIX && !windows_rules() => b"\n",
        _ => b"\r\n",
    };
    unsafe { write_block(out, &with_end_of_line(block_bytes(string), ending)) };
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn string_to_bytes(out: u32, string: u32) {
    unsafe {
        let text = block_bytes(string);
        let start = new_array(out, &[text.len()], 1, false);
        core::ptr::copy_nonoverlapping(text.as_ptr(), start as *mut u8, text.len());
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn bytes_to_string(out: u32, bytes: u32) {
    unsafe {
        let (start, sizes) = array_elements(bytes, 1);
        let text = if sizes[0] == 0 { Vec::new() } else { core::slice::from_raw_parts(start as *const u8, sizes[0]).to_vec() };
        write_block(out, &text);
    }
}

/// The error of an encoding there is not, and of a character that the encoding asked for does not have (measured).
const NO_ENCODING: i32 = 1;
const NOT_IN_ENCODING: i32 = 1396;

/// System String to UTF-8 String, and back with `to_system`: Solder's strings are UTF-8 on every system, so with the system's encoding both only take out what is not.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn convert_encoding(out: u32, string: u32, encoding: i32, to_system: i32, incoming: u32, outgoing: u32, chain: i32) {
    unsafe {
        if has_error(incoming) {
            write_block(out, b"");
            pass_on(outgoing, incoming);
            return;
        }
        let text = block_bytes(string);
        let converted = match Encoding::numbered(encoding) {
            None => Err(NO_ENCODING),
            Some(Encoding::Utf8) => Ok(valid_utf8(text)),
            Some(own) if to_system != 0 => own.encode(&valid_utf8(text)).ok_or(NOT_IN_ENCODING),
            Some(own) => Ok(own.decode(text)),
        };
        write_block(out, converted.as_deref().unwrap_or(b""));
        match converted {
            Ok(_) => pass_warning(outgoing, incoming),
            Err(code) => {
                let function: &[u8] = if to_system != 0 { b"UTF-8 to Text" } else { b"Text to UTF-8" };
                write(outgoing, true, code, &source_of(function, None, chain));
            }
        }
    }
}

/// Create NI GUID: 128 bits of the generator of random numbers, in LabVIEW's form. Its own are of the time and the machine (version 1); these say nothing of either (version 4).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn create_guid(out: u32, one: f64, two: f64, three: f64, four: f64) {
    const DIGITS: &[u8; 16] = b"0123456789ABCDEF";
    let mut bytes = [0u8; 16];
    for (word, random) in bytes.chunks_exact_mut(4).zip([one, two, three, four]) {
        word.copy_from_slice(&((random * 4_294_967_296.0) as u32).to_be_bytes());
    }
    bytes[6] = bytes[6] & 0x0f | 0x40;
    bytes[8] = bytes[8] & 0x3f | 0x80;
    let mut text = Vec::new();
    for (index, byte) in bytes.iter().enumerate() {
        if matches!(index, 4 | 6 | 8 | 10) {
            text.push(b'-');
        }
        text.extend([DIGITS[usize::from(byte >> 4)], DIGITS[usize::from(byte & 15)]]);
    }
    unsafe { write_block(out, &text) };
}

/// Lexical Class and Printable? of a string: its first byte says, and an empty one is a control character (measured).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn string_class(string: u32) -> i32 {
    lexical_class(unsafe { block_bytes(string) }.first().copied().unwrap_or(0))
}

/// Lexical Class of a number, as the byte it is.
#[unsafe(no_mangle)]
pub extern "C" fn byte_class(byte: i32) -> i32 {
    lexical_class(byte as u8)
}

/// Printable?: from the space to ~ (measured).
#[unsafe(no_mangle)]
pub extern "C" fn byte_is_printable(byte: i32) -> i32 {
    i32::from(matches!(byte as u8, b' '..=b'~'))
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn string_is_printable(string: u32) -> i32 {
    byte_is_printable(i32::from(unsafe { block_bytes(string) }.first().copied().unwrap_or(0)))
}

/// `string` with `added` after it.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn append_string(out: u32, string: u32, added: u32) {
    unsafe { write_joined(out, string, block_bytes(added)) };
}

/// Is Value Changed: whether the flat value of `now` is not Equal? to that of `last`, which it then replaces. `is_known` says whether there was one before.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn value_changed(last: u32, is_known: *mut i32, now: u32, type_cell: u32) -> i32 {
    unsafe {
        let (type_bytes, value) = (block_bytes(type_cell), block_bytes(now));
        // Equal? of two variants takes a NaN for the same as another, and this function does not (measured).
        let has_nan = parse_type(type_bytes).is_some_and(|of| holds_nan(&of, &mut Reader::new(value), Lay::Wide));
        let is_same = *is_known != 0 && !has_nan && are_equal(&Variant::new(type_bytes, block_bytes(last)), &Variant::new(type_bytes, value));
        *is_known = 1;
        write_block(last, value);
        i32::from(!is_same)
    }
}

fn separator(buffer: &mut [u8; 4]) -> &[u8] {
    system_separator().encode_utf8(buffer).as_bytes()
}

/// A \n written in Format Value's format is a line feed (measured).
fn with_line_ends(literal: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(literal.len());
    let mut rest = literal;
    while let Some((&byte, after)) = rest.split_first() {
        rest = after.strip_prefix(b"n").filter(|_| byte == b'\\').unwrap_or(after);
        out.push(if byte == b'\\' && after.starts_with(b"n") { b'\n' } else { byte });
    }
    out
}

/// Format Value: `string` and then the value in the format, whose first specifier takes it. What Format Into String would refuse goes as %f (measured).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn format_value(out: u32, string: u32, format: u32, value: f64) {
    let mut buffer = [0; 4];
    let mut decimal = separator(&mut buffer).to_vec();
    let format = unsafe { block_bytes(format) };
    let mut text = unsafe { block_bytes(string) }.to_vec();
    let mut is_taken = false;
    for piece in parse(if format.is_empty() { b"%g" } else { format }) {
        match piece {
            Piece::Literal(literal) => text.extend(with_line_ends(&literal)),
            Piece::DecimalSeparator(byte) => decimal = alloc::vec![byte],
            Piece::Specifier(specifier) if !is_taken => {
                is_taken = true;
                let real = crate::format::Specifier { conversion: DEFAULT_REAL.conversion, ..specifier.clone() };
                text.extend(format_one(&specifier, Arg::Real(value), &decimal).or_else(|_| format_one(&real, Arg::Real(value), &decimal)).unwrap_or_default());
            }
            Piece::Specifier(specifier) => {
                // Any other is left as it was written.
                text.push(b'%');
                text.extend_from_slice(specifier.flags);
                text.extend_from_slice(specifier.conversion);
            }
        }
    }
    unsafe { write_block(out, &text) };
}

/// Scan Value: the number at the front of the string, or `default` with the whole of it when there is none.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn scan_value(out: u32, string: u32, format: u32, default: f64) -> f64 {
    let mut buffer = [0; 4];
    let (text, format) = unsafe { (block_bytes(string), block_bytes(format)) };
    let read = |format: &[u8], buffer: &mut [u8; 4]| {
        let scanned = scan_from_string(text, format, 0, &[Output::Real(default)], separator(buffer));
        (scanned.values.first().copied(), scanned.position, scanned.error.map(|error| error.code))
    };
    let mut scanned = read(if format.is_empty() { b"%f" } else { format }, &mut buffer);
    // A format that is not a number's is taken as %f (measured).
    if matches!(scanned.2, Some(codes::TYPE_MISMATCH | codes::UNKNOWN_SPECIFIER)) {
        scanned = read(b"%f", &mut buffer);
    }
    let (value, position, error) = scanned;
    let is_read = error.is_none();
    unsafe { write_block(out, if is_read { &text[position..] } else { text }) };
    match value {
        Some(Output::Real(value)) if is_read => value,
        _ => default,
    }
}
