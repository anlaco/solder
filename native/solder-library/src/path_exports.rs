//! The path functions a module calls (the former `pth` imports, core/compiler/host-imports.mjs), with their signatures:
//! cells and handles of the Run's memory; output cells first.

use crate::memory::{block_bytes, string_array_cells, write_block, write_string_array};
use crate::paths::{self, Name, Path, Rules};
use crate::text::as_path_text;

/// `SCHEDULER + HEADER.pathRules` (core/compiler/linear-memory.mjs, pool-scheduler.mjs): 1 on Windows' rules, 0 on
/// POSIX's, written by the host as the Run starts (DT-120 §3).
const PATH_RULES_ADDRESS: usize = 144 + 100;
const WINDOWS_RULES: u32 = 1;

fn rules() -> Rules {
    if unsafe { *(PATH_RULES_ADDRESS as *const u32) } == WINDOWS_RULES { Rules::Windows } else { Rules::Posix }
}

unsafe fn write_path(cell: u32, path: &Path) {
    unsafe { write_block(cell, &paths::encode(path)) };
}

/// Path Type.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn path_kind(path: u32) -> i32 {
    paths::kind_of(unsafe { block_bytes(path) }) as i32
}

/// Build Path: `name` is a path's cell when `name_is_path`, else a string's.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn build_path(cell: u32, base: u32, name: u32, name_is_path: i32) {
    let base = unsafe { paths::read(base) };
    let path = if name_is_path != 0 {
        paths::build(&base, Name::Path(unsafe { paths::read(name) }), rules())
    } else {
        let text = as_path_text(unsafe { block_bytes(name) });
        paths::build(&base, Name::Text(&text), rules())
    };
    unsafe { write_path(cell, &path) };
}

/// Strip Path: the stripped path into `stripped_cell`, the name into `name_cell`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn strip_path(stripped_cell: u32, name_cell: u32, path: u32) {
    let (stripped, name) = paths::strip(&unsafe { paths::read(path) });
    unsafe {
        write_path(stripped_cell, &stripped);
        write_block(name_cell, &name);
    }
}

/// Path To String.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn path_to_string(cell: u32, path: u32) {
    unsafe { write_block(cell, &paths::to_text(&paths::read(path), rules())) };
}

/// String To Path.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn string_to_path(cell: u32, text: u32) {
    unsafe { write_path(cell, &paths::from_string_bytes(block_bytes(text), rules())) };
}

/// Path to Array of Strings: the components into `array_cell`; gives whether the path is relative (measured: Not A
/// Path gives [] and FALSE).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn path_to_array(array_cell: u32, path: u32) -> i32 {
    let path = unsafe { paths::read(path) };
    let is_not_a_path = path.kind == paths::NOT_A_PATH;
    let components: &[alloc::vec::Vec<u8>] = if is_not_a_path { &[] } else { &path.components };
    unsafe { write_string_array(array_cell, components.iter().map(|component| &component[..])) };
    (!is_not_a_path && path.kind == paths::RELATIVE) as i32
}

/// Array of Strings to Path.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_to_path(cell: u32, components: u32, relative: i32) {
    let strings = unsafe { string_array_cells(components) }.map(|string| unsafe { block_bytes(string) });
    unsafe { write_path(cell, &paths::from_components(strings, relative != 0)) };
}

/// Empty String/Path? on a path.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn path_is_empty(path: u32) -> i32 {
    paths::is_empty_block(unsafe { block_bytes(path) }) as i32
}

/// Equal? on two paths.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn paths_equal(first: u32, second: u32) -> i32 {
    paths::equal(&unsafe { paths::read(first) }, &unsafe { paths::read(second) }, rules()) as i32
}
