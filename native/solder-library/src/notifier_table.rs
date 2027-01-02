//! LabVIEW's notifiers (DT-170), those of one Run: each holds the notification sent last, as its flat bytes, and the clumps
//! that wait on it. Every Send of the Run has a number, and a Wait node answers only a notification newer than the number it
//! remembers, so one node gets a notification once and two nodes both get it. What each function remembers was measured
//! (labview-captures/reports/2026-12-26-synchronization.md): it lives here, by the node's record, so a new Run, which begins
//! with a table of its own, begins without it.

use alloc::vec::Vec;

use crate::refnum_table::{InvalidRefnum, ObtainError, RefnumTable};
use crate::remembered::{Remembered, SendNumber};
use crate::waits::{Waiter, Waits, Wake};

/// A notification for a node that waits, and the refnum the node waits by.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct News {
    pub refnum: u32,
    pub notification: Vec<u8>,
}

/// The waits of a notifier: how a notification reaches a waiter's record.
pub trait NotificationWaits: Waits {
    fn deliver(&mut self, waiter: Waiter, news: &News);
}

/// Which of the four Wait functions a node is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct WaitKind {
    /// Wait on Notification from Multiple.
    pub several: bool,
    /// With Notifier History.
    pub history: bool,
}

/// What Get Notifier Status reads; no notification when none was sent, or it was cancelled.
#[derive(Debug, PartialEq, Eq)]
pub struct Status {
    pub name: Vec<u8>,
    pub notification: Option<Vec<u8>>,
    pub waiting: usize,
}

/// A clump that waits: the refnum it waits by, whose release ends its wait, and its function.
#[derive(Clone, Copy)]
struct Listener {
    waiter: Waiter,
    refnum: u32,
    kind: WaitKind,
}

#[derive(Default)]
struct Notifier {
    notification: Option<Vec<u8>>,
    /// The number of its last Send, which a Cancel leaves (measured).
    sent: SendNumber,
    listeners: Vec<Listener>,
    /// What the nodes with Notifier History remember of this notifier; it goes with it.
    history: Remembered,
}

/// The notifiers of one Run.
#[derive(Default)]
pub struct NotifierTable {
    notifiers: RefnumTable<Notifier>,
    sends: SendNumber,
    /// What the nodes without Notifier History remember.
    remembered: Remembered,
}

impl NotifierTable {
    pub fn new() -> Self {
        Self::default()
    }

    /// The notifiers of the next Run, which has none of this one's; its nodes remember nothing.
    pub fn of_next_run(&self) -> Self {
        Self { notifiers: self.notifiers.of_next_run(), ..Self::default() }
    }

    /// Obtain Notifier: a new refnum of the named notifier, or of a new one; and whether the notifier is new.
    pub fn obtain(&mut self, name: &[u8], data_type: u32, create: bool, owner: u32) -> Result<(u32, bool), ObtainError> {
        self.notifiers.obtain(name, data_type, create, owner, Notifier::default)
    }

    /// Send Notification: it takes the place of the one before, and every clump that waits gets it.
    pub fn send(&mut self, refnum: u32, notification: Vec<u8>, waits: &mut impl NotificationWaits) -> Result<(), InvalidRefnum> {
        let notifier = self.notifiers.object_mut(refnum)?;
        self.sends += 1;
        notifier.sent = self.sends;
        notifier.notification = Some(notification.clone());
        for listener in core::mem::take(&mut notifier.listeners) {
            if !waits.claim(listener.waiter) {
                continue;
            }
            self.remember(&listener, self.sends);
            self.leave_the_others(&listener);
            waits.deliver(listener.waiter, &News { refnum: listener.refnum, notification: notification.clone() });
            waits.wake(listener.waiter, Wake::Delivered);
        }
        Ok(())
    }

    /// The first step of a Wait: what is news for the node of `record` in the notifiers of `refnums`, in their order; nothing with
    /// `ignore_previous`. No notifier at all is an error, as one released is (measured).
    pub fn news(&mut self, refnums: &[u32], record: u32, kind: WaitKind, ignore_previous: bool) -> Result<Vec<News>, InvalidRefnum> {
        self.all_valid(refnums)?;
        let mut news = Vec::new();
        let mut greatest = self.remembered.of(record);
        for &refnum in refnums {
            let notifier = self.notifiers.object(refnum)?;
            let seen = if kind.history { notifier.history.of(record) } else { self.remembered.of(record) };
            if let Some(notification) = notifier.notification.as_ref().filter(|_| !ignore_previous && notifier.sent > seen) {
                greatest = greatest.max(notifier.sent);
                news.push(News { refnum, notification: notification.clone() });
            }
        }
        match kind.several {
            // From Multiple, what was ignored or not there leaves no trace; what was answered does.
            true if kind.history => news.iter().try_for_each(|answered| self.remember_in_history(answered.refnum, record))?,
            true => self.remembered.set(record, greatest),
            // A Wait on one remembers that notifier's last Send even when it ignored it or timed out, though it be older.
            false if kind.history => self.remember_in_history(refnums[0], record)?,
            false => self.remembered.set(record, self.notifiers.object(refnums[0])?.sent),
        }
        Ok(news)
    }

