import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';
import { isNoneFresh } from './isNoneFresh';
import { isPermanent } from './isPermanent';

/**
 * Tells whether GitHub has nothing more to say about a commit.
 * @param now - The time in Unix seconds; "no pull request" is believed for a day.
 */
export function isAnswered(record: TraceRecord, now: number): boolean {
  const { choice, github, local } = record;
  if (isPermanent(record)) {
    return true;
  }
  if (github?.choice.kind === 'none' && github.choice.certain) {
    return record.isPlaced && isNoneFresh(github.askedAt, now);
  }
  return (
    record.isPlaced &&
    (choice?.kind === 'none' || record.isForUser === true
      ? local !== undefined
      : github?.isCurrent === true)
  );
}
