//! The store of globals (DT-116 §3): every item of every global a Run of this process uses, found by a slot number. An
//! item's value is the flat bytes the module makes of it (`core/compiler/flat-values.mjs`), so the store never needs
//! to know its type; each slot has a lock of its own, so a read never sees half a write.
//!
//! A slot is never reused: forgetting a global empties its items' slots, and the next read finds no value and gives the
//! global's default again, as LabVIEW does with a global that left memory (stage 1 Q5).

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, RwLock};

/// One item's value, `None` until a Run gives one, and how many times it has changed: an open front panel of the global
/// asks for the count at the display's pace and copies the bytes only when it moved (DT-116 §6).
#[derive(Default)]
struct Slot {
    value: RwLock<Option<Vec<u8>>>,
    changes: AtomicU64,
}

impl Slot {
    /// Sets the value under its write lock and counts the change before the lock is released, so a reader that sees the
    /// new count never reads the old bytes.
    fn set(&self, value: &mut Option<Vec<u8>>, new_value: Option<Vec<u8>>) {
        *value = new_value;
        self.changes.fetch_add(1, Ordering::Release);
    }
}

#[derive(Default)]
struct Store {
    slots: Vec<Arc<Slot>>,
    /// The slot of each item by its signature, which the compiler makes of the global's key, the item and its type.
    by_signature: HashMap<String, u32>,
    /// The signatures of each global's items, by the global's key, so that the global can be forgotten as a whole.
    by_global: HashMap<String, Vec<u32>>,
}

static STORE: LazyLock<Mutex<Store>> = LazyLock::new(|| Mutex::new(Store::default()));

fn store() -> MutexGuard<'static, Store> {
    // Each change to the store is one push or insert: a thread that panicked left nothing half written.
    STORE.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn slot(number: u32) -> Option<Arc<Slot>> {
    store().slots.get(number as usize).cloned()
}

/// The slot of the item with this signature, made empty the first time it is asked for.
pub fn slot_of(global_key: &str, signature: &str) -> u32 {
    let mut store = store();
    if let Some(&number) = store.by_signature.get(signature) {
        return number;
    }
    let number = store.slots.len() as u32;
    store.slots.push(Arc::new(Slot::default()));
    store.by_signature.insert(signature.to_owned(), number);
    store.by_global.entry(global_key.to_owned()).or_default().push(number);
    number
}

/// A copy of the item's bytes, or `None` when it has no value yet (or the slot does not exist).
pub fn read(number: u32) -> Option<Vec<u8>> {
    let slot = slot(number)?;
    let value = slot.value.read().unwrap_or_else(|poisoned| poisoned.into_inner());
    value.clone()
}

/// Calls `with` with the item's bytes under its read lock, without copying them; `None` when it has no value yet.
pub fn read_with<T>(number: u32, with: impl FnOnce(&[u8]) -> T) -> Option<T> {
    let slot = slot(number)?;
    let value = slot.value.read().unwrap_or_else(|poisoned| poisoned.into_inner());
    value.as_deref().map(with)
}

/// The item's value becomes `bytes`.
pub fn write(number: u32, bytes: &[u8]) {
    if let Some(slot) = slot(number) {
        let mut value = slot.value.write().unwrap_or_else(|poisoned| poisoned.into_inner());
        slot.set(&mut value, Some(bytes.to_vec()));
    }
}

/// How many times the item has changed (written, given its default or forgotten); `None` when the slot does not exist.
pub fn changes(number: u32) -> Option<u64> {
    slot(number).map(|slot| slot.changes.load(Ordering::Acquire))
}

/// The item's value becomes `bytes` only if it has none yet; whether it did. Two Runs that both find no value give
/// the same default, and the first one stays.
pub fn init(number: u32, bytes: &[u8]) -> bool {
    let Some(slot) = slot(number) else { return false };
    let mut value = slot.value.write().unwrap_or_else(|poisoned| poisoned.into_inner());
    if value.is_some() {
        return false;
    }
    slot.set(&mut value, Some(bytes.to_vec()));
    true
}

/// Every item of the global `global_key` loses its value: nothing in memory uses the global any more.
pub fn forget(global_key: &str) {
    let numbers = store().by_global.get(global_key).cloned().unwrap_or_default();
    for number in numbers {
        if let Some(slot) = slot(number) {
            let mut value = slot.value.write().unwrap_or_else(|poisoned| poisoned.into_inner());
            slot.set(&mut value, None);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_item_has_no_value_until_written_and_init_keeps_the_first() {
        let number = slot_of("test/G.ovi", "test-signature-1");
        assert_eq!(slot_of("test/G.ovi", "test-signature-1"), number);
        assert_eq!(read(number), None);
        assert!(init(number, &[1, 2]));
        assert!(!init(number, &[3]));
        assert_eq!(read(number), Some(vec![1, 2]));
        write(number, &[9]);
        assert_eq!(read_with(number, |bytes| bytes.len()), Some(1));
        forget("test/G.ovi");
        assert_eq!(read(number), None);
    }

    #[test]
    fn every_change_of_an_item_is_counted_and_a_refused_init_is_not() {
        let number = slot_of("test/Changes.ovi", "test-signature-changes");
        assert_eq!(changes(number), Some(0));
        init(number, &[1]);
        init(number, &[2]);
        assert_eq!(changes(number), Some(1));
        write(number, &[3]);
        forget("test/Changes.ovi");
        assert_eq!(changes(number), Some(3));
        assert_eq!(changes(u32::MAX), None);
    }
}
