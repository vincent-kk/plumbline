import type { GraphChanges } from '@plumbline/core/features/graph/data';
import { GRAPH_WORDS } from '../../constants/presentation';

/** Counts what is not committed, the files in conflict first. */
export function changesText({
  changed,
  conflicted,
  untracked,
}: GraphChanges): string {
  const { changes } = GRAPH_WORDS;
  return [
    [conflicted, changes.conflicted] as const,
    [changed, changes.changed] as const,
    [untracked, changes.untracked] as const,
  ]
    .filter(([count]) => count > 0)
    .map(([count, word]) => `${count} ${word}`)
    .join(', ');
}
