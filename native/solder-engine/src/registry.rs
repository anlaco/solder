//! The Runs' modules and memories, found by id from any thread of the process (DT-114 §1).

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{LazyLock, Mutex};

use wasmtime::{Error, MemoryType, Module, SharedMemory};

use crate::engine;

/// The most a cache keeps of compiled modules: the editor recompiles at every Run, mostly the same bytes.
const MODULE_CACHE_LIMIT: usize = 32;

struct Registry {
    modules: Vec<(Vec<u8>, Module)>,
    memories: HashMap<u32, SharedMemory>,
    next_memory: u32,
}

static REGISTRY: LazyLock<Mutex<Registry>> = LazyLock::new(|| Mutex::new(Registry { modules: Vec::new(), memories: HashMap::new(), next_memory: 1 }));

fn registry() -> std::sync::MutexGuard<'static, Registry> {
    // A thread that panicked while holding the lock left nothing half written: each change is one push or insert.
    REGISTRY.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// The module of `bytes`, compiled once while it stays in the cache (the same bytes give the same module).
pub fn compile(bytes: &[u8]) -> Result<Module, Error> {
    if let Some((_, module)) = registry().modules.iter().find(|(cached, _)| cached == bytes) {
        return Ok(module.clone());
    }
    let module = Module::new(engine(), bytes)?;
    let mut registry = registry();
    if registry.modules.len() >= MODULE_CACHE_LIMIT {
        registry.modules.remove(0);
    }
    registry.modules.push((bytes.to_vec(), module.clone()));
    Ok(module)
}

/// A new shared memory of `initial` pages that may grow to `maximum`, and its id.
pub fn new_memory(initial: u32, maximum: u32) -> Result<u32, Error> {
    let memory = SharedMemory::new(engine(), MemoryType::shared(initial, maximum))?;
    let mut registry = registry();
    let id = registry.next_memory;
    registry.next_memory += 1;
    registry.memories.insert(id, memory);
    Ok(id)
}

/// The memory of id `id`, while it is registered.
pub fn memory(id: u32) -> Option<SharedMemory> {
    registry().memories.get(&id).cloned()
}

/// Counts the memories forgotten, so that a cache of one can tell it is still registered.
static GENERATION: AtomicU64 = AtomicU64::new(0);

/// Forgets memory `id`: it is freed once no store uses it.
pub fn forget_memory(id: u32) {
    registry().memories.remove(&id);
    GENERATION.fetch_add(1, Ordering::SeqCst);
}

/// The registry's generation: it changes whenever a memory is forgotten.
pub fn registry_generation() -> u64 {
    GENERATION.load(Ordering::SeqCst)
}
