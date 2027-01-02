//! The Invoke Node of a reference to an OVI (DT-184), as core/compiler/nodes/invoke-node.ts calls it. A child of ovi_references.rs, whose references and
//! errors it shares. Measured: labview-captures/reports/2026-12-31-invoke-node.md.

use super::*;
use crate::memory::write_block;
use crate::variant_convert::data_as;
use crate::variant_exports::{variant_clear, variant_in, variant_make};
use crate::variant_type::parse;

const INVOKE: &[u8] = b"Invoke Node";
const RUN: &[u8] = b"Run OVI";
const ABORT: &[u8] = b"Abort OVI";
/// What who waited for a run that was stopped is told (measured).
const STOPPED: i32 = 1039;

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn abort_scope(scope: u32);
    fn begin_wait(timeout: i32) -> u32;
    fn current_clump() -> u32;
    fn claim_wait(clump: u32, ticket: u32) -> i32;
    fn wake_wait(clump: u32, how: i32);
    fn request_abort();
}
/// The methods that reach a panel, by the operation of their request (core/compiler/panel-values.ts OPERATION).
const METHODS: [&[u8]; 3] = [b"Default Values:Reinitialize All To Default", b"Control Value:Set", b"Control Value:Get"];
const SET: u32 = 1;
const GET: u32 = 2;
const NO_SUCH_CONTROL: i32 = 1;
const OTHER_TYPE: i32 = 91;
/// How a reference was run: not at all, or to go on after it, or to be closed with it.
const NOT_RUN: u32 = 0;
const KEEP: u32 = 1;
const DISPOSE: u32 = 2;

/// The value of a control that is in a panel somebody looks at is not reached from here yet.
const TOP_LEVEL_PANEL: &[u8] = b"\n\nThe controls of the OVI that runs are reached by its Local Variables and Property Nodes.";

/// What the calling node asks of the OVI's own function (panel-values.ts REQUEST).
#[repr(C)]
pub struct Request {
    operation: u32,
    object: u32,
    flat: u32,
    type_cell: u32,
    clone: u32,
    is_new: u32,
}

/// A control or an indicator (ovi-targets.ts): the cells of its name and of the bytes of its type.
#[repr(C)]
struct NamedObject {
    name: u32,
    type_bytes: u32,
}

impl Target {
    fn objects(&self) -> &[NamedObject] {
        if self.object_count == 0 { &[] } else { unsafe { core::slice::from_raw_parts(self.objects as *const NamedObject, self.object_count as usize) } }
    }
}

/// A failure of the method `method`, as LabVIEW joins it to the source (measured); `more` goes on its own paragraph.
fn failure_of(method: &[u8], code: i32, more: &[u8]) -> Failure {
    Failure { code, detail: [b"\n<APPEND>\nMethod Name: <b>" as &[u8], method, b"</b>", more].concat() }
}

fn with_path(target: &Target) -> Vec<u8> {
    [b"\n\nOVI Path: <b>" as &[u8], unsafe { block_bytes(target.path) }, b"</b>"].concat()
}

/// The reference `refnum` names, with one more call inside; `top_level` is the failure of the OVI that runs, which has nothing to call.
fn reference_of(table: &Table, refnum: u32, top_level: impl Fn() -> Failure, check: impl FnOnce(&mut Reference) -> Result<(), Failure>) -> Result<u32, Failure> {
    with_tables(|tables| {
        if refnum == THIS_OVI {
            return Err(top_level());
        }
        let found = match table.static_of(refnum) {
            Some(reference) => reference,
            None => match tables.ovis.0.object(refnum) {
                Ok(opened) => unsafe { &mut *opened.0 },
                Err(_) => return Err(Failure::of(codes::INVALID_REFNUM)),
            },
        };
        if found.target().is_running() {
            return Err(top_level());
        }
        check(found)?;
        found.calls += 1;
        Ok(found as *mut Reference as u32)
    })
}

