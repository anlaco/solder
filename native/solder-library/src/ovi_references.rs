//! Open OVI Reference, Close Reference and Call By Reference (DT-181), as their nodes call them (core/compiler/nodes/ovi-references.ts).
//!
//! The compiler writes a table of the OVIs of the program that can be named (core/compiler/ovi-targets.ts), each a `Target`: where its
//! connector's slots are, how it runs, its name and its path. A refnum names a `Reference`: a target and, of a reentrant one, the clone
//! that is this reference's own. A Static OVI Reference has its `Reference` in the module's data, and a refnum whose slot is 0, which the
//! table of those opened never gives. Measured: labview-captures/reports/2026-12-31-ovi-references.md.

use alloc::boxed::Box;
use alloc::vec::Vec;

use crate::error_out::{has_error, is_called_from, pass_on, pass_warning, source_of, write};
use crate::file_common::rules;
use crate::memory::block_bytes;
use crate::paths;
use crate::refnum_table::{InvalidRefnum, RefnumTable};
use crate::synchronization_run::{run_generation, with_tables};

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn acquire_clone(class: u32) -> u32;
    fn release_clone(class: u32, clone: u32);
}

/// LabVIEW's codes (measured, but for those said).
mod codes {
    /// Options that ask for what Solder does not do yet. Unverified: LabVIEW's for an option it does not know.
    pub const INVALID_INPUT: i32 = 1;
    pub const NOT_FOUND: i32 = 7;
    /// The OVI is already running, and this call would wait for itself. Unverified.
    pub const RUNNING: i32 = 1000;
    pub const NAME_NOT_IN_MEMORY: i32 = 1004;
    pub const INVALID_REFNUM: i32 = 1026;
    pub const OTHER_CONNECTOR: i32 = 1031;
    pub const NOT_REENTRANT: i32 = 1096;
}

/// Open's option that asks for a reentrant OVI (LabVIEW's "prepare for reentrant run"); a reentrant one has a clone for each reference with it or without (measured).
const REENTRANT_RUN: u32 = 0x08;
const NOT_A_REFNUM: u32 = 0;
/// The constant This OVI (core/model/ovi-server-reference.ts REFNUMS): closing it does nothing.
const THIS_OVI: u32 = 0x5056_4901;
/// A static reference's number is over the bits that hold a slot in the refnums of those opened (refnum_table.rs).
const STATIC_NUMBER_SHIFT: u32 = 16;
const NO_WAITER: i32 = -1;
const DYNAMIC_ID_BYTES: u32 = 8;

const OPEN: &[u8] = b"Open OVI Reference";
const CLOSE: &[u8] = b"Close Reference";
const CALL: &[u8] = b"Call By Reference";

/// An OVI of the program (ovi-targets.ts TARGET); the words that only the node reads are not named here.
#[repr(C)]
pub struct Target {
    signature: u32,
    /// What the module knows of its clones (clone-functions.ts), 0 when it is not reentrant.
    clone_class: u32,
    /// Its lock in the scheduler, when it is not reentrant.
    lock: u32,
    /// Its place in a call chain: its index, or, in a clone, the offset of its entry.
    chain_entry: u32,
    name: u32,
    path: u32,
}

/// What a refnum names (ovi-targets.ts REFERENCE).
#[repr(C, align(8))]
pub struct Reference {
    target: *const Target,
    /// The scheduler's lock that lets one call in at a time.
    lock: u32,
    /// Where its clone's data begin, 0 when it has none or none yet.
    clone: u32,
    /// The clone was just taken, and its registers hold another reference's values.
    is_new: u32,
    /// The scheduler's record of its own lock (scheduler-layout.ts LOCK).
    held: u32,
    first_waiter: i32,
    last_waiter: i32,
    /// The Run it was made ready for.
    generation: u32,
    calls: u32,
    closed: u32,
}

impl Reference {
    fn new(target: *const Target, generation: u32) -> Self {
        Self { target, lock: 0, clone: 0, is_new: 0, held: 0, first_waiter: NO_WAITER, last_waiter: NO_WAITER, generation, calls: 0, closed: 0 }
    }

    fn target(&self) -> &Target {
        unsafe { &*self.target }
    }

    /// Gives it the lock its calls take: its target's, or its own when it has a clone.
    fn with_lock(&mut self) {
        self.lock = if self.target().clone_class == 0 { self.target().lock } else { &raw const self.held as u32 / DYNAMIC_ID_BYTES };
    }

    fn give_clone_back(&mut self) {
        if self.clone != 0 {
            unsafe { release_clone(self.target().clone_class, self.clone) };
            self.clone = 0;
        }
    }
}

