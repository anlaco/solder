//! What a Run registers for while it runs (DT-185): its user events, and the registrations of Register For Events, each a queue of
//! its own with the events of its sources. The rules are LabVIEW's, measured in
//! labview-captures/reports/2027-01-01-dynamic-events.md. It runs under the events' lock, and the structures that take from a
//! registration are event_table.rs's.

use alloc::collections::{BTreeMap, VecDeque};
use alloc::vec::Vec;

use crate::event_table::EventData;
use crate::refnum_table::{InvalidRefnum, RefnumTable};

/// What raises an event that a program registers for.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum EventObject {
    /// A user event, by its refnum.
    UserEvent(u32),
    /// The Value Change of a control, by the address of its state, which every reference to it shares.
    ValueChange(u32),
}

/// A place of a registration's source: what raises its events, and the refnum its data node gives.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Registered {
    pub object: EventObject,
    pub refnum: u32,
}

/// An event in a registration's queue.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DynamicEvent {
    /// Its place among all the events of the Run, by which a structure takes the oldest of its two queues.
    pub sequence: u64,
    /// The source it came by, counted from 0 along the registration's refnum.
    pub source: u32,
    pub origin: Registered,
    pub data: EventData,
}

/// What Register For Events is given for one source.
pub enum SourceChange {
    /// Nothing wired: it stays as it was.
    Keep,
    /// What it listens to from now on; what does not exist is not there, and nothing comes from it.
    Listen(Vec<Registered>),
}

/// What one registration listens to and what has come.
#[derive(Default)]
pub struct Registration {
    sources: Vec<Vec<Registered>>,
    high: VecDeque<DynamicEvent>,
    normal: VecDeque<DynamicEvent>,
    /// The structures that wait on it, the one that began first at the front. One that stopped waiting may still be here.
    pub listeners: VecDeque<u32>,
}

impl Registration {
    /// The next event: those of high priority first, each kind in the order it came.
    pub fn front(&self) -> Option<(&DynamicEvent, bool)> {
        self.high.front().map(|event| (event, true)).or_else(|| self.normal.front().map(|event| (event, false)))
    }

    pub fn take_front(&mut self) -> Option<DynamicEvent> {
        self.high.pop_front().or_else(|| self.normal.pop_front())
    }

    pub fn push(&mut self, event: DynamicEvent, high_priority: bool) {
        if high_priority { &mut self.high } else { &mut self.normal }.push_back(event);
    }

    pub fn events(&self) -> impl Iterator<Item = &DynamicEvent> {
        self.high.iter().chain(&self.normal)
    }

    pub fn retain(&mut self, mut keeps: impl FnMut(&DynamicEvent) -> bool) {
        self.high.retain(&mut keeps);
        self.normal.retain(&mut keeps);
    }

    /// The first of its sources that listens to `object`: an event that two of them give comes once (measured).
    fn source_of(&self, object: EventObject) -> Option<(u32, Registered)> {
        self.sources.iter().enumerate().find_map(|(source, registered)| registered.iter().find(|one| one.object == object).map(|one| (source as u32, *one)))
    }

    /// Source by source, what it listened to and no longer does goes with what it had brought (measured).
    fn change(&mut self, changes: Vec<SourceChange>) {
        self.sources.resize_with(changes.len().max(self.sources.len()), Vec::new);
        for (source, change) in changes.into_iter().enumerate() {
            let SourceChange::Listen(registered) = change else { continue };
            self.retain(|event| event.source != source as u32 || registered.iter().any(|one| one.object == event.origin.object));
            self.sources[source] = registered;
        }
    }

    fn objects(&self) -> Vec<EventObject> {
        self.sources.iter().flatten().map(|registered| registered.object).collect()
    }
}

/// The user events and the registrations of a Run.
#[derive(Default)]
pub struct Registrations {
    user_events: RefnumTable<()>,
    registrations: RefnumTable<Registration>,
    /// The registrations that listen to each object, in the order they began: who raises an event looks at no other.
    subscribers: BTreeMap<EventObject, Vec<u32>>,
}

