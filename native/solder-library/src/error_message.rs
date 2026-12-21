//! The message of an error (DT-043 §5, DT-141), composed inside the module as core/runtime/error-codes.mjs `mensaje`
//! composes it for the editor: "No Error" with no error and no code; otherwise a first line "Error N occurred at
//! <source>" ("Warning N ..." with status FALSE, "an unidentified location" with no source), then "Possible reason(s):"
//! and each reason as "LabVIEW: (Hex 0x...) text", separated by a line of "=", or, for a code with no text, a paragraph
//! that says so; then the detail the source carries after "<APPEND>". The layout is LabVIEW's, measured in 2026 Q3
//! (docs/reference/labview-errors.md §4 and §6); the texts are Solder's own (error_texts.rs, generated).

use alloc::vec::Vec;

use crate::decimal::{decimal, in_radix};
use crate::error_texts::ERROR_TEXTS;

/// Where a source's detail starts, as LabVIEW marks it.
const APPEND_MARK: &[u8] = b"<APPEND>";
/// The line between two reasons: as many "=" as LabVIEW's (measured).
const REASON_SEPARATOR: &[u8] = b"==========================";
/// The digits of the hexadecimal code in the paragraph of a code with no text.
const UNDEFINED_HEX_DIGITS: usize = 8;
const PARAGRAPH_BREAK: &[u8] = b"\n\n";

/// The message of the error `status`, `code`, `source`, as the Simple Error Handler gives it.
pub fn error_message(status: bool, code: i32, source: &[u8]) -> Vec<u8> {
    if !status && code == 0 {
        return b"No Error".to_vec();
    }
    let (origin, detail) = split_source(source);
    let mut parts: Vec<Vec<u8>> = Vec::new();
    parts.push(first_line(status, code, origin));
    match reasons_of(code) {
        Some(reasons) => {
            parts.push(b"Possible reason(s):".to_vec());
            parts.push(joined_reasons(code, reasons));
        }
        None => parts.push(undefined_paragraph(code)),
    }
    if !detail.is_empty() {
        parts.push(detail.to_vec());
    }
    parts.join(PARAGRAPH_BREAK)
}

/// The source before "<APPEND>" and the detail after it, without the line break that starts the detail.
fn split_source(source: &[u8]) -> (&[u8], &[u8]) {
    let Some(mark) = source.windows(APPEND_MARK.len()).position(|window| window == APPEND_MARK) else {
        return (source, &[]);
    };
    let after = &source[mark + APPEND_MARK.len()..];
    let detail = after.strip_prefix(b"\r\n").or_else(|| after.strip_prefix(b"\n")).unwrap_or(after);
    (&source[..mark], detail)
}

/// "Error 7 occurred at ...", "Warning 7 occurred at ...".
fn first_line(status: bool, code: i32, origin: &[u8]) -> Vec<u8> {
    let mut line = if status { b"Error ".to_vec() } else { b"Warning ".to_vec() };
    line.extend(signed_decimal(code));
    line.extend_from_slice(b" occurred at ");
    line.extend_from_slice(if origin.is_empty() { b"an unidentified location" } else { origin });
    line
}

fn reasons_of(code: i32) -> Option<&'static [&'static str]> {
    ERROR_TEXTS.iter().find(|(known, _)| *known == code).map(|(_, reasons)| *reasons)
}

/// Each reason as "LabVIEW: (Hex 0x7) text", separated by a line of "=".
fn joined_reasons(code: i32, reasons: &[&str]) -> Vec<u8> {
    let mut separator = b"\n".to_vec();
    separator.extend_from_slice(REASON_SEPARATOR);
    separator.push(b'\n');
    let lines: Vec<Vec<u8>> = reasons
        .iter()
        .map(|reason| {
            let mut line = b"LabVIEW: (Hex ".to_vec();
            line.extend(hex(code, 0));
            line.extend_from_slice(b") ");
            line.extend_from_slice(reason.as_bytes());
            line
        })
        .collect();
    lines.join(separator.as_slice())
}

/// The paragraph of a code with no text, which names it in decimal and in 8 hexadecimal digits.
fn undefined_paragraph(code: i32) -> Vec<u8> {
    let mut paragraph = b"This error code has no description. That happens when nobody wrote one for it, or when a number that is not an error code was wired to an error code input. It can also be a code from something outside the program, such as the operating system or a third-party component: searching the Web for the number (".to_vec();
    paragraph.extend(signed_decimal(code));
    paragraph.extend_from_slice(b") or its hexadecimal form (");
    paragraph.extend(hex(code, UNDEFINED_HEX_DIGITS));
    paragraph.extend_from_slice(b") may help.");
    paragraph
}

/// "0x" and the code as an unsigned 32-bit number in capital hexadecimal, padded with zeros to `digits`.
fn hex(code: i32, digits: usize) -> Vec<u8> {
    let number = in_radix(u64::from(code as u32), 16).to_ascii_uppercase();
    let mut text = b"0x".to_vec();
    text.extend(core::iter::repeat_n(b'0', digits.saturating_sub(number.len())));
    text.extend(number);
    text
}

fn signed_decimal(code: i32) -> Vec<u8> {
    let mut text = if code < 0 { b"-".to_vec() } else { Vec::new() };
    text.extend(decimal(u64::from(code.unsigned_abs())));
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text(bytes: Vec<u8>) -> alloc::string::String {
        alloc::string::String::from_utf8(bytes).unwrap()
    }

    #[test]
    fn no_error_and_no_code_is_no_error() {
        assert_eq!(text(error_message(false, 0, b"anything")), "No Error");
    }

    #[test]
    fn a_defined_code_gives_its_reasons_with_its_hex() {
        let message = text(error_message(true, 7, b"Open File"));
        assert!(message.starts_with("Error 7 occurred at Open File\n\nPossible reason(s):\n\nLabVIEW: (Hex 0x7) "));
    }

    #[test]
    fn two_reasons_are_separated_by_a_line_of_equals() {
        let message = text(error_message(true, 2, b""));
        assert!(message.contains("operation.\n==========================\nLabVIEW: (Hex 0x2) The operating"));
        assert!(message.starts_with("Error 2 occurred at an unidentified location"));
    }

    #[test]
    fn a_warning_an_undefined_negative_code_and_a_detail() {
        let message = text(error_message(false, -1, b"Here<APPEND>\nThe detail"));
        assert!(message.starts_with("Warning -1 occurred at Here\n\nThis error code has no description."));
        assert!(message.contains("number (-1) or its hexadecimal form (0xFFFFFFFF) may help.\n\nThe detail"));
    }
}
