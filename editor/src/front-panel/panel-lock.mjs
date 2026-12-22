// The viewer's side of the panel's lock (DT-146 §5): while an event of an Event Structure locks the panel, what the operator
// does is held here, not applied, so that the panel does not move; it is done as it opens again, in order. Measured in
// LabVIEW (labview-captures/reports/2026-12-22-event-structure-runtime-operator.md §5). The module holds back what was on
// its way before this knew. Used by the editor's window and by the screen of a built application.
//
// The Run says when the panel locks and opens, but a moment later: a change of a control whose event locks is taken as the
// lock itself, so two quick clicks never both show. If the Run says nothing of it, the control refused the change, and the
// panel opens by itself.

/** How long a lock is expected: several passes of the Run over its panel, and too short for an operator to notice. */
export const EXPECTED_LOCK_MS = 250;

/**
 * The operator's actions of one Run: `act(action)` runs `action` now or when the panel opens; it answers whether what it
 * did locks the panel. `said(locked)` is what the Run says. `setTimer(step, ms)` gives what stops it.
 */
export function createPanelLock({ setTimer = (step, ms) => { const timer = setTimeout(step, ms); return () => clearTimeout(timer); } } = {}) {
  let held = [];
  let locked = false;
  let stopExpecting = null;

  const isOpen = () => !locked && !stopExpecting;
  const expectLock = () => {
    stopExpecting = setTimer(() => {
      stopExpecting = null;
      goOn();
    }, EXPECTED_LOCK_MS);
  };
  const run = (action) => {
    if (action()) expectLock();
  };
  const goOn = () => {
    while (held.length && isOpen()) run(held.shift());
  };
  return {
    /**
     * With `replaces`, an action held just before this one under the same word gives it its place: a pointer that only moves on.
     * @param {() => boolean} action
     * @param {{ replaces?: string | null }} [options]
     */
    act(action, { replaces = null } = {}) {
      if (isOpen() && !held.length) return run(action);
      if (replaces && held.at(-1)?.replaces === replaces) held.pop();
      held.push(Object.assign(() => action(), { replaces }));
    },
    /** Whether something is held: what comes next has to wait behind it. */
    isHolding: () => held.length > 0 || !isOpen(),
    said(isLocked) {
      stopExpecting?.();
      stopExpecting = null;
      locked = isLocked;
      goOn();
    },
    /** The Run is over: what is held is dropped, since there is nobody to do it to. */
    end() {
      stopExpecting?.();
      [held, locked, stopExpecting] = [[], false, null];
    },
  };
}
