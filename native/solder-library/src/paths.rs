//! LabVIEW's path functions (DT-067), as core/model/paths.mjs computes them, inside the module (DT-120). Measured in
//! LabVIEW 2026 Q3 on Windows (labview-captures/reports/2026-10-26-path-type.md); the POSIX rules beyond "/" are
//! unverified, as there. In memory a path is one block: its kind in one byte, then each component as its UTF-8 length
//! (U32) and its bytes; an empty block is the empty path. Which system's rules apply is a datum of the Run, written into
//! the scheduler's header by the host (`HEADER.pathRules`, core/compiler/pool-scheduler.mjs).

use alloc::vec::Vec;

use crate::memory::block_bytes;
use crate::text::as_path_text;

/// The kinds of a path, numbered as Path Type gives them (measured).
pub const ABSOLUTE: u8 = 0;
pub const RELATIVE: u8 = 1;
pub const NOT_A_PATH: u8 = 2;

/// The text LabVIEW shows for Not A Path, and which String To Path turns back into it (measured).
const NOT_A_PATH_TEXT: &[u8] = b"<Not A Path>";
/// A ".." component is kept as an empty one, as Path to Array of Strings shows it (measured: `..\x` → ["","x"]).
const PARENT: &[u8] = b"";
const WINDOWS_SEPARATOR: u8 = b'\\';
const POSIX_SEPARATOR: u8 = b'/';
const UNC_PREFIX: &[u8] = b"\\\\";
const LONG_PATH_PREFIX: &[u8] = b"\\\\?\\";

/// A path: its kind and its components, each valid UTF-8.
#[derive(Clone, Debug, PartialEq)]
pub struct Path {
    pub kind: u8,
    pub components: Vec<Vec<u8>>,
}

impl Path {
    pub fn empty() -> Self {
        Self { kind: ABSOLUTE, components: Vec::new() }
    }
    pub fn not_a_path() -> Self {
        Self { kind: NOT_A_PATH, components: Vec::new() }
    }
    fn is_not_a_path(&self) -> bool {
        self.kind == NOT_A_PATH
    }
    /// Empty String/Path?: the empty path and the relative "." (measured); never Not A Path.
    pub fn is_empty(&self) -> bool {
        !self.is_not_a_path() && self.components.is_empty()
    }
}

/// The rules of the system the Run is on.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Rules {
    Windows,
    Posix,
}

fn is_unc_root(component: &[u8]) -> bool {
    component.starts_with(UNC_PREFIX)
}

/// The components after a root: a doubled or trailing separator gives nothing, "." is dropped, ".." kept as a parent.
fn split_components(text: &[u8], separator: u8) -> Vec<Vec<u8>> {
    text.split(|&byte| byte == separator)
        .filter(|part| !part.is_empty() && *part != b".")
        .map(|part| if part == b".." { PARENT.to_vec() } else { part.to_vec() })
        .collect()
}

/// String To Path, of a text already as a path writes it (`as_path_text`).
pub fn from_text(text: &[u8], rules: Rules) -> Path {
    if text == NOT_A_PATH_TEXT {
        return Path::not_a_path();
    }
    if text.is_empty() {
        return Path::empty();
    }
    match rules {
        Rules::Windows => windows_from_text(text),
        Rules::Posix => posix_from_text(text),
    }
}

fn windows_from_text(text: &[u8]) -> Path {
    let text = text.strip_prefix(LONG_PATH_PREFIX).unwrap_or(text);
    if let Some(after) = text.strip_prefix(UNC_PREFIX) {
        // A UNC share is one component, `\\server\share` (measured).
        let mut parts = after.split(|&byte| byte == WINDOWS_SEPARATOR);
        let server = parts.next().unwrap_or(b"");
        let share = parts.next().unwrap_or(b"");
        let rest: Vec<&[u8]> = parts.collect();
        let mut root = [UNC_PREFIX, server].concat();
        if !share.is_empty() {
            root.push(WINDOWS_SEPARATOR);
            root.extend_from_slice(share);
        }
        let mut components = alloc::vec![root];
        components.extend(split_components(&rest.join(&WINDOWS_SEPARATOR), WINDOWS_SEPARATOR));
        return Path { kind: ABSOLUTE, components };
    }
    // "/" is an ordinary character on Windows (measured: "C:/a/b" → `C:\/a/b`, "C:a" → `C:\a`).
    if text.len() >= 2 && text[0].is_ascii_alphabetic() && text[1] == b':' {
        let mut components = alloc::vec![text[..1].to_vec()];
        components.extend(split_components(&text[2..], WINDOWS_SEPARATOR));
        return Path { kind: ABSOLUTE, components };
    }
    // Unverified: a text that starts with a single "\" and no drive is taken as relative.
    Path { kind: RELATIVE, components: split_components(text, WINDOWS_SEPARATOR) }
}