/// A reference that Open OVI Reference gave, freed with its refnum or with the last call that is inside.
struct Opened(*mut Reference);

impl Opened {
    fn close(self) {
        let reference = unsafe { &mut *self.0 };
        reference.closed = 1;
        if reference.calls == 0 {
            reference.give_clone_back();
            drop(unsafe { Box::from_raw(self.0) });
        }
    }
}

/// The references opened in a Run. LabVIEW closes them when the program ends (measured: the next Run's have new clones).
#[derive(Default)]
pub struct OpenedReferences(RefnumTable<Opened>);

impl OpenedReferences {
    /// The next Run finds every clone free by itself (clone-functions.ts `clones_for_run`), so only the records go.
    pub fn of_next_run(mut self) -> Self {
        for opened in self.0.objects_mut() {
            drop(unsafe { Box::from_raw(opened.0) });
        }
        Self(self.0.of_next_run())
    }
}

/// The table the compiler writes (ovi-targets.ts TABLE).
#[repr(C)]
pub struct Table {
    targets: *const Target,
    target_bytes: u32,
    target_count: u32,
    statics: *mut Reference,
    static_count: u32,
}

impl Table {
    fn targets(&self) -> impl Iterator<Item = &Target> {
        (0..self.target_count).map(|index| unsafe { &*((self.targets as u32 + index * self.target_bytes) as *const Target) })
    }

    /// The static reference of `refnum`, made ready the first time a Run finds it.
    fn static_of(&self, refnum: u32) -> Option<&mut Reference> {
        let number = refnum >> STATIC_NUMBER_SHIFT;
        if refnum & ((1 << STATIC_NUMBER_SHIFT) - 1) != 0 || number == 0 || number > self.static_count {
            return None;
        }
        let reference = unsafe { &mut *self.statics.add(number as usize - 1) };
        if reference.generation != run_generation() {
            *reference = Reference::new(reference.target, run_generation());
            reference.with_lock();
        }
        Some(reference)
    }
}

/// The error a function ends with, or none.
struct Failure {
    code: i32,
    detail: Vec<u8>,
}

impl Failure {
    fn of(code: i32) -> Self {
        Self { code, detail: Vec::new() }
    }

    /// With the path or the name asked for, as LabVIEW joins it to the source (measured).
    fn about(code: i32, explanation: &[u8], label: &[u8], text: &[u8]) -> Self {
        Self { code, detail: [b"<APPEND>\n", explanation, label, b": <b>", text, b"</b>"].concat() }
    }
}

/// Where a function gives its error, and what came in.
#[derive(Clone, Copy)]
struct Errors {
    incoming: u32,
    outgoing: u32,
    chain_index: i32,
}

impl Errors {
    /// Runs `work` unless an error came in, and leaves the error out; what it gives, or `nothing`.
    fn around(self, function_name: &[u8], work: impl FnOnce() -> Result<u32, Failure>) -> u32 {
        const NOTHING: u32 = 0;
        unsafe {
            if has_error(self.incoming) {
                pass_on(self.outgoing, self.incoming);
                return NOTHING;
            }
            match work() {
                Ok(given) => {
                    pass_warning(self.outgoing, self.incoming);
                    given
                }
                Err(Failure { code, detail }) => {
                    let source = [source_of(function_name, None, self.chain_index), detail].concat();
                    write(self.outgoing, true, code, &source);
                    NOTHING
                }
            }
        }
    }
}

/// Said with error 7: a path that exists may still name an OVI that is not part of the program.
const ONLY_OF_THE_PROGRAM: &[u8] = b"Only an OVI that the program calls or has in a Static OVI Reference can be opened.\n\n";
const NAME_NEEDS_PATH: &[u8] = b"An OVI that the program does not have cannot be opened by its name.\n\n";

fn target_named(table: &Table, name: &[u8]) -> Result<*const Target, Failure> {
    let found = table.targets().find(|target| unsafe { block_bytes(target.name) } == name);
    found.map(|target| target as *const Target).ok_or_else(|| Failure::about(codes::NAME_NOT_IN_MEMORY, NAME_NEEDS_PATH, b"OVI Name", name))
}

fn target_at(table: &Table, path_cell: u32) -> Result<(*const Target, Vec<u8>), Failure> {
    let path = unsafe { paths::read(path_cell) };
    let text = paths::to_text(&path, rules());
    let is_there = |target: &&Target| paths::equal(&paths::from_string_bytes(unsafe { block_bytes(target.path) }, rules()), &path, rules());
    match table.targets().find(is_there) {
        Some(target) => Ok((target as *const Target, text)),
        None => Err(Failure::about(codes::NOT_FOUND, ONLY_OF_THE_PROGRAM, b"OVI Path", &text)),
    }
}

