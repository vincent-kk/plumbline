import type { ScheduledEntry } from './scheduledEntry';

/**
 * Orders waiting work the way it starts: by priority, then by arrival.
 * @param waiting The entries that have not started.
 * @returns A new array, the next entry to start first.
 */
export function nextToStart(
  waiting: readonly ScheduledEntry[],
): ScheduledEntry[] {
  return [...waiting].sort((a, b) => a.priority - b.priority || a.seq - b.seq);
}
