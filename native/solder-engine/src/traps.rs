//! A trap in the words V8 gives it (DT-114 §6), so a Run fails with the same text on both engines.

use wasmtime::{Error, Trap};

/// The class of JavaScript error V8 throws for a trap, and its message.
pub struct TrapText {
    pub range_error: bool,
    pub message: &'static str,
}

/// V8's text for `error` when it is a trap of WebAssembly, or `None`. wasmtime has one code for dividing and for
/// taking the remainder by zero, so both read "divide by zero" (V8 says "remainder by zero" for the second).
pub fn v8_trap_text(error: &Error) -> Option<TrapText> {
    let trap = error.downcast_ref::<Trap>()?;
    let runtime = |message| Some(TrapText { range_error: false, message });
    match trap {
        Trap::StackOverflow => Some(TrapText { range_error: true, message: "Maximum call stack size exceeded" }),
        Trap::MemoryOutOfBounds => runtime("memory access out of bounds"),
        Trap::HeapMisaligned => runtime("operation does not support unaligned accesses"),
        Trap::TableOutOfBounds => runtime("table index is out of bounds"),
        Trap::IndirectCallToNull | Trap::BadSignature => runtime("null function or function signature mismatch"),
        Trap::IntegerOverflow => runtime("divide result unrepresentable"),
        Trap::IntegerDivisionByZero => runtime("divide by zero"),
        Trap::BadConversionToInteger => runtime("float unrepresentable in integer range"),
        Trap::UnreachableCodeReached => runtime("unreachable"),
        Trap::Interrupt => runtime("the Run was ended by Abort"),
        _ => None,
    }
}