// Unverified: the whole of the POSIX rules, beyond "/" as separator and root.
fn posix_from_text(text: &[u8]) -> Path {
    let kind = if text.first() == Some(&POSIX_SEPARATOR) { ABSOLUTE } else { RELATIVE };
    Path { kind, components: split_components(text, POSIX_SEPARATOR) }
}

/// Path To String (measured: empty → "", relative with no components → ".").
pub fn to_text(path: &Path, rules: Rules) -> Vec<u8> {
    if path.is_not_a_path() {
        return NOT_A_PATH_TEXT.to_vec();
    }
    let shown: Vec<&[u8]> = path.components.iter().map(|component| if component.is_empty() { &b".."[..] } else { &component[..] }).collect();
    let separator: &[u8] = if rules == Rules::Windows { b"\\" } else { b"/" };
    if path.kind == RELATIVE {
        return if shown.is_empty() { b".".to_vec() } else { shown.join(separator) };
    }
    if shown.is_empty() {
        return Vec::new();
    }
    if rules == Rules::Posix {
        return [b"/".to_vec(), shown.join(separator)].concat();
    }
    // A drive shows as "C:\"; a UNC share as itself (measured).
    let root = shown[0];
    let root_text = if is_unc_root(root) { root.to_vec() } else { [root, b":"].concat() };
    if shown.len() == 1 && !is_unc_root(root) {
        return [root_text, b"\\".to_vec()].concat();
    }
    let mut parts = alloc::vec![&root_text[..]];
    parts.extend(&shown[1..]);
    parts.join(separator)
}

/// What Build Path appends: a string, read with the Run's rules, or a path.
pub enum Name<'a> {
    Text(&'a [u8]),
    Path(Path),
}

/// Build Path (measured: a Not A Path base, an absolute name or an empty name string give Not A Path; ".." takes one
/// component away; the empty path with an empty name stays empty, any other base with one gives Not A Path).
pub fn build(base: &Path, name: Name, rules: Rules) -> Path {
    if base.is_not_a_path() {
        return Path::not_a_path();
    }
    let appended = match name {
        Name::Text(text) if text.is_empty() => return if base.kind == ABSOLUTE && base.components.is_empty() { Path::empty() } else { Path::not_a_path() },
        Name::Text(text) => from_text(text, rules),
        Name::Path(path) => path,
    };
    if appended.is_not_a_path() || appended.kind == ABSOLUTE {
        return Path::not_a_path();
    }
    let mut components = base.components.clone();
    for component in appended.components {
        if !component.is_empty() {
            components.push(component);
        } else if components.last().is_some_and(|last| !last.is_empty()) {
            components.pop();
        } else if base.kind == RELATIVE {
            // Unverified: ".." above the root of an absolute path; a relative path keeps it.
            components.push(PARENT.to_vec());
        } else {
            return Path::not_a_path();
        }
    }
    Path { kind: base.kind, components }
}

/// Strip Path: the path without its last component, and that component (measured: `C:\` gives the empty path and
/// "C"; a single relative name gives "." and the name; the empty path, Not A Path and a bare UNC share give Not A
/// Path and "").
pub fn strip(path: &Path) -> (Path, Vec<u8>) {
    let bare_share = path.kind == ABSOLUTE && path.components.len() == 1 && is_unc_root(&path.components[0]);
    if path.is_not_a_path() || path.components.is_empty() || bare_share {
        return (Path::not_a_path(), Vec::new());
    }
    let mut components = path.components.clone();
    let name = components.pop().unwrap_or_default();
    (Path { kind: path.kind, components }, if name.is_empty() { b"..".to_vec() } else { name })
}

/// Equal? on two paths: the same kind and components; Windows ignores case (measured: `C:\a` = `c:\A`).
pub fn equal(first: &Path, second: &Path, rules: Rules) -> bool {
    if first.kind != second.kind || first.components.len() != second.components.len() {
        return false;
    }
    first.components.iter().zip(&second.components).all(|(one, other)| match rules {
        Rules::Posix => one == other,
        Rules::Windows => lowercase(one) == lowercase(other),
    })
}

