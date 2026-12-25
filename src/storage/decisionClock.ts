/**
 * Tells whether a decision changed since a given moment, in the order the user acted. It is
 * noted synchronously when the change is requested, before anything is written, so work that
 * waits (reading the queue, asking Photos what still exists) can notice that a newer choice
 * has overtaken it.
 */
export function createDecisionClock() {
  let now = 0;
  let clearedAt = 0;
  const changedAt = new Map<string, number>();
  return {
    note(ids: readonly string[]) {
      now++;
      for (const id of ids) changedAt.set(id, now);
    },
    noteAll() {
      clearedAt = ++now;
    },
    mark: () => now,
    changedSince: (mark: number, ids: readonly string[]) => clearedAt > mark || ids.some((id) => (changedAt.get(id) ?? 0) > mark),
  };
}
