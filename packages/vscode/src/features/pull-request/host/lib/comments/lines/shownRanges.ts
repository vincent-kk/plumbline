import type { LineRange } from '@plumbline/core/features/pull-request/diff';
import { firstFrom } from './firstFrom';

/**
 * Carries ranges of lines of a file over to a document that lacks some of them. A range of which nothing is left is none there.
 * @param lines - As in `shownLine`.
 */
export function shownRanges(
  lines: readonly number[] | undefined,
  ranges: readonly LineRange[],
): readonly LineRange[] {
  if (lines === undefined) {
    return ranges;
  }
  return ranges
    .map(({ start, end }) => ({
      ...{ start: firstFrom(lines, start), end: firstFrom(lines, end) },
    }))
    .filter(({ start, end }) => start < end);
}