/// Open OVI Reference: `asked` is the cell of a path, or of a name; `signature` is that of the type wired, 0 for one that is not strict.
#[unsafe(no_mangle)]
pub extern "C" fn ovi_reference_open(table: &Table, asked: u32, is_path: i32, signature: u32, options: u32, incoming: u32, outgoing: u32, chain_index: i32) -> u32 {
    Errors { incoming, outgoing, chain_index }.around(OPEN, || {
        let (target, text) = if is_path != 0 { target_at(table, asked)? } else { (target_named(table, unsafe { block_bytes(asked) })?, unsafe { block_bytes(asked) }.to_vec()) };
        let refused = |code| Err(Failure::about(code, b"", if is_path != 0 { b"OVI Path" } else { b"OVI Name" }, &text));
        let (its_signature, class) = unsafe { ((*target).signature, (*target).clone_class) };
        if options & !REENTRANT_RUN != 0 {
            return refused(codes::INVALID_INPUT);
        }
        if signature != 0 && signature != its_signature {
            return refused(codes::OTHER_CONNECTOR);
        }
        if options & REENTRANT_RUN != 0 && class == 0 {
            return refused(codes::NOT_REENTRANT);
        }
        let reference = Box::into_raw(Box::new(Reference::new(target, run_generation())));
        unsafe { (*reference).with_lock() };
        let obtained = with_tables(|tables| tables.ovis.0.obtain(b"", 0, true, || Opened(reference)));
        let Ok((refnum, _)) = obtained else { unreachable!("an object without a name is always created") };
        Ok(refnum)
    })
}

/// Close Reference. One that is static, or that is not to an OVI, goes on (measured on a static one).
#[unsafe(no_mangle)]
pub extern "C" fn ovi_reference_close(table: &Table, refnum: u32, is_ovi: i32, incoming: u32, outgoing: u32, chain_index: i32) {
    // An error that comes in does not keep the reference open. Unverified: LabVIEW's own Close functions do so.
    let closed = if is_ovi == 0 {
        if refnum == NOT_A_REFNUM { Err(InvalidRefnum) } else { Ok(()) }
    } else {
        with_tables(|tables| {
            if refnum == THIS_OVI || table.static_of(refnum).is_some() {
                return Ok(());
            }
            tables.ovis.0.release(refnum, false).map(|opened| opened.into_iter().for_each(Opened::close))
        })
    };
    Errors { incoming, outgoing, chain_index }.around(CLOSE, || closed.map(|()| 0).map_err(|_| Failure::of(codes::INVALID_REFNUM)));
}

/// The first step of Call By Reference: the `Reference` of `refnum`, that the node's call takes the lock of; 0 when it makes none.
#[unsafe(no_mangle)]
pub extern "C" fn ovi_reference_begin(table: &Table, refnum: u32, signature: u32, incoming: u32, outgoing: u32, chain_index: i32) -> u32 {
    Errors { incoming, outgoing, chain_index }.around(CALL, || {
        with_tables(|tables| {
            let found = match table.static_of(refnum) {
                Some(reference) => reference,
                None => match tables.ovis.0.object(refnum) {
                    Ok(opened) => unsafe { &mut *opened.0 },
                    Err(_) => return Err(Failure::of(codes::INVALID_REFNUM)),
                },
            };
            let target = found.target();
            if target.signature != signature {
                return Err(Failure::of(codes::OTHER_CONNECTOR));
            }
            // A call from inside the same OVI, or the same clone, would wait for itself for ever.
            let is_in_a_clone = target.clone_class != 0;
            if (!is_in_a_clone || found.clone != 0) && unsafe { is_called_from(chain_index as usize, (found.clone + target.chain_entry) as usize) } {
                return Err(Failure::of(codes::RUNNING));
            }
            found.calls += 1;
            Ok(found as *mut Reference as u32)
        })
    })
}

/// The call is alone in the reference: where the data of its clone begin, taken now if this is the first call; 0 for an OVI of the module's own data.
#[unsafe(no_mangle)]
pub extern "C" fn ovi_reference_enter(reference: &mut Reference) -> u32 {
    let class = reference.target().clone_class;
    if class != 0 && reference.clone == 0 {
        reference.clone = unsafe { acquire_clone(class) };
        reference.is_new = 1;
    }
    reference.clone
}

/// The call has left the reference and its lock.
#[unsafe(no_mangle)]
pub extern "C" fn ovi_reference_end(reference: *mut Reference) {
    with_tables(|_tables| {
        let ended = unsafe { &mut *reference };
        ended.calls -= 1;
        if ended.closed != 0 {
            Opened(reference).close();
        }
    });
}
