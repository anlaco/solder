//! Regular expressions, by PCRE2 (../pcre2/, DT-156), on bytes.

use alloc::vec::Vec;
use core::ffi::c_void;
use core::ptr::null_mut;

unsafe extern "C" {
    fn pcre2_compile_8(pattern: *const u8, length: usize, options: u32, error: *mut i32, error_offset: *mut usize, context: *mut c_void) -> *mut c_void;
    fn pcre2_code_free_8(code: *mut c_void);
    fn pcre2_match_data_create_from_pattern_8(code: *const c_void, context: *mut c_void) -> *mut c_void;
    fn pcre2_match_data_free_8(data: *mut c_void);
    fn pcre2_match_8(code: *const c_void, subject: *const u8, length: usize, start: usize, options: u32, data: *mut c_void, context: *mut c_void) -> i32;
    fn pcre2_get_ovector_pointer_8(data: *mut c_void) -> *const usize;
    fn pcre2_get_ovector_count_8(data: *mut c_void) -> u32;
}

pub const CASELESS: u32 = 0x0000_0008;
pub const MULTILINE: u32 = 0x0000_0400;
pub const UTF: u32 = 0x0008_0000;
const NO_MATCH: i32 = -1;
/// The offset of a group that took no part in the match.
const UNSET: usize = usize::MAX;

/// Why an expression or a match failed: PCRE2's own code, and where in the expression.
#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub struct Fault {
    pub code: i32,
    pub offset: usize,
}

/// Where a group is in the subject, or none when it took no part.
pub type Span = Option<(usize, usize)>;

pub struct Regex {
    code: *mut c_void,
}

impl Regex {
    pub fn new(pattern: &[u8], options: u32) -> Result<Self, Fault> {
        let mut fault = Fault { code: 0, offset: 0 };
        let code = unsafe { pcre2_compile_8(pattern.as_ptr(), pattern.len(), options, &mut fault.code, &mut fault.offset, null_mut()) };
        if code.is_null() { Err(fault) } else { Ok(Self { code }) }
    }

    /// The first match from `start` on: the whole of it and each group, or none.
    pub fn find(&self, subject: &[u8], start: usize) -> Result<Option<Vec<Span>>, Fault> {
        // PCRE2 takes no empty slice's dangling address, though it never reads it.
        let bytes = if subject.is_empty() { c"".as_ptr().cast() } else { subject.as_ptr() };
        unsafe {
            let data = pcre2_match_data_create_from_pattern_8(self.code, null_mut());
            let found = pcre2_match_8(self.code, bytes, subject.len(), start, 0, data, null_mut());
            let spans = (found >= 0).then(|| {
                let offsets = core::slice::from_raw_parts(pcre2_get_ovector_pointer_8(data), 2 * pcre2_get_ovector_count_8(data) as usize);
                offsets.chunks_exact(2).map(|pair| (pair[0] != UNSET).then_some((pair[0], pair[1]))).collect()
            });
            pcre2_match_data_free_8(data);
            if found < NO_MATCH { Err(Fault { code: found, offset: 0 }) } else { Ok(spans) }
        }
    }
}

impl Drop for Regex {
    fn drop(&mut self) {
        unsafe { pcre2_code_free_8(self.code) };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn spans(pattern: &str, subject: &str, start: usize) -> Option<Vec<Span>> {
        Regex::new(pattern.as_bytes(), 0).unwrap().find(subject.as_bytes(), start).unwrap()
    }

    #[test]
    fn groups_lookaround_and_backreferences() {
        assert_eq!(spans(r"(\d+)-(x)?", "ab 12-3", 0), Some(vec![Some((3, 6)), Some((3, 5)), None]));
        assert_eq!(spans(r"(?<=a)b", "bab", 0), Some(vec![Some((2, 3))]));
        assert_eq!(spans(r"(.)\1", "abccd", 0), Some(vec![Some((2, 4)), Some((2, 3))]));
        assert_eq!(spans("a", "ba", 2), None);
        assert_eq!(spans("", "", 0), Some(vec![Some((0, 0))]));
    }

    #[test]
    fn a_wrong_expression_says_where() {
        assert_eq!(Regex::new(b"a(b", 0).err().map(|fault| fault.offset), Some(3));
    }
}
