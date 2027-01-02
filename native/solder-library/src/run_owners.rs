//! Who owns the queues, the notifiers, the user events and the registrations of a program (DT-190): the run in which they were obtained, which
//! is the program itself or an OVI that Run OVI or an asynchronous call runs, never a subOVI. When it ends they are released. Measured:
//! labview-captures/reports/2027-01-02-queue-owners.md. A child of ovi_references.rs, whose references it knows.

use super::*;
use crate::event_run;
use crate::synchronization_run::ModuleWaits;

/// A run begins: its number as an owner, which the calling clump gives the scheduler (core/compiler/nodes/ovi-references.ts).
#[unsafe(no_mangle)]
pub extern "C" fn run_owner_begun() -> u32 {
    with_tables(|tables| {
        tables.owners += 1;
        tables.owners
    })
}

/// The run `owner`, made by `reference`, has ended. What a call to collect obtained lasts until its reference is closed (measured).
#[unsafe(no_mangle)]
pub extern "C" fn run_owner_ended(reference: &mut Reference, owner: u32) {
    // Asked first: the events' lock is never taken under the tables'. A run that owns nothing is not remembered, or a reference called for days would grow for ever.
    let has_events = event_run::is_owner(owner);
    let is_kept = with_tables(|tables| match &mut reference.prepared {
        Some(prepared) if prepared.started == Started::Collected && reference.closed == 0 => {
            if has_events || tables.queues.is_owner(owner) || tables.notifiers.is_owner(owner) {
                prepared.owners.push(owner);
            }
            true
        }
        _ => false,
    });
    if !is_kept {
        run_owner_released(owner);
    }
}

/// Releases what the run `owner` obtained; those that wait by it go on as after a Release (measured of the queues).
#[unsafe(no_mangle)]
pub extern "C" fn run_owner_released(owner: u32) {
    with_tables(|tables| {
        tables.queues.release_owned(owner, &mut ModuleWaits);
        tables.notifiers.release_owned(owner, &mut ModuleWaits);
    });
    // Under the events' own lock, after the tables'.
    event_run::release_owned(owner);
}
