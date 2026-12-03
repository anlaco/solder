// When a global leaves memory (DT-116 §5): LabVIEW gives a global's default back once nothing refers to it any more, at
// once when its last panel or caller closes (reports/2026-12-03-global-panel-store.md Q3, Q4; the one to two minutes of
// 2026-11-29 Q5 were ActiveX references). In the editor what is in memory is every entry of the registry,
// open or closed with Defer Decision, and every file the hierarchy of an open OVI calls. A key that leaves that set is
// told to the store of globals, which forgets it; a key that is not a global's forgets nothing there, so the set need
// not know which keys are globals.
//
// Pure: the main process gives what is in memory and how to forget, so this is tried without Electron.

/** The keys in memory: those of the registry's `entries` and those the open OVIs' hierarchies call (`callsOfOpen`). */
export const keysInMemory = (entryKeys, callsOfOpen) => new Set([...entryKeys, ...callsOfOpen.flat()]);

/** `forget(keys)` is told the keys that left memory since the last `update(keysNow)`. */
export function createGlobalMemory(forget) {
  let inMemory = new Set();
  return {
    update(keysNow) {
      const left = [...inMemory].filter((key) => !keysNow.has(key));
      inMemory = keysNow;
      if (left.length) forget(left);
    },
  };
}
