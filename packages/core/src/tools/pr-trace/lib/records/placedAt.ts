import type { Placement } from '#core/tools/pr-trace/types/placement';
import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';
import { isOnNoRemote } from './isOnNoRemote';
import { isStillSaid } from './isStillSaid';

/**
 * Gives what changes in a record when the present references lead its commit to `choice`. A
 * commit with an open pull request that left every remote keeps the repository that named it.
 */
export function placedAt(
  record: TraceRecord,
  choice: Placement,
): Partial<TraceRecord> {
  if (isOnNoRemote(choice) && record.github?.choice.kind === 'open') {
    return { isPlaced: true, isForUser: false, fallback: choice };
  }
  return {
    choice,
    isPlaced: true,
    isForUser: false,
    fallback: undefined,
    ...(isStillSaid(record, choice) ? {} : { github: undefined }),
  };
}