/// Control Value:Set and Get and Reinitialize All: finds the object `name`, makes the variant of a Set the flat bytes of its type, and takes the reference's
/// clone; the `Reference`, for `ovi_reference_end`, or 0 when nothing is asked. The node calls the OVI's function in between.
#[unsafe(no_mangle)]
pub extern "C" fn invoke_panel_begin(table: &Table, refnum: u32, name: u32, variant: u32, request: &mut Request, incoming: u32, outgoing: u32, chain_index: i32) -> u32 {
    Errors { incoming, outgoing, chain_index }.around(INVOKE, || {
        let method = METHODS[request.operation as usize];
        reference_of(table, refnum, || failure_of(method, codes::RUNNING, TOP_LEVEL_PANEL), |reference| {
            if request.operation == SET || request.operation == GET {
                let asked = unsafe { block_bytes(name) };
                if asked.is_empty() {
                    return Err(failure_of(method, NO_SUCH_CONTROL, b"\n\nno name provided"));
                }
                let objects = reference.target().objects();
                let Some(index) = objects.iter().position(|object| unsafe { block_bytes(object.name) } == asked) else {
                    return Err(failure_of(method, NO_SUCH_CONTROL, &[b"\n\n\"", asked, b"\" not found"].concat()));
                };
                request.object = index as u32;
                request.type_cell = objects[index].type_bytes;
            }
            if request.operation == SET {
                let wanted = parse(unsafe { block_bytes(request.type_cell) });
                let Some(flat) = wanted.and_then(|wanted| data_as(unsafe { variant_in(variant) }, &wanted).ok()) else {
                    return Err(failure_of(method, OTHER_TYPE, b""));
                };
                unsafe { write_block(request.flat, &flat) };
            }
            let (clone, is_new) = reference.take_clone(CALLED);
            (request.clone, request.is_new) = (clone, u32::from(is_new));
            Ok(())
        })
    })
}

/// The variant that Control Value:Get gives: the value whose flat bytes the request has, labelled with the control's name, or one that holds nothing.
#[unsafe(no_mangle)]
pub extern "C" fn invoke_value_got(reference: u32, request: &Request, out: u32) {
    if reference == 0 { variant_clear(out) } else { variant_make(request.type_cell, request.flat, out) }
}

/// Run OVI: the `Reference` of an OVI that nothing runs and that no diagram of the program calls, marked as running; 0 when it is not to be run.
#[unsafe(no_mangle)]
pub extern "C" fn invoke_run_begin(table: &Table, refnum: u32, disposes: i32, incoming: u32, outgoing: u32, chain_index: i32) -> u32 {
    Errors { incoming, outgoing, chain_index }.around(INVOKE, || {
        reference_of(table, refnum, || failure_of(RUN, codes::RUNNING, b""), |reference| {
            let target = reference.target();
            let is_reentrant = target.clone_class != 0;
            if reference.run != NOT_RUN || !is_reentrant && (target.is_called != 0 || target.running.get() == run_generation()) {
                return Err(failure_of(RUN, codes::RUNNING, &with_path(target)));
            }
            if !is_reentrant {
                target.running.set(run_generation());
            }
            reference.run = if disposes != 0 { DISPOSE } else { KEEP };
            reference.run_refnum = refnum;
            reference.holds_run |= u32::from(disposes != 0);
            Ok(())
        })
    })
}

impl Reference {
    /// What it ran has ended, or is not to begin; whether the reference is to be closed with it.
    pub(super) fn run_ended(&mut self) -> bool {
        if self.run != NOT_RUN && self.target().clone_class == 0 {
            self.target().running.set(0);
        }
        core::mem::replace(&mut self.run, NOT_RUN) == DISPOSE
    }
}

/// The OVI that `reference` ran, if it ran one, has ended; the reference still has the call inside, so it only goes with it.
#[unsafe(no_mangle)]
pub extern "C" fn invoke_run_ended(reference: &mut Reference) {
    let owners = with_tables(|tables| match reference.run_ended() {
        true => tables.ovis.0.release(reference.run_refnum, false).ok().flatten().map(Opened::close).unwrap_or_default(),
        false => Vec::new(),
    });
    owners.into_iter().for_each(|owner| run_owners::run_owner_released(owner));
}

/// A clump that stopped a run and waits until it has ended, as it waits for a queue (core/compiler/queue-waits.ts).
pub(super) struct Stopper {
    clump: u32,
    ticket: u32,
}

const NO_TIMEOUT: i32 = -1;
/// QUEUE_WAKE.delivered of core/compiler/queue-waits.ts.
const DELIVERED: i32 = 1;

impl Stopper {
    /// The calling clump, which then parks on `park_queue`.
    fn calling() -> Self {
        unsafe { Self { clump: current_clump(), ticket: begin_wait(NO_TIMEOUT) } }
    }
}