/// JavaScript's `toLowerCase` of a component, which is valid UTF-8: Unicode's full mapping, final sigma included.
fn lowercase(component: &[u8]) -> alloc::string::String {
    core::str::from_utf8(component).map(str::to_lowercase).unwrap_or_default()
}

/// A path's block (encodePath of paths.mjs).
pub fn encode(path: &Path) -> Vec<u8> {
    if path.kind == ABSOLUTE && path.components.is_empty() {
        return Vec::new();
    }
    let mut bytes = alloc::vec![path.kind];
    for component in &path.components {
        bytes.extend_from_slice(&(component.len() as u32).to_le_bytes());
        bytes.extend_from_slice(component);
    }
    bytes
}

/// A path from its block (decodePath of paths.mjs), each component decoded as TextDecoder does.
pub fn decode(bytes: &[u8]) -> Path {
    const LENGTH_BYTES: usize = 4;
    let Some((&kind, mut rest)) = bytes.split_first() else { return Path::empty() };
    let mut components = Vec::new();
    while rest.len() >= LENGTH_BYTES {
        let length = u32::from_le_bytes([rest[0], rest[1], rest[2], rest[3]]) as usize;
        let end = (LENGTH_BYTES + length).min(rest.len());
        components.push(alloc::string::String::from_utf8_lossy(&rest[LENGTH_BYTES..end]).into_owned().into_bytes());
        rest = &rest[end..];
    }
    Path { kind, components }
}

/// Path Type of a path's block, without decoding it: the empty block is the empty path, absolute.
pub fn kind_of(block: &[u8]) -> u8 {
    block.first().copied().unwrap_or(ABSOLUTE)
}

/// Empty String/Path? of a path's block, without decoding it: no component, and not Not A Path.
pub fn is_empty_block(block: &[u8]) -> bool {
    block.len() <= 1 && kind_of(block) != NOT_A_PATH
}

/// The path of a string's bytes, read with `rules`.
pub fn from_string_bytes(bytes: &[u8], rules: Rules) -> Path {
    from_text(&as_path_text(bytes), rules)
}

/// Array of Strings to Path: the inverse of Path to Array of Strings; it cannot give Not A Path back (measured).
pub fn from_components<'a>(components: impl Iterator<Item = &'a [u8]>, relative: bool) -> Path {
    Path { kind: if relative { RELATIVE } else { ABSOLUTE }, components: components.map(as_path_text).collect() }
}

/// Reads the path in `cell`.
///
/// # Safety
/// `cell` is a cell of the Run's memory holding a path.
pub unsafe fn read(cell: u32) -> Path {
    decode(unsafe { block_bytes(cell) })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text(path: &str, rules: Rules) -> alloc::string::String {
        alloc::string::String::from_utf8(to_text(&from_text(path.as_bytes(), rules), rules)).unwrap()
    }

    #[test]
    fn windows_paths_read_and_write_as_measured() {
        assert_eq!(text(r"C:\a\\b\", Rules::Windows), r"C:\a\b");
        assert_eq!(text("C:/a/b", Rules::Windows), r"C:\/a/b");
        assert_eq!(text("C:", Rules::Windows), r"C:\");
        assert_eq!(text(r"\\server\share\f", Rules::Windows), r"\\server\share\f");
        assert_eq!(text(".", Rules::Windows), ".");
        assert_eq!(from_text(b"<Not A Path>", Rules::Windows), Path::not_a_path());
    }

    #[test]
    fn the_block_is_what_decode_reads() {
        let path = from_text(r"C:\año\..\x".as_bytes(), Rules::Windows);
        assert_eq!(decode(&encode(&path)), path);
        assert_eq!(kind_of(&encode(&path)), ABSOLUTE);
        assert!(is_empty_block(&encode(&Path::empty())));
        assert!(!is_empty_block(&encode(&Path::not_a_path())));
    }

    #[test]
    fn build_path_follows_the_measured_rules() {
        let base = from_text(br"C:\a", Rules::Windows);
        assert_eq!(to_text(&build(&base, Name::Text(b".."), Rules::Windows), Rules::Windows), br"C:\".to_vec());
        assert_eq!(build(&base, Name::Text(b""), Rules::Windows), Path::not_a_path());
        assert_eq!(build(&Path::empty(), Name::Text(b""), Rules::Windows), Path::empty());
        assert!(equal(&from_text(br"C:\a", Rules::Windows), &from_text(br"c:\A", Rules::Windows), Rules::Windows));
        assert!(!equal(&from_text(b"/a", Rules::Posix), &from_text(b"/A", Rules::Posix), Rules::Posix));
    }
}
