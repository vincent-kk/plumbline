import type { Unsent } from '../../types/unsent';

/**
 * Counts what waits for the user to send it: each comment, each tick, and the form when it says something. The attempts, the
 * marks that left, the reviews that arrived and what the form said last are no work of the user. Another field does not compile
 * here until somebody has decided, for what is not counted is removed from the disk.
 */
export function countUnsent({
  attempts: _attempts,
  comments,
  draft,
  marks: _marks,
  reviews: _reviews,
  taken: _taken,
  ticks,
  ...others
}: Unsent): number {
  const undecided: Readonly<Record<string, never>> = others;
  const known = comments.length + ticks.size + (draft ? 1 : 0);
  return known + Object.keys(undecided).length;
}
