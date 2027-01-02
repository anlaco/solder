//! Open OVI Reference, Close Reference and Call By Reference (DT-181), as their nodes call them (core/compiler/nodes/ovi-references.ts).
//!
//! The compiler writes a table of the OVIs of the program that can be named (core/compiler/ovi-targets.ts), each a `Target`: where its
//! connector's slots are, how it runs, its name and its path. A refnum names a `Reference`: a target and, of a reentrant one, the clone
//! that is this reference's own. A Static OVI Reference has its `Reference` in the module's data, and a refnum whose slot is 0, which the
//! table of those opened never gives. Measured: labview-captures/reports/2026-12-31-ovi-references.md.

use alloc::boxed::Box;
use alloc::vec::Vec;
use core::cell::Cell;

use crate::asynchronous_calls::{Prepared, Started};
use crate::error_out::{has_error, is_called_from, pass_on, pass_warning, source_of, write};
use crate::file_common::rules;
use crate::memory::block_bytes;
use crate::paths;
use crate::refnum_table::{InvalidRefnum, RefnumTable, PROGRAM};
use crate::synchronization_run::{run_generation, with_tables};

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn acquire_clone(class: u32) -> u32;
    fn release_clone(class: u32, clone: u32);
}

#[path = "invoke_node.rs"]
mod invoke_node;
#[path = "run_owners.rs"]
mod run_owners;

/// LabVIEW's codes (measured, but for those said).
mod codes {
    pub const NOT_FOUND: i32 = 7;
    /// Open of the OVI that runs, not reentrant, by a strict reference (measured). Also a call that would wait for itself, where LabVIEW ends the
    /// program with a dialog instead, error 1042 (measured); here the program can answer.
    pub const RUNNING: i32 = 1000;
    pub const NAME_NOT_IN_MEMORY: i32 = 1004;
    pub const INVALID_REFNUM: i32 = 1026;
    pub const OTHER_CONNECTOR: i32 = 1031;
    pub const NOT_REENTRANT: i32 = 1096;
    pub const NOT_PREPARED_TO_START: i32 = 1576;
    /// The OVI is not reentrant, or it is a preallocated-clone one and the calls are not to be started.
    pub const MANY_AT_ONCE_NOT_VALID: i32 = 1591;
    pub const ASYNCHRONOUS_NEEDS_TYPE: i32 = 1592;
    pub const ONE_ASYNCHRONOUS_OPTION: i32 = 1593;
    pub const ASYNCHRONOUS_WITH_REENTRANT_RUN: i32 = 1603;
}

/// Open's options, by bit; LabVIEW takes any other as if it were not there (measured).
mod options {
    /// LabVIEW's "prepare for reentrant run"; a reentrant OVI has a clone for each reference with it or without (measured).
    pub const REENTRANT_RUN: u32 = 0x08;
    /// Several calls at once by one reference.
    pub const MANY_AT_ONCE: u32 = 0x40;
    pub const CALL_AND_FORGET: u32 = 0x80;
    pub const CALL_AND_COLLECT: u32 = 0x100;
}

/// Who calls: Call By Reference, or the call that Start Asynchronous Call left going (core/compiler/nodes/ovi-references.ts CALL_KIND).
const CALLED: u32 = 0;
const STARTED: u32 = 1;
/// A reference whose calls take no lock.
const NO_LOCK: u32 = u32::MAX;
/// What `ovi_reference_enter` gives to a call that is not to be made.
const NO_CALL: u32 = u32::MAX;
/// The place in the call chain of the top-level OVI (ovi-targets.ts).
const TOP_LEVEL_CHAIN_INDEX: u32 = 0;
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
const START: &[u8] = b"Start Asynchronous Call";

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
    /// Its clones are those that direct calls take too: it is a shared-clone one, not a preallocated.
    shares_clones: u32,
    /// Words that only the node reads.
    _of_the_node: [u32; 7],
    /// Its controls and indicators, for the methods that name them (invoke_node.rs).
    objects: u32,
    object_count: u32,
    _values: u32,
    _panel_values: u32,
    /// Some diagram of the program calls it.
    is_called: u32,
    /// The Run in which Run OVI has it going, when it is not reentrant.
    running: Cell<u32>,
}

impl Target {
    /// The OVI that runs, when it is not reentrant: nobody can call it.
    fn is_running(&self) -> bool {
        self.clone_class == 0 && self.chain_entry == TOP_LEVEL_CHAIN_INDEX
    }
}

