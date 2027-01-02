// The questions of a Run that wait for its user, by the record of the node that asks (DT-189): Abort OVI takes one back when it stops who
// asked it. Whoever shows its dialog hears it by a signal and closes it, and the node is answered at once as if it had been closed.

type Answer<T> = T | Promise<T>;

const isPromise = <T>(answer: Answer<T>): answer is Promise<T> => typeof (answer as { then?: unknown } | null)?.then === "function";

export function createOpenQuestions() {
  /** What takes each one back. */
  const open = new Map<number, () => void>();
  return {
    /**
     * Asks the question of `record` with `show`, which is given the signal that it was taken back. Gives the user's answer, or `closed` when
     * it is taken back first; what the user answers after that is for nobody.
     */
    ask<T>(record: number, show: (takenBack: AbortSignal) => Answer<T>, closed: T): Answer<T> {
      const controller = new AbortController();
      const answer = show(controller.signal);
      if (!isPromise(answer)) return answer;
      const takenBack = new Promise<T>((resolve) => {
        open.set(record, () => {
          controller.abort();
          resolve(closed);
        });
      });
      return Promise.race([answer, takenBack]).finally(() => open.delete(record));
    },
    /** Takes back the question of `record`; nothing when it is not asked or has been answered. */
    takeBack: (record: number): void => open.get(record)?.(),
  };
}

export type OpenQuestions = ReturnType<typeof createOpenQuestions>;