impl Reference {
    /// What it ran has ended, and everything it had is free: who stopped it goes on.
    pub(super) fn tell_stoppers(&mut self) {
        for Stopper { clump, ticket } in core::mem::take(&mut self.stoppers) {
            unsafe {
                // One that has been stopped meanwhile waits no more.
                if claim_wait(clump, ticket) != 0 {
                    wake_wait(clump, DELIVERED);
                }
            }
        }
    }
}

/// What `reference` runs is the scope `scope` from now on, or has ended, with 0.
#[unsafe(no_mangle)]
pub extern "C" fn invoke_run_in_scope(reference: &mut Reference, scope: u32) {
    with_tables(|_tables| reference.scope = scope);
}

/// The reference that runs the OVI that `wanted` finds, if there is one.
fn running_where(table: &Table, opened: &mut OpenedReferences, wanted: impl Fn(&Reference) -> bool) -> Option<*mut Reference> {
    let statics = (0..table.static_count as usize).map(|index| unsafe { table.statics.add(index) }).filter(|reference| unsafe { (**reference).generation } == run_generation());
    let opened = opened.0.objects_mut().map(|opened| opened.0);
    statics.chain(opened).find(|reference| unsafe { (**reference).scope != 0 && wanted(&**reference) })
}

/// Abort OVI: stops what Run OVI runs of the OVI `refnum` names, or the whole program when that is the one that runs; 1 when it did. One that is idle, or that
/// is only called by another, is error 1000 (measured). The caller then parks on `park_queue` until the run has ended, since in LabVIEW it is idle when Abort
/// comes back (measured); one that is part of what it stopped ends there.
#[unsafe(no_mangle)]
pub extern "C" fn invoke_abort(table: &Table, refnum: u32, incoming: u32, outgoing: u32, chain_index: i32) -> u32 {
    Errors { incoming, outgoing, chain_index }.around(INVOKE, || {
        with_tables(|tables| {
            let found = match table.static_of(refnum) {
                Some(reference) => Some(&*reference),
                None if refnum == THIS_OVI => None,
                None => Some(unsafe { &*tables.ovis.0.object(refnum).map_err(|_| Failure::of(codes::INVALID_REFNUM))?.0 }),
            };
            if found.map_or(chain_index as u32 == TOP_LEVEL_CHAIN_INDEX, |reference| reference.target().is_running()) {
                unsafe { request_abort() };
                let _never_told = Stopper::calling();
                return Ok(1);
            }
            let running = match found {
                // The run that this OVI is: by its place in the chain of calls.
                None => running_where(table, &mut tables.ovis, |running| running.clone + running.target().chain_entry == chain_index as u32),
                Some(named) => {
                    let (its_reference, its_target) = (named as *const Reference, named.target);
                    let is_reentrant = named.target().clone_class != 0;
                    running_where(table, &mut tables.ovis, move |running| core::ptr::eq(running, its_reference) || !is_reentrant && running.target == its_target)
                }
            };
            // Under the tables' lock, so that the run does not end and another begin with its record meanwhile.
            let running = unsafe { &mut *running.ok_or_else(|| failure_of(ABORT, codes::RUNNING, b""))? };
            running.stoppers.push(Stopper::calling());
            unsafe { abort_scope(running.scope) };
            Ok(1)
        })
    })
}

/// Who waited for a run that Abort OVI stopped is told.
#[unsafe(no_mangle)]
pub extern "C" fn invoke_was_stopped(outgoing: u32, chain_index: i32) {
    unsafe {
        let source = [source_of(INVOKE, None, chain_index), b"\n<APPEND>\nOVI was aborted".to_vec()].concat();
        write(outgoing, true, STOPPED, &source);
    }
}

/// A clump that was making a call by `reference` has been stopped (scheduler-scopes.ts): the call ends, and the run if it was one.
#[unsafe(no_mangle)]
pub extern "C" fn ovi_reference_aborted(reference: *mut Reference, kind: u32, clone: u32) {
    unsafe { (*reference).scope = 0 };
    invoke_run_ended(unsafe { &mut *reference });
    super::ovi_reference_end(reference, kind, clone, 0);
}

/// The error in passes out of a method that cannot fail; whether it runs, with no error in.
#[unsafe(no_mangle)]
pub extern "C" fn invoke_may_go_on(incoming: u32, outgoing: u32) -> i32 {
    unsafe {
        let is_error = has_error(incoming);
        if is_error { pass_on(outgoing, incoming) } else { pass_warning(outgoing, incoming) }
        i32::from(!is_error)
    }
}