/// User events and registrations have no names, and their types are checked on the diagram.
const UNNAMED: &[u8] = b"";
const ANY_TYPE: u32 = 0;

impl Registrations {
    /// Those of the next Run: none, and no refnum of this one names anything there.
    pub fn of_next_run(&self) -> Self {
        Self { user_events: self.user_events.of_next_run(), registrations: self.registrations.of_next_run(), ..Self::default() }
    }

    pub fn create_user_event(&mut self, owner: u32) -> u32 {
        new_refnum(&mut self.user_events, owner)
    }

    pub fn is_user_event(&self, refnum: u32) -> bool {
        self.user_events.object(refnum).is_ok()
    }

    /// What it had already sent is still delivered (measured); one that does not exist is no error (measured).
    pub fn destroy_user_event(&mut self, refnum: u32) {
        if self.user_events.release(refnum, true).is_ok() {
            self.subscribers.remove(&EventObject::UserEvent(refnum));
        }
    }

    /// Changes what `refnum` listens to, or makes a registration when it names none (measured); gives its refnum.
    pub fn register(&mut self, refnum: u32, mut changes: Vec<SourceChange>, owner: u32) -> u32 {
        for change in &mut changes {
            if let SourceChange::Listen(registered) = change {
                registered.retain(|one| !matches!(one.object, EventObject::UserEvent(event) if !self.is_user_event(event)));
            }
        }
        let refnum = if self.registrations.object(refnum).is_ok() { refnum } else { new_refnum(&mut self.registrations, owner) };
        let Ok(registration) = self.registrations.object_mut(refnum) else { return refnum };
        let before = registration.objects();
        registration.change(changes);
        let after = registration.objects();
        self.unsubscribe(refnum, before.into_iter().filter(|object| !after.contains(object)));
        for object in after {
            let subscribers = self.subscribers.entry(object).or_default();
            if !subscribers.contains(&refnum) {
                subscribers.push(refnum);
            }
        }
        refnum
    }

    /// The registration goes, with what it had not delivered (measured).
    pub fn unregister(&mut self, refnum: u32) -> Result<(), InvalidRefnum> {
        let Some(registration) = self.registrations.release(refnum, true)? else { return Ok(()) };
        self.unsubscribe(refnum, registration.objects().into_iter());
        Ok(())
    }

    pub fn is_owner(&self, owner: u32) -> bool {
        self.user_events.is_owner(owner) || self.registrations.is_owner(owner)
    }

    /// The run `owner` has ended: its user events and its registrations go (DT-190).
    pub fn release_owned(&mut self, owner: u32) {
        self.user_events.owned_by(owner).into_iter().for_each(|refnum| self.destroy_user_event(refnum));
        for refnum in self.registrations.owned_by(owner) {
            let _ = self.unregister(refnum);
        }
    }

    fn unsubscribe(&mut self, refnum: u32, objects: impl Iterator<Item = EventObject>) {
        for object in objects {
            let Some(subscribers) = self.subscribers.get_mut(&object) else { continue };
            subscribers.retain(|&subscriber| subscriber != refnum);
            if subscribers.is_empty() {
                self.subscribers.remove(&object);
            }
        }
    }

    /// The registrations that get an event of `object`, each with the source it comes by.
    pub fn listening_to(&self, object: EventObject) -> Vec<(u32, u32, Registered)> {
        let subscribers = self.subscribers.get(&object).into_iter().flatten();
        subscribers.filter_map(|&refnum| self.registrations.object(refnum).ok()?.source_of(object).map(|(source, registered)| (refnum, source, registered))).collect()
    }

    pub fn registration(&mut self, refnum: u32) -> Result<&mut Registration, InvalidRefnum> {
        self.registrations.object_mut(refnum)
    }
}

fn new_refnum<Object: Default>(table: &mut RefnumTable<Object>, owner: u32) -> u32 {
    match table.obtain(UNNAMED, ANY_TYPE, true, owner, Object::default) {
        Ok((refnum, _)) => refnum,
        // An object with no name is always made.
        Err(_) => 0,
    }
}