    /// The clump of `waiter` waits on the notifiers of `refnums`, found without news under the same lock: one ticket in each of
    /// them, which the first Send claims. A refnum that is there twice is one wait (measured).
    pub fn wait(&mut self, refnums: &[u32], waiter: Waiter, kind: WaitKind) -> Result<(), InvalidRefnum> {
        self.all_valid(refnums)?;
        for (index, &refnum) in refnums.iter().enumerate() {
            if !refnums[..index].contains(&refnum) {
                self.notifiers.object_mut(refnum)?.listeners.push(Listener { waiter, refnum, kind });
            }
        }
        Ok(())
    }

    /// The wait of `record` is over: it leaves every notifier that held it.
    pub fn forget(&mut self, record: u32) {
        for notifier in self.notifiers.objects_mut() {
            notifier.listeners.retain(|listener| listener.waiter.record != record);
        }
    }

    /// Cancel Notification: the notification, taken out; none is no error.
    pub fn cancel(&mut self, refnum: u32) -> Result<Option<Vec<u8>>, InvalidRefnum> {
        Ok(self.notifiers.object_mut(refnum)?.notification.take())
    }

    pub fn status(&self, refnum: u32) -> Result<Status, InvalidRefnum> {
        let notifier = self.notifiers.object(refnum)?;
        Ok(Status { name: self.notifiers.name(refnum)?.to_vec(), notification: notifier.notification.clone(), waiting: notifier.listeners.len() })
    }

    /// Release Notifier: the clumps that wait by this refnum end released, though another refnum keeps the notifier; when the
    /// notifier goes, with its last refnum or with `force`, every wait on it does. Gives the name and the last notification,
    /// also when the notifier stays (measured).
    pub fn release(&mut self, refnum: u32, force: bool, waits: &mut impl Waits) -> Result<(Vec<u8>, Option<Vec<u8>>), InvalidRefnum> {
        let Status { name, notification, .. } = self.status(refnum)?;
        let listeners = &mut self.notifiers.object_mut(refnum)?.listeners;
        let mut ended: Vec<Listener> = listeners.iter().filter(|listener| listener.refnum == refnum).copied().collect();
        listeners.retain(|listener| listener.refnum != refnum);
        if let Some(gone) = self.notifiers.release(refnum, force)? {
            ended.extend(gone.listeners);
        }
        for listener in ended {
            if waits.claim(listener.waiter) {
                self.leave_the_others(&listener);
                waits.wake(listener.waiter, Wake::Released);
            }
        }
        Ok((name, notification))
    }

    pub fn is_owner(&self, owner: u32) -> bool {
        self.notifiers.is_owner(owner)
    }

    /// The run `owner` has ended: every refnum it obtained is released (DT-190).
    pub fn release_owned(&mut self, owner: u32, waits: &mut impl Waits) {
        for refnum in self.notifiers.owned_by(owner) {
            let _ = self.release(refnum, false, waits);
        }
    }

    /// The node of a wait on several, now claimed, waits no more on the others.
    fn leave_the_others(&mut self, listener: &Listener) {
        if listener.kind.several {
            self.forget(listener.waiter.record);
        }
    }

    /// The node of `listener` was given the Send `number`, the newest there is.
    fn remember(&mut self, listener: &Listener, number: SendNumber) {
        if !listener.kind.history {
            self.remembered.set(listener.waiter.record, number);
        } else if let Ok(notifier) = self.notifiers.object_mut(listener.refnum) {
            notifier.history.set(listener.waiter.record, number);
        }
    }

    fn remember_in_history(&mut self, refnum: u32, record: u32) -> Result<(), InvalidRefnum> {
        let notifier = self.notifiers.object_mut(refnum)?;
        notifier.history.set(record, notifier.sent);
        Ok(())
    }

    fn all_valid(&self, refnums: &[u32]) -> Result<(), InvalidRefnum> {
        if refnums.is_empty() {
            return Err(InvalidRefnum);
        }
        refnums.iter().try_for_each(|&refnum| self.notifiers.object(refnum).map(|_| ()))
    }
}

#[cfg(test)]
#[path = "notifier_table_tests.rs"]
mod tests;
