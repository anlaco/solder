//! The message of an error (DT-043 §5, DT-141), composed inside the module as core/runtime/error-codes.mjs `mensaje`
//! composes it for the editor: "No Error" with no error and no code; otherwise a first line "Error N occurred at
//! <source>" ("Warning N ..." with status FALSE, "an unidentified location" with no source), then "Possible reason(s):"
//! and each reason as "LabVIEW: (Hex 0x...) text", separated by a line of "=", or, for a code with no text, a paragraph
//! that says so; then the detail the source carries after "<APPEND>" (or, instead of the reasons, the one it carries after "<ERR>"). The layout is LabVIEW's, measured in 2026 Q3
//! (docs/reference/labview-errors.md §4 and §6); the texts are Solder's own (error_texts.rs, generated).

use alloc::vec::Vec;

use crate::decimal::{decimal, in_radix};
use crate::error_texts::ERROR_TEXTS;

/// Where a source's detail starts, as LabVIEW marks it.
const APPEND_MARK: &[u8] = b"<APPEND>";
/// Where the reason of an error that carries its own starts.
const REASON_MARK: &[u8] = b"<ERR>";
/// The line between two reasons: as many "=" as LabVIEW's (measured).
const REASON_SEPARATOR: &[u8] = b"==========================";
/// The digits of the hexadecimal code in the paragraph of a code with no text.
const UNDEFINED_HEX_DIGITS: usize = 8;
const PARAGRAPH_BREAK: &[u8] = b"\n\n";

/// What parts a user's description of a code from the known reason of the same code (measured).
const USER_SEPARATOR: &[u8] = b"\n---\n";

/// The descriptions somebody gives to codes, in pairs of a code and its text: the first of a code counts (measured).
pub struct UserCodes<'a> {
    pub codes: &'a [i32],
    pub descriptions: Vec<&'a [u8]>,
}

impl UserCodes<'_> {
    pub const NONE: UserCodes<'static> = UserCodes { codes: &[], descriptions: Vec::new() };

    /// The text of `code`, empty when it is in the list with none.
    fn text_of(&self, code: i32) -> Option<&[u8]> {
        let place = self.codes.iter().position(|known| *known == code)?;
        Some(self.descriptions.get(place).copied().unwrap_or(b""))
    }
}

/// The message of the error `status`, `code`, `source`, as the Simple Error Handler gives it.
pub fn error_message(status: bool, code: i32, source: &[u8]) -> Vec<u8> {
    message_with(status, code, source, &UserCodes::NONE)
}

/// The same, as the General Error Handler gives it: with the user's own codes.
pub fn message_with(status: bool, code: i32, source: &[u8], user: &UserCodes) -> Vec<u8> {
    if !status && code == 0 {
        return b"No Error".to_vec();
    }
    let Source { origin, reason, detail } = Source::of(source);
    let known = reasons_of(code).map(|reasons| joined_reasons(code, reasons));
    let first = first_line(status, code, origin);
    let reasons: Vec<&[u8]> = [reason, known.as_deref(), user.text_of(code)].into_iter().flatten().collect();
    // A code nobody describes: what the source carries after its mark is left out (measured).
    if reasons.is_empty() {
        return [first, undefined_paragraph(code)].join(PARAGRAPH_BREAK);
    }
    let mut message = [first, b"Possible reason(s):".to_vec()].join(PARAGRAPH_BREAK);
    let text = if reason.is_some() { reasons[0].to_vec() } else { reasons.join(USER_SEPARATOR) };
    if !text.is_empty() {
        message.extend_from_slice(PARAGRAPH_BREAK);
        message.extend(text);
    }
    if let Some(detail) = detail {
        message.push(b'\n');
        message.extend_from_slice(detail);
    }
    message
}

/// An error's source taken apart by the marks LabVIEW writes in it: where it was, the reason that goes with it after
/// "<ERR>", which counts before any known one, and the detail after "<APPEND>".
struct Source<'a> {
    origin: &'a [u8],
    reason: Option<&'a [u8]>,
    detail: Option<&'a [u8]>,
}

impl<'a> Source<'a> {
    fn of(source: &'a [u8]) -> Source<'a> {
        if let Some((origin, reason)) = parted(source, REASON_MARK) {
            let reason = reason.strip_prefix(b"\r\n").or_else(|| reason.strip_prefix(b"\n")).unwrap_or(reason);
            return Source { origin, reason: Some(reason), detail: None };
        }
        match parted(source, APPEND_MARK) {
            Some((origin, detail)) => Source { origin, reason: None, detail: Some(detail) },
            None => Source { origin: source, reason: None, detail: None },
        }
    }
}

/// Where a source says the error was: what is before its first mark.
pub fn origin_of(source: &[u8]) -> &[u8] {
    Source::of(source).origin
}

/// What is before and after the first `mark` in `text`, in capitals or not (LabVIEW writes both, measured).
fn parted<'a>(text: &'a [u8], mark: &[u8]) -> Option<(&'a [u8], &'a [u8])> {
    let at = text.windows(mark.len()).position(|window| window.eq_ignore_ascii_case(mark))?;
    Some((&text[..at], &text[at + mark.len()..]))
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
        assert!(message.ends_with("number (-1) or its hexadecimal form (0xFFFFFFFF) may help."), "with no detail, as LabVIEW's");
        assert!(text(error_message(true, 7, b"Here<APPEND>\nThe detail")).ends_with("\n\nThe detail"));
        assert!(text(error_message(true, 7, b"Here<APPEND>The detail")).ends_with(".\nThe detail"));
    }

    #[test]
    fn a_source_carries_its_own_reason_and_the_user_describes_codes() {
        assert_eq!(text(error_message(true, 5000, b"<ERR>\nmy text")), "Error 5000 occurred at an unidentified location\n\nPossible reason(s):\n\nmy text");
        let user = UserCodes { codes: &[5000, 7, 5000, 9999], descriptions: alloc::vec![b"first".as_slice(), b"my seven", b"second"] };
        assert_eq!(text(message_with(true, 5000, b"S<APPEND>det", &user)), "Error 5000 occurred at S\n\nPossible reason(s):\n\nfirst\ndet");
        assert_eq!(text(message_with(true, 9999, b"S", &user)), "Error 9999 occurred at S\n\nPossible reason(s):");
        assert!(text(message_with(true, 7, b"S", &user)).ends_with("\n---\nmy seven"));
    }
}