/// What a refnum names (ovi-targets.ts REFERENCE).
#[repr(C, align(8))]
pub struct Reference {
    target: *const Target,
    /// The scheduler's lock that lets one call in at a time, or `NO_LOCK`.
    lock: u32,
    /// The one of the calls it starts.
    started_lock: u32,
    /// Where its clone's data begin, 0 when it has none or none yet.
    clone: u32,
    /// An asynchronous call by it keeps the program running until it ends.
    holds_run: u32,
    /// The Run it was made ready for.
    generation: u32,
    /// The scheduler's record of its own lock (scheduler-layout.ts LOCK), which is named by its address over `DYNAMIC_ID_BYTES`.
    held: u32,
    first_waiter: i32,
    last_waiter: i32,
    calls: u32,
    closed: u32,
    /// What it was opened to do besides being called, none for most.
    prepared: Option<Box<Prepared>>,
    /// Whether Run OVI has it going, and what then becomes of the reference; and its refnum (invoke_node.rs).
    run: u32,
    run_refnum: u32,
    /// The scheduler's scope of what it runs (core/compiler/scheduler-scopes.ts), 0 when it runs nothing that can be stopped.
    scope: u32,
    /// Who stopped it and waits until it has ended (invoke_node.rs).
    stoppers: Vec<invoke_node::Stopper>,
}

const _: () = assert!(core::mem::offset_of!(Reference, held) as u32 % DYNAMIC_ID_BYTES == 0);

impl Reference {
    fn new(target: *const Target, generation: u32) -> Self {
        Self { target, lock: 0, started_lock: 0, clone: 0, holds_run: 0, held: 0, first_waiter: NO_WAITER, last_waiter: NO_WAITER, generation, calls: 0, closed: 0, prepared: None, run: 0, run_refnum: 0, scope: 0, stoppers: Vec::new() }
    }

    fn target(&self) -> &Target {
        unsafe { &*self.target }
    }

    /// Gives it the locks its calls take, none when many at once were asked for: its target's, or its own when it has a clone.
    fn with_lock(&mut self) {
        let of_one_call = if self.target().clone_class == 0 { self.target().lock } else { &raw const self.held as u32 / DYNAMIC_ID_BYTES };
        self.started_lock = if self.many_at_once() { NO_LOCK } else { of_one_call };
        self.lock = if self.takes_shared_clone(CALLED) { NO_LOCK } else { of_one_call };
    }

    fn many_at_once(&self) -> bool {
        self.prepared.as_ref().is_some_and(|prepared| prepared.many_at_once)
    }

    /// Whether a call of `kind` takes one of the clones that direct calls take (measured: of a shared-clone OVI, when many calls at once were asked for).
    fn takes_shared_clone(&self, kind: u32) -> bool {
        kind != STARTED && self.many_at_once() && self.target().shares_clones != 0
    }

    /// The data of the clone for a call that is about to be made, 0 for an OVI of the module's own; and whether it holds what another use left.
    fn take_clone(&mut self, kind: u32) -> (u32, bool) {
        let class = self.target().clone_class;
        if class == 0 {
            return (0, false);
        }
        if self.takes_shared_clone(kind) {
            return (unsafe { acquire_clone(class) }, false);
        }
        if kind == STARTED && let Some(prepared) = &mut self.prepared && prepared.many_at_once {
            let kept = prepared.free_clones.pop();
            return (kept.unwrap_or_else(|| unsafe { acquire_clone(class) }), kept.is_none());
        }
        let is_new = self.clone == 0;
        if is_new {
            self.clone = unsafe { acquire_clone(class) };
        }
        (self.clone, is_new)
    }

    /// The call that had `clone` has ended.
    fn leave_clone(&mut self, kind: u32, clone: u32) {
        if self.takes_shared_clone(kind) {
            unsafe { release_clone(self.target().clone_class, clone) };
        } else if clone != 0 && clone != NO_CALL && clone != self.clone && let Some(prepared) = &mut self.prepared {
            prepared.free_clones.push(clone);
        }
    }

    fn give_clones_back(&mut self) {
        let kept = self.prepared.as_mut().map(|prepared| core::mem::take(&mut prepared.free_clones)).unwrap_or_default();
        for clone in kept.into_iter().chain((self.clone != 0).then_some(self.clone)) {
            unsafe { release_clone(self.target().clone_class, clone) };
        }
        self.clone = 0;
    }
}

/// A reference that Open OVI Reference gave, freed with its refnum or with the last call that is inside.
pub struct Opened(*mut Reference);

