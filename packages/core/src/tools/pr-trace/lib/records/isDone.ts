import { LOOKUP_DEPTH } from '#core/tools/pr-trace/constants/traces';
import type { LookupDepth } from '#core/tools/pr-trace/types/lookupDepth';
import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';
import { isSettled } from './isSettled';

/**
 * Tells whether a commit is looked up as far as it is wanted.
 * @param now - The time in Unix seconds.
 */
export function isDone(
  record: TraceRecord,
  depth: LookupDepth,
  now: number,
): boolean {
  if (isSettled(record, now)) {
    return true;
  }
  switch (depth) {
    case LOOKUP_DEPTH.stored:
      return record.isStoreRead === true;
    case LOOKUP_DEPTH.local:
      return record.isPlaced && record.local !== undefined;
    default:
      return false;
  }
}
