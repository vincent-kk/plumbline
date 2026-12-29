import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';
import { isAnswered } from './isAnswered';

/**
 * Tells whether nothing is left to do for a commit. A search that another window ended has its answer in the store, and is
 * over with that.
 * @param now - The time in Unix seconds.
 */
export const isSettled = (record: TraceRecord, now: number): boolean =>
  isAnswered(record, now) &&
  (record.isSearchOpen !== true || record.local !== undefined);