impl Opened {
    /// Gives the runs of its calls to collect, whose refnums go with it: they are released once the tables are free.
    #[must_use]
    fn close(self) -> Vec<u32> {
        let reference = unsafe { &mut *self.0 };
        reference.closed = 1;
        let owners = reference.prepared.as_mut().map(|prepared| core::mem::take(&mut prepared.owners)).unwrap_or_default();
        if let Some(prepared) = &mut reference.prepared {
            prepared.let_go_of_waits();
        }
        if reference.calls == 0 {
            reference.give_clones_back();
            drop(unsafe { Box::from_raw(self.0) });
        }
        owners
    }
}

/// The references opened in a Run. LabVIEW closes them when the program ends (measured: the next Run's have new clones).
#[derive(Default)]
pub struct OpenedReferences(RefnumTable<Opened>);

impl OpenedReferences {
    /// The reference that `refnum` names and what it was prepared for: a static one is for neither.
    pub fn prepared(&mut self, refnum: u32) -> Result<(u32, Option<&mut Prepared>), InvalidRefnum> {
        let reference = unsafe { &mut *self.0.object(refnum)?.0 };
        Ok((reference.target().signature, reference.prepared.as_deref_mut()))
    }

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

/// Why Open does not take `options`, in the order LabVIEW looks (measured).
fn refused_options(options: u32, is_strict: bool, is_reentrant: bool, shares_clones: bool) -> Option<i32> {
    let has = |option: u32| options & option != 0;
    let is_asynchronous = has(options::CALL_AND_FORGET) || has(options::CALL_AND_COLLECT);
    match () {
        () if has(options::CALL_AND_FORGET) && has(options::CALL_AND_COLLECT) => Some(codes::ONE_ASYNCHRONOUS_OPTION),
        () if is_asynchronous && has(options::REENTRANT_RUN) => Some(codes::ASYNCHRONOUS_WITH_REENTRANT_RUN),
        () if is_asynchronous && !is_strict => Some(codes::ASYNCHRONOUS_NEEDS_TYPE),
        () if has(options::REENTRANT_RUN) && !is_reentrant => Some(codes::NOT_REENTRANT),
        () if has(options::MANY_AT_ONCE) && !(shares_clones || is_asynchronous && is_reentrant) => Some(codes::MANY_AT_ONCE_NOT_VALID),
        () => None,
    }
}

fn prepared_by(options: u32) -> Option<Box<Prepared>> {
    let started = match () {
        () if options & options::CALL_AND_FORGET != 0 => Started::Forgotten,
        () if options & options::CALL_AND_COLLECT != 0 => Started::Collected,
        () => Started::Never,
    };
    let many_at_once = options & options::MANY_AT_ONCE != 0;
    (many_at_once || started != Started::Never).then(|| Box::new(Prepared::new(many_at_once, started)))
}

/// Open OVI Reference: `asked` is the cell of a path, or of a name; `signature` is that of the type wired, 0 for one that is not strict.
#[unsafe(no_mangle)]
pub extern "C" fn ovi_reference_open(table: &Table, asked: u32, is_path: i32, signature: u32, options: u32, incoming: u32, outgoing: u32, chain_index: i32) -> u32 {
    Errors { incoming, outgoing, chain_index }.around(OPEN, || {
        let (target, text) = if is_path != 0 { target_at(table, asked)? } else { (target_named(table, unsafe { block_bytes(asked) })?, unsafe { block_bytes(asked) }.to_vec()) };
        let refused = |code| Err(Failure::about(code, b"", if is_path != 0 { b"OVI Path" } else { b"OVI Name" }, &text));
        let (its_signature, class) = unsafe { ((*target).signature, (*target).clone_class) };
        if let Some(code) = refused_options(options, signature != 0, class != 0, unsafe { (*target).shares_clones != 0 }) {
            return refused(code);
        }
        if signature != 0 && signature != its_signature {
            return refused(codes::OTHER_CONNECTOR);
        }
        if signature != 0 && unsafe { (*target).is_running() } {
            return refused(codes::RUNNING);
        }
        let mut opened = Reference::new(target, run_generation());
        opened.prepared = prepared_by(options);
        opened.holds_run = u32::from(options & options::CALL_AND_FORGET != 0);
        let reference = Box::into_raw(Box::new(opened));
        unsafe { (*reference).with_lock() };
        let obtained = with_tables(|tables| tables.ovis.0.obtain(b"", 0, true, PROGRAM, || Opened(reference)));
        let Ok((refnum, _)) = obtained else { unreachable!("an object without a name is always created") };
        Ok(refnum)
    })
}

/// Close Reference. One that is static, or that is not to an OVI, goes on (measured on a static one).
#[unsafe(no_mangle)]
pub extern "C" fn ovi_reference_close(table: &Table, refnum: u32, is_ovi: i32, incoming: u32, outgoing: u32, chain_index: i32) {
    // An error that comes in does not keep the reference open. Unverified: LabVIEW's own Close functions do so.
    let closed = if is_ovi == 0 {
        if refnum == NOT_A_REFNUM { Err(InvalidRefnum) } else { Ok(Vec::new()) }
    } else {
        with_tables(|tables| {
            if refnum == THIS_OVI || table.static_of(refnum).is_some() {
                return Ok(Vec::new());
            }
            tables.ovis.0.release(refnum, false).map(|opened| opened.map(Opened::close).unwrap_or_default())
        })
    }
    .map(|owners| owners.into_iter().for_each(|owner| run_owners::run_owner_released(owner)));
    Errors { incoming, outgoing, chain_index }.around(CLOSE, || closed.map(|()| 0).map_err(|_| Failure::of(codes::INVALID_REFNUM)));
}

/// The first step of Call By Reference, and all that Start Asynchronous Call asks of the reference (`kind`): the `Reference` of `refnum`, which waits for the end of
/// the call before it goes; 0 when no call is made.
#[unsafe(no_mangle)]
pub extern "C" fn ovi_reference_begin(table: &Table, refnum: u32, signature: u32, kind: u32, incoming: u32, outgoing: u32, chain_index: i32) -> u32 {
    Errors { incoming, outgoing, chain_index }.around(if kind == STARTED { START } else { CALL }, || {
        with_tables(|tables| {
            let found = match table.static_of(refnum) {
                Some(reference) => reference,
                None => match tables.ovis.0.object(refnum) {
                    Ok(opened) => unsafe { &mut *opened.0 },
                    Err(_) => return Err(Failure::of(codes::INVALID_REFNUM)),
                },
            };
            if found.target().signature != signature {
                return Err(Failure::of(codes::OTHER_CONNECTOR));
            }
            if kind == STARTED && !found.prepared.as_ref().is_some_and(|prepared| prepared.started != Started::Never) {
                return Err(Failure::of(codes::NOT_PREPARED_TO_START));
            }
            // One that is started waits its turn on its own, so it never waits for itself.
            if kind != STARTED && would_wait_for_itself(found, chain_index) {
                return Err(Failure::of(codes::RUNNING));
            }
            found.calls += 1;
            Ok(found as *mut Reference as u32)
        })
    })
}

/// Whether a call by `reference` comes from inside the same OVI, or the same clone, that it would wait for.
fn would_wait_for_itself(reference: &Reference, chain_index: i32) -> bool {
    let target = reference.target();
    let is_in_a_clone = target.clone_class != 0;
    (!is_in_a_clone || reference.clone != 0) && unsafe { is_called_from(chain_index as usize, (reference.clone + target.chain_entry) as usize) }
}

/// The call has its turn: where the data of its clone begin, 0 for an OVI of the module's own data; `is_new` gets whether that clone holds what another
/// reference left. `NO_CALL` when its outputs were to be collected and its reference has been closed since; one that was to be forgotten goes on (measured).
#[unsafe(no_mangle)]
pub extern "C" fn ovi_reference_enter(reference: &mut Reference, kind: u32, is_new: &mut u32) -> u32 {
    with_tables(|_tables| {
        if kind == STARTED && reference.closed != 0 && reference.holds_run == 0 {
            reference.run_ended();
            return NO_CALL;
        }
        let (clone, new) = reference.take_clone(kind);
        *is_new = u32::from(new);
        clone
    })
}

/// The call has left the reference and its lock; `clone` is what `ovi_reference_enter` gave it. A started one leaves the flat bytes of its outputs in the cell
/// `outputs`, for a Wait On Asynchronous Call that waits or for the next one: in the same step, so that whoever has them finds the clone and the reference free.
#[unsafe(no_mangle)]
pub extern "C" fn ovi_reference_end(reference: *mut Reference, kind: u32, clone: u32, outputs: u32) {
    let owners = with_tables(|_tables| {
        let ended = unsafe { &mut *reference };
        ended.leave_clone(kind, clone);
        ended.calls -= 1;
        ended.tell_stoppers();
        if ended.closed != 0 {
            return Opened(reference).close();
        }
        if kind == STARTED && let Some(prepared) = &mut ended.prepared {
            prepared.deliver(unsafe { block_bytes(outputs) });
        }
        Vec::new()
    });
    owners.into_iter().for_each(|owner| run_owners::run_owner_released(owner));
}
