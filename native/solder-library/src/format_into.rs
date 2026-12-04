//! Format Into String, as core/runtime/format-string.mjs did it (measured in LabVIEW 2026 Q3,
//! labview-captures/format-scan/, spec/04 Rule 21j), and what it shares with Scan From String: which row each
//! specifier takes, and the format an empty format string stands for. format_exports.rs reads the rows from the
//! module's memory.

use alloc::vec::Vec;

use crate::format::{Arg, FormatError, Piece, Specifier, format_one, parse};

/// LabVIEW's error codes for format strings (Help ▸ Explain Error).
pub mod codes {
    /// A specifier does not fit the type of its argument.
    pub const TYPE_MISMATCH: i32 = 81;
    /// A specifier is not one the engine knows.
    pub const UNKNOWN_SPECIFIER: i32 = 82;
    /// More arguments than specifiers.
    pub const TOO_FEW_SPECIFIERS: i32 = 83;
    /// More specifiers than arguments.
    pub const TOO_MANY_SPECIFIERS: i32 = 84;
    /// The input does not hold what the format asks for.
    pub const SCAN_FAILED: i32 = 85;
}

/// An error of a format function: its code and the row it is about (1-based), when it is about one.
#[derive(Debug, PartialEq, Clone, Copy)]
pub struct RowError {
    pub code: i32,
    pub arg: Option<usize>,
}

/// What a row holds, for the format an empty format string stands for.
#[derive(Clone, Copy, PartialEq)]
pub enum RowKind {
    Real,
    Integer,
    Other,
}

/// The pieces of `format`, or for an empty one each row's default format, %f, %d or %s by kind, joined by one space
/// (measured).
pub fn pieces_for<'a>(format: &'a [u8], rows: &[RowKind]) -> Vec<Piece<'a>> {
    if !format.is_empty() {
        return parse(format);
    }
    let mut pieces = Vec::new();
    for (index, kind) in rows.iter().enumerate() {
        if index > 0 {
            pieces.push(Piece::Literal(b" ".to_vec()));
        }
        let conversion: &'static [u8] = match kind {
            RowKind::Real => b"f",
            RowKind::Integer => b"d",
            RowKind::Other => b"s",
        };
        pieces.push(Piece::Specifier(Specifier { conversion, set: None, flags: b"", width: None, precision: None, position: None }));
    }
    pieces
}

/// Which row each specifier takes, positional (`%2$d`) or in order, or the count error LabVIEW gives when they do not
/// match: fewer specifiers than rows is 83, more is 84. The rows count whether wired or not (measured on Scan From
/// String). A position of 0 names no row: JavaScript stopped the Run there, and this traps it.
pub fn assign_rows(pieces: &[Piece], row_count: usize) -> Result<Vec<usize>, i32> {
    let mut next = 0;
    let mut rows = Vec::new();
    for piece in pieces {
        if let Piece::Specifier(specifier) = piece {
            rows.push(match specifier.position {
                Some(0) => trap(),
                Some(position) => position - 1,
                None => {
                    next += 1;
                    next - 1
                }
            });
        }
    }
    if rows.iter().any(|&row| row >= row_count) {
        return Err(codes::TOO_MANY_SPECIFIERS);
    }
    let mut used: Vec<usize> = rows.clone();
    used.sort_unstable();
    used.dedup();
    if used.len() < row_count {
        return Err(codes::TOO_FEW_SPECIFIERS);
    }
    Ok(rows)
}

/// Stops the Run, as a trap of the module does: what JavaScript threw on (a time format, a position of 0).
pub fn trap() -> ! {
    #[cfg(target_arch = "wasm32")]
    core::arch::wasm32::unreachable();
    #[cfg(not(target_arch = "wasm32"))]
    panic!("the Run traps here");
}

/// Format Into String: `initial` followed by `format` applied to `args`, the point written as `separator` until a
/// `%;` code changes it. On an error the text is empty (measured: even `initial` is dropped).
pub fn format_into_string(format: &[u8], initial: &[u8], args: &[Arg], kinds: &[RowKind], separator: &[u8]) -> Result<Vec<u8>, RowError> {
    let pieces = pieces_for(format, kinds);
    let rows = assign_rows(&pieces, args.len()).map_err(|code| RowError { code, arg: None })?;
    let mut text = initial.to_vec();
    let mut decimal: &[u8] = separator;
    let mut specifier_index = 0;
    for piece in &pieces {
        match piece {
            Piece::Literal(literal) => text.extend_from_slice(literal),
            Piece::DecimalSeparator(code) => decimal = core::slice::from_ref(code),
            Piece::Specifier(specifier) => {
                let row = rows[specifier_index];
                specifier_index += 1;
                match format_one(specifier, args[row], decimal) {
                    Ok(formatted) => text.extend(formatted),
                    Err(FormatError::NotDone) => trap(),
                    Err(FormatError::TypeMismatch) => return Err(RowError { code: codes::TYPE_MISMATCH, arg: Some(row + 1) }),
                    Err(FormatError::UnknownSpecifier) => return Err(RowError { code: codes::UNKNOWN_SPECIFIER, arg: Some(row + 1) }),
                }
            }
        }
    }
    Ok(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn formatted(format: &str, args: &[Arg]) -> Result<alloc::string::String, RowError> {
        let kinds: Vec<RowKind> = args.iter().map(|arg| match arg {
            Arg::Real(_) => RowKind::Real,
            Arg::Integer { .. } => RowKind::Integer,
            _ => RowKind::Other,
        }).collect();
        format_into_string(format.as_bytes(), b"> ", args, &kinds, b",").map(|bytes| alloc::string::String::from_utf8(bytes).unwrap())
    }

    #[test]
    fn formats_rows_in_order_or_by_position() {
        let int = |value| Arg::Integer { value, bits: 32, signed: true };
        assert_eq!(formatted("%d+%d", &[int(1), int(2)]).unwrap(), "> 1+2");
        assert_eq!(formatted("%2$d %1$d", &[int(1), int(2)]).unwrap(), "> 2 1");
        assert_eq!(formatted("", &[Arg::Real(1.5), int(7), Arg::Text(b"x")]).unwrap(), "> 1,500000 7 x", "the system's separator");
        assert_eq!(formatted("%.;%.1f", &[Arg::Real(1.5)]).unwrap(), "> 1.5");
    }

    #[test]
    fn gives_the_count_and_type_errors_with_their_row() {
        assert_eq!(formatted("%d", &[Arg::Real(1.0), Arg::Real(2.0)]), Err(RowError { code: codes::TOO_FEW_SPECIFIERS, arg: None }));
        assert_eq!(formatted("%d %d", &[Arg::Real(1.0)]), Err(RowError { code: codes::TOO_MANY_SPECIFIERS, arg: None }));
        assert_eq!(formatted("%d %s", &[Arg::Real(1.0), Arg::Real(2.0)]), Err(RowError { code: codes::TYPE_MISMATCH, arg: Some(2) }));
        assert_eq!(formatted("%q", &[Arg::Real(1.0)]), Err(RowError { code: codes::UNKNOWN_SPECIFIER, arg: Some(1) }));
    }
}
