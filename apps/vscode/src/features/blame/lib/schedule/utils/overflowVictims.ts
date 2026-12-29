import { BLAME_PRIORITY } from '#vscode/features/blame/constants/blamePriority';
import type { ScheduledEntry } from './scheduledEntry';

const longestHiddenFirst = (a: ScheduledEntry, b: ScheduledEntry) =>
  a.hiddenSince - b.hiddenSince;

/**
 * Picks the hidden work that exceeds the limit (rule 1 of the piled-up rule);
 * background work is not hidden work.
 * @param entries Every unfinished entry, running and waiting.
 * @param maxHidden Most unfinished priority-2 entries allowed.
 * @returns The excess in cancellation order: waiting work first, then running
 * work, each starting with the work hidden the longest; empty within the limit.
 */
export function overflowVictims(
  entries: Iterable<ScheduledEntry>,
  maxHidden: number,
): ScheduledEntry[] {
  const hidden = [...entries].filter(
    (entry) => entry.priority === BLAME_PRIORITY.hidden,
  );
  const excess = hidden.length - maxHidden;
  if (excess <= 0) {
    return [];
  }
  const waiting = hidden.filter((entry) => !entry.running);
  const running = hidden.filter((entry) => entry.running);
  return [
    ...waiting.sort(longestHiddenFirst),
    ...running.sort(longestHiddenFirst),
  ].slice(0, excess);
}
